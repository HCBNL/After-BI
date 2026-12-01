/**
 * The two platform operations that a browser cannot do on its own.
 *
 * Everything else the owner does — create a school, change a fee, move
 * credits — is an ordinary Firestore write authorised by `firestore.rules`.
 * Removing a school is not, and the reasons are set out at the top of
 * `api/school-delete.ts`. This file is the thin half: it asks, it waits, and
 * it reports.
 */

import { requireAuth } from './firebase';

async function bearer(): Promise<string> {
  const user = requireAuth().currentUser;
  if (!user) throw new Error('You are signed out. Sign in again and retry.');
  return `Bearer ${await user.getIdToken()}`;
}

interface SweepAnswer {
  done?: boolean;
  deleted?: number;
  people?: number;
  error?: string;
}

export interface DeleteProgress {
  /** Documents removed so far, across every pass. */
  deleted: number;
  /** Sign-in accounts removed so far. */
  people: number;
  /** Which pass this is. Shown so a long delete does not look like a hang. */
  pass: number;
}

/**
 * Remove a school and everybody in it. Irreversible, and it means it.
 *
 * The server works to a time budget and answers `done: false` when it runs out,
 * so this keeps asking until it says otherwise. `onProgress` fires after every
 * pass, which is the only honest way to show a school with fifty thousand
 * documents that anything is happening.
 *
 * `passes` is a stop, not a timeout: twenty passes is roughly fourteen minutes
 * of server work, and a delete still unfinished after that is a bug worth
 * seeing rather than a loop worth continuing.
 */
export async function deleteSchool(
  schoolId: string,
  confirm: string,
  onProgress?: (progress: DeleteProgress) => void,
  passes = 20,
): Promise<DeleteProgress> {
  const id = schoolId.trim();
  const total: DeleteProgress = { deleted: 0, people: 0, pass: 0 };

  for (let pass = 1; pass <= passes; pass += 1) {
    let response: Response;
    try {
      response = await fetch('/api/school-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: await bearer() },
        body: JSON.stringify({ schoolId: id, confirm: confirm.trim() }),
      });
    } catch {
      throw new Error('Could not reach the server. Check the connection; nothing was left half-done.');
    }

    const answer = (await response.json().catch(() => ({}))) as SweepAnswer;

    if (!response.ok) {
      throw new Error(
        answer.error ??
          (response.status === 404
            ? 'The delete endpoint is not on this deployment yet. Redeploy and try again.'
            : `The server refused that (${response.status}).`),
      );
    }

    total.deleted += answer.deleted ?? 0;
    total.people += answer.people ?? 0;
    total.pass = pass;
    onProgress?.({ ...total });

    if (answer.done) return total;
  }

  throw new Error(
    `Still going after ${passes} passes and ${total.deleted} documents. The school is partly removed; run it again to finish.`,
  );
}
