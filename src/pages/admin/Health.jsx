import { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { API_URL } from '../../lib/apiUrl';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../lib/hooks';
import Icon from '../../components/Icons';
import { Sk } from '../../components/Skeleton';
import { Info, useConfirm, useToast } from '../../components/ui';
import { toDate } from './People';

/*
 * Health: is everything running, and what is going wrong for people.
 * Errors come from students' devices (pages that failed) and from the Preplon API (requests that failed).
 * The same problem is grouped, so a rising count warns about a problem before it reaches many people.
 */
const DAY = 86400000;
const ago = (d) => {
  const m = Math.round((Date.now() - (d?.getTime() || 0)) / 60000);
  return m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

export function useApiStatus() {
  const [api, setApi] = useState({ state: 'checking' });
  useEffect(() => {
    if (!API_URL) { setApi({ state: 'unset' }); return; }
    const t0 = performance.now();
    fetch(`${API_URL}/`, { cache: 'no-store' }).then((r) => r.json()).then((j) => setApi({ state: j?.ok ? 'up' : 'down', ms: Math.round(performance.now() - t0) }))
      .catch(() => setApi({ state: 'down' }));
  }, []);
  return api;
}

export default function Health() {
  const { isOwner } = useAuth();
  const settings = useSettings();
  const api = useApiStatus();
  const [rows, setRows] = useState(null);
  const [open, setOpen] = useState(null);
  const [toast, setToast] = useToast();
  const [confirmBox, confirm] = useConfirm();

  const load = () => getDocs(query(collection(db, 'errors'), where('at', '>=', new Date(Date.now() - 7 * DAY)), orderBy('at', 'desc'), limit(1000)))
    .then((s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data(), at: toDate(d.data().at) })))).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  const groups = useMemo(() => {
    const m = new Map();
    (rows || []).forEach((r) => {
      const k = `${r.source}|${r.where}|${r.message}`;
      const g = m.get(k) || { key: k, source: r.source, where: r.where, message: r.message, items: [], users: new Set(), pages: new Set() };
      g.items.push(r);
      if (r.uid) g.users.add(r.uid);
      if (r.page) g.pages.add(r.page);
      m.set(k, g);
    });
    return [...m.values()].sort((a, b) => b.items.length - a.items.length);
  }, [rows]);

  const days = Array.from({ length: 7 }, (_, i) => {
    const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (6 - i));
    const end = start.getTime() + DAY;
    return { d: start, n: (rows || []).filter((r) => r.at && r.at >= start && r.at.getTime() < end).length };
  });
  const maxDay = Math.max(1, ...days.map((d) => d.n));
  const last24 = (rows || []).filter((r) => r.at && Date.now() - r.at.getTime() < DAY).length;

  const clear = async (g) => {
    if (!(await confirm({ title: 'Mark this problem as fixed?', text: `This clears its ${g.items.length} report${g.items.length === 1 ? '' : 's'}. If it happens again, it will show up here again.`, ok: 'Mark fixed' }))) return;
    try { await Promise.all(g.items.map((r) => deleteDoc(doc(db, 'errors', r.id)))); setToast('Cleared.'); setOpen(null); load(); } catch { setToast('Could not clear. Only the owner can.'); }
  };

  const checks = [
    ['Preplon API', api.state === 'up', api.state === 'up' ? `Online · ${api.ms} ms` : api.state === 'checking' ? 'Checking' : api.state === 'unset' ? 'Address not set in this build' : 'Not reachable: tests, sign ups and payments fail'],
    ['Database', settings._loaded === true, settings._loaded ? 'Connected' : 'Connecting'],
    ['Tests', settings.testsPaused !== true, settings.testsPaused ? 'Paused in Controls' : 'Running'],
    ['Sign ups', settings.signupsOpen !== false, settings.signupsOpen === false ? 'Closed in Controls' : 'Open'],
    ['Errors, last 24 hours', last24 < 10, rows === null ? 'Checking' : `${last24} report${last24 === 1 ? '' : 's'}`],
  ];

  return (
    <div className="cx-stack">
      <section className="cx-card">
        <h2 className="cx-h">Right now</h2>
        <div className="cx-status">
          {checks.map(([label, ok, text]) => (
            <div key={label} className={`cx-dot ${ok ? 'ok' : 'bad'}`}><Icon name={ok ? 'check' : 'alert'} size={18} /><span><b>{label}</b>{text}</span></div>
          ))}
        </div>
      </section>

      <div className="cx-stack">
        <section className="cx-card">
          <h2 className="cx-h">Problems reported, last 7 days</h2>
          {rows === null ? <Sk h={150} r={12} /> : (
            <div className="cx-bars seven" role="img" aria-label="Problems reported per day">
              {days.map((b) => (
                <div key={b.d.getTime()} className="cx-bar" data-tip-up data-tip={`${b.n}`}>
                  <span className="n">{b.n || ''}</span>
                  <i style={{ height: `${(b.n / maxDay) * 100}%`, background: b.n ? '#ff8a4c' : undefined }} />
                  <span className="d">{b.d.toLocaleDateString('en-GB', { weekday: 'short' })}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="cx-card">
        <h2 className="cx-h">What is going wrong<Info title="How to read this" icon="pulse">Each line is one problem: App means a device, API means our server. Fix the ones that grow or reach many people first.</Info></h2>
        {rows === null ? <Sk h={160} r={12} /> : groups.length === 0 ? (
          <p className="cx-empty"><Icon name="check" size={20} />No problems reported in the last 7 days.</p>
        ) : (
          <div className="cx-people">
            {groups.map((g) => (
              <div key={g.key}>
                <button type="button" className="cx-person cx-err" onClick={() => setOpen(open === g.key ? null : g.key)}>
                  <span className={`cx-chip ${g.source === 'api' ? 'urgent' : ''}`}>{g.source === 'api' ? 'API' : 'App'}</span>
                  <span className="cx-person-main"><b>{g.message}</b><small>{g.where || 'unknown'} · {g.users.size} {g.users.size === 1 ? 'person' : 'people'} · last {ago(g.items[0].at)}</small></span>
                  <span className="cx-err-n">{g.items.length}</span>
                </button>
                {open === g.key && (
                  <div className="cx-err-more">
                    <p className="cx-muted" style={{ marginTop: 0 }}>Pages: {[...g.pages].slice(0, 5).join(', ') || '–'}</p>
                    <p className="cx-muted">Version: {g.items[0].version || '–'} · Browser: {(g.items[0].ua || '–').slice(0, 90)}</p>
                    {g.items[0].stack && <pre className="cx-pre">{g.items[0].stack}</pre>}
                    {isOwner && <button type="button" className="btn btn-ghost" onClick={() => clear(g)}>Mark as fixed</button>}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
      {toast}
      {confirmBox}
    </div>
  );
}
