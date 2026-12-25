/** Bound to one `sendCommand` call; settled with the batch its text went in. */
export interface InputWaiter {
  resolve: () => void;
  reject: (err: unknown) => void;
}

export interface InputBatch {
  data: string;
  waiters: InputWaiter[];
}

/** Batches on their way at once. The box remembers the last 256 it typed. */
const AT_ONCE = 128;
/** A connection that confirms nothing for this long has stalled, open or not. */
const SILENT_MS = 5_000;
const LONGEST_SILENT_MS = 60_000;

/**
 * What was typed and the box has not confirmed. A connection can lose what it
 * was given, or stall without closing, and neither end is told. So each batch
 * has a key, stays here until the box says it has it, and is sent again, in
 * order, over the next connection. The box types one key once, and none before
 * the one it comes `after`.
 */
export class SentInput {
  private readonly batches = new Map<string, InputBatch>();
  private readonly page = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  private count = 0;
  private patience = SILENT_MS;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** The oldest batch when the box last asked for what is missing. */
  private askedFor: string | undefined;

  constructor(private readonly onSilent: () => void) {}

  get size(): number {
    return this.batches.size;
  }

  get full(): boolean {
    return this.batches.size >= AT_ONCE;
  }

  /** The oldest batch without a receipt. */
  get first(): { key: string; data: string } | undefined {
    for (const [key, { data }] of this.batches) return { key, data };
    return undefined;
  }

  add(batch: InputBatch): { key: string; data: string } {
    this.count += 1;
    const key = `${this.page}-${this.count}`;
    this.batches.set(key, batch);
    return { key, data: batch.data };
  }

  send(ws: WebSocket, batch: InputBatch): void {
    const [after] = [...this.batches.keys()].slice(-1);
    write(ws, this.add(batch), after);
    this.watch();
  }

  /** The same shell answers on this connection: it gets all of them, in order. */
  sendAgain(ws: WebSocket): void {
    let after: string | undefined;
    for (const [key, { data }] of this.batches) {
      write(ws, { key, data }, after);
      after = key;
    }
    this.askedFor = undefined;
    this.stopWatching();
    this.watch();
  }

  /** The box is missing one. Every batch behind it says so, and one answer is enough. */
  resend(ws: WebSocket): void {
    const oldest = this.first?.key;
    if (!oldest || oldest === this.askedFor) return;
    this.sendAgain(ws);
    this.askedFor = oldest;
  }

  received(key: string): void {
    const batch = this.batches.get(key);
    if (!batch) return;
    this.batches.delete(key);
    for (const { resolve } of batch.waiters) resolve();
    this.patience = SILENT_MS;
    this.stopWatching();
    this.watch();
  }

  lose(key: string, err: unknown): void {
    const batch = this.batches.get(key);
    this.batches.delete(key);
    for (const { reject } of batch?.waiters ?? []) reject(err);
  }

  loseAll(err: unknown): void {
    this.stopWatching();
    for (const key of [...this.batches.keys()]) this.lose(key, err);
  }

  private stopWatching(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  private watch(): void {
    if (this.timer !== undefined || this.batches.size === 0) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      // A box that is slow rather than gone is not dialed again and again.
      this.patience = Math.min(this.patience * 2, LONGEST_SILENT_MS);
      this.onSilent();
    }, this.patience);
  }
}

function write(ws: WebSocket, { key, data }: { key: string; data: string }, after: string | undefined): void {
  try {
    ws.send(JSON.stringify({ type: 'input', data, idempotencyKey: key, after }));
  } catch {
    // The socket closed first. The batch waits for the next one.
  }
}

/** How long input that was turned away is tried again before it counts as lost. */
const POST_FOR_MS = 2 * 60_000;

/**
 * Posts one batch until the box has it. 429 and 503 turned it away untyped, so
 * it goes again. After any other failure it may have been typed, and only a box
 * that knows the key (`once`) can be asked again.
 */
export async function postInput(
  url: string,
  request: () => RequestInit,
  { key, data }: { key: string; data: string },
  once: boolean,
  signal: AbortSignal | undefined,
): Promise<void> {
  const until = performance.now() + POST_FOR_MS;
  for (let pause = 500; ; pause = Math.min(pause * 2, 5_000)) {
    let wait = pause;
    let failure: unknown;
    let again = once;
    try {
      const res = await fetch(url, {
        ...request(),
        method: 'POST',
        body: JSON.stringify({ data, idempotencyKey: key }),
        signal,
      });
      if (res.ok) return;
      failure = new Error((await res.text().catch(() => '')) || `Input failed: ${res.status}`);
      again = res.status === 429 || res.status === 503 || (once && res.status >= 500);
      const asked = Number(res.headers.get('Retry-After')) * 1000;
      if (asked > 0) wait = asked;
    } catch (err) {
      if (signal?.aborted) throw err;
      failure = err;
    }
    if (!again || performance.now() + wait > until) throw failure;
    await new Promise<void>((act) => {
      const timer = setTimeout(act, wait);
      signal?.addEventListener('abort', () => { clearTimeout(timer); act(); }, { once: true });
    });
    signal?.throwIfAborted();
  }
}
