import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { toPng } from 'html-to-image';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/ui';
import { goBack } from '../lib/appHistory';
import Icon from '../components/Icons';
import { subjectById } from '../data/catalog';
import { SubjectArt, lineFor, tierOf } from '../lib/wrapArt';
import WrapGlyph from '../components/WrapGlyph';
import { PremiumCard, LIME, BLUE, ORANGE, VIOLET, fmtTime, stats } from '../components/WrapCard';

/*
 * The Preplon Wrap: the story after every test.
 *
 * Phone: the story fills the whole screen. Laptop: a solid colour fills the screen behind it (it changes with
 * each slide) and the story stands in the middle as a 9:16 card, so nothing else on the page competes with it.
 * Each slide tells one part of the session in the voice of the subject (Mathematics draws graph paper and
 * formulas, Chemistry molecules, Physics waves). The last slide is the premium card that is saved as a PNG:
 * the card is cut out, framed in white and laid on a colour board, for Stories (1080 × 1920) or a square post
 * (1080 × 1080). The card is drawn at full size and scaled as a whole, so the numbers never shrink alone.
 */

const SLIDE_MS = 4200;

/* Demo result, for the /wrap/demo preview (test links and local only) */
export const DEMO_RESULT = {
  topic: { id: 'ss1-math-t1-03', title: 'Quadratic equations', classId: 'SS1', subjectId: 'math' },
  score: 17, total: 20, pct: 85, best: 85, durationSec: 744, xpGained: 120, xp: 1480, level: 4, levelUp: true, streak: 7, passed: true,
  items: [1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1].map((c, k) => ({ id: `q${k}`, correct: !!c })),
};

/** A Wrap for a past test, rebuilt from its saved record (attempts/<id>): nothing is stored as a picture. */
export function resultFromAttempt(a, profile) {
  const marks = String(a.marks || '');
  return {
    topic: { id: a.topicId, title: a.topicTitle, classId: a.classId, subjectId: a.subjectId },
    score: a.score || 0, total: a.total || 0, pct: a.pct || 0, best: a.best ?? a.pct ?? 0,
    durationSec: a.durationSec || 0, xpGained: a.xpGained || 0,
    xp: a.xpAfter ?? profile?.xp ?? 0, level: a.levelAfter ?? profile?.level ?? 1, levelUp: false,
    streak: a.streakAfter ?? profile?.streak ?? 1, passed: (a.pct || 0) >= 70,
    items: marks.split('').filter(Boolean).map((c, k) => ({ id: `q${k}`, correct: c === '1' })),
  };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The month Wrap: every test taken in one month, told as one story. key is "2026-12". */
export function monthResult(attempts, profile, key) {
  const [y, m] = key.split('-').map(Number);
  const list = attempts.filter((a) => a.status === 'done');
  const sum = (f) => list.reduce((n, a) => n + (Number(a[f]) || 0), 0);
  const count = {};
  list.forEach((a) => { count[a.subjectId] = (count[a.subjectId] || 0) + 1; });
  const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] || 'math';
  const marks = list.slice().reverse().map((a) => a.marks || '').join('');
  const score = sum('score');
  const total = sum('total');
  return {
    kind: 'month', tests: list.length,
    topic: { id: `month-${key}`, title: `${MONTHS[m - 1]} ${y}`, classId: profile?.classId || '', subjectId: top },
    score, total, pct: total ? Math.round((score / total) * 100) : 0, best: 0,
    durationSec: sum('durationSec'), xpGained: sum('xpGained'),
    xp: profile?.xp || 0, level: profile?.level || 1, levelUp: false, streak: profile?.streak || 1,
    items: marks.split('').filter(Boolean).slice(-30).map((c, k) => ({ id: `q${k}`, correct: c === '1' })),
    allMarks: marks,
  };
}

function useCountUp(target, ms = 1400) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const t0 = performance.now();
    let raf = 0;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/*
 * Keeps every slide inside the card. The title starts large and shrinks until its longest word fits on one line
 * (words are never split), then the whole slide shrinks a step at a time (the --k scale in app.css) until it fits the
 * height. It runs again when the card changes size and once the fonts have loaded, so a screenshot always has
 * everything on it.
 */
function useFitSlide(ref, key) {
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return undefined;
    let frame = 0;
    const fit = () => {
      const body = host.querySelector('.ws-body');
      if (!body) return;
      const title = body.querySelector('.ws-title');
      body.style.setProperty('--k', '1');
      let size = 0;
      if (title) {
        size = Math.min(84, Math.max(30, body.clientWidth * 0.16));
        title.style.fontSize = `${size}px`;
        for (let n = 0; n < 40 && title.scrollWidth > title.clientWidth + 1 && size > 18; n += 1) {
          size *= 0.95;
          title.style.fontSize = `${size}px`;
        }
      }
      let k = 1;
      // a little slack for the slide-in animation, which moves lines by a few pixels
      for (let n = 0; n < 14 && body.scrollHeight > body.clientHeight + 4 && k > 0.45; n += 1) {
        k -= 0.05;
        body.style.setProperty('--k', String(k));
        if (title) title.style.fontSize = `${size * Math.max(k, 0.7)}px`;
      }
    };
    const soon = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit); };
    fit();
    const ro = new ResizeObserver(soon);
    ro.observe(host);
    document.fonts?.ready?.then(soon).catch(() => {});
    return () => { ro.disconnect(); cancelAnimationFrame(frame); };
  }, [ref, key]);
}

/* ------------------------------------------------------------------ the slides */

function Intro({ r, first }) {
  const s = subjectById(r.topic.subjectId);
  const month = r.kind === 'month';
  return (
    <div className="ws-body">
      <span className="ws-k a1">{first}, {month ? 'your month on Preplon' : 'your Wrap is ready'}</span>
      <div className="ws-glyph a2"><WrapGlyph subjectId={r.topic.subjectId} color={s?.color} glyph={s?.glyph || '∑'} /></div>
      <h2 className="ws-title a3">{r.topic.title}</h2>
      <span className="ws-chip a4">{month ? `${r.tests} ${r.tests === 1 ? 'test' : 'tests'} · most played: ${s?.name || 'your subjects'}` : `${s?.name || 'Your subject'} · ${r.topic.classId}`}</span>
    </div>
  );
}

function Score({ r }) {
  const v = useCountUp(r.pct);
  const tier = tierOf(r.pct);
  const C = 2 * Math.PI * 140;
  return (
    <div className="ws-body center">
      <span className="ws-k a1">{r.kind === 'month' ? 'Your average this month' : 'You scored'}</span>
      <div className="ws-ring a2">
        <svg viewBox="0 0 320 320"><circle cx="160" cy="160" r="140" className="bg" /><circle cx="160" cy="160" r="140" className="fg" style={{ strokeDasharray: C, strokeDashoffset: C * (1 - v / 100) }} /></svg>
        <b>{v}<small>%</small></b>
      </div>
      <span className="ws-pill a3">{tier.name}</span>
      <p className="ws-line a4">{lineFor(r.topic.subjectId, r.pct)}</p>
    </div>
  );
}

function Run({ r, st }) {
  return (
    <div className="ws-body">
      <span className="ws-k a1">Your best run</span>
      <div className="ws-huge a2">{st.run}<span> in a row</span></div>
      <div className="ws-dots a3">
        {st.dots.map((ok, k) => <i key={k} className={ok ? 'ok' : 'no'} style={{ animationDelay: `${0.5 + k * 0.06}s` }}>{ok ? '✓' : '✕'}</i>)}
      </div>
      <p className="ws-line a4">{r.score} of {r.total} correct{r.kind !== 'month' && r.best && r.pct >= r.best ? ', your best on this topic' : ''}.</p>
    </div>
  );
}

function Speed({ r, st }) {
  const pace = 72;
  const under = st.spq <= pace;
  const pct = Math.min(1, st.spq / (pace * 1.5));
  return (
    <div className="ws-body">
      <span className="ws-k a1">{r.kind === 'month' ? 'Time spent testing' : 'Time on the clock'}</span>
      <div className="ws-huge a2">{fmtTime(r.durationSec || 0)}</div>
      <div className="ws-gauge a3">
        <svg viewBox="0 0 300 170">
          <path d="M20 150 A130 130 0 0 1 280 150" className="bg" />
          <path d="M20 150 A130 130 0 0 1 280 150" className="fg" pathLength="1" style={{ strokeDashoffset: 1 - pct }} />
        </svg>
        <span><b>{st.spq}s</b> a question</span>
      </div>
      <p className="ws-line a4">{under ? 'Faster than the 72 second CBT pace.' : 'Inside the CBT pace. Speed comes with practice.'}</p>
    </div>
  );
}

function Xp({ r, st }) {
  const v = useCountUp(r.xpGained || 0);
  return (
    <div className="ws-body">
      <span className="ws-k a1">{r.kind === 'month' ? 'You earned this month' : 'You earned'}</span>
      <div className="ws-huge a2">+{v}<span> XP</span></div>
      <div className="ws-level a3">
        <div className="ws-level-top"><b>Level {r.level}</b>{r.levelUp && <em>New level</em>}</div>
        <div className="ws-bar"><span style={{ width: `${st.lvlPct}%` }} /></div>
      </div>
      <div className="ws-streak a4"><span className="ws-flame">🔥</span><b>{r.streak}</b> day streak</div>
    </div>
  );
}

/* ------------------------------------------------------------------ the premium card (also the PNG) */

/** The premium Wrap card, drawn in pixels for a 1080 wide image. variant: story (940 × 1640) or square (920 × 920). */
/** The saved picture: the card cut out with a white edge, tilted a little, on a lime board with the subject art. */
export function CutOut({ r, profile, variant = 'story' }) {
  const sq = variant === 'square';
  const W = 1080;
  const H = sq ? 1080 : 1920;
  return (
    <div style={{ width: W, height: H, position: 'relative', overflow: 'hidden', background: LIME, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <SubjectArt subjectId={r.topic.subjectId} w={W} h={H} ink="#000" op={0.1} seed={`${r.topic.id}b`} />
      {!sq && (
        <div style={{ position: 'absolute', top: 46, left: 0, right: 0, textAlign: 'center', fontSize: 30, fontWeight: 900, letterSpacing: '.18em', color: '#000' }}>MY PREPLON WRAP</div>
      )}
      <div style={{ transform: `rotate(${sq ? -2 : -2.5}deg)`, background: '#fff', padding: 16, borderRadius: 70, boxShadow: '0 40px 80px rgba(0,0,0,.35), 0 8px 20px rgba(0,0,0,.2)', marginTop: sq ? 0 : 30 }}>
        <PremiumCard r={r} profile={profile} variant={variant} />
      </div>
    </div>
  );
}

/* Fits a fixed size drawing (the cut out card) inside the story frame, whole. */
function Fit({ w, h, children }) {
  const box = useRef(null);
  const [k, setK] = useState(0.3);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const size = () => setK(Math.min(el.clientWidth / w, el.clientHeight / h));
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w, h]);
  return (
    <div ref={box} className="ws-fit">
      <div style={{ width: w, height: h, transform: `scale(${k})`, transformOrigin: 'center', flex: 'none' }}>{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ the story */

function buildSlides(r, profile) {
  const s = subjectById(r.topic.subjectId);
  const color = s?.color || BLUE;
  const first = profile?.name?.split(' ')[0] || 'You';
  const st = stats(r);
  return [
    { frame: color, ink: '#fff', art: '#fff', back: LIME, body: <Intro r={r} first={first} /> },
    { frame: LIME, ink: '#000', art: '#000', back: '#000', body: <Score r={r} /> },
    st.dots.length ? { frame: BLUE, ink: '#fff', art: '#fff', back: ORANGE, body: <Run r={r} st={st} /> } : null,
    { frame: ORANGE, ink: '#000', art: '#000', back: BLUE, body: <Speed r={r} st={st} /> },
    { frame: '#000', ink: '#fff', art: LIME, back: VIOLET, body: <Xp r={r} st={st} /> },
    { frame: LIME, ink: '#000', art: null, back: '#000', final: true },
  ].filter(Boolean);
}

export default function Wrap({ demo = false }) {
  const { state } = useLocation();
  const { profile: realProfile } = useAuth() || {};
  const profile = demo ? { name: new URLSearchParams(window.location.search).get('name') || 'Collins Nwobodo' } : realProfile;
  const nav = useNavigate();
  const [i, setI] = useState(0);
  const [tick, setTick] = useState(0);
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState('');
  const [capturing, setCapturing] = useState(false);
  const frameRef = useRef(null);
  const storyRef = useRef(null);
  const squareRef = useRef(null);
  const slideRef = useRef(null);
  const r = demo ? demoResult() : state?.result;

  const slides = r ? buildSlides(r, profile) : [];
  const last = slides.length - 1;
  useFitSlide(slideRef, `${i}`);

  useEffect(() => {
    if (!r || i >= last || paused) return undefined;
    setTick(0);
    const started = Date.now();
    const t = setInterval(() => {
      const p = (Date.now() - started) / SLIDE_MS;
      if (p >= 1) { setI((x) => Math.min(last, x + 1)); clearInterval(t); } else setTick(p);
    }, 50);
    return () => clearInterval(t);
  }, [i, last, r, paused]);

  // Arrow keys and Escape on a laptop
  useEffect(() => {
    const on = (e) => {
      if (e.key === 'ArrowRight') setI((x) => Math.min(last, x + 1));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
      if (e.key === 'Escape') goBack(nav);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [last, nav]);

  // Nothing behind the story scrolls while it is open
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = before; };
  }, []);

  if (!r) return <Navigate to="/" replace />;

  const save = async (which) => {
    const node = which === 'square' ? squareRef.current : storyRef.current;
    setBusy(which);
    try {
      let url;
      try { url = await toPng(node, { pixelRatio: 1, cacheBust: true }); } catch { url = await toPng(node, { pixelRatio: 1, skipFonts: true }); }
      const name = `Preplon Wrap ${r.topic.title.replace(/[^a-z0-9 ]+/gi, ' ').trim()}${which === 'square' ? ' square' : ''}.png`;
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
        await navigator.share({ files: [file], title: 'My Preplon Wrap' }).catch(() => {});
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
      }
    } finally {
      setBusy('');
    }
  };

  /*
   * Save the slide on screen as its own picture, so each stat (score, time, streak) can be shared, not only the
   * summary card. The story pauses, the slide is shown in its finished state without the controls, with a small
   * preplon.com mark, and saved at 1080 pixels wide (shared straight to apps on a phone).
   */
  const saveSlide = async () => {
    const node = frameRef.current;
    if (!node || busy) return;
    setBusy('slide');
    setPaused(true);
    setCapturing(true);
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    try {
      const opts = { pixelRatio: 1080 / node.offsetWidth, cacheBust: true, filter: (n) => !n.classList?.contains('ws-nocap') };
      let url;
      try { url = await toPng(node, opts); } catch { url = await toPng(node, { ...opts, skipFonts: true }); }
      const name = `Preplon Wrap ${r.topic.title.replace(/[^a-z0-9 ]+/gi, ' ').trim()} ${i + 1}.png`;
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
        await navigator.share({ files: [file], title: 'My Preplon Wrap' }).catch(() => {});
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
      }
    } finally {
      setCapturing(false);
      setBusy('');
      setPaused(false);
    }
  };

  const cur = slides[i];
  const light = (c) => [LIME, ORANGE, '#fff'].includes(c);
  const topInk = light(cur.back) ? '#000' : '#fff';
  return (
    <div className="ws" style={{ background: cur.back }}>
      <div className="ws-back-art" aria-hidden="true">
        <SubjectArt subjectId={r.topic.subjectId} w={1920} h={1080} ink={cur.back === '#000' ? LIME : '#000'} op={0.08} seed={`${r.topic.id}bg`} />
      </div>
      <div className="ws-top" style={{ color: topInk }}>
        <span className="ws-brand"><Logo size={30} /><b>Preplon Wrap</b></span>
        <button type="button" className="ws-x" onClick={() => goBack(nav)} aria-label="Close"><Icon name="x" size={22} /></button>
      </div>

      <div ref={frameRef} className={`ws-frame ${capturing ? 'capturing' : ''}`} style={{ background: cur.frame, color: cur.ink }}>
        {cur.art && <SubjectArt subjectId={r.topic.subjectId} w={1080} h={1920} ink={cur.art} op={0.14} seed={`${r.topic.id}${i}`} />}
        <div className="ws-bars ws-nocap">
          {slides.map((_, k) => <div key={k}><span style={{ width: k < i ? '100%' : k === i ? `${(i === last ? 1 : tick) * 100}%` : '0%', background: cur.ink }} /></div>)}
        </div>
        <button type="button" className="ws-x in ws-nocap" onClick={() => goBack(nav)} aria-label="Close" style={{ color: cur.ink }}><Icon name="x" size={22} /></button>

        {cur.final ? (
          <div className="ws-final" key="final">
            <Fit w={1080} h={1920}><CutOut r={r} profile={profile} /></Fit>
          </div>
        ) : (
          <div className="ws-slide" key={i} ref={slideRef}>{cur.body}</div>
        )}

        {paused && !cur.final && !capturing && <span className="ws-paused ws-nocap">Paused</span>}
        {capturing && <div className="ws-mark" style={{ color: cur.ink }}><Logo size={22} /><b>Preplon Wrap</b><span>preplon.com</span></div>}
        {!cur.final && (
          <div className="ws-tap ws-nocap" onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)}>
            <button type="button" aria-label="Previous" onClick={() => setI((x) => Math.max(0, x - 1))} />
            <button type="button" aria-label="Next" onClick={() => setI((x) => Math.min(last, x + 1))} />
          </div>
        )}
        {!cur.final && (
          <button type="button" className="ws-save ws-nocap" style={{ color: cur.ink }} disabled={!!busy} onClick={saveSlide} aria-label="Save this slide as a picture">
            <Icon name={/Android|iPhone|iPad/i.test(navigator.userAgent) ? 'share' : 'download'} size={18} /><span>{busy === 'slide' ? 'Saving' : 'Save'}</span>
          </button>
        )}
        {cur.final && (
          <div className="ws-actions">
            <button type="button" className="btn btn-dark-solid" disabled={!!busy} onClick={() => save('story')}><Icon name="download" size={18} />{busy === 'story' ? 'Saving' : 'Save story'}</button>
            <button type="button" className="btn btn-dark-ghost" disabled={!!busy} onClick={() => save('square')}>{busy === 'square' ? 'Saving' : 'Square'}</button>
            <button type="button" className="btn btn-dark-ghost ws-round" onClick={() => setI(0)} aria-label="Play again" data-tip="Play again"><Icon name="play" size={18} /></button>
          </div>
        )}
      </div>

      {/* The full size pictures, drawn off screen for the PNG files */}
      <div style={{ position: 'fixed', left: -6000, top: 0, pointerEvents: 'none' }} aria-hidden="true">
        <div ref={storyRef}><CutOut r={r} profile={profile} /></div>
        <div ref={squareRef}><CutOut r={r} profile={profile} variant="square" /></div>
      </div>
    </div>
  );
}

/* /wrap/demo?subject=chem&pct=92 shows the Wrap with sample numbers, to check the design. */
function demoResult() {
  const q = new URLSearchParams(window.location.search);
  if (q.get('month')) {
    const subs = ['math', 'phy', 'math', 'chem', 'eng', 'math'];
    const atts = subs.map((sub, k) => ({ status: 'done', subjectId: sub, score: 14 + (k % 4), total: 20, durationSec: 600 + k * 40, xpGained: 90 + k * 10, marks: '11101111110111101111' }));
    return monthResult(atts, { classId: 'SS1', xp: 1480, level: 4, streak: 7 }, '2026-12');
  }
  const asked = q.get('subject') || 'math';
  const subjectId = subjectById(asked) ? asked : 'math';
  const total = 20;
  const score = Math.max(0, Math.min(total, Math.round((Number(q.get('pct') || 85) / 100) * total)));
  const wrong = total - score;
  const misses = new Set(Array.from({ length: wrong }, (_, j) => Math.floor(((j + 0.5) * total) / Math.max(1, wrong))));
  const items = Array.from({ length: total }, (_, k) => ({ id: `q${k}`, correct: !misses.has(k) }));
  const s = subjectById(subjectId);
  const pct = Math.round((score / total) * 100);
  return {
    ...DEMO_RESULT, score, pct, best: pct, items,
    topic: { ...DEMO_RESULT.topic, id: `demo-${subjectId}`, subjectId, title: q.get('title') || (subjectId === 'math' ? 'Quadratic equations' : `${s?.name || 'Subject'} topic`) },
  };
}
