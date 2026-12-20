/**
 * POST /api/oa: every change to an office record.
 *
 * The body names an action (saveExpense, decideExpense, payExpense,
 * importSales...) and its fields. The shared engine (src/shared/oa) checks
 * the caller's role and the input, then writes everything inside one
 * Firestore transaction: the record, the month's totals, notifications and
 * the audit log land together or not at all.
 */
import { FieldValue, type DocumentReference, type Transaction } from 'firebase-admin/firestore';
import { OaError, isInc, NOW, runOa, type OaTx } from '../src/shared/oa/engine.js';
import { counterId, formatRef, type RefKind } from '../src/shared/refs.js';
import { LEGACY_ROLE, roleOf, type Role } from '../src/types/index.js';
import { adminDb } from './_lib/admin.js';
import { endpoint, Problem, readBody, worker } from './_lib/http.js';
import { nameOf } from './_lib/records.js';

export const config = { maxDuration: 30 };

/**
 * The engine's sentinels as Firestore's, at any depth: a stock document keeps
 * one map entry per SKU, and an increment inside it must reach Firestore as an
 * increment. set(..., { merge: true }) merges maps field by field, so the rest
 * of the map is left alone.
 */
const plain = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v) && !isInc(v) && v !== NOW;

/** Two writes into one, the way a merge would land: maps merge field by field, increments add up, anything else the later wins. */
function deepMerge(a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const was = out[k];
    if (plain(was) && plain(v)) out[k] = deepMerge(was, v);
    else if (isInc(was) && isInc(v)) out[k] = { __inc: was.__inc + v.__inc };
    else out[k] = v;
  }
  return out;
}

/**
 * One write per document. An action may touch a document twice (a request
 * merged, then merged again); the commit sends each document once, so the
 * transaction never writes the same document twice.
 */
function coalesce<T extends { ref: { path: string }; kind: 'create' | 'merge'; data: Record<string, unknown> }>(writes: T[]): T[] {
  const byPath = new Map<string, T>();
  for (const w of writes) {
    const was = byPath.get(w.ref.path);
    if (!was) byPath.set(w.ref.path, { ...w });
    else if (w.kind === 'create') throw new OaError(409, 'This record was written twice. Try again.');
    else was.data = deepMerge(was.data, w.data);
  }
  return [...byPath.values()];
}

function encode(value: unknown): unknown {
  if (isInc(value)) return FieldValue.increment(value.__inc);
  if (value === NOW) return FieldValue.serverTimestamp();
  if (value === null) return FieldValue.delete();
  if (value && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = encode(v);
    return out;
  }
  return value;
}

function adapter(tx: Transaction): { tx: OaTx; commit: () => void } {
  const db = adminDb();
  const writes: { ref: DocumentReference; kind: 'create' | 'merge'; data: Record<string, unknown> }[] = [];
  const counters = new Map<string, number>();

  const oaTx: OaTx = {
    async get<T>(col: string, id: string) {
      const snap = await tx.get(db.collection(col).doc(id));
      return snap.exists ? ({ id: snap.id, ...snap.data() } as T) : null;
    },
    async getMany<T>(col: string, ids: string[]) {
      const out: (T | null)[] = [];
      for (let i = 0; i < ids.length; i += 500) {
        const refs = ids.slice(i, i + 500).map((id) => db.collection(col).doc(id));
        if (!refs.length) continue;
        const snaps = await tx.getAll(...refs);
        for (const snap of snaps) out.push(snap.exists ? ({ id: snap.id, ...snap.data() } as T) : null);
      }
      return out;
    },
    async find<T>(col: string, where: [string, unknown][], limit: number, opts?: { loose?: boolean }) {
      let q: FirebaseFirestore.Query = db.collection(col);
      for (const [field, value] of where) q = q.where(field, '==', value);
      const snap = opts?.loose ? await q.limit(limit).get() : await tx.get(q.limit(limit));
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
    },
    async people(roles: Role[]) {
      /* Profiles not yet moved off a first-build role name are found under the old name too. */
      const old = Object.entries(LEGACY_ROLE);
      const names = [...new Set(roles.flatMap((r) => [r, ...old.filter(([, now]) => now === r).map(([was]) => was)]))].slice(0, 30);
      /* Read outside the locks: people's profiles change all day (last seen), and who may approve needs no lock. */
      const snap = await db.collection('users').where('role', 'in', names).limit(300).get();
      return snap.docs
        .filter((d) => d.data().active !== false)
        .map((d) => ({
          id: d.id,
          name: [d.data().firstName, d.data().lastName].filter(Boolean).join(' ') || 'Unknown',
          role: (roleOf(d.data().role) ?? 'staff') as Role,
        }));
    },
    newId(col: string) {
      return db.collection(col).doc().id;
    },
    async nextRef(kind: RefKind, at: Date) {
      const id = counterId(kind, at);
      if (!counters.has(id)) {
        const snap = await tx.get(db.collection('counters').doc(id));
        counters.set(id, snap.exists ? Number(snap.data()?.n ?? 0) : 0);
      }
      const n = counters.get(id)! + 1;
      counters.set(id, n);
      return formatRef(id, n);
    },
    create(col, id, data) {
      writes.push({ ref: db.collection(col).doc(id), kind: 'create', data });
    },
    merge(col, id, data) {
      writes.push({ ref: db.collection(col).doc(id), kind: 'merge', data });
    },
  };

  const commit = () => {
    for (const [id, n] of counters) tx.set(db.collection('counters').doc(id), { n });
    for (const w of coalesce(writes)) {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(w.data)) {
        if (w.kind === 'create' && v === null) continue;
        out[k] = encode(v);
      }
      if (w.kind === 'create') tx.create(w.ref, out);
      else tx.set(w.ref, out, { merge: true });
    }
  };
  return { tx: oaTx, commit };
}

export default endpoint(['POST'], async (req) => {
  const who = await worker(req);
  const body = await readBody(req);
  const name = await nameOf(who.uid);
  try {
    return await adminDb().runTransaction(async (t) => {
      const { tx, commit } = adapter(t);
      const result = await runOa(tx, { uid: who.uid, name, role: who.claims.r }, body);
      commit();
      return result;
    });
  } catch (e) {
    if (e instanceof OaError) throw new Problem(e.status, e.message);
    /* Firestore keeps one record under 1 MB. Say so plainly rather than failing with its own words. */
    if (e instanceof Error && /maximum allowed size|exceeds the maximum/i.test(e.message)) {
      throw new Problem(413, 'This is too big to keep as one record. Split it into smaller parts, for example by shelf or area, and send each part.');
    }
    throw e;
  }
});
