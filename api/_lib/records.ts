/**
 * Server-side record keeping shared by the functions: the audit log,
 * reference numbers, claims, and turning Firestore timestamps into the ISO
 * strings the app uses.
 */
import { FieldValue, Timestamp, type DocumentData, type Transaction } from 'firebase-admin/firestore';
import { buildClaims } from '../../src/shared/claims.js';
import { counterId, formatRef, type RefKind } from '../../src/shared/refs.js';
import { nameKeys, personName } from '../../src/shared/text.js';
import { roleOf, type UserProfile } from '../../src/types/index.js';
import { adminAuth, adminDb } from './admin.js';

/** Every timestamp in a document, as an ISO string. */
export function plain<T>(data: DocumentData | undefined, id: string): T {
  const out: Record<string, unknown> = { id };
  for (const [key, value] of Object.entries(data ?? {})) out[key] = convert(value);
  return out as T;
}

function convert(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(convert);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = convert(v);
    return out;
  }
  return value;
}

/** ISO string in, Firestore timestamp out. */
export function ts(iso: string): Timestamp {
  return Timestamp.fromDate(new Date(iso));
}

export interface AuditInput {
  actorId: string;
  actorName: string;
  action: string;
  target: string;
  ref?: string;
  branchId?: string;
  detail?: string;
}

/** Append to the audit log, in a transaction when one is open. */
export function audit(entry: AuditInput, tx?: Transaction): void {
  const ref = adminDb().collection('auditLog').doc();
  const row = { ...entry, at: FieldValue.serverTimestamp() };
  if (tx) tx.create(ref, row);
  else void ref.create(row);
}

export async function auditNow(entry: AuditInput): Promise<void> {
  await adminDb().collection('auditLog').add({ ...entry, at: FieldValue.serverTimestamp() });
}

/** The next reference number, taken inside the caller's transaction. */
export async function nextRef(tx: Transaction, kind: RefKind, at = new Date()): Promise<string> {
  const id = counterId(kind, at);
  const ref = adminDb().collection('counters').doc(id);
  const snap = await tx.get(ref);
  const n = (snap.exists ? Number(snap.data()?.n ?? 0) : 0) + 1;
  tx.set(ref, { n });
  return formatRef(id, n);
}

/** Give a person the next staff number (CT0001...) unless they have one. */
export async function assignEmployeeCode(uid: string): Promise<string | undefined> {
  const db = adminDb();
  return db.runTransaction(async (tx) => {
    const user = db.collection('users').doc(uid);
    const counter = db.collection('counters').doc('EMPLOYEE');
    const [u, c] = await Promise.all([tx.get(user), tx.get(counter)]);
    if (!u.exists) return undefined;
    const have = u.data()?.employeeCode;
    if (typeof have === 'string' && have) return have;
    const n = (c.exists ? Number(c.data()?.n ?? 0) : 0) + 1;
    const code = `CT${String(n).padStart(4, '0')}`;
    tx.set(counter, { n });
    tx.set(user, { employeeCode: code }, { merge: true });
    return code;
  });
}

/**
 * A profile typed by hand in the Firebase console may have no active flag or
 * no branch list. Every check reads it the same way: only an explicit
 * active: false is a suspended account, and a missing list is no branches.
 */
export async function profile(uid: string): Promise<UserProfile | null> {
  const snap = await adminDb().collection('users').doc(uid).get();
  if (!snap.exists) return null;
  const p = plain<UserProfile>(snap.data(), uid);
  /* A role from the first build (executive, supervisor...) is read as the role it became. */
  const role = roleOf(p.role) ?? p.role;
  return { ...p, role, active: p.active !== false, branchIds: Array.isArray(p.branchIds) ? p.branchIds : [] };
}

export async function nameOf(uid: string): Promise<string> {
  const p = await profile(uid);
  return p ? personName(p) : 'Unknown';
}

/** Server bookkeeping per person: password time, history and the last revoke we made. */
export interface Secret {
  /** Seconds. 0 means the owner has not yet chosen their own password. */
  pwAt: number;
  history: string[];
  /** Milliseconds: when the server last revoked this person's sessions on purpose. */
  serverRevokeAt: number;
}

export async function secret(uid: string): Promise<Secret> {
  const snap = await adminDb().collection('secrets').doc(uid).get();
  const d = snap.data() ?? {};
  return {
    pwAt: Number(d.pwAt ?? 0),
    history: Array.isArray(d.history) ? d.history : [],
    serverRevokeAt: Number(d.serverRevokeAt ?? 0),
  };
}

/** Write this person's claims from their profile and password time. */
export async function syncClaims(p: UserProfile, pwAt: number): Promise<void> {
  const claims = buildClaims({
    role: p.role,
    branchIds: p.branchIds,
    companyId: p.companyId,
    departmentId: p.departmentId,
    passwordChangedAtSeconds: p.active ? pwAt : 0,
    version: p.claimsVersion ?? 0,
  });
  await adminAuth().setCustomUserClaims(p.id, p.active ? { ...claims } : null);
}

/** End every session this person has, and remember that we did it. */
export async function revokeSessions(uid: string): Promise<void> {
  await adminAuth().revokeRefreshTokens(uid);
  /* Firebase stores the revoke time to the second; round up so ours is never earlier. */
  await adminDb().collection('secrets').doc(uid).set({ serverRevokeAt: Date.now() + 1000 }, { merge: true });
}

/**
 * Give every profile the keys that let colleagues find it by any name, email
 * or staff number (see nameKeys). Runs for profiles made before the keys
 * existed and after any change of name; only rewrites what is out of date.
 */
export async function reindexPeople(): Promise<number> {
  const db = adminDb();
  let changed = 0;
  let after: FirebaseFirestore.QueryDocumentSnapshot | undefined;
  for (;;) {
    let q = db.collection('users').orderBy('__name__').limit(300);
    if (after) q = q.startAfter(after);
    const page = await q.get();
    if (page.empty) break;
    const batch = db.batch();
    let n = 0;
    for (const d of page.docs) {
      const p = d.data();
      const keys = nameKeys({ firstName: p.firstName, lastName: p.lastName, email: p.email, employeeCode: p.employeeCode });
      const had = Array.isArray(p.nameKeys) ? (p.nameKeys as string[]) : [];
      if (had.length === keys.length && had.every((k, i) => k === keys[i])) continue;
      batch.update(d.ref, { nameKeys: keys });
      n++;
    }
    if (n) await batch.commit();
    changed += n;
    after = page.docs[page.docs.length - 1];
    if (page.size < 300) break;
  }
  return changed;
}
