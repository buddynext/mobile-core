/**
 * serial — run async session transitions strictly one after another.
 *
 * Sign-in, community switch and sign-out each reconfigure the API client and the active
 * session across several awaits. Two overlapping ones can leave the client pointed at one
 * site while the store shows another. Wrap each transition: `signIn: (...) => queue(() => ...)`.
 * A transition that throws does not block the next one. A transition must not call another
 * queued transition (it would wait on itself); call the unqueued inner function instead.
 */
export function createSerialQueue(): <T>(fn: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(fn: () => Promise<T>): Promise<T> => {
    const next = tail.then(fn, fn);
    tail = next.catch(() => undefined);
    return next;
  };
}
