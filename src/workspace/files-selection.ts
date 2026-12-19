import { useEffect, useRef, type RefObject } from "react";

/** What the reader selected in the open file of a `WorkspaceFilesPane`. */
export interface WorkspaceFilesSelection {
  /** The open file's path. */
  path: string;
  /** The selected text, as the browser would copy it. */
  text: string;
  /** The first and last line the selection touches (1-based), when the preview marks each line element with `data-line`, as CodeView and CodeSurface do. */
  startLine?: number;
  endLine?: number;
  /** Where the selection ends, in viewport coordinates, to place a control beside it. */
  rect?: { top: number; left: number; right: number; bottom: number };
  /** The pane's `preview.mode` when the selection was made. */
  mode: "view" | "edit";
}

interface Located {
  start: Node;
  end: Node;
  startOffset: number;
  endOffset: number;
  collapsed: boolean;
  text: string;
}

/** Walks up through shadow roots to ask whether `node` is inside `container`. */
function isWithin(container: Element, node: Node): boolean {
  for (let current: Node | null = node; current; current = current.parentNode ?? (current as ShadowRoot).host ?? null) {
    if (current === container) return true;
  }
  return false;
}

function lineOf(node: Node): number | undefined {
  for (let current: Node | null = node; current; current = current.parentNode) {
    const value = current instanceof Element ? current.getAttribute("data-line") : null;
    if (value && /^\d+$/.test(value)) return Number(value);
  }
  return undefined;
}

/** Every open shadow root under `container`: a code surface keeps its lines in one, and a plain selection does not name them. */
function shadowRootsIn(container: Element): ShadowRoot[] {
  const roots: ShadowRoot[] = [];
  for (const element of container.querySelectorAll("*")) if (element.shadowRoot) roots.push(element.shadowRoot);
  return roots;
}

type ComposedSelection = Selection & { getComposedRanges?: (options: { shadowRoots: ShadowRoot[] }) => StaticRange[] };
type ShadowSelectionRoot = ShadowRoot & { getSelection?: () => Selection | null };

function locate(container: Element): Located | undefined {
  const selection = container.ownerDocument.getSelection() as ComposedSelection | null;
  if (!selection) return undefined;
  const roots = shadowRootsIn(container);
  let range: Pick<StaticRange, "startContainer" | "endContainer" | "startOffset" | "endOffset" | "collapsed"> | undefined;
  let text = selection.toString();
  if (roots.length > 0 && typeof selection.getComposedRanges === "function") {
    try { range = selection.getComposedRanges({ shadowRoots: roots })[0]; } catch { /* an older signature: use the fallbacks */ }
  }
  if (!range) {
    for (const root of roots) {
      const inner = (root as ShadowSelectionRoot).getSelection?.();
      if (inner && inner.rangeCount > 0) { range = inner.getRangeAt(0); text = inner.toString(); break; }
    }
  }
  if (!range && selection.rangeCount > 0) range = selection.getRangeAt(0);
  if (!range) return undefined;
  return { start: range.startContainer, end: range.endContainer, startOffset: range.startOffset, endOffset: range.endOffset, collapsed: range.collapsed || text.length === 0, text };
}

/**
 * The selection inside `container`: `undefined` when the selection is somewhere else (the page's own composer, say),
 * `null` when it is here but empty (a click collapsed it), and the selection otherwise.
 */
export function readFilesSelection(container: Element, path: string, mode: "view" | "edit"): WorkspaceFilesSelection | null | undefined {
  const found = locate(container);
  if (!found || !isWithin(container, found.start)) return undefined;
  if (found.collapsed) return null;
  const first = lineOf(found.start);
  const last = lineOf(found.end);
  const out: WorkspaceFilesSelection = { path, text: found.text, mode };
  if (first !== undefined || last !== undefined) {
    const a = first ?? last!;
    const b = last ?? first!;
    out.startLine = Math.min(a, b);
    out.endLine = Math.max(a, b);
  }
  try {
    const range = container.ownerDocument.createRange();
    range.setStart(found.start, found.startOffset);
    range.setEnd(found.end, found.endOffset);
    const rects = range.getClientRects?.();
    const tail = rects && rects.length > 0 ? rects[rects.length - 1] : range.getBoundingClientRect?.();
    if (tail && (tail.width > 0 || tail.height > 0)) out.rect = { top: tail.top, left: tail.left, right: tail.right, bottom: tail.bottom };
  } catch { /* a range that crosses roots has no box; the selection is still reported */ }
  return out;
}

/**
 * Reports the selection inside `ref` through `onChange`, once per change. Moving the selection out of the preview (to
 * the composer, say) reports nothing, so a chip the host made from it stays until the reader selects again or clicks
 * the preview to collapse it. A new path or an unmount reports `null`.
 */
export function useFilesSelection(
  ref: RefObject<HTMLElement | null>,
  path: string | undefined,
  mode: "view" | "edit",
  onChange: ((selection: WorkspaceFilesSelection | null) => void) | undefined,
) {
  const latest = useRef(onChange);
  useEffect(() => { latest.current = onChange; });
  const enabled = onChange !== undefined;
  useEffect(() => {
    const element = ref.current;
    if (!enabled || !element) return;
    const doc = element.ownerDocument;
    let reported = "";
    let frame = 0;
    let touched = false;
    const report = (next: WorkspaceFilesSelection | null) => {
      const key = next ? JSON.stringify([next.path, next.text, next.startLine, next.endLine, next.mode]) : "";
      if (key === reported) return;
      reported = key;
      latest.current?.(next);
    };
    const read = () => {
      frame = 0;
      const next = path ? readFilesSelection(element, path, mode) : null;
      // A click or key in the preview that leaves no selection in it has cleared the selection, even where the
      // engine drops the selection altogether and so names no place for it.
      if (next !== undefined) report(next);
      else if (touched) report(null);
      touched = false;
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(read); };
    const scheduleFromPreview = () => { touched = true; schedule(); };
    doc.addEventListener("selectionchange", schedule);
    // Some engines do not raise selectionchange for a selection inside a shadow root.
    element.addEventListener("pointerup", scheduleFromPreview);
    element.addEventListener("keyup", scheduleFromPreview);
    return () => {
      doc.removeEventListener("selectionchange", schedule);
      element.removeEventListener("pointerup", scheduleFromPreview);
      element.removeEventListener("keyup", scheduleFromPreview);
      if (frame) cancelAnimationFrame(frame);
      report(null);
    };
  }, [ref, enabled, path, mode]);
}
