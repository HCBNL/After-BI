/*
 * Log in, sign up and password reset, in Preplon lime.
 *
 * Laptop: a full brand colour panel on the left with the turning petals and a short welcome,
 * the form on the right on a dark page with faint petals. Phone: the form alone, logo at the top.
 * Every screen fits one view and never scrolls: sign up is split into three short steps.
 * Clean forms: the title, the fields with their icons, Forgot password and one button.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Dropdown, Logo } from '../components/ui';
import Icon from '../components/Icons';
import PetalBackdrop from '../components/brand/PetalBackdrop';
import { CLASSES } from '../data/catalog';
import { TRACKS, classAges, yearName } from '../data/curricula';
import { WORLD } from '../data/countries';
import { API_URL } from '../lib/apiUrl';
import { isPlayApp } from '../lib/site';
import Flag from '../components/Flag';
import NeonMark from '../components/NeonMark';

const COPY = {
  login: ['Welcome back', 'Your topics, scores and progress, right where you left them.'],
  signup: ['Prepare to pass', 'Study every topic with worked examples, then test yourself until you pass.'],
  reset: ['Locked out?', 'We will send a link to your email so you can set a new password.'],
  install: ['On your home screen', 'Preplon opens full screen, like any app, with your account and scores.'],
};

/** The shared page layout: lime brand panel on laptops, the form on a dark page with petals. Also used by Install. */
export function Frame({ kind, swap, children }) {
  const [big, line] = COPY[kind];
  const year = new Date().getFullYear();
  return (
    <div className="authx">
      <aside className="authx-brand">
        <PetalBackdrop />
        <Link to="/" className="word" aria-label="Preplon home"><NeonMark size={54} />Preplon</Link>
        <div style={{ paddingBottom: 40 }}>
          <h2>{big}<span>.</span></h2>
          <p>{line}</p>
        </div>
      </aside>
      <main className="authx-main">
        <PetalBackdrop />
        <div className="authx-top">
          <Link to="/" className="phone-logo" aria-label="Preplon home"><Logo size={40} withName /></Link>
          {swap}
        </div>
        <div className="authx-center"><div className="authx-box">{children}</div></div>
        <footer className="authx-foot">
          <nav><Link to="/terms">Terms</Link><Link to="/privacy">Privacy</Link>{!isPlayApp() && <Link to="/refunds">Refunds</Link>}</nav>
          <p>© {year} GETSCHOOL TECHNOLOGY LTD. Preplon is a Getschool product.</p>
        </footer>
      </main>
    </div>
  );
}

function Field({ icon, children }) {
  return <div className="ifield"><Icon name={icon} size={18} />{children}</div>;
}

function Err({ children }) {
  return children ? <div className="authx-err" role="alert"><Icon name="info" size={16} style={{ flexShrink: 0, marginTop: 1 }} />{children}</div> : null;
}

function Password({ value, onChange, placeholder = 'Password', auto = 'current-password', min }) {
  const [show, setShow] = useState(false);
  return (
    <Field icon="lock">
      <input type={show ? 'text' : 'password'} value={value} onChange={onChange} placeholder={placeholder} autoComplete={auto} minLength={min} required style={{ paddingRight: 48 }} />
      <button type="button" className="eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}><Icon name={show ? 'eyeOff' : 'eye'} size={18} /></button>
    </Field>
  );
}

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await login(email, pw);
      nav(loc.state?.from || '/', { replace: true });
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Frame kind="login" swap={<Link to="/signup" className="swap">Create account</Link>}>
      <h1>Log in to Preplon</h1>
      {new URLSearchParams(loc.search).get('deleted') === '1' && <p style={{ margin: '-6px 0 14px', opacity: 0.8 }}>Your account has been deleted.</p>}
      <form onSubmit={submit}>
        <Err>{err}</Err>
        <Field icon="mail"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" autoComplete="email" autoFocus required /></Field>
        <Password value={pw} onChange={(e) => setPw(e.target.value)} />
        <div className="authx-row"><Link to="/reset" state={{ email }}>Forgot password?</Link></div>
        <button className="authx-btn" disabled={busy}>{busy ? 'Logging in' : 'Log in'}{!busy && <Icon name="arrow" size={18} />}</button>
      </form>
    </Frame>
  );
}

/**
 * Sign up in three short steps so it always fits one screen:
 *   1 who you are (role, name, country)   2 your login (email, password)   3 your curriculum and class (phone, school)
 * When the person is already signed in but has no profile yet (finishing), step 2 is skipped.
 */
// A first guess at the country from the device's time zone, before the connection check answers. Outside Nigeria the
// guess must never be Nigeria, or someone abroad would be priced in Naira.
const ZONE_COUNTRY = { 'Africa/Lagos': 'NG', 'Europe/London': 'GB', 'Africa/Accra': 'GH', 'Europe/Dublin': 'IE', 'Asia/Dubai': 'AE', 'America/Toronto': 'CA', 'America/Vancouver': 'CA', 'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US', 'Africa/Johannesburg': 'ZA', 'Africa/Nairobi': 'KE' };
function guessCountry() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (ZONE_COUNTRY[zone]) return ZONE_COUNTRY[zone];
    if (/^America\//.test(zone)) return 'US';
    if (/^Europe\//.test(zone)) return 'GB';
  } catch { /* no time zone */ }
  return 'NG';
}

export function Signup({ finishing = false }) {
  const { register, completeProfile, logout, user } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState(() => ({ role: 'student', name: '', country: guessCountry(), phone: '', email: '', password: '', classId: '', school: '', curriculum: '' }));
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e?.target ? e.target.value : e }));
  const country = WORLD.some((c) => c.code === f.country) ? f.country : 'NG';
  const dial = WORLD.find((c) => c.code === country)?.dial;
  const touched = useRef(false);

  // Suggest the country the visitor is in (a guess from their connection; they can change it)
  useEffect(() => {
    if (!API_URL) return undefined;
    let alive = true;
    fetch(`${API_URL}/geo`).then((r) => r.json()).then((g) => {
      if (alive && !touched.current && WORLD.some((c) => c.code === g?.country)) setF((p) => ({ ...p, country: g.country }));
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const steps = finishing ? [1, 3] : [1, 2, 3];
  const at = steps.indexOf(step);
  const last = at === steps.length - 1;
  const teacher = f.role === 'teacher';
  // Students in Nigeria start on the Nigerian curriculum and everyone else on the Blend, until they choose
  const curriculum = f.curriculum || (country === 'NG' ? 'ng' : 'blend');

  const next = async (e) => {
    e.preventDefault();
    setErr('');
    if (step === 1 && f.name.trim().length < 2) return setErr('Type your full name.');
    if (step === 2 && f.password.length < 6) return setErr('Use at least 6 characters for your password.');
    if (!last) { setStep(steps[at + 1]); return; }
    if (!f.classId) return setErr(teacher ? 'Choose the class you teach most.' : 'Choose your class.');
    setBusy(true);
    const details = { role: f.role, name: f.name.trim(), country, phone: f.phone, classId: f.classId, school: f.school, curriculum };
    try {
      if (finishing) await completeProfile(details);
      else await register({ ...details, email: f.email, password: f.password });
      nav('/', { replace: true });
    } catch (e2) {
      setErr(e2.message);
      if (!finishing && /email|password/i.test(e2.message || '')) setStep(2);
    } finally {
      setBusy(false);
    }
  };

  const title = { 1: finishing ? 'Finish your account' : 'Create your account', 2: 'Your login', 3: teacher ? 'What you teach' : 'Your curriculum and class' }[step];

  return (
    <Frame kind="signup" swap={finishing ? <button type="button" className="swap" onClick={logout} style={{ fontWeight: 800, fontSize: 14, padding: '10px 18px', borderRadius: 999, background: '#fff', color: '#0b0b0b' }}>Log out</button> : <Link to="/login" className="swap">Log in</Link>}>
      <div className="authx-step" aria-label={`Step ${at + 1} of ${steps.length}`}>
        {steps.map((s, i) => <i key={s} className={i <= at ? 'on' : ''} />)}
        <span style={{ marginLeft: 6 }}>Step {at + 1} of {steps.length}</span>
      </div>
      <h1>{title}</h1>
      {finishing && step === 1 && <p className="authx-note" style={{ marginTop: -12 }}>Signed in as {user?.email}</p>}
      <form onSubmit={next}>
        <Err>{err}</Err>
        {step === 1 && (
          <>
            <Field icon="user"><Dropdown value={f.role} onChange={set('role')} options={[{ value: 'student', label: 'I am a student' }, { value: 'teacher', label: 'I am a teacher' }]} /></Field>
            <Field icon="user"><input value={f.name} onChange={set('name')} placeholder="Full name" autoComplete="name" autoFocus required /></Field>
            <Field icon="globe">
              <Dropdown value={country} onChange={(v) => { touched.current = true; setF((p) => ({ ...p, country: v?.target ? v.target.value : v })); }} options={WORLD.map((c) => ({ value: c.code, label: c.name }))} />
            </Field>
            <p className="authx-note" style={{ marginTop: -6 }}>The country you live in. Prices are in Naira in Nigeria and US dollars everywhere else.</p>
          </>
        )}
        {step === 2 && (
          <>
            <Field icon="mail"><input type="email" value={f.email} onChange={set('email')} placeholder="Email address (you log in with this)" autoComplete="email" autoFocus required /></Field>
            <Password value={f.password} onChange={set('password')} placeholder="Password (6 or more characters)" auto="new-password" min={6} />
          </>
        )}
        {step === 3 && (
          <>
            <Field icon="globe">
              <Dropdown label="Curriculum your school follows" value={curriculum} onChange={set('curriculum')}
                options={TRACKS.map((t) => ({ value: t.id, label: t.id === 'blend' ? 'Blend of all three' : t.long, hint: t.exams, icon: <Flag id={t.id} size={14} /> }))} />
            </Field>
            <Field icon="cap"><Dropdown label={teacher ? 'Class you teach most' : 'Your class'} value={f.classId} onChange={set('classId')} placeholder={teacher ? 'Class you teach most' : 'Your class'}
              options={CLASSES.map((c) => ({ value: c.id, label: yearName(c.id), hint: `Same as ${c.id} · ${classAges(c.id)}` }))} /></Field>
            <Field icon="phone"><input value={f.phone} onChange={set('phone')} placeholder={`Phone number, e.g. ${dial === '+' ? '+44 7700 900123' : dial + ' 801 234 5678'}`} inputMode="tel" autoComplete="tel" required /></Field>
            <Field icon="school"><input value={f.school} onChange={set('school')} placeholder="School (optional)" /></Field>
            <p className="authx-note">By signing up you agree to the <Link to="/terms" target="_blank">Terms</Link> and <Link to="/privacy" target="_blank">Privacy Policy</Link> of GETSCHOOL TECHNOLOGY LTD, which operates Preplon.</p>
          </>
        )}
        <div className={at > 0 ? 'authx-pair' : ''}>
          {at > 0 && <button type="button" className="authx-btn ghost" style={{ width: 56, padding: 0 }} onClick={() => { setErr(''); setStep(steps[at - 1]); }} aria-label="Back"><Icon name="back" size={20} /></button>}
          <button className="authx-btn" disabled={busy}>{busy ? 'Saving' : last ? (finishing ? 'Finish' : 'Create account') : 'Continue'}{!busy && <Icon name="arrow" size={18} />}</button>
        </div>
      </form>
    </Frame>
  );
}

export function Reset() {
  const { resetPassword } = useAuth();
  const loc = useLocation();
  const [email, setEmail] = useState(loc.state?.email || '');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await resetPassword(email);
      setDone(true);
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Frame kind="reset" swap={<Link to="/login" className="swap">Log in</Link>}>
      <h1>Reset your password</h1>
      {done ? (
        <>
          <div className="authx-ok">If {email} has an account, a reset link is on its way. Check spam too.</div>
          <Link to="/login" className="authx-btn">Back to log in</Link>
        </>
      ) : (
        <form onSubmit={submit}>
          <Err>{err}</Err>
          <Field icon="mail"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" autoComplete="email" autoFocus required /></Field>
          <button className="authx-btn" disabled={busy}>{busy ? 'Sending' : 'Send reset link'}</button>
        </form>
      )}
    </Frame>
  );
}
