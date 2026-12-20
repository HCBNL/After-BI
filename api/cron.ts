/**
 * GET /api/cron: the daily check, run by Vercel at 06:00 UTC.
 *
 * Keeps every profile findable in the directory (name keys), and escalates overdue tasks: on the first day overdue the task is flagged to
 * its owner; three days overdue it is also sent up to the owner's manager.
 * Vercel signs the call with CRON_SECRET; anyone else is refused.
 */
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminDb } from './_lib/admin.js';
import { endpoint, Problem } from './_lib/http.js';
import { auditNow, reindexPeople } from './_lib/records.js';

export const config = { maxDuration: 60 };

const OPEN = ['open', 'in_progress', 'returned'];
const SECOND_LEVEL_DAYS = 3;

export default endpoint(['GET'], async (req) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) throw new Problem(401, 'Not allowed.');

  const db = adminDb();
  const now = Date.now();
  const started = now;
  let first = 0;
  let second = 0;
  const managers = new Map<string, string | null>();

  for (const status of OPEN) {
    let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
    for (;;) {
      if (Date.now() - started > 50_000) break;
      let q = db.collection('tasks').where('status', '==', status).where('dueAt', '<', Timestamp.fromMillis(now)).orderBy('dueAt').limit(300);
      if (cursor) q = q.startAfter(cursor);
      const page = await q.get();
      if (page.empty) break;
      const batch = db.batch();
      for (const doc of page.docs) {
        const t = doc.data();
        const daysOver = (now - (t.dueAt as Timestamp).toMillis()) / 86_400_000;
        const level = daysOver >= SECOND_LEVEL_DAYS ? 2 : 1;
        if ((t.escalation ?? 0) >= level) continue;
        const patch: Record<string, unknown> = { escalation: level, escalatedAt: FieldValue.serverTimestamp() };
        if (level === 2) {
          if (!managers.has(t.ownerId)) {
            const owner = await db.collection('users').doc(t.ownerId).get();
            managers.set(t.ownerId, (owner.data()?.managerId as string | undefined) ?? null);
          }
          const manager = managers.get(t.ownerId);
          if (manager) patch.escalatedTo = manager;
          second++;
        } else first++;
        batch.update(doc.ref, patch);
      }
      await batch.commit();
      cursor = page.docs[page.docs.length - 1];
      if (page.size < 300) break;
    }
  }

  if (first || second) {
    await auditNow({ actorId: 'system', actorName: 'FounderBell', action: 'tasks_escalated', target: 'tasks', detail: `${first} flagged to owners, ${second} sent to managers` });
  }
  /* Keep everyone findable in the directory by any name, email or staff number. */
  const people = await reindexPeople().catch(() => 0);
  return { first, second, people };
});
