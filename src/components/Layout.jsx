import { classAges } from '../data/curricula';
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import Icon from './Icons';
import { setLiveSubjects, setPreviewAll } from '../lib/track';
import { Cover, Dropdown, Loader, Logo, Ring } from './ui';
import { useAuth } from '../context/AuthContext';
import { CLASSES, classById, subjectById, subjectsForClass, subjectName } from '../data/catalog';
import { useProgress, useSettings } from '../lib/hooks';
import { isStandalone } from '../lib/install';
import { isPlayApp } from '../lib/site';
import { canGoBack, canGoForward, goBack, goForward, recordLocation } from '../lib/appHistory';
import { CheckoutProvider, useCheckout } from './Checkout';
import NoticePopup from './NoticePopup';
import SupportSheet from './Support';

export default function Layout() {
  const { profile, isAdmin } = useAuth();
  const progress = useProgress(profile?.id, 300);
  // New subjects show to students once the owner marks them live; staff always see them, to review them
  const settings = useSettings();
  setLiveSubjects(settings.liveSubjects);
  setPreviewAll(isAdmin);
  const mainRef = useRef(null);
  const [solid, setSolid] = useState(false);
  const loc = useLocation();
  const navType = useNavigationType();
  const hideNow = loc.pathname.includes('/test');

  // A layout effect, so the record is written before the top bar (a child) redraws its arrows
  useLayoutEffect(() => {
    recordLocation(loc.pathname + loc.search, navType);
  }, [loc.key, loc.pathname, loc.search, navType]);

  useEffect(() => {
    const onWin = () => setSolid(window.scrollY > 40);
    window.addEventListener('scroll', onWin);
    return () => window.removeEventListener('scroll', onWin);
  }, []);

  return (
    <CheckoutProvider>
      <div className={`shell ${hideNow ? 'no-nowbar' : ''}`}>
        <GlobalBar />
        <Rail />
        <main className="main panel" ref={mainRef} data-scroll-root onScroll={(e) => setSolid(e.currentTarget.scrollTop > 40)}>
          <TopBar solid={solid} />
          <div className="main-inner">
            <StudentViewBar />
            <NoticePopup />
            <Suspense fallback={<Loader page />}><Outlet context={{ progress }} /></Suspense>
          </div>
        </main>
        <SubjectsPanel progress={progress} />
        {!hideNow && <NowBar progress={progress} />}
        <MobileNav />
      </div>
    </CheckoutProvider>
  );
}

/*
 * Laptop layout in three columns:
 *   left   a narrow rail of menu icons
 *   centre the wide main screen where lessons, tests and pictures are studied
 *   right  the subjects list, large and easy to reach, with the class chosen from a dropdown
 * On a phone the rail and the subjects panel give way to the floating dock.
 */
function Rail() {
  const { isAdmin } = useAuth();
  const items = [
    { to: '/', icon: 'homeLine', label: 'Home', end: true },
    { to: '/search', icon: 'search', label: 'Search' },
    { to: '/library', icon: 'library', label: 'Your progress' },
    { to: '/academy', icon: 'cap', label: 'Preplon Academy' },
    { to: '/profile', icon: 'user', label: 'Profile' },
  ];
  if (isAdmin) items.push({ to: '/admin', icon: 'sliders', label: 'Owner console' });
  return (
    <nav className="rail panel" aria-label="Main">
      <Link to="/" className="rail-logo" aria-label="Preplon home"><Logo size={36} /></Link>
      {items.map((it) => (
        <NavLink key={it.to} to={it.to} end={it.end} aria-label={it.label}>
          <Icon name={it.icon} size={24} />
          <span className="rail-tip">{it.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

function SubjectsPanel({ progress }) {
  const { profile } = useAuth();
  const loc = useLocation();
  const fromUrl = loc.pathname.match(/^\/class\/([A-Z0-9]+)\//)?.[1];
  const [classId, setClassId] = useState(profile?.classId || 'JS1');
  useEffect(() => { if (fromUrl) setClassId(fromUrl); }, [fromUrl]);
  const subjects = subjectsForClass(classId);
  const stats = (sid) => {
    const items = (progress || []).filter((p) => p.classId === classId && p.subjectId === sid);
    return { studied: items.filter((p) => p.studied).length, passed: items.filter((p) => p.passed).length };
  };
  return (
    <aside className="subjects-panel panel" aria-label="Subjects">
      <div className="sp-head">
        <h2>Subjects</h2>
        <div className="sp-class"><Dropdown value={classId} onChange={setClassId} options={CLASSES.map((c) => ({ value: c.id, label: c.name, hint: classAges(c.id) }))} /></div>
      </div>
      <div className="sp-list">
        {subjects.map((s) => {
          const st = stats(s.id);
          return (
            <NavLink key={s.id} to={`/class/${classId}/${s.id}`} className={({ isActive }) => `sp-item ${isActive ? 'active' : ''}`}>
              <Cover subjectId={s.id} size={56} label={false} />
              <div style={{ minWidth: 0 }}>
                <div className="t">{subjectName(s, profile?.country)}</div>
                <div className="s">{st.passed ? `${st.passed} passed` : st.studied ? `${st.studied} studied` : `${classById(classId)?.name} · not started`}</div>
              </div>
            </NavLink>
          );
        })}
      </div>
    </aside>
  );
}

/** The person's picture in a true circle (initial when there is no photo), with a lime ring showing level progress. */
export function Avatar({ size = 36, ring = true }) {
  const { profile } = useAuth();
  const pct = levelPct(profile?.xp);
  const r = size / 2 + 3;
  const c = 2 * Math.PI * r;
  return (
    <span className="avatar-x" style={{ width: size + 8, height: size + 8 }}>
      {ring && (
        <svg width={size + 8} height={size + 8} viewBox={`0 0 ${size + 8} ${size + 8}`} aria-hidden>
          <circle cx={size / 2 + 4} cy={size / 2 + 4} r={r} fill="none" stroke="#2f2f2f" strokeWidth="3" />
          <circle cx={size / 2 + 4} cy={size / 2 + 4} r={r} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round"
            strokeDasharray={`${(c * Math.max(pct, 4)) / 100} ${c}`} transform={`rotate(-90 ${size / 2 + 4} ${size / 2 + 4})`} />
        </svg>
      )}
      <span className="face" style={{ width: size, height: size, fontSize: size * 0.42 }}>
        {profile?.photoURL ? <img src={profile.photoURL} alt="" /> : (profile?.name || '?').slice(0, 1).toUpperCase()}
      </span>
    </span>
  );
}

/** The account menu behind the avatar: profile, progress, academy, full access, owner section, log out. */
function AccountMenu() {
  const { paid, isAdmin, logout, profile } = useAuth();
  const nav = useNavigate();
  const checkout = useCheckout();
  const [menu, setMenu] = useState(false);
  const [help, setHelp] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setMenu(false);
    const esc = (e) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('pointerdown', close);
    window.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); window.removeEventListener('keydown', esc); };
  }, []);
  const go = (to) => { setMenu(false); nav(to); };
  return (
    <div style={{ position: 'relative' }} ref={ref}>
      <button className="avatar-btn" onClick={() => setMenu((m) => !m)} aria-label="Account menu" aria-haspopup="menu" aria-expanded={menu}><Avatar /></button>
      {menu && (
        <div className="app-menu acct-menu" role="menu">
          <div className="app-menu-head"><b>{profile?.name}</b><span>{paid ? 'Full access' : 'Free plan'} · Level {profile?.level || 1}</span></div>
          <button role="menuitem" onClick={() => go('/profile')}><Icon name="user" size={18} />Profile</button>
          <button role="menuitem" onClick={() => go('/library')}><Icon name="bolt" size={18} />Your progress</button>
          <button role="menuitem" onClick={() => go('/academy')}><Icon name="cap" size={18} />Preplon Academy</button>
          {!isPlayApp() && <button role="menuitem" onClick={() => { setMenu(false); checkout.open(); }}><Icon name="crown" size={18} />{paid ? 'Add more time' : 'Get full access'}</button>}
          {!isStandalone() && !isPlayApp() && <button role="menuitem" onClick={() => go('/install')}><Icon name="download" size={18} />Install the app</button>}
          <button role="menuitem" onClick={() => { setMenu(false); setHelp(true); }}><Icon name="chat" size={18} />Help and support</button>
          {isAdmin && <button role="menuitem" onClick={() => go('/admin')}><Icon name="sliders" size={18} />Owner console</button>}
          <hr />
          <button role="menuitem" className="danger" onClick={() => { setMenu(false); logout(); }}><Icon name="logout" size={18} />Log out</button>
        </div>
      )}
      {help && <SupportSheet onClose={() => setHelp(false)} />}
    </div>
  );
}

/*
 * The laptop top bar: back and forward on the left; a round Home button and a
 * wide search field in the middle; on the right a crown for free users (opens checkout, in place of a loud
 * "Get full access" pill), the progress button, and the avatar in a true circle with its level ring.
 */
function GlobalBar() {
  const nav = useNavigate();
  const loc = useLocation();
  const { paid } = useAuth();
  const checkout = useCheckout();
  const [, redraw] = useState(0);
  useEffect(() => { redraw((x) => x + 1); }, [loc.key]);
  const onSearch = loc.pathname === '/search';
  const q = onSearch ? new URLSearchParams(loc.search).get('q') || '' : '';
  const setQ = (v) => nav(v ? `/search?q=${encodeURIComponent(v)}` : '/search', { replace: onSearch });
  return (
    <header className="gbar">
      <div className="gbar-left">
        <button className="gbar-ico" style={{ opacity: canGoBack() ? 1 : 0.45 }} onClick={() => goBack(nav)} aria-label="Back" data-tip="Back"><Icon name="back" size={20} /></button>
        <button className="gbar-ico" style={{ opacity: canGoForward() ? 1 : 0.45 }} onClick={() => goForward(nav)} aria-label="Forward" data-tip="Forward"><Icon name="forward" size={20} /></button>
      </div>
      <div className="gbar-mid">
        <NavLink to="/" end className="gbar-home" aria-label="Home" data-tip="Home"><Icon name="home" size={24} /></NavLink>
        <label className="gbar-search">
          <Icon name="search" size={22} />
          <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => !onSearch && nav('/search')} placeholder="What do you want to study?" aria-label="Search subjects" />
          <span className="sep" />
          <Link to="/search" className="browse" aria-label="Browse all subjects" data-tip="Browse all subjects"><Icon name="library" size={22} /></Link>
        </label>
      </div>
      <div className="gbar-right">
        {!paid && !isPlayApp() && <button className="gbar-ico crown" onClick={checkout.open} aria-label="Get full access" data-tip="Get full access"><Icon name="crown" size={20} /></button>}
        <NavLink to="/library" className="gbar-ico" aria-label="Your progress" data-tip="Your progress"><Icon name="bolt" size={20} /></NavLink>
        <AccountMenu />
      </div>
    </header>
  );
}

/** Phone top bar (the laptop uses GlobalBar): crown for free users and the account menu. */
function TopBar({ solid }) {
  const { paid } = useAuth();
  const checkout = useCheckout();
  return (
    <div className={`topbar ${solid ? 'solid' : ''}`}>
      <Link to="/" aria-label="Preplon home"><Logo size={30} withName /></Link>
      <div className="spacer" />
      {!paid && !isPlayApp() && <button className="gbar-ico crown" onClick={checkout.open} aria-label="Get full access" data-tip="Get full access"><Icon name="crown" size={20} /></button>}
      <AccountMenu />
    </div>
  );
}

function NowBar({ progress }) {
  const { profile } = useAuth();
  const nav = useNavigate();
  const last = profile?.lastSession;
  const prog = last && (progress || []).find((p) => p.topicId === last.topicId);
  const mastery = prog?.mastery || 0;
  return (
    <footer className="nowbar">
      <div className="now-left">
        {last ? (
          <>
            <Cover subjectId={last.subjectId} size={52} label={false} />
            <div style={{ minWidth: 0 }}>
              <Link to={`/topic/${last.topicId}`} className="t" style={{ display: 'block' }}>{last.title}</Link>
              <div className="s">{subjectById(last.subjectId)?.name} · {last.classId}</div>
            </div>
          </>
        ) : (
          <div className="s" style={{ color: 'var(--muted)', fontSize: 13 }}>Pick a topic to start studying</div>
        )}
      </div>
      <div className="now-mid">
        <div className="controls">
          <button className="icon-btn" onClick={() => last && nav(`/topic/${last.topicId}`)} aria-label="Open lesson" data-tip="Open lesson" data-tip-up><Icon name="doc" size={18} /></button>
          <button className="now-play" disabled={!last} onClick={() => last && nav(`/topic/${last.topicId}/test`)} aria-label="Take a test"><Icon name="play" size={18} /></button>
          <button className="icon-btn" onClick={() => nav('/library')} aria-label="Your progress" data-tip="Your progress" data-tip-up><Icon name="library" size={18} /></button>
        </div>
        <div className="track">
          <span>{prog?.best ?? 0}%</span>
          <div className="bar"><span style={{ width: `${mastery}%` }} /></div>
          <span>70% pass</span>
        </div>
      </div>
      <div className="now-right">
        <span data-tip="Level" data-tip-up style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Ring value={levelPct(profile?.xp)} size={22} />Level <b>{profile?.level || 1}</b></span>
        <span data-tip="XP" data-tip-up style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Icon name="bolt" size={16} /><b>{profile?.xp || 0}</b> XP</span>
        <span data-tip="Streak" data-tip-up style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Icon name="flame" size={16} /><b>{profile?.streak || 0}</b></span>
      </div>
    </footer>
  );
}

function levelPct(xp = 0) {
  const lvl = Math.floor(Math.sqrt(xp / 100)) + 1;
  const from = Math.pow(lvl - 1, 2) * 100;
  const to = Math.pow(lvl, 2) * 100;
  return Math.round(((xp - from) / (to - from)) * 100);
}

/*
 * The phone dock: a floating, rounded, frosted pill above the bottom edge and the
 * phone's home bar, icons only. Each item keeps its name for screen readers (aria-label) and is marked as the
 * current page, so the active item is never told by colour alone.
 */
const DOCK = [
  { to: '/', icon: 'home', label: 'Home', end: true },
  { to: '/search', icon: 'search', label: 'Search' },
  { to: '/library', icon: 'library', label: 'Library' },
  { to: '/academy', icon: 'cap', label: 'Academy' },
];

function MobileNav() {
  return (
    <nav className="mobile-nav" aria-label="Main">
      <div className="dock">
        {DOCK.map((d) => (
          <NavLink key={d.to} to={d.to} end={d.end} aria-label={d.label}>
            <Icon name={d.icon} size={24} />
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

/** For admins looking at the student app: a slim bar back to the owner console. */
function StudentViewBar() {
  const { isAdmin, isTeacher } = useAuth();
  if (!isAdmin) return null;
  return (
    <div className="studentview-bar">
      <Icon name="eye" size={16} /><span>{isTeacher ? 'Teacher view' : 'Student view'}</span>
      <Link to="/admin">Back to console</Link>
    </div>
  );
}
