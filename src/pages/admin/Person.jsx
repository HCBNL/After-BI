import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { collection, doc, getDocs, limit, onSnapshot, query, where } from 'firebase/firestore';
import { call, db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { countryName } from '../../data/countries';
import { subjectById } from '../../data/catalog';
import { PERMS, permsOf } from '../../lib/roles';
import { topicLabel, when } from '../../components/Support';
import Icon from '../../components/Icons';
import { Sk } from '../../components/Skeleton';
import { Info, Modal, useToast } from '../../components/ui';
import { day, isPremium, roleOf, toDate } from './People';

const byNewest = (field) => (a, b) => (toDate(b[field])?.getTime() || 0) - (toDate(a[field])?.getTime() || 0);

/** One person: who they are, how they are doing, and (owner only) their plan. */
export default function Person() {
  const { uid } = useParams();
  const { isOwner, can } = useAuth();
  const [u, setU] = useState(undefined);
  const [prog, setProg] = useState(null);
  const [tests, setTests] = useState(null);
  const [msgs, setMsgs] = useState(null);
  const [pays, setPays] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(null); // 'give' | 'remove' while the premium dialog is open
  const [toast, setToast] = useToast();

  useEffect(() => onSnapshot(doc(db, 'users', uid), (s) => setU(s.exists() ? { id: s.id, ...s.data() } : null), () => setU(null)), [uid]);
  useEffect(() => {
    const mine = (c, n) => getDocs(query(collection(db, c), where('uid', '==', uid), limit(n))).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() }))).catch(() => []);
    mine('progress', 500).then((r) => setProg(r.sort(byNewest('updatedAt'))));
    mine('attempts', 60).then((r) => setTests(r.filter((a) => a.status === 'done').sort(byNewest('submittedAt')).slice(0, 12)));
    if (can('support')) mine('support', 20).then((r) => setMsgs(r.sort(byNewest('createdAt'))));
    if (isOwner) mine('payments', 50).then((r) => setPays(r.sort(byNewest('createdAt'))));
  }, [uid, isOwner]); // eslint-disable-line react-hooks/exhaustive-deps

  if (u === undefined) return <div className="cx-stack"><Sk h={150} r={16} /><Sk h={300} r={16} /></div>;
  if (u === null) return <section className="cx-card"><p className="cx-empty">This account was not found. It may have been deleted.</p><Link to="/admin/people" className="cx-more">Back to People</Link></section>;

  const acc = u.questionsAnswered ? Math.round(((u.correctAnswers || 0) / u.questionsAnswered) * 100) : null;
  const passed = prog ? prog.filter((p) => p.passed).length : null;
  const studied = prog ? prog.filter((p) => p.studied).length : null;
  const until = toDate(u.planExpiresAt);
  const staff = u.isAdmin === true;

  const flip = async (on) => {
    setBusy(true);
    try {
      await call('setAccess', { uid: u.id, on, note });
      setToast(on ? `Premium is on for ${u.name}.` : `Premium you gave ${u.name} is off.`);
      setNote('');
      setAsk(null);
    } catch (e) {
      setToast(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cx-stack">
      <Link to="/admin/people" className="cx-crumb"><Icon name="back" size={16} />People</Link>

      <section className="cx-card cx-profile">
        <span className="cx-ava big">{(u.name || '?').trim()[0]?.toUpperCase()}</span>
        <div className="cx-profile-main">
          <div className="cx-profile-head">
            <h2>{u.name}</h2>
            {!staff && isOwner && (
              u.manualAccess
                ? <button type="button" className="btn btn-ghost cx-prem off" disabled={busy} onClick={() => setAsk('remove')}><Icon name="x" size={16} />Remove premium</button>
                : <button type="button" className="btn btn-accent cx-prem" disabled={busy} onClick={() => setAsk('give')}><Icon name="crown" size={16} />Give premium</button>
            )}
            {!staff && !isOwner && (
              <span className="cx-chip cx-prem-lock"><Icon name="lock" size={14} />Premium: owner only<Info title="Premium access" icon="crown">Only the owner can change premium. If that is you, set OWNER_EMAIL in the Cloudflare worker to your login email and reload.</Info></span>
            )}
          </div>
          <div className="cx-tags">
            <span className={`cx-chip ${staff ? 'on' : ''}`}>{roleOf(u)}</span>
            {!staff && u.role !== 'teacher' && <span className="cx-chip">{u.classId}</span>}
            <span className="cx-chip">{countryName(u.country || 'NG')}</span>
            {isOwner && !staff && <span className={`cx-chip ${isPremium(u) ? 'on' : ''}`}>{u.manualAccess ? 'Given access' : isPremium(u) ? 'Premium' : 'Free plan'}</span>}
          </div>
          <dl className="cx-facts">
            <div><dt>Email</dt><dd><a href={`mailto:${u.email}`}>{u.email}</a></dd></div>
            <div><dt>Phone</dt><dd>{u.phone ? <a href={`tel:${u.phone}`}>{u.phone}</a> : '–'}</dd></div>
            <div><dt>School</dt><dd>{u.school || '–'}</dd></div>
            <div><dt>Joined</dt><dd>{day(u.createdAt)}</dd></div>
            <div><dt>Last active</dt><dd>{u.lastActiveDay || '–'}</dd></div>
            <div><dt>Ranking</dt><dd>{u.hideRank ? 'Hidden by them' : 'Shown'}</dd></div>
          </dl>
        </div>
      </section>

      {!staff && (
        <div className="cx-kpis four">
          <div className="cx-card cx-kpi"><span className="cx-kpi-l">Level</span><b className="cx-kpi-v">{u.level || 1}</b><span className="cx-kpi-s">{(u.xp || 0).toLocaleString('en-NG')} XP</span></div>
          <div className="cx-card cx-kpi"><span className="cx-kpi-l">Streak</span><b className="cx-kpi-v">{u.streak || 0}</b><span className="cx-kpi-s">days in a row</span></div>
          <div className="cx-card cx-kpi"><span className="cx-kpi-l">Tests</span><b className="cx-kpi-v">{u.testsTaken || 0}</b><span className="cx-kpi-s">{(u.questionsAnswered || 0).toLocaleString('en-NG')} questions</span></div>
          <div className="cx-card cx-kpi"><span className="cx-kpi-l">Accuracy</span><b className="cx-kpi-v">{acc == null ? '–' : `${acc}%`}</b><span className="cx-kpi-s">{studied == null ? '' : `${studied} topics studied · ${passed} passed`}</span></div>
        </div>
      )}

      {staff && (
        <section className="cx-card">
          <h2 className="cx-h">Staff powers{isOwner && !u.isSuperAdmin && <Info title="Staff powers" icon="sliders">Change powers in People, under Staff team.</Info>}</h2>
          {u.isSuperAdmin ? <p className="cx-muted">The owner has every power.</p> : (
            <div className="cx-tags">{PERMS.filter(([k]) => permsOf(u).includes(k)).map(([k, l]) => <span key={k} className="cx-chip on">{l}</span>)}</div>
          )}
        </section>
      )}

      {isOwner && !staff && (
        <section className="cx-card">
          <h2 className="cx-h">Plan and access<Info title="Giving premium" icon="crown">Premium you give has no end date. It stays on until you remove it and never touches what they paid for.</Info></h2>
          <div className="cx-row" style={{ borderTop: 0, paddingTop: 0 }}>
            <div>
              <b>{u.manualAccess ? 'Full access given by you' : until && until.getTime() > Date.now() ? `Paid until ${day(until)}` : 'Free plan'}</b>
              {u.manualAccess && u.manualAccessNote && <p>Note: {u.manualAccessNote}</p>}
            </div>
            <button type="button" role="switch" aria-checked={!!u.manualAccess} aria-label="Premium given by you" disabled={busy} className={`cx-switch ${u.manualAccess ? 'on' : ''}`} onClick={() => setAsk(u.manualAccess ? 'remove' : 'give')}><i /></button>
          </div>
          {pays && pays.length > 0 && (
            <table className="cx-table" style={{ marginTop: 12 }}>
              <tbody>
                {pays.map((p) => (
                  <tr key={p.id}><td><b>{p.plan === 'yearly' ? 'Yearly' : 'Monthly'}</b><span>{p.id}</span></td>
                    <td className="r"><b>{(p.currency || 'NGN') === 'USD' ? `$${(p.amountKobo / 100).toFixed(2)}` : `₦${(p.amountKobo / 100).toLocaleString('en-NG')}`}</b><span>{day(p.createdAt)}</span></td></tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {!staff && (
        <div className="cx-grid2">
          <section className="cx-card">
            <h2 className="cx-h">Latest tests</h2>
            {tests === null ? <Sk h={160} r={12} /> : tests.length === 0 ? <p className="cx-muted">No tests yet.</p> : (
              <table className="cx-table"><tbody>
                {tests.map((t) => (
                  <tr key={t.id}>
                    <td><b>{t.topicTitle}</b><span>{subjectById(t.subjectId)?.name} · {t.classId}</span></td>
                    <td className="r"><b className={t.pct >= 70 ? 'cx-good' : ''}>{t.pct}%</b><span>{day(t.submittedAt)}</span></td>
                  </tr>
                ))}
              </tbody></table>
            )}
          </section>
          <section className="cx-card">
            <h2 className="cx-h">Topics</h2>
            {prog === null ? <Sk h={160} r={12} /> : prog.length === 0 ? <p className="cx-muted">No topics opened yet.</p> : (
              <table className="cx-table"><tbody>
                {prog.slice(0, 12).map((p) => (
                  <tr key={p.id}>
                    <td><b>{p.topicTitle}</b><span>{subjectById(p.subjectId)?.name} · {p.classId}</span></td>
                    <td className="r"><b className={p.passed ? 'cx-good' : ''}>{p.best != null ? `${p.best}%` : 'Studied'}</b><span>{p.attempts ? `${p.attempts} test${p.attempts === 1 ? '' : 's'}` : ''}</span></td>
                  </tr>
                ))}
              </tbody></table>
            )}
          </section>
        </div>
      )}

      {msgs && msgs.length > 0 && (
        <section className="cx-card">
          <div className="cx-h-row"><h2 className="cx-h">Support messages</h2><Link to="/admin/support" className="cx-more">Inbox</Link></div>
          {msgs.map((m) => (
            <div key={m.id} className="cx-quote" style={{ marginBottom: 10 }}>
              <div className="cx-muted" style={{ marginBottom: 6 }}>{topicLabel(m.topic)} · {when(m.createdAt)} · {m.status === 'open' ? 'Waiting' : m.status === 'answered' ? 'Answered' : 'Closed'}</div>
              {m.message}
            </div>
          ))}
        </section>
      )}
      {ask && (
        <Modal
          title={ask === 'give' ? `Give ${u.name} premium?` : `Remove premium from ${u.name}?`}
          onClose={() => !busy && setAsk(null)}
          actions={<>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setAsk(null)}>Cancel</button>
            <button type="button" className={`btn ${ask === 'give' ? 'btn-accent' : 'btn-danger'}`} disabled={busy} onClick={() => flip(ask === 'give')}>{busy ? 'Saving' : ask === 'give' ? 'Give premium' : 'Remove premium'}</button>
          </>}
        >
          {ask === 'give' ? (
            <>
              <p style={{ margin: '0 0 14px' }}>Every question, report card and certificate opens for them right away, with no end date.</p>
              <input className="input" autoFocus maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional), e.g. Ambassador, Lagos" />
            </>
          ) : (
            <p style={{ margin: 0 }}>{until && until.getTime() > Date.now() ? `They keep the time they paid for, until ${day(until)}.` : 'They go back to the free plan.'}</p>
          )}
        </Modal>
      )}
      {toast}
    </div>
  );
}
