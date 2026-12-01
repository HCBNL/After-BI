/**
 * /api/academy: the GetSchool Academy server, running on Vercel with the site.
 *
 * The browser only signs in (Firebase Auth). Everything else goes through
 * here with the Firebase Admin key, so no Firestore rules or Cloud Functions
 * need deploying:
 *
 *   profile      read (and create on first visit) the learner's profile
 *   certs        the learner's certificates
 *   leaderboard  best scores for a level (public)
 *   cert         one certificate by code (public, for /verify)
 *   farm         the learner's farm (stage, season, wallet, seed, restaurants)
 *   farmStart    start a farm season: checks the stage is open, hands out the seed
 *   farmSubmit   replay a farm season, check it took its real time, score it
 *   farmSync     save the moves of the running season, so it can go on from any device
 *   farmRun      the running season of this player (or null)
 *   purge        nightly: delete game records older than 7 days (Vercel cron)
 *
 * NEEDS, IN VERCEL: FIREBASE_SERVICE_ACCOUNT (same as the old GetSchool),
 * from the same Firebase project as the VITE_FIREBASE_* variables.
 * Optional: CRON_SECRET (Vercel sends it with the nightly purge).
 */
import { cert as credential, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { replaySeason, finalScore as farmScore, nextProfile } from '../src/academy/farm/sim.js';
import { RESCUE_WALLET, DAY_PACE, stageFor, freshFarm, upgradeFarm } from '../src/academy/farm/data.js';

const USERS = 'academy_users';
const SCORES = 'academy_scores';
const CERTS = 'academy_certificates';
const RUNS = 'academy_runs';

class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

let projectId = null;
function admin() {
  if (getApps()[0]) return getApps()[0];
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new ApiError(500, 'setup', 'FIREBASE_SERVICE_ACCOUNT is not set in Vercel.');
  let parsed;
  try {
    const json = raw.trim().startsWith('{') ? raw.trim() : Buffer.from(raw.trim(), 'base64').toString('utf8');
    parsed = JSON.parse(json);
  } catch {
    throw new ApiError(500, 'setup', 'FIREBASE_SERVICE_ACCOUNT in Vercel is not valid JSON.');
  }
  projectId = parsed.project_id;
  return initializeApp({
    credential: credential({
      projectId: parsed.project_id,
      clientEmail: parsed.client_email,
      privateKey: String(parsed.private_key || '').replace(/\\n/g, '\n'),
    }),
  });
}

async function userFrom(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) throw new ApiError(401, 'unauthenticated', 'Sign in first.');
  try {
    return await getAuth(admin()).verifyIdToken(token);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    const m = String(e?.message || '');
    if (m.includes('aud') || m.includes('audience') || m.includes('project')) {
      throw new ApiError(500, 'setup', `The Firebase project in FIREBASE_SERVICE_ACCOUNT (${projectId}) is not the one in VITE_FIREBASE_PROJECT_ID. Both must be the same project.`);
    }
    throw new ApiError(401, 'unauthenticated', 'Your sign in has expired. Sign in again.');
  }
}

const pad = (n) => String(n).padStart(3, '0');
const publicProfile = (uid, d) => ({ uid, name: d.name, email: d.email, premium: !!d.premium, progress: d.progress || {} });

// ---------- actions ----------
async function profile(db, me, body) {
  const ref = db.doc(`${USERS}/${me.uid}`);
  const snap = await ref.get();
  if (snap.exists) {
    const d = snap.data();
    const name = String(body.name || '').trim().slice(0, 80);
    if (name && name !== d.name && !d.nameSet) { await ref.update({ name, nameSet: true }); d.name = name; }
    return publicProfile(me.uid, d);
  }
  const d = {
    name: String(body.name || me.name || (me.email || 'Learner').split('@')[0]).trim().slice(0, 80),
    email: me.email || '', premium: false, progress: {}, nameSet: !!body.name, createdAt: FieldValue.serverTimestamp(),
  };
  await ref.set(d);
  return publicProfile(me.uid, d);
}

async function leaderboard(db, q) {
  const key = String(q.key || '');
  if (!/^farm[1-6]$/.test(key)) throw new ApiError(400, 'invalid', 'Unknown level.');
  // one field holds level and score, so no extra index is needed
  const snap = await db.collection(SCORES)
    .where('rank', '>=', `${key}#`).where('rank', '<=', `${key}#~`)
    .orderBy('rank', 'desc').limit(20).get();
  return snap.docs.map((d) => { const x = d.data(); return { uid: x.uid, name: x.name, score: x.score, profit: x.profit }; });
}

async function certs(db, me) {
  const snap = await db.collection(CERTS).where('uid', '==', me.uid).get();
  return snap.docs.map((d) => d.data()).sort((a, b) => b.issuedAt - a.issuedAt);
}

async function oneCert(db, q) {
  const code = String(q.code || '');
  if (!/^[A-Z0-9-]{6,40}$/.test(code)) return null;
  const snap = await db.doc(`${CERTS}/${code}`).get();
  return snap.exists ? snap.data() : null;
}

// ---------- farmer journey ----------
const FARM_ACTIONS = new Set(['plots', 'auto', 'plant', 'water', 'manure', 'book', 'harvest', 'reserve', 'sellMarket', 'sellRestaurant', 'finish']);

async function farm(db, me) {
  const snap = await db.doc(`${USERS}/${me.uid}`).get();
  return upgradeFarm(snap.exists ? snap.data().farm : null);
}

async function farmStart(db, me, body) {
  const pace = String(body.pace || 'normal');
  if (!DAY_PACE[pace]) throw new ApiError(400, 'invalid', 'Unknown pace.');
  const userRef = db.doc(`${USERS}/${me.uid}`);
  const snap = await userRef.get();
  const u = snap.exists ? snap.data() : await profile(db, me, {});
  let f = upgradeFarm(u.farm);
  if (stageFor(f.stage).premium && !u.premium) throw new ApiError(403, 'premium', 'This needs Premium.');
  if (f.wallet < RESCUE_WALLET) { f = { ...f, wallet: RESCUE_WALLET, rescued: (f.rescued || 0) + 1 }; await userRef.set({ farm: f }, { merge: true }); }
  const seed = Math.floor(Math.random() * 1e9);
  const ref = await db.collection(RUNS).add({ uid: me.uid, kind: 'farm', seed, pace, profile: f, status: 'open', startedMs: Date.now(), log: [], plantedAt: null, createdAt: FieldValue.serverTimestamp() });
  await userRef.set({ openFarmRun: ref.id }, { merge: true });
  return { runId: ref.id, seed, profile: f };
}

function cleanRunId(v) {
  const runId = String(v || '');
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(runId)) throw new ApiError(400, 'invalid', 'Missing game.');
  return runId;
}
function cleanLog(raw) {
  if (!Array.isArray(raw) || raw.length > 3000) throw new ApiError(400, 'invalid', 'Invalid game record.');
  return raw.map((x) => {
    if (!x || !FARM_ACTIONS.has(x.t) || !Array.isArray(x.a) || x.a.length > 4 || !Number.isInteger(x.d) || x.d < 0 || x.d > 400) throw new ApiError(400, 'invalid', 'Invalid game record.');
    x.a.forEach((v) => { if (!(typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)))) throw new ApiError(400, 'invalid', 'Invalid game record.'); });
    return { d: x.d, t: x.t, a: x.a };
  });
}

// the moves so far and the moment of planting: enough to rebuild the season anywhere
async function farmSync(db, me, body) {
  const runId = cleanRunId(body.runId);
  const log = cleanLog(body.log);
  const runRef = db.doc(`${RUNS}/${runId}`);
  const snap = await runRef.get();
  if (!snap.exists) throw new ApiError(404, 'notfound', 'Game not found.');
  const run = snap.data();
  if (run.uid !== me.uid || run.kind !== 'farm') throw new ApiError(403, 'denied', 'Not your game.');
  if (run.status !== 'open') return { ok: false };
  let plantedAt = body.plantedAt == null ? null : Number(body.plantedAt);
  if (plantedAt != null && (!Number.isFinite(plantedAt) || plantedAt < run.startedMs - 60000 || plantedAt > Date.now() + 60000)) plantedAt = run.plantedAt || null;
  await runRef.update({ log, plantedAt, syncedAt: Date.now() });
  return { ok: true };
}

async function farmRun(db, me) {
  const u = (await db.doc(`${USERS}/${me.uid}`).get()).data() || {};
  if (!u.openFarmRun) return null;
  const snap = await db.doc(`${RUNS}/${u.openFarmRun}`).get();
  if (!snap.exists) return null;
  const run = snap.data();
  if (run.uid !== me.uid || run.status !== 'open') return null;
  return { runId: snap.id, seed: run.seed, pace: run.pace, profile: run.profile, log: run.log || [], plantedAt: run.plantedAt || null, startedMs: run.startedMs };
}

async function farmSubmit(db, me, body) {
  const runId = cleanRunId(body.runId);
  const log = cleanLog(body.log);
  const runRef = db.doc(`${RUNS}/${runId}`);
  const userRef = db.doc(`${USERS}/${me.uid}`);
  return db.runTransaction(async (tx) => {
    const runSnap = await tx.get(runRef);
    if (!runSnap.exists) throw new ApiError(404, 'notfound', 'Game not found.');
    const run = runSnap.data();
    if (run.uid !== me.uid || run.kind !== 'farm') throw new ApiError(403, 'denied', 'Not your game.');
    if (run.status !== 'open') throw new ApiError(409, 'already', 'This season was already scored.');
    const s = replaySeason(run.profile, run.seed, log);
    if (s.status !== 'done') throw new ApiError(400, 'unfinished', 'The season is not finished.');
    // farm days run on real time: a season cannot end sooner than its days allow
    const lastDay = s.harvestDay || s.day;
    const needMs = lastDay * DAY_PACE[run.pace] * 0.9 - 120000;
    if (Date.now() - run.startedMs < needMs) throw new ApiError(400, 'tooFast', 'Played faster than real time.');

    const score = farmScore(s);
    const userSnap = await tx.get(userRef);
    const u = userSnap.data() || {};
    const key = 'farm' + s.stage;
    const scoreRef = db.doc(`${SCORES}/${me.uid}_${key}`);
    const scoreSnap = await tx.get(scoreRef);
    const prev = (u.progress || {})[key] || {};
    const entry = {
      best: Math.max(prev.best || 0, score.total), stars: Math.max(prev.stars || 0, score.stars),
      passed: !!(prev.passed || score.passed), plays: (prev.plays || 0) + 1, last: score.total,
    };
    const history = [{ seasonNo: s.seasonNo, stage: s.stage, season: s.season, total: score.total, profit: score.profit, passed: score.passed }, ...((run.profile.history) || [])].slice(0, 12);
    const next = { v: freshFarm().v, ...nextProfile(s, score), history, rescued: run.profile.rescued || 0 };

    let code = null;
    if (score.passed && !prev.passed) {
      const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      code = 'GS-FRM-' + s.stage + '-' + Array.from({ length: 6 }, () => abc[Math.floor(Math.random() * abc.length)]).join('');
      tx.set(db.doc(`${CERTS}/${code}`), { code, uid: me.uid, name: u.name || 'Learner', journey: 'farmer', level: s.stage, score: score.total, stars: score.stars, parts: score.parts, issuedAt: Date.now() });
    }
    tx.set(userRef, { farm: next, progress: { [key]: entry }, openFarmRun: FieldValue.delete() }, { merge: true });
    if (!scoreSnap.exists || scoreSnap.data().score < score.total) {
      tx.set(scoreRef, { uid: me.uid, name: u.name || 'Learner', key, score: score.total, profit: score.profit, rank: `${key}#${pad(score.total)}`, at: Date.now() });
    }
    tx.update(runRef, { status: 'closed', score: score.total, closedAt: FieldValue.serverTimestamp() });
    return { score, profile: next, progress: { ...(u.progress || {}), [key]: entry }, certCode: code };
  });
}

async function purge(db, req) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) throw new ApiError(401, 'denied', 'Not allowed.');
  const cutoff = Timestamp.fromMillis(Date.now() - 7 * 24 * 3600 * 1000);
  let removed = 0;
  for (let i = 0; i < 25; i++) {
    const snap = await db.collection(RUNS).where('createdAt', '<', cutoff).limit(400).get();
    if (snap.empty) break;
    const batch = db.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    removed += snap.size;
  }
  return { removed };
}

// ---------- handler ----------
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    let body = req.body || {};
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
    const q = req.query || {};
    const action = String(body.action || q.action || '');
    const db = getFirestore(admin());

    let out;
    if (action === 'leaderboard') out = await leaderboard(db, q.key ? q : body);
    else if (action === 'cert') out = await oneCert(db, q.code ? q : body);
    else if (action === 'purge') out = await purge(db, req);
    else {
      if (req.method !== 'POST') throw new ApiError(405, 'method', 'Use POST.');
      const me = await userFrom(req);
      if (action === 'profile') out = await profile(db, me, body);
      else if (action === 'certs') out = await certs(db, me);
      else if (action === 'farm') out = await farm(db, me);
      else if (action === 'farmStart') out = await farmStart(db, me, body);
      else if (action === 'farmSubmit') out = await farmSubmit(db, me, body);
      else if (action === 'farmSync') out = await farmSync(db, me, body);
      else if (action === 'farmRun') out = await farmRun(db, me);
      else throw new ApiError(400, 'invalid', 'Unknown action.');
    }
    res.status(200).json({ ok: true, data: out });
  } catch (e) {
    const status = e instanceof ApiError ? e.status : 500;
    const code = e instanceof ApiError ? e.code : 'server';
    if (!(e instanceof ApiError)) console.error(e);
    const message = e instanceof ApiError ? e.message : `Server error: ${String(e?.message || e).slice(0, 200)}`;
    res.status(status).json({ ok: false, code, message });
  }
}
