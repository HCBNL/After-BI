/**
 * A wall clock for promises that may never settle.
 *
 * WHY THIS IS ITS OWN FILE NOW
 *
 * It lived in `db.ts`, which means anything that wanted it had to import the
 * whole data layer — and the two places that needed it most, `AuthContext` and
 * `useAsync`, sit *above* the data layer. So the app's two widest loading gates
 * were the only two without a clock on them, and that is precisely where "it
 * just keeps loading" comes from.
 *
 * THE FAILURE IT CATCHES
 *
 * Firestore's server reads and every write return a promise that does not
 * settle on a stalled connection. Not slowly — never. No error, no rejection,
 * nothing to `catch`, so a `finally` that flips `loading` to false never runs
 * and the skeleton stays up for as long as somebody is willing to look at it.
 * With `persistentLocalCache` switched on this gets *more* likely, not less:
 * the SDK is content to sit on a half-open stream behind a transparent proxy,
 * which is a description of most Nigerian mobile data.
 *
 * A read that has not answered inside its budget is therefore treated as a
 * failure. That is a worse answer than the data and a far better one than a
 * spinner with no end, because every screen already knows how to draw a
 * failure and none of them knows how to draw "forever".
 */

export class Timeout extends Error {
  constructor(what: string, ms: number) {
    super(`${what} did not answer within ${Math.round(ms / 1000)} seconds. Check the connection.`);
    this.name = 'Timeout';
  }
}

export function isTimeout(error: unknown): boolean {
  return error instanceof Timeout || (error as { name?: string })?.name === 'Timeout';
}

export function deadline<T>(work: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Timeout(what, ms)), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

/**
 * Try, then try again, with a pause between.
 *
 * For the reads a screen cannot do without — the signed-in profile, the term
 * and class list. A first attempt that times out on a handover between masts
 * is not a broken app, it is a second attempt, and asking a head teacher to
 * find the Try again button for something the device could have retried itself
 * is how software earns its reputation.
 *
 * Deliberately not used for writes. Retrying a read is free; retrying a write
 * is how a child gets admitted twice.
 */
export async function retry<T>(
  work: () => Promise<T>,
  options: { attempts?: number; ms: number; what: string; gapMs?: number },
): Promise<T> {
  const attempts = options.attempts ?? 2;
  let last: unknown;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await deadline(work(), options.ms, options.what);
    } catch (error) {
      last = error;
      /* A refusal is not going to become an approval on the second ask. Only
         a timeout or a transport failure is worth repeating. */
      const code = (error as { code?: string })?.code ?? '';
      if (code === 'permission-denied' || code === 'not-found') break;
      if (attempt < attempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, options.gapMs ?? 600));
      }
    }
  }

  throw last instanceof Error ? last : new Error(String(last));
}
