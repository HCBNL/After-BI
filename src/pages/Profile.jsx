import { useEffect, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { Dropdown, Info, Loader, Toggle, useToast } from '../components/ui';
import { CLASSES } from '../data/catalog';
import { TRACKS, classAges, yearName } from '../data/curricula';
import { countryName } from '../data/countries';
import { db } from '../lib/firebase';
import { DEFAULT_MINUTES, LOCK_CHOICES, onLockChange, readLocal, setLockMinutes } from '../lib/pinLock';
import PinChange from '../components/lock/PinChange';
import DeleteAccount from '../components/DeleteAccount';
import Flag from '../components/Flag';
import { APP_ICONS, getAppIcon, setAppIcon } from '../lib/appIcon';
import { isPlayApp } from '../lib/site';

/** App icon: Classic or Neon, kept on this device. The Play Store app's icon comes with the app, so it has no choice. */
function AppIconCard({ onSaved }) {
  const [chosen, setChosen] = useState(() => getAppIcon().id);
  if (isPlayApp()) return null;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  return (
    <div className="card-plain" style={{ marginTop: 24 }}>
      <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 14 }}>App icon<Info title="Changing the app icon" icon="sparkle">{ios
        ? 'On iPhone, remove Preplon from your Home Screen, then add it again from Safari to see the new icon.'
        : 'Your installed app picks up the new icon by itself, usually within a day.'}</Info></div>
      <div className="icon-pick" role="radiogroup" aria-label="App icon">
        {APP_ICONS.map((i) => (
          <button key={i.id} type="button" role="radio" aria-checked={chosen === i.id} className={`icon-opt ${chosen === i.id ? 'on' : ''}`}
            onClick={() => { setAppIcon(i.id); setChosen(i.id); onSaved(`${i.name} icon chosen`); }}>
            <img src={i.preview} alt="" width="64" height="64" />
            <span>{i.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default function Profile() {
  const { profile, paid, logout, track } = useAuth();
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useToast();
  const [pinOpen, setPinOpen] = useState(false);
  const [lockMins, setLockMins] = useState(DEFAULT_MINUTES);
  useEffect(() => {
    if (!profile?.id) return undefined;
    const read = () => setLockMins(readLocal(profile.id).minutes || DEFAULT_MINUTES);
    read();
    return onLockChange(read);
  }, [profile?.id]);
  useEffect(() => { if (profile && !f) setF({ name: profile.name, school: profile.school || '', classId: profile.classId, curriculum: track }); }, [profile, f, track]);
  if (!profile || !f) return <Loader page />;
  const save = async () => {
    const clean = { name: f.name.trim(), school: f.school.trim(), classId: f.classId, curriculum: f.curriculum };
    if (clean.name.length < 2) { setToast('Type your full name.'); return; }
    setBusy(true);
    try {
      await updateDoc(doc(db, 'users', profile.id), clean);
      setF(clean);
      setToast('Saved');
    } catch {
      setToast('Could not save. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div style={{ maxWidth: 560 }}>
      <div className="profile-head">
        <span className="avatar profile-avatar">{profile.name.slice(0, 1)}</span>
        <div className="profile-who">
          <div className="hint" style={{ fontWeight: 700, fontSize: 13 }}>{profile.role === 'admin' ? 'Preplon admin' : profile.role === 'teacher' ? 'Teacher' : 'Student'}{paid ? ' · Full access' : ' · Free plan'}</div>
          <h1>{profile.name}</h1>
          <div className="hint">{[profile.email, profile.phone, countryName(profile.country)].filter(Boolean).join(' · ')}<Info title="Your login" icon="mail">You log in with {profile.email}. To change it, contact Preplon support.</Info></div>
        </div>
      </div>
      <div className="field"><label>Full name</label><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
      <div className="field">
        <label>Curriculum<Info title="Your curriculum" icon="globe">Pick what your school follows and Preplon shows its subjects first. You can switch any time, and your progress comes with you.</Info></label>
        <Dropdown label="Curriculum" value={f.curriculum} onChange={(v) => setF({ ...f, curriculum: v })}
          options={TRACKS.map((t) => ({ value: t.id, label: t.id === 'blend' ? 'Blend of all three' : t.long, hint: t.exams, icon: <Flag id={t.id} size={14} /> }))} />
      </div>
      <div className="field"><label>Class</label><Dropdown label="Class" value={f.classId} onChange={(v) => setF({ ...f, classId: v })}
        options={CLASSES.map((c) => ({ value: c.id, label: yearName(c.id), hint: `Same as ${c.id} · ${classAges(c.id)}` }))} /></div>
      <div className="field"><label>School</label><input className="input" value={f.school} onChange={(e) => setF({ ...f, school: e.target.value })} /></div>
      <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
        <button className="btn btn-accent" onClick={save} disabled={busy}>{busy ? 'Saving' : 'Save'}</button>
        <button className="btn btn-ghost" onClick={logout}>Log out</button>
      </div>
      {profile.role !== 'teacher' && (
        <div className="card-plain" style={{ marginTop: 24 }}>
          <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 14 }}>Ranking<Info title="What the Ranking shows" icon="chart">Only your first name, the first letter of your surname, your school and your XP.</Info></div>
          <Toggle on={profile.hideRank !== true} label="Show me on the public Ranking" onClick={async () => {
            const on = profile.hideRank === true;
            try { await updateDoc(doc(db, 'users', profile.id), { hideRank: !on }); setToast(on ? 'You are on the Ranking' : 'Hidden from the Ranking'); } catch { setToast('Could not save. Try again.'); }
          }} />
        </div>
      )}

      <AppIconCard onSaved={setToast} />

      <div className="card-plain" style={{ marginTop: 32 }}>
        <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 14 }}>Security<Info title="Your PIN" icon="lock">Your six digit PIN locks Preplon when you come back or leave it idle. It is not your password.</Info></div>
        <div className="field">
          <label>Lock after</label>
          <Dropdown
            value={lockMins}
            onChange={async (v) => {
              try { await setLockMinutes(profile.id, Number(v)); setToast('Saved'); } catch { setToast('Could not save. Try again.'); }
            }}
            options={LOCK_CHOICES.map((m) => ({ value: m, label: m === 60 ? '1 hour of no activity' : `${m} minutes of no activity` }))}
          />
        </div>
        <button className="btn btn-ghost" onClick={() => setPinOpen(true)}>Change PIN</button>
      </div>
      <DeleteAccount email={profile.email} />
      {pinOpen && <PinChange uid={profile.id} minutes={lockMins} onClose={() => setPinOpen(false)} onSaved={() => { setPinOpen(false); setToast('PIN changed'); }} />}
      {toast}
    </div>
  );
}
