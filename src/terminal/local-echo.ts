import type { IBufferCell, IDisposable, Terminal } from "@xterm/xterm";

/**
 * Draws typed characters before the box answers, the way mosh does
 * (https://mosh.org/mosh-paper.pdf, "speculative local echo"), so typing does
 * not wait for the network round trip.
 *
 * A guess never enters the terminal's buffer: it is an overlay on the cells it
 * covers, and the box's own output is always what remains. Nothing is drawn
 * until the box has echoed a character on this line, or at a prompt whose text
 * it echoed at on earlier lines. A password prompt echoes nothing, so what is
 * typed there is never drawn.
 */

/** Below this round trip the box's own echo is already as fast as a guess. */
const SHOW_ABOVE_MS = 20;
/** A program that ignores a key leaves its guess on screen no longer than this. */
const GIVE_UP_MS = 1_000;
/** A full-screen program can move the cursor away and back while it repaints. */
const REPAINT_MS = 40;
/** Prompts whose echo was seen, newest last. */
const MAX_PROMPTS = 16;
/** Lines a prompt must have echoed on before its next one is drawn unseen. A
 *  script can ask for a secret with words it asked something else with. */
const SEEN_LINES = 2;
/** Letters the box must answer in a row, in place, before it has caught up with
 *  keys no guess was made for: one letter can match a key sent before it. */
const CAUGHT_UP = 3;

/** One key's effect: `char` lands in `col` and the cursor ends in `cursor`. Columns
 *  count on over the line's edge: on 80 columns, 85 is the sixth of the next row. */
interface Guess {
  col: number;
  char: string;
  cursor: number;
  typedAt: number;
}

const BACKSPACE = "\x7f";
const isPrintable = (data: string) => data.length === 1 && data >= " " && data < "\x7f";
const charOf = (cell: IBufferCell | undefined) => cell?.getChars() || " ";

export function localEcho(term: Terminal, box: HTMLElement): IDisposable & { typed(data: string): void } {
  const guesses: Guess[] = [];
  /** For each prompt, the lines it echoed on. */
  const prompts = new Map<string, number>();
  /** This line's echo is already counted for its prompt. */
  let counted = false;
  /** The row the line starts on, the box's cursor under the first guess, the text
   *  before it, and where typing began. */
  let origin = { row: 0, col: 0, buffer: "normal", before: "", start: 0 };
  /** The box echoes what is typed here. */
  let echoing = false;
  /** A key with an unknown effect was sent; its guesses stay until the box answers. */
  let closed = false;
  /** Keys went out unguessed, so the box's cursor is behind by an unknown amount
   *  and nothing is drawn: until it answers CAUGHT_UP letters, or typing pauses. */
  let behind = false;
  let inPlace = 0;
  let keyAt = 0;
  let disputed = false;
  let roundTrip = 0;
  let fastest = 0;
  let drawn = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const layer = document.createElement("div");
  layer.className = "xterm-local-echo";
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText = "position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:8;white-space:pre";
  (box.querySelector(".xterm-screen") ?? box).append(layer);

  const cursor = () => {
    const { active } = term.buffer;
    return { row: active.baseY + active.cursorY, col: active.cursorX, buffer: active.type };
  };
  const cellAt = (row: number, col: number) =>
    term.buffer.active.getLine(row + Math.floor(col / term.cols))?.getCell(col % term.cols);
  const textBefore = (row: number, col: number) =>
    Array.from({ length: Math.ceil(col / term.cols) }, (_, at) =>
      term.buffer.active.getLine(row + at)?.translateToString(false, 0, Math.min(term.cols, col - at * term.cols)),
    ).join("");
  /** The box's cursor on the line being typed, or on its own line when it left that one. */
  const onLine = () => {
    const at = cursor();
    const col = (at.row - origin.row) * term.cols + at.col;
    if (at.row === origin.row || col === origin.col) return { ...at, row: origin.row, col };
    let { row } = at;
    while (term.buffer.active.getLine(row)?.isWrapped) row -= 1;
    return { ...at, row, col: (at.row - row) * term.cols + at.col };
  };

  const loseTrack = () => {
    behind = true;
    inPlace = 0;
  };

  const forget = () => {
    if (guesses.length) loseTrack();
    guesses.length = 0;
    echoing = closed = disputed = false;
    clearTimeout(timer);
    timer = undefined;
    draw();
  };

  /**
   * How many guesses the box has answered: -1 when its screen contradicts them.
   * A delete brings the cursor back to where it was, so one screen can fit
   * several counts. The first is right or behind, and draws the same; a later one
   * would forget a key still on its way and draw the next one in the wrong place.
   */
  const confirmed = () => {
    const at = cursor();
    if (at.buffer !== origin.buffer) return -1;
    const col = (at.row - origin.row) * term.cols + at.col;
    const holds = (count: number) => {
      const cells = new Map(guesses.slice(0, count).map(({ col, char }) => [col, char]));
      return [...cells].every(([col, char]) => charOf(cellAt(origin.row, col)) === char);
    };
    // The key that closed the line moved on; the line it left shows the guesses.
    if (at.row !== origin.row && closed && holds(guesses.length)) return guesses.length;
    const overdue = performance.now() - GIVE_UP_MS;
    const least = guesses.filter(({ typedAt }) => typedAt <= overdue).length;
    if (!least && col === origin.col) return 0;
    for (let count = Math.max(least, 1); count <= guesses.length; count += 1)
      if (guesses[count - 1]?.cursor === col && holds(count)) return count;
    return -1;
  };

  const settle = () => {
    const count = guesses.length ? confirmed() : 0;
    if (count < 0) {
      if (!disputed) recheck(REPAINT_MS);
      disputed = true;
      return;
    }
    disputed = false;
    if (count > 0) {
      const last = guesses.splice(0, count).at(-1) as Guess;
      const taken = performance.now() - last.typedAt;
      origin.col = last.cursor;
      inPlace += count;
      // No answer beats the network: a faster one is to a key sent before.
      if (!closed && inPlace >= CAUGHT_UP && taken >= fastest) behind = false;
      // What a closed line still holds was typed before the box fell behind.
      const sure = closed || !behind;
      if (sure) {
        echoing = true;
        roundTrip = roundTrip ? roundTrip * 0.8 + taken * 0.2 : taken;
        fastest = Math.min(fastest || taken, taken);
      }
      if (sure && origin.before.trim() && !counted) {
        counted = true;
        const lines = prompts.get(origin.before) ?? 0;
        prompts.delete(origin.before);
        prompts.set(origin.before, lines + 1);
        if (prompts.size > MAX_PROMPTS) prompts.delete(prompts.keys().next().value as string);
      }
    }
    if (closed && !guesses.length) {
      echoing = closed = false;
      inPlace = 0;
    }
    recheck(GIVE_UP_MS);
  };

  function recheck(ms: number) {
    clearTimeout(timer);
    timer = undefined;
    if (!guesses.length) return;
    timer = setTimeout(() => {
      const count = confirmed();
      if (count > 0) settle();
      else if (count < 0) {
        // This prompt did not echo after all, so its next one is not trusted.
        prompts.delete(origin.before);
        forget();
      }
      else recheck(GIVE_UP_MS);
      draw();
    }, ms);
  }

  const typed = (data: string) => {
    const typedAt = performance.now();
    if (typedAt - keyAt > (roundTrip * 2 || GIVE_UP_MS) && !guesses.length) behind = false;
    keyAt = typedAt;
    if (data === "\r") counted = false;
    if (closed) return loseTrack();
    const last = guesses.at(-1);
    const from = last ? { ...origin, col: last.cursor } : onLine();
    const { row, col } = from;
    const covered = new Set(guesses.map((guess) => guess.col));
    // Text after the cursor would shift, which only the program can lay out.
    const atEnd = [col, col + 1].every((next) => covered.has(next) || charOf(cellAt(row, next)) === " ");
    const guessable = atEnd && term.buffer.active.baseY === term.buffer.active.viewportY;
    if (!last && guessable) {
      const before = textBefore(row, col);
      // The cursor can reach another prompt with no Enter from here: a second
      // viewer's command, an agent at the same shell.
      if (from.row !== origin.row || !before.startsWith(origin.before)) echoing = false;
      if (!echoing) origin = { ...from, before, start: col };
      else origin = { ...origin, ...from };
      if (!behind && (prompts.get(before) ?? 0) >= SEEN_LINES) echoing = true;
    }

    // A shell goes on in the next row. A program that owns the screen may not.
    const fits = col % term.cols < term.cols - 1 || from.buffer === "normal";
    if (guessable && isPrintable(data) && fits) {
      guesses.push({ col, char: data, cursor: col + 1, typedAt });
    } else if (guessable && data === BACKSPACE && echoing && col > origin.start) {
      guesses.push({ col: col - 1, char: " ", cursor: col - 1, typedAt });
    } else {
      closed = true;
      return loseTrack();
    }
    if (!timer) recheck(GIVE_UP_MS);
    draw();
  };

  function draw() {
    if (!echoing || !guesses.length || roundTrip <= SHOW_ABOVE_MS) {
      if (drawn) layer.replaceChildren();
      drawn = false;
      return;
    }
    const under = cellAt(origin.row, origin.col);
    const beside = origin.col > 0 ? cellAt(origin.row, origin.col - 1) : undefined;
    // Some programs hide the cursor and draw their own as a reversed cell.
    const ownCaret = under?.isInverse() !== 0;
    const { width, height } = layer.getBoundingClientRect();
    const cell = { width: width / term.cols, height: height / term.rows };
    const end = (guesses.at(-1) as Guess).cursor;
    // The box's cursor still stands at the origin, so its cell is covered too.
    const cells = new Map([origin.col, end].map((col) => [col, charOf(cellAt(origin.row, col))]));
    for (const { col, char } of guesses) cells.set(col, char);
    const theme = term.options.theme ?? {};
    const top = (origin.row - term.buffer.active.viewportY) * cell.height;
    layer.replaceChildren(
      ...[...cells].map(([col, char]) => {
        const caret = col === end;
        const own = cellAt(origin.row, col);
        // New text continues the style of the text before it.
        const text = caret && ownCaret ? under : char === " " ? own : beside;
        const back = caret && ownCaret ? under : own?.isInverse() ? beside : own;
        const drawnCell = document.createElement("span");
        drawnCell.textContent = char;
        Object.assign(drawnCell.style, {
          position: "absolute",
          left: `${(col % term.cols) * cell.width}px`,
          top: `${top + Math.floor(col / term.cols) * cell.height}px`,
          width: `${cell.width}px`,
          height: `${cell.height}px`,
          lineHeight: `${cell.height}px`,
          fontFamily: term.options.fontFamily ?? "monospace",
          fontSize: `${term.options.fontSize}px`,
          fontWeight: text?.isBold() ? "bold" : "normal",
          color: colorOf(term, text, "fg") ?? theme.foreground ?? "",
          background: colorOf(term, back, "bg") ?? theme.background ?? "",
          boxShadow: caret && !ownCaret ? `inset 1px 0 ${theme.cursor ?? theme.foreground}` : "none",
        });
        return drawnCell;
      }),
    );
    drawn = true;
  }

  const listeners = [
    term.onWriteParsed(settle),
    // The confirmed cell and its overlay change in the same frame.
    term.onRender(() => {
      if (drawn || guesses.length) draw();
    }),
    term.onResize(forget),
    term.buffer.onBufferChange(forget),
  ];
  return {
    typed,
    dispose() {
      clearTimeout(timer);
      for (const listener of listeners) listener.dispose();
      layer.remove();
    },
  };
}

const ANSI = [
  "black", "red", "green", "yellow", "blue", "magenta", "cyan", "white",
  "brightBlack", "brightRed", "brightGreen", "brightYellow", "brightBlue", "brightMagenta", "brightCyan", "brightWhite",
] as const;

/** A cell's own color as CSS, or undefined for the theme's default. */
function colorOf(term: Terminal, cell: IBufferCell | undefined, side: "fg" | "bg"): string | undefined {
  if (!cell) return undefined;
  const swapped = cell.isInverse() !== 0;
  const foreground = (side === "fg") !== swapped;
  const value = foreground ? cell.getFgColor() : cell.getBgColor();
  if (foreground ? cell.isFgRGB() : cell.isBgRGB()) return `#${value.toString(16).padStart(6, "0")}`;
  if (foreground ? cell.isFgPalette() : cell.isBgPalette()) {
    const name = ANSI[value];
    if (name) return term.options.theme?.[name];
    if (value >= 232) return `rgb(${Array(3).fill((value - 232) * 10 + 8).join()})`;
    const level = (step: number) => (step ? step * 40 + 55 : 0);
    const cube = value - 16;
    return `rgb(${level(Math.floor(cube / 36))},${level(Math.floor(cube / 6) % 6)},${level(cube % 6)})`;
  }
  return swapped ? term.options.theme?.[foreground ? "foreground" : "background"] : undefined;
}
