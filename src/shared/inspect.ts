/**
 * For the browser tests only (in development): the state each part of the app has now, by key, as JSON data – what they
 * look at. tiler keeps nothing across a reload: it starts empty each time.
 */
const states = new Map<string, () => unknown>();

/** The state under `key` is what `now` gives (asked only when a test looks). */
export function expose(key: string, now: () => unknown): void {
  if (import.meta.env.DEV) states.set(key, now);
}

/** The state under `key`, as JSON data; null if none. */
export function inspect(key: string): unknown {
  const now = states.get(key);
  return now ? JSON.parse(JSON.stringify(now() ?? null)) : null;
}
