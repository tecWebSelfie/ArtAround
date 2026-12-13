/**
 * In-process mutex by key, for check-then-act sequences that must not
 * interleave (dedupe then queue a paid job, read then rewrite a museum map).
 * One Node process serves the app (docs/standalone-deploy.md), so a promise
 * chain is enough; a multi-instance deploy would need a shared lock.
 */

/** Tails of the in-flight chains, by key; an entry is dropped once its chain is idle. */
const tails = new Map<string, Promise<unknown>>()

/**
 * Runs `task` after every earlier task of the same key has settled. A thrown
 * error rejects only its own caller and still releases the next one.
 */
export function serializePerKey<T>(key: string, task: () => Promise<T>): Promise<T> {
  const run = (tails.get(key) ?? Promise.resolve()).then(task)
  const tail = run.catch(() => undefined)
  tails.set(key, tail)
  void tail.then(() => {
    if (tails.get(key) === tail) tails.delete(key)
  })
  return run
}
