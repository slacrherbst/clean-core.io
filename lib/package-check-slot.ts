/**
 * One package check at a time per account (release 3.9.0).
 *
 * abaplint and the TypeScript compiler run inside the request, in the app's own process, and hold its one thread
 * until they are done. So an account's checks run one after the other, at most `WAITING_MAX` of them wait, and
 * between any two checks the process serves whatever else is due. A further request is refused and may be repeated.
 *
 * In the instance's memory: the thread it protects is the instance's. The hourly budget of the route
 * (`PACKAGE_CHECKS_PER_HOUR`) holds across instances.
 *
 * Why no worker thread: the Next.js server bundle has no stable way to name a worker's entry file, and both compilers
 * are loaded from `node_modules` at run time; the size limits below bound a check before it starts.
 */

/** A generation stores its package once; an account generates at most ten times a day. */
export const PACKAGE_CHECKS_PER_HOUR = 60;
/** How many checks of one account may wait behind the one that runs: a second and a third open tab. */
export const WAITING_MAX = 2;
/** The most a package may bring to a check, the same for ABAP and Node (`TYPE_CHECK_MAX_FILES`, `TYPE_CHECK_MAX_BYTES`). */
export const PACKAGE_CHECK_MAX_FILES = 400;
export const PACKAGE_CHECK_MAX_BYTES = 2 * 1024 * 1024;

const queues = new Map<string, { last: Promise<void>; size: number }>();
const turn = () => new Promise<void>((resolve) => setImmediate(resolve));

/** Run `check` when the account's earlier ones are done; `ok: false` when too many wait already. */
export async function inCheckSlot<T>(account: string, check: () => T | Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> {
  const queue = queues.get(account) ?? { last: Promise.resolve(), size: 0 };
  if (queue.size > WAITING_MAX) return { ok: false };
  queue.size += 1;
  queues.set(account, queue);
  const before = queue.last;
  let done: () => void = () => {};
  queue.last = new Promise<void>((resolve) => { done = resolve; });
  try {
    await before;
    await turn();
    return { ok: true, value: await check() };
  } finally {
    queue.size -= 1;
    if (queue.size === 0) queues.delete(account);
    done();
  }
}

/** Is a package larger than a check takes? */
export function tooLargeToCheck(files: ReadonlyArray<{ content: string }>): boolean {
  return files.length > PACKAGE_CHECK_MAX_FILES || files.reduce((n, f) => n + Buffer.byteLength(String(f.content ?? ''), 'utf8'), 0) > PACKAGE_CHECK_MAX_BYTES;
}
