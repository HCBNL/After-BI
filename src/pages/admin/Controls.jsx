import { useEffect, useRef, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { NoticeCard } from '../../components/NoticePopup';
import { db } from '../../lib/firebase';
import { useSettings } from '../../lib/hooks';
import { importLibrary, readLibrary } from '../../lib/library';
import Icon from '../../components/Icons';
import { Dropdown, Info, Modal, useToast } from '../../components/ui';
import { Sk } from '../../components/Skeleton';
import AdminSettings from './AdminSettings';
import { logActivity } from '../../lib/activity';

/* Each switch is enforced by the Preplon API for everyone who is not an admin; admins are never locked out. */
const SWITCHES = [
  ['signupsOpen', true, 'New sign ups', 'People can create accounts. Off: the sign up form says sign ups are paused. Existing accounts are not affected.'],
  ['testsRunning', true, 'Tests', 'Students can start tests. Off: new tests are paused with the message below (for repairs or a problem with questions).'],
  ['guidesOn', true, 'Teaching guides', 'Teachers with a plan can open teaching guides.'],
  ['certificatesOn', true, 'Certificates and report cards', 'Students who finish a class can download their certificate and report card.'],
  ['rankingOn', true, 'Public ranking', 'The Ranking page on preplon.com shows top students and schools.'],
];

function Switch({ on, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`cx-switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)}><i /></button>
  );
}

export default function Controls() {
  const settings = useSettings();
  const { isOwner, can, profile } = useAuth();
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useToast();

  useEffect(() => {
    if (!settings._loaded || f) return;
    setF({
      signupsOpen: settings.signupsOpen !== false,
      testsRunning: settings.testsPaused !== true,
      pauseMessage: settings.pauseMessage || '',
      guidesOn: settings.guidesOn !== false,
      certificatesOn: settings.certificatesOn !== false,
      rankingOn: settings.rankingOn !== false,
    });
  }, [settings, f]);

  const saved = f && settings._loaded && (
    f.signupsOpen === (settings.signupsOpen !== false) && f.testsRunning === (settings.testsPaused !== true)
    && f.pauseMessage === (settings.pauseMessage || '') && f.guidesOn === (settings.guidesOn !== false)
    && f.certificatesOn === (settings.certificatesOn !== false) && f.rankingOn === (settings.rankingOn !== false));

  const save = async () => {
    setBusy(true);
    try {
      await setDoc(doc(db, 'settings', 'public'), {
        signupsOpen: f.signupsOpen,
        testsPaused: !f.testsRunning,
        pauseMessage: f.pauseMessage.trim().slice(0, 200),
        guidesOn: f.guidesOn,
        certificatesOn: f.certificatesOn,
        rankingOn: f.rankingOn,
      }, { merge: true });
      const names = { signupsOpen: 'Sign ups', testsRunning: 'Tests', guidesOn: 'Teaching guides', certificatesOn: 'Certificates', rankingOn: 'Ranking' };
      const now = { signupsOpen: settings.signupsOpen !== false, testsRunning: settings.testsPaused !== true, guidesOn: settings.guidesOn !== false, certificatesOn: settings.certificatesOn !== false, rankingOn: settings.rankingOn !== false };
      const changed = Object.keys(names).filter((k) => f[k] !== now[k]).map((k) => `${names[k]} ${f[k] ? 'on' : 'off'}`);
      logActivity('Changed app switches', changed.join(', ') || 'Pause message', profile?.name);
      setToast('Saved. Changes reach everyone within a minute.');
    } catch {
      setToast('Could not save. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cx-stack">
      <section className="cx-card">
        <div className="cx-h-row">
          <h2 className="cx-h">What people can use</h2>
          {f && <button type="button" className="btn btn-accent cx-save" disabled={busy || saved} onClick={save}>{busy ? 'Saving' : saved ? 'Saved' : 'Save changes'}</button>}
        </div>
        {!f ? <Sk h={260} r={12} /> : (
          <div className="cx-rows">
            {SWITCHES.map(([key, , label, text]) => (
              <div key={key} className="cx-row">
                <div><b>{label}</b><p>{text}</p>
                  {key === 'testsRunning' && !f.testsRunning && (
                    <input className="input cx-inline" maxLength={200} value={f.pauseMessage} onChange={(e) => setF({ ...f, pauseMessage: e.target.value })} placeholder="Message students see, e.g. Tests are back at 6pm today." />
                  )}
                </div>
                <Switch on={f[key]} onChange={(v) => setF({ ...f, [key]: v })} label={label} />
              </div>
            ))}
          </div>
        )}
      </section>

      <NoticeEditor />

      {isOwner && (
        <section className="cx-card">
          <h2 className="cx-h">Prices</h2>
          <AdminSettings />
        </section>
      )}

      {can('content') && <ImportCard />}
      {toast}
    </div>
  );
}

/** Extra questions from a library file (the built in library goes live with every deploy and never needs this). */
function ImportCard() {
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(null);
  const [toast, setToast] = useToast();
  const input = useRef(null);

  const pick = async (e) => {
    const fl = e.target.files?.[0];
    e.target.value = '';
    if (!fl) return;
    setFile({ fileName: fl.name, ...readLibrary(await fl.text()) });
  };
  const run = async () => {
    const data = file.data;
    setFile(null);
    setProgress({ done: 0, total: 1 });
    try {
      const r = await importLibrary(data, (done, total) => setProgress({ done, total }));
      setToast(`Imported. ${r.topics} topics updated.`);
    } catch (e) {
      setToast(`Import stopped: ${e.message}`);
    } finally {
      setProgress(null);
    }
  };

  return (
    <section className="cx-card">
      <h2 className="cx-h">Import extra questions<Info title="When to use this" icon="download">The full library goes live with every deploy. Use this only for a small file of extra questions or lessons.</Info></h2>
      <input ref={input} type="file" accept=".json,application/json" hidden onChange={pick} />
      <button type="button" className="btn btn-white" disabled={!!progress} onClick={() => input.current?.click()}><Icon name="download" size={18} />Choose library file</button>
      {progress && (
        <div style={{ marginTop: 16 }}>
          <div className="cx-muted" style={{ marginBottom: 8 }}>Importing {progress.done} of {progress.total} records</div>
          <div className="progress-line"><span style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} /></div>
        </div>
      )}
      {file && (
        <Modal title={file.problems?.length ? 'This file has problems' : `Import ${file.summary.name}?`} onClose={() => setFile(null)} actions={<>
          <button className="btn btn-ghost" onClick={() => setFile(null)}>Cancel</button>
          {!file.problems?.length && <button className="btn btn-accent" onClick={run}>Import</button>}
        </>}>
          {file.problems?.length ? (
            <>
              <div style={{ marginBottom: 8 }}>{file.fileName}: {file.problemCount || file.problems.length} problem(s). Nothing was imported.</div>
              <ul style={{ paddingLeft: 18, margin: 0 }}>{file.problems.map((p) => <li key={p}>{p}</li>)}</ul>
            </>
          ) : (
            <>
              {file.fileName}
              <ul style={{ paddingLeft: 18 }}>
                <li>{file.summary.topics} topics</li>
                <li>{file.summary.questions} questions across {file.summary.questionTopics} topics</li>
                <li>{file.summary.lessons} lessons and {file.summary.guides} teaching guides</li>
                {file.summary.retire > 0 && <li>{file.summary.retire} old topics replaced and removed</li>}
              </ul>
            </>
          )}
        </Modal>
      )}
      {toast}
    </section>
  );
}

/* ---------- the pop-up announcement ---------- */
const LINKS = [['', 'No button'], ['/search', 'Find a subject'], ['/academy', 'Preplon Academy'], ['/library', 'Your progress'], ['custom', 'Another page or link']];

/** Shrinks a picture in the browser so it is small enough to store with the announcement. */
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 900 / bmp.width);
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}

function NoticeEditor() {
  const { profile } = useAuth();
  const [live, setLive] = useState(undefined);
  const [n, setN] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useToast();
  const file = useRef(null);
  const nav = useNavigate();

  useEffect(() => onSnapshot(doc(db, 'notices', 'current'), (s) => {
    const d = s.exists() ? s.data() : null;
    setLive(d);
    setN((cur) => cur || { title: d?.title || '', text: d?.text || '', image: d?.image || '', button: d?.button || '', link: d?.link || '' });
  }, () => { setLive(null); setN((cur) => cur || { title: '', text: '', image: '', button: '', link: '' }); }), []);

  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const url = await shrink(f);
      if (url.length > 700000) return setToast('That picture is too large. Try a smaller one.');
      setN({ ...n, image: url });
    } catch {
      setToast('That picture could not be read. Try a JPG or PNG.');
    }
  };

  const publish = async () => {
    if (!n.title.trim()) return setToast('Give the announcement a title.');
    if (n.button && !n.link) return setToast('Choose where the button goes, or remove the button.');
    setBusy(true);
    try {
      await setDoc(doc(db, 'notices', 'current'), {
        on: true, id: String(Date.now()), title: n.title.trim().slice(0, 80), text: n.text.trim().slice(0, 400),
        image: n.image || '', button: n.button.trim().slice(0, 30), link: n.button ? n.link : '', publishedAt: serverTimestamp(),
      });
      logActivity('Published a pop-up announcement', n.title.trim(), profile?.name);
      setToast('Published. Everyone sees it once, the next time they open the app.');
    } catch {
      setToast('Could not publish. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  const takeDown = async () => {
    setBusy(true);
    try { await setDoc(doc(db, 'notices', 'current'), { on: false }, { merge: true }); logActivity('Took down the pop-up announcement', live?.title || '', profile?.name); setToast('Taken down. Nobody else will see it.'); } catch { setToast('Could not save. Try again.'); } finally { setBusy(false); }
  };

  const linkChoice = !n?.link ? '' : LINKS.some(([v]) => v === n.link) ? n.link : 'custom';
  return (
    <section className="cx-card">
      <div className="cx-h-row">
        <h2 className="cx-h">Pop-up announcement<Info title="Pop-up announcement" icon="chat">Shows once to everyone the next time they open the app, until they tap Got it.</Info></h2>
        {live?.on ? <span className="cx-chip on">Live</span> : <span className="cx-chip">Not showing</span>}
      </div>
      {!n ? <Sk h={200} r={12} /> : (
        <div className="cx-notice">
          <div>
            <div className="field"><label>Title</label><input className="input" maxLength={80} value={n.title} onChange={(e) => setN({ ...n, title: e.target.value })} placeholder="e.g. Chinese for JS1 is here" /></div>
            <div className="field"><label>Message</label><textarea className="input" rows={4} maxLength={400} value={n.text} onChange={(e) => setN({ ...n, text: e.target.value })} placeholder="One or two short sentences." /></div>
            <div className="field"><label>Picture (optional)</label>
              <input ref={file} type="file" accept="image/*" hidden onChange={pick} />
              <div className="cx-acts" style={{ marginTop: 0 }}>
                <button type="button" className="btn btn-white" onClick={() => file.current?.click()}>{n.image ? 'Change picture' : 'Add a picture'}</button>
                {n.image && <button type="button" className="btn btn-ghost" onClick={() => setN({ ...n, image: '' })}>Remove</button>}
              </div>
            </div>
            <div className="cx-form-grid">
              <div className="field"><label>Button text (optional)</label><input className="input" maxLength={30} value={n.button} onChange={(e) => setN({ ...n, button: e.target.value })} placeholder="e.g. Start learning" /></div>
              <div className="field"><label>Button opens</label>
                <Dropdown label="Button opens" value={linkChoice} onChange={(v) => setN({ ...n, link: v === 'custom' ? 'https://' : v })} options={LINKS.map(([v, l]) => ({ value: v, label: l }))} />
              </div>
            </div>
            {linkChoice === 'custom' && <div className="field"><label>Page or link</label><input className="input" value={n.link} onChange={(e) => setN({ ...n, link: e.target.value })} placeholder="/topic/... or https://..." /></div>}
            <div className="cx-acts">
              <button type="button" className="btn btn-accent" disabled={busy} onClick={publish}>{live?.on ? 'Publish again' : 'Publish to everyone'}</button>
              {live?.on && <button type="button" className="btn btn-ghost" disabled={busy} onClick={takeDown}>Take it down</button>}
            </div>
          </div>
          <div className="cx-notice-preview">
            <span className="cx-muted">Preview</span>
            <div className="cx-notice-phone">
              <NoticeCard n={{ ...n, title: n.title || 'Your title', text: n.text || 'Your message appears here.' }} onClose={() => {}} onAction={() => { if (n.link?.startsWith('/')) nav(n.link); }} />
            </div>
          </div>
        </div>
      )}
      {toast}
    </section>
  );
}
