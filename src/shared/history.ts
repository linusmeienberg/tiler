/** Undo / redo over immutable states. */
export class History<T> {
  private past: T[] = [];
  private future: T[] = [];
  private listeners = new Set<(state: T) => void>();

  constructor(
    private state: T,
    private readonly limit = 200,
  ) {}

  get current(): T {
    return this.state;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  /** Make `next` the current state (no-op if it is the same object). */
  apply(next: T): void {
    if (next === this.state) return;
    this.past.push(this.state);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
    this.set(next);
  }

  /** Start over from `state` without history (e.g. the orbifold restored at startup). */
  reset(state: T): void {
    this.past = [];
    this.future = [];
    this.set(state);
  }

  undo(): boolean {
    const prev = this.past.pop();
    if (prev === undefined) return false;
    this.future.push(this.state);
    this.set(prev);
    return true;
  }

  redo(): boolean {
    const next = this.future.pop();
    if (next === undefined) return false;
    this.past.push(this.state);
    this.set(next);
    return true;
  }

  subscribe(fn: (state: T) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private set(next: T): void {
    this.state = next;
    for (const fn of this.listeners) fn(next);
  }
}
