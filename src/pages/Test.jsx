import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Empty, Info, Loader, Modal, Ring, Toggle } from '../components/ui';
import Icon from '../components/Icons';
import { FREE_PER_TOPIC, FREE_TOTAL, PASS_MARK, classById, subjectById, subjectName } from '../data/catalog';
import { EXAM_FILTERS } from '../data/curricula';
import { auth, call } from '../lib/firebase';
import { useTopic } from '../lib/hooks';
import { Diagram, Rich } from '../lib/rich';
import { GetAccess } from '../components/Checkout';
import { isPlayApp } from '../lib/site';
import { TestSetupSkeleton, TestSkeleton } from '../components/Skeleton';

const KEYS = ['A', 'B', 'C', 'D'];
const OPEN_TEST_HOURS = 12;
const openKey = (topicId) => `preplon.test.${topicId}`;

/* A running test is kept on the device, so a dropped connection, a reload or a trip to another page never
   loses it: coming back to the topic's test page resumes it with the answers already given. */
function loadOpenTest(topicId) {
  try {
    const t = JSON.parse(localStorage.getItem(openKey(topicId)));
    if (!t || !t.attemptId || t.uid !== auth.currentUser?.uid) return null;
    if (Date.now() - t.startedAt > OPEN_TEST_HOURS * 3600 * 1000) { localStorage.removeItem(openKey(topicId)); return null; }
    return t;
  } catch { return null; }
}
function saveOpenTest(topicId, t) {
  try { localStorage.setItem(openKey(topicId), JSON.stringify({ ...t, uid: auth.currentUser?.uid })); } catch { /* storage full or blocked */ }
}
function clearOpenTest(topicId) {
  try { localStorage.removeItem(openKey(topicId)); } catch { /* ignore */ }
}
function toTop() {
  document.querySelector('main.main')?.scrollTo(0, 0);
  window.scrollTo(0, 0);
}

/** true while the browser has a connection; follows the online and offline events. */
function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function Test() {
  const { topicId } = useParams();
  const topic = useTopic(topicId);
  const { paid, isAdmin } = useAuth();
  const [test, setTest] = useState(() => loadOpenTest(topicId));
  const [stage, setStage] = useState(() => (test ? 'run' : 'setup'));
  const [count, setCount] = useState(10);
  const [timed, setTimed] = useState(true);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState('');
  const [limitHit, setLimitHit] = useState(false);
  const full = paid || isAdmin;

  const start = async () => {
    setErr('');
    setStage('loading');
    try {
      const t = await call('drawTest', { topicId, count });
      const fresh = { ...t, timed, startedAt: Date.now() };
      saveOpenTest(topicId, fresh);
      setTest(fresh);
      setStage('run');
      toTop();
    } catch (e) {
      if (e.code === 'limit') setLimitHit(true);
      setErr(e.code === 'limit' && isPlayApp() ? 'You have used your free questions.' : e.message);
      setStage('setup');
    }
  };

  if (topic === undefined) return <TestSetupSkeleton />;
  if (topic === null) return <Empty title="Topic not found" />;

  if (stage === 'run' && test) {
    return <Runner test={test} onDone={(r) => { clearOpenTest(topicId); if (r) { setResult(r); setStage('result'); } else { setTest(null); setStage('setup'); } toTop(); }} />;
  }
  if (stage === 'result' && result) {
    return <Results result={result} onAgain={() => { clearOpenTest(topicId); setResult(null); setTest(null); setErr(''); setStage('setup'); toTop(); }} />;
  }

  if (stage === 'loading') return <TestSkeleton />;

  const options = [5, 10, 20, 30, 50];
  const max = full ? 50 : FREE_PER_TOPIC;
  return (
    <div className="test-wrap">
      <Link to={`/topic/${topicId}`} className="hint" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name="back" size={16} />{topic.title}</Link>
      <h1 style={{ fontSize: 36, fontWeight: 900, margin: '12px 0 6px' }}>Take a test</h1>
      <p className="hint">{subjectName(subjectById(topic.subjectId), undefined)} · {classById(topic.classId)?.name} · objective questions, options A to D</p>
      <ExamLine topic={topic} />

      <h3 style={{ marginTop: 28, fontSize: 16 }}>How many questions?</h3>
      <div className="count-grid">
        {options.map((n) => (
          <button key={n} className={count === n ? 'on' : ''} disabled={n > max} onClick={() => setCount(n)}>{n}</button>
        ))}
      </div>
      {!full && <p className="hint">Free plan<Info title="Free plan" icon="lock">Up to {FREE_PER_TOPIC} questions per topic and {FREE_TOTAL} in total. Full access opens them all.</Info>{!isPlayApp() && ' · '}<GetAccess className="link" /></p>}
      <div style={{ margin: '20px 0 28px' }}>
        <Toggle on={timed} onClick={() => setTimed((t) => !t)} label={`Timer on (${fmt(count * 72)} for ${count} questions)`} />
      </div>
      {err && <div className="err"><Icon name="info" size={16} />{err}</div>}
      {limitHit && <GetAccess className="btn btn-white" style={{ marginRight: 12 }} />}
      <button className="btn btn-accent" onClick={start} disabled={stage === 'loading'}>
        {stage === 'loading' ? 'Preparing your test' : <><Icon name="play" size={18} />Start test</>}
      </button>
    </div>
  );
}

export function Runner({ test, onDone }) {
  const storeKey = `preplon.attempt.${test.attemptId}`;
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState(() => {
    try { return JSON.parse(localStorage.getItem(storeKey)) || {}; } catch { return {}; }
  });
  const timeLeft = useCallback(() => test.timeLimitSec - Math.floor((Date.now() - test.startedAt) / 1000), [test]);
  const [left, setLeft] = useState(timeLeft);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [err, setErr] = useState('');
  const [already, setAlready] = useState(false);
  const submittedRef = useRef(false);
  const online = useOnline();
  const q = test.questions[i];
  const total = test.questions.length;
  const answered = Object.keys(answers).length;
  const skipped = test.questions.map((qq, k) => (answers[qq.id] == null ? k : -1)).filter((k) => k >= 0);

  useEffect(() => {
    try { localStorage.setItem(storeKey, JSON.stringify(answers)); } catch { /* storage full or blocked */ }
  }, [answers, storeKey]);

  const [tries, setTries] = useState(0);
  const [slow, setSlow] = useState(false);

  const submit = useCallback(async () => {
    if (submittedRef.current) return;
    // No connection: keep the answers on the device and mark the test the moment the connection is back
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { setWaiting(true); return; }
    submittedRef.current = true;
    setBusy(true);
    setSlow(false);
    setErr('');
    const slowTimer = setTimeout(() => setSlow(true), 8000);
    try {
      const durationSec = Math.min(Math.round((Date.now() - test.startedAt) / 1000), test.timed ? test.timeLimitSec : Infinity);
      const r = await call('submitTest', { attemptId: test.attemptId, answers, durationSec }, { retries: 4 });
      // A result without its questions means the reply did not arrive whole: try again
      if (!r || !Array.isArray(r.items)) throw Object.assign(new Error('network'), { code: 'network' });
      try { localStorage.removeItem(storeKey); } catch { /* ignore */ }
      setWaiting(false);
      onDone(r);
    } catch (e) {
      submittedRef.current = false;
      setBusy(false);
      if (e.code === 'network' || e.code === 'busy' || e.code === 'conflict') { setWaiting(true); setTries((t) => t + 1); return; }
      if (e.code === 'done') { setAlready(true); return; }
      if (e.code === 'missing') { setErr('This test has expired. Your answers could not be marked; please start a new test.'); return; }
      setErr(`${e.message} Your answers are kept on this device; tap Submit again.`);
    } finally {
      clearTimeout(slowTimer);
    }
  }, [answers, onDone, storeKey, test]);

  // Waiting to be marked: try again a few seconds after the connection is back (never in a tight loop)
  useEffect(() => {
    if (!online || !waiting || submittedRef.current) return undefined;
    const t = setTimeout(submit, tries ? Math.min(15000, 3000 * tries) : 800);
    return () => clearTimeout(t);
  }, [online, waiting, submit, tries]);

  // The clock runs from the moment the test started, so it stays right after a reload or a sleep
  useEffect(() => {
    if (!test.timed) return undefined;
    const t = setInterval(() => setLeft(timeLeft()), 1000);
    return () => clearInterval(t);
  }, [test.timed, timeLeft]);
  useEffect(() => { if (test.timed && left <= 0 && !waiting) submit(); }, [left, test.timed, submit, waiting]);

  useEffect(() => {
    const onKey = (e) => {
      const k = e.key.toUpperCase();
      const idx = KEYS.indexOf(k);
      if (idx >= 0 && idx < q.options.length) setAnswers((a) => ({ ...a, [q.id]: idx }));
      if (e.key === 'ArrowRight') setI((x) => Math.min(total - 1, x + 1));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [q, total]);

  if (busy) {
    return (
      <div className="test-wrap" style={{ textAlign: 'center' }}>
        <h2 style={{ marginTop: 60 }}>Marking your test</h2>
        <Loader />
        {slow && <p className="hint" style={{ maxWidth: 380, margin: '0 auto' }}>The connection is slow. Your answers are safe on this device; keep this page open.</p>}
      </div>
    );
  }
  if (already) {
    return (
      <div className="test-wrap">
        <Empty title="This test is already marked">Your score is saved. Open Your progress to see it, or take a new test.</Empty>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginTop: 16 }}>
          <Link to="/library" className="btn btn-white">Your progress</Link>
          <button className="btn btn-accent" onClick={() => onDone(null)}>Take a new test</button>
        </div>
      </div>
    );
  }

  return (
    <div className="test-wrap">
      <div className="test-top">
        <span>{test.topic.title}</span>
        <span style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          {test.timed && <span style={{ display: 'flex', gap: 6, alignItems: 'center', color: left < 60 ? 'var(--danger)' : 'var(--text)' }}><Icon name="clock" size={16} />{fmt(Math.max(0, left))}</span>}
          <span>{i + 1} / {total}</span>
        </span>
      </div>
      <div className="progress-line"><span style={{ width: `${(answered / total) * 100}%` }} /></div>
      {(!online || waiting) && (
        <div className="err" style={{ marginTop: 12, background: 'rgba(255,255,255,.06)', color: 'var(--text)' }}>
          <Icon name="info" size={16} />
          {online
            ? (
              <span style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', flex: 1 }}>
                <span style={{ flex: 1, minWidth: 180 }}>{tries > 1 ? 'The connection is weak. Your answers are safe; we keep trying to mark your test.' : 'Marking your test now.'}</span>
                <button type="button" className="pill" style={{ width: 'auto', height: 34 }} onClick={submit}>Try now</button>
              </span>
            )
            : waiting
              ? 'You are offline. Your answers are kept on this device and your test will be marked as soon as the connection is back.'
              : 'You are offline. Keep answering: your answers are kept on this device.'}
        </div>
      )}
      <div className="qcard">
        <Rich as="div" className="qstem" text={q.stem} />
        <Diagram svg={q.svg} />
        {q.options.map((o, k) => (
          <button key={k} className={`opt ${answers[q.id] === k ? 'sel' : ''}`} onClick={() => setAnswers((a) => ({ ...a, [q.id]: k }))}>
            <span className="k">{KEYS[k]}</span>
            <Rich text={o} />
          </button>
        ))}
        <div className="test-nav">
          <button className="btn btn-ghost" disabled={i === 0} onClick={() => setI(i - 1)}>Previous</button>
          {i < total - 1 ? (
            <button className="btn btn-white" onClick={() => setI(i + 1)}>Next</button>
          ) : (
            <button className="btn btn-accent" onClick={() => (answered < total ? setConfirm(true) : submit())}>Submit</button>
          )}
        </div>
      </div>
      <div className="qpanel">
        <div className="qpanel-head">
          <b>{answered} of {total} answered</b>
          <span className="qkey"><i className="done" />Answered<i />Not answered</span>
        </div>
        <div className="qpanel-row">
          <div className="qmap" aria-label="Questions">
            {test.questions.map((qq, k) => {
              const done = answers[qq.id] != null;
              return (
                <button key={qq.id} type="button" className={`${done ? 'done' : ''} ${k === i ? 'cur' : ''}`} onClick={() => setI(k)}
                  aria-label={`Question ${k + 1}, ${done ? 'answered' : 'not answered'}`} aria-current={k === i ? 'step' : undefined}>{k + 1}</button>
              );
            })}
          </div>
          <button type="button" className="btn btn-accent qsubmit" onClick={() => (answered < total ? setConfirm(true) : submit())}>
            <Icon name="check" size={18} />Submit test
          </button>
        </div>
      </div>
      {err && <div className="err" style={{ marginTop: 12 }}>{err}</div>}
      {confirm && (
        <Modal title="Submit now?" onClose={() => setConfirm(false)} actions={<>
          <button className="btn btn-ghost" onClick={() => setConfirm(false)}>Keep going</button>
          <button className="btn btn-accent" onClick={() => { setConfirm(false); submit(); }}>Submit</button>
        </>}>
          You have answered {answered} of {total} questions. Unanswered questions are marked wrong.
          {skipped.length > 0 && (
            <div className="qskipped">
              <span>Not answered yet:</span>
              {skipped.map((k) => <button key={k} type="button" onClick={() => { setI(k); setConfirm(false); }}>{k + 1}</button>)}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

export function Results({ result, onAgain }) {
  const nav = useNavigate();
  const [open, setOpen] = useState(() => Object.fromEntries(result.items.filter((x) => !x.correct).slice(0, 1).map((x) => [x.id, true])));
  const [all, setAll] = useState(false);
  const [onlyWrong, setOnlyWrong] = useState(false);
  const subject = subjectById(result.topic.subjectId);
  const items = onlyWrong ? result.items.filter((x) => !x.correct) : result.items;
  return (
    <>
      <div className="hero" style={{ background: `linear-gradient(180deg, ${result.passed ? '#2b6e1a' : subject?.color || '#333'} 0%, #121212 100%)`, minHeight: 280 }}>
        <div style={{ position: 'relative' }}>
          <Ring value={result.pct} size={170} stroke={12} color={result.passed ? 'var(--good)' : 'var(--accent)'} />
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 40, fontWeight: 900 }}>{result.pct}%</div>
        </div>
        <div>
          <div className="kind">Test result</div>
          <h1 style={{ fontSize: 'clamp(28px, 5vw, 64px)' }}>{result.passed ? 'You passed this topic' : `Keep going, ${PASS_MARK}% passes`}</h1>
          <div className="meta"><b>{result.topic.title}</b> · {result.score} of {result.total} correct · best {result.best}%</div>
        </div>
      </div>
      <div className="hero-wash">
        <div className="action-row" style={{ flexWrap: 'wrap', gap: 12 }}>
          <button className="btn btn-accent" onClick={() => nav('/wrap', { state: { result } })}><Icon name="sparkle" size={18} />See your Wrap</button>
          <button className="btn btn-ghost" onClick={onAgain}>Take another test</button>
          <Link to={`/topic/${result.topic.id}`} className="btn btn-ghost">Back to lesson</Link>
        </div>
        <div className="stat-row">
          <div className="stat"><div className="v">{result.score}/{result.total}</div><div className="l">Correct</div></div>
          <div className="stat"><div className="v">{fmt(result.durationSec || 0)}</div><div className="l">Time taken</div></div>
          <div className="stat"><div className="v">+{result.xpGained}</div><div className="l">XP earned</div></div>
          <div className="stat"><div className="v">{result.level}</div><div className="l">{result.levelUp ? 'New level' : 'Level'}</div></div>
          <div className="stat"><div className="v">{result.streak}</div><div className="l">Day streak</div></div>
        </div>

        <div className="section-head" style={{ alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <h2>Corrections</h2>
          <span style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
            <Toggle on={onlyWrong} onClick={() => setOnlyWrong((v) => !v)} label="Only wrong ones" />
            <Toggle on={all} onClick={() => setAll((v) => !v)} label="Show all workings" />
          </span>
        </div>
        {items.map((it) => {
          const n = result.items.indexOf(it) + 1;
          const isOpen = all || open[it.id];
          return (
            <div key={it.id} className="result-item">
              <div className="result-head">
                <span className="mark" style={{ background: it.correct ? 'var(--good)' : 'var(--danger)' }}>{it.correct ? '✓' : '✕'}</span>
                <div style={{ flex: 1 }}>
                  <div className="hint" style={{ fontSize: 12, fontWeight: 700 }}>Question {n}</div>
                  <Rich as="div" text={it.stem} />
                </div>
              </div>
              <Diagram svg={it.svg} />
              <div style={{ marginTop: 12 }}>
                {it.options.map((o, k) => (
                  <div key={k} className={`opt ${k === it.correctIndex ? 'right' : k === it.chosen ? 'wrong' : ''}`} style={{ cursor: 'default' }}>
                    <span className="k">{KEYS[k]}</span><Rich text={o} />
                    {k === it.chosen && <span className="chip" style={{ marginLeft: 'auto' }}>Your answer</span>}
                  </div>
                ))}
                {it.chosen < 0 && <div className="hint">Not answered</div>}
              </div>
              <Toggle on={!!isOpen} onClick={() => setOpen((o) => ({ ...o, [it.id]: !o[it.id] }))} label="Show working" />
              {isOpen && <Rich as="div" className="working" text={it.working || 'No working recorded.'} />}
            </div>
          );
        })}
      </div>
    </>
  );
}

/** The exams this topic helps with, in the student's track: "Helps with: IGCSE · GCSE". */
function ExamLine({ topic }) {
  const { track } = useAuth();
  const ks = (track === 'blend' ? ['ng', 'cam', 'uk'] : [track]).filter((k) => (topic.cur || ['ng']).includes(k));
  const exams = EXAM_FILTERS.filter((x) => x.classes.includes(topic.classId) && (ks.includes(x.track) || (x.track === 'both' && ks.some((k) => k !== 'ng'))));
  if (!exams.length) return null;
  return (
    <div className="course-line" style={{ marginTop: 10 }}>
      {exams.map((x) => <span key={x.id} className="cur-pill" style={{ cursor: 'default', height: 30 }}>{x.label}</span>)}
      <Info title="Exam practice" icon="doc">Original Preplon questions in the style of these exams. Not past papers, and not endorsed by any exam board.</Info>
    </div>
  );
}
