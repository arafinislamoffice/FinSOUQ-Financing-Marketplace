/**
 * A first save may have committed even when its response never arrives. Keep
 * that attempt immutable until acknowledged, unless the server definitively
 * rejected its payload before inserting anything.
 */
export class DraftCreationAttempt<T> {
  private attempt: { key: string; data: T } | null = null;

  get(data: T) {
    this.attempt ??= { key: crypto.randomUUID(), data };
    return this.attempt;
  }

  reject(status?: number) {
    // The draft endpoint validates the body before inserting. A 400 is safe
    // to replace; network errors, timeouts and 5xx responses are ambiguous.
    if (status === 400) this.attempt = null;
  }
}
