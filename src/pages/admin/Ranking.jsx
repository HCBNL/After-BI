import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { toPng } from 'html-to-image';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { WORLD, countryName } from '../../data/countries';
import { CLASSES } from '../../data/catalog';
import Icon from '../../components/Icons';
import { Dropdown, Info, Logo, useToast } from '../../components/ui';
import { TRACKS, classLong, defaultTrack, trackOf } from '../../data/curricula';
import { Sk } from '../../components/Skeleton';
import { SubjectArt } from '../../lib/wrapArt';
import './console.css';
import Flag from '../../components/Flag';

/*
 * The ranking for the team, and a Top 10 poster in the style of the Wrap, to download as a picture or a PDF
 * and post on social media. Names are shortened (first name and last initial) as on the public ranking,
 * and students who chose to hide their rank are left out.
 */
const SIZES = { post: [1080, 1350, 'Post (4:5)'], story: [1080, 1920, 'Story (9:16)'] };
const shortName = (name) => {
  const p = String(name || 'Student').trim().split(/\s+/);
  return p.length > 1 ? `${p[0]} ${p[p.length - 1][0].toUpperCase()}.` : p[0];
};

export default function Ranking() {
  const { can } = useAuth();
  const [all, setAll] = useState(null);
  const [country, setCountry] = useState('');
  const [cls, setCls] = useState('');
  const [cur, setCur] = useState('');
  const [size, setSize] = useState('post');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useToast();
  const poster = useRef(null);

  useEffect(() => {
    getDocs(query(collection(db, 'users'), orderBy('xp', 'desc'), limit(600)))
      .then((s) => setAll(s.docs.map((d) => ({ id: d.id, ...d.data() }))
        .filter((u) => !u.isAdmin && (u.role || 'student') === 'student' && (u.xp || 0) > 0 && u.hideRank !== true)))
      .catch(() => setAll([]));
  }, []);

  const top = useMemo(() => (all || []).filter((u) => (!country || (u.country || 'NG') === country) && (!cls || u.classId === cls) && (!cur || defaultTrack(u) === cur)).slice(0, 10), [all, country, cls, cur]);
  // The class is named the way the chosen curriculum names it ("Year 8", "Stage 8", "JS2")
  const scope = [country ? countryName(country) : 'Everywhere', cls ? classLong(cls, cur || 'ng') : 'JS1 to SS3', cur ? trackOf(cur).long : ''].filter(Boolean).join(' · ');
  const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const [W, H] = SIZES[size];

  const download = async () => {
    if (!poster.current) return;
    setBusy(true);
    try {
      const opts = { pixelRatio: 1, width: W, height: H, style: { transform: 'none' }, cacheBust: true };
      const url = await toPng(poster.current, opts).catch(() => toPng(poster.current, { ...opts, skipFonts: true }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `Preplon Academy Leaderboard ${scope.replace(/[^\w ]+/g, '')} ${date}.png`;
      a.click();
    } catch {
      setToast('The picture could not be made. Try again, or use Save as PDF.');
    } finally {
      setBusy(false);
    }
  };

  const pdf = () => {
    const style = document.createElement('style');
    style.textContent = `@page { size: ${W}px ${H}px; margin: 0; }`;
    document.head.appendChild(style);
    document.documentElement.classList.add('print-poster');
    const done = () => { document.documentElement.classList.remove('print-poster'); style.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
  };

  return (
    <div className="cx-rank">
      <section className="cx-card cx-rank-side">
        <h2 className="cx-h">Academy leaderboard<Info title="Who appears" icon="users">The top 10 for the country and class you pick, as first name and initial. Anyone who hid their rank is left out.</Info></h2>
        <div className="cx-filters col">
          <Dropdown label="Country" value={country} onChange={setCountry} search options={[{ value: '', label: 'Every country' }, ...WORLD.filter((c) => c.code !== 'XX').map((c) => ({ value: c.code, label: c.name }))]} />
          <Dropdown label="Curriculum" value={cur} onChange={setCur} options={[{ value: '', label: 'Every curriculum' }, ...TRACKS.map((t) => ({ value: t.id, label: t.id === 'blend' ? 'Blend' : t.long, icon: <Flag id={t.id} size={13} /> }))]} />
          <Dropdown label="Class" value={cls} onChange={setCls} options={[{ value: '', label: 'Every class' }, ...CLASSES.map((c) => ({ value: c.id, label: c.long }))]} />
          <div className="cx-seg" role="radiogroup" aria-label="Poster size">
            {Object.entries(SIZES).map(([k, [, , l]]) => <button key={k} type="button" role="radio" aria-checked={size === k} className={size === k ? 'on' : ''} onClick={() => setSize(k)}>{l}</button>)}
          </div>
        </div>
        {all === null ? <Sk h={300} r={12} /> : top.length === 0 ? <p className="cx-muted">No students to rank here yet. Students appear after their first test.</p> : (
          <ol className="cx-ranklist">
            {top.map((u, i) => (
              <li key={u.id}>
                <span className="n">{i + 1}</span>
                <span className="who">{can('people') ? <Link to={`/admin/people/${u.id}`} className="cx-name"><b>{u.name}</b></Link> : <b>{u.name}</b>}<small>{u.school || '–'} · {u.classId} · {countryName(u.country || 'NG')}</small></span>
                <span className="xp">{(u.xp || 0).toLocaleString('en-NG')} XP</span>
              </li>
            ))}
          </ol>
        )}
        <div className="cx-acts">
          <button type="button" className="btn btn-accent" disabled={busy || !top.length} onClick={download}><Icon name="download" size={18} />{busy ? 'Making picture' : 'Download picture'}</button>
          <button type="button" className="btn btn-ghost" disabled={!top.length} onClick={pdf}>Save as PDF</button>
        </div>
      </section>

      <section className="cx-rank-stage">
        <Fit w={W} h={H}>
          <Poster refEl={poster} rows={top} scope={scope} date={date} w={W} h={H} />
        </Fit>
      </section>
      {toast}
    </div>
  );
}

/** Shows the full size poster shrunk to the space available. */
function Fit({ w, h, children }) {
  const box = useRef(null);
  const [k, setK] = useState(0.4);
  useLayoutEffect(() => {
    const m = () => { if (box.current) setK(Math.min(box.current.clientWidth / w, (window.innerHeight - 140) / h, 1)); };
    m();
    window.addEventListener('resize', m);
    return () => window.removeEventListener('resize', m);
  }, [w, h]);
  return (
    <div ref={box} className="cx-fit" style={{ height: h * k }}>
      <div style={{ width: w, height: h, transform: `scale(${k})`, transformOrigin: 'top left' }}>{children}</div>
    </div>
  );
}

/* Small drawings for the poster: a trophy, a crown for first place, a medal for second and third */
const TROPHY = 'M7 4h10v3a5 5 0 0 1-10 0V4Zm10 1h3a3 3 0 0 1-3 4M7 5H4a3 3 0 0 0 3 4m5 3v4m-4 4h8m-6 0v-4h4v4';
const CROWN = 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5L3 8Z';
function Glyph({ d, size, stroke = 'currentColor', fill = 'none', sw = 1.6 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill={fill} stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function Medal({ n, size }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <path d="M13 2h6l3 10h-6L13 2Zm14 0h-6l-3 10h6l3-10Z" fill="#ff6b1a" />
      <circle cx="20" cy="25" r="12" fill="currentColor" />
      <text x="20" y="30" textAnchor="middle" fontSize="14" fontWeight="900" fill="#ff6b1a" fontFamily="'Plus Jakarta Sans', sans-serif">{n}</text>
    </svg>
  );
}
/** The round authentication seal, like the one on the Wrap */
function BoardSeal({ size, year }) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
      <defs><path id="lb-seal" d="M100 100 m-76 0 a76 76 0 1 1 152 0 a76 76 0 1 1 -152 0" /></defs>
      <circle cx="100" cy="100" r="98" fill="#c8f531" />
      <circle cx="100" cy="100" r="58" fill="#0b0b10" />
      <circle cx="100" cy="100" r="64" fill="none" stroke="#0b0b10" strokeWidth="2" strokeDasharray="2 5" />
      <text fontSize="19" fontWeight="900" letterSpacing="3.4" fill="#0b0b10" fontFamily="'Plus Jakarta Sans', sans-serif">
        <textPath href="#lb-seal">PREPLON ACADEMY • LEADERBOARD • {year} •</textPath>
      </text>
      <g transform="translate(64 58) scale(3)"><path d={TROPHY} fill="none" stroke="#c8f531" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></g>
    </svg>
  );
}

export function Poster({ refEl, rows, scope, date, w, h }) {
  const story = h > 1500;
  const max = Math.max(1, ...rows.map((r) => r.xp || 0));
  return (
    <div ref={refEl} className={`rk-poster ${story ? 'story' : ''}`} style={{ width: w, height: h }}>
      <div className="rk-p-glow" />
      <div className="rk-p-art"><SubjectArt subjectId="math" w={w} h={h} op={0.11} seed={`board-${scope}`} /></div>
      <div className="rk-p-marks" aria-hidden="true">
        <span style={{ left: '6%', top: '30%' }}><Glyph d={TROPHY} size={story ? 150 : 120} /></span>
        <span style={{ right: '5%', top: '62%' }}><Glyph d={CROWN} size={story ? 130 : 100} /></span>
        <span style={{ left: '42%', top: '86%' }}><Glyph d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7L12 3Z" size={story ? 110 : 90} /></span>
      </div>
      <header className="rk-p-head">
        <span className="rk-p-brand"><Logo size={56} /><b>Preplon<small>Academy</small></b></span>
        <span className="rk-p-tag">Top 10 · {date}</span>
      </header>
      <div className="rk-p-title">
        <span className="rk-p-kicker"><Glyph d={TROPHY} size={30} sw={2} />Academy</span>
        <h1>Leaderboard.</h1>
        <p>{scope}</p>
        <span className="rk-p-seal"><BoardSeal size={story ? 230 : 196} year={date.slice(-4)} /></span>
      </div>
      <ol className="rk-p-list">
        {rows.map((u, i) => (
          <li key={u.id} className={`rk-p-row ${i < 3 ? `t${i + 1}` : ''}`}>
            <span className="rk-p-n">{i + 1}</span>
            <span className="rk-p-who">
              <b>{shortName(u.name)}{i === 0 && <span className="rk-p-crown"><Glyph d={CROWN} size={story ? 34 : 28} fill="currentColor" sw={1} /></span>}</b>
              <small>{[u.school, u.classId, `Level ${u.level || 1}`].filter(Boolean).join(' · ')}</small>
              <span className="rk-p-bar"><i style={{ width: `${((u.xp || 0) / max) * 100}%` }} /></span>
            </span>
            <span className="rk-p-xp">{i > 0 && i < 3 && <Medal n={i + 1} size={story ? 44 : 38} />}{(u.xp || 0).toLocaleString('en-NG')}<small>XP</small></span>
          </li>
        ))}
        {Array.from({ length: Math.max(0, 10 - rows.length) }, (_, k) => <li key={`e${k}`} className="rk-p-row empty"><span className="rk-p-n">{rows.length + k + 1}</span><span className="rk-p-who"><b>Your name here</b></span></li>)}
      </ol>
      <footer className="rk-p-foot">
        <span className="rk-p-verified"><Glyph d="M5 12.5l4.5 4.5L19 7.5" size={26} sw={3} />Verified by Preplon</span>
        <b>preplon.com</b>
      </footer>
    </div>
  );
}
