import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { call, db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { setStudentView } from '../../lib/studentView';
import Icon from '../../components/Icons';
import { Info, Loader, Logo } from '../../components/ui';
import './console.css';

/*
 * The owner console: app control only, apart from the student app.
 * Admins land here when they sign in. "Student view" opens the app as students see it.
 */
const NAV = [
  { to: '/admin', end: true, icon: 'chart', label: 'Overview', sub: 'How Preplon is doing today' },
  { to: '/admin/tasks', icon: 'check', label: 'Tasks', sub: 'Work given by the owner, from To do to Done' },
  { to: '/admin/people', icon: 'users', label: 'People', sub: 'Every account, profiles and the staff team', perm: 'people' },
  { to: '/admin/support', icon: 'chat', label: 'Support', sub: 'Messages sent from Help and support', perm: 'support' },
  { to: '/admin/ranking', icon: 'star', label: 'Leaderboard', sub: 'The Academy Leaderboard, ready to post', perm: 'ranking' },
  { to: '/admin/proposals', icon: 'doc', label: 'Proposals', sub: 'Printable proposals for schools', perm: 'proposals' },
  { to: '/admin/content', icon: 'book', label: 'Content', sub: 'Topics, lessons and questions', perm: 'content' },
  { to: '/admin/curricula', icon: 'globe', label: 'Curricula', sub: 'Nigerian, Cambridge and British coverage, tags and new subjects', perm: 'content' },
  { to: '/admin/controls', icon: 'sliders', label: 'Controls', sub: 'App switches, notices and prices', perm: 'controls' },
  { to: '/admin/health', icon: 'pulse', label: 'Health', sub: 'Is everything running, and what is going wrong', perm: 'controls' },
  { to: '/admin/activity', icon: 'clock', label: 'Activity', sub: 'Who changed what in the console', owner: true },
];

export default function ConsoleLayout() {
  const { profile, isOwner, can, logout } = useAuth();
  const loc = useLocation();
  const [open, setOpen] = useState(0);
  const [menu, setMenu] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const nav_ = NAV.filter((n) => (n.owner ? isOwner : !n.perm || can(n.perm)));
  const here = [...NAV].reverse().find((n) => (n.end ? loc.pathname === n.to : loc.pathname.startsWith(n.to))) || NAV[0];

  // The server says who is the owner (OWNER_EMAIL) and puts the profile right, so the console shows the right role
  useEffect(() => { setStudentView(false); call('whoami').catch(() => {}); }, []);
  useEffect(() => { document.title = here.label; setMenu(false); setDrawer(false); }, [here.label, loc.pathname]);
  const canSupport = can('support');
  useEffect(() => (canSupport ? onSnapshot(query(collection(db, 'support'), where('status', '==', 'open'), limit(99)), (s) => setOpen(s.size), () => {}) : undefined), [canSupport]);

  // A fresh load, so the whole app opens as a student or teacher would see it
  const viewAs = (as) => { setStudentView(as); window.location.assign('/'); };
  const studentView = () => viewAs('student');
  const role = isOwner ? 'Owner' : profile?.staffTitle || 'Admin';
  const link = (n) => (
    <NavLink key={n.to} to={n.to} end={n.end} className="cx-link">
      <Icon name={n.icon} size={20} /><span>{n.label}</span>
      {n.to === '/admin/support' && open > 0 && <em className="cx-badge">{open > 98 ? '99+' : open}</em>}
    </NavLink>
  );
  const links = nav_.map(link);
  // Phones: four tabs at the bottom, and "More" opens the full menu (every page, views and Log out)
  const tabs = nav_.slice(0, 4);
  const moreActive = !tabs.includes(here);
  // Close the account menu and the drawer with Esc, or a click outside the account menu
  useEffect(() => {
    if (!menu && !drawer) return undefined;
    const k = (e) => { if (e.key === 'Escape') { setMenu(false); setDrawer(false); } };
    const c = (e) => { if (menu && !e.target.closest?.('.cx-menu-wrap')) setMenu(false); };
    window.addEventListener('keydown', k);
    document.addEventListener('pointerdown', c, true);
    return () => { window.removeEventListener('keydown', k); document.removeEventListener('pointerdown', c, true); };
  }, [menu, drawer]);
  const foot = (
    <div className="cx-side-foot">
      <button type="button" className="cx-link" onClick={studentView}><Icon name="eye" size={20} /><span>Student view</span></button>
      <button type="button" className="cx-link" onClick={() => viewAs('teacher')}><Icon name="school" size={20} /><span>Teacher view</span></button>
      <button type="button" className="cx-link cx-out" onClick={logout}><Icon name="logout" size={20} /><span>Log out</span></button>
      <div className="cx-me"><b>{profile?.name}</b><span><em className={`cx-role ${isOwner ? 'owner' : ''}`}>{role}</em>{profile?.email}</span></div>
    </div>
  );

  return (
    <div className="cx">
      <aside className="cx-side">
        <Link to="/admin" className="cx-brand"><Logo size={30} /><span>Preplon<small>Console</small></span></Link>
        <nav className="cx-nav" aria-label="Console">{links}</nav>
        {foot}
      </aside>

      <div className="cx-main" data-scroll-root>
        <header className="cx-top">
          <button type="button" className="cx-burger" onClick={() => setDrawer(true)} aria-label="Open the menu" aria-expanded={drawer}><Icon name="menu" size={22} /></button>
          <div className="cx-title">
            <h1>{here.label}<Info size={18} title={here.label} icon="info">{here.sub}</Info></h1>
          </div>
          <div className="cx-top-acts">
            <button type="button" className="cx-ghost hide-sm" onClick={studentView}><Icon name="eye" size={16} />Student view</button>
            <div className="cx-menu-wrap">
              <button type="button" className="cx-avatar" onClick={() => setMenu((m) => !m)} aria-label="Account">{(profile?.name || 'A').trim()[0].toUpperCase()}</button>
              {menu && (
                <div className="app-menu" role="menu">
                  <div className="app-menu-head"><b>{profile?.name}</b><span>{role} · {profile?.email}</span></div>
                  <button type="button" role="menuitem" onClick={studentView}><Icon name="eye" size={18} />Student view</button>
                  <button type="button" role="menuitem" onClick={() => viewAs('teacher')}><Icon name="school" size={18} />Teacher view</button>
                  <hr />
                  <button type="button" role="menuitem" className="danger" onClick={logout}><Icon name="logout" size={18} />Log out</button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="cx-body">
          <Suspense fallback={<Loader page />}><Outlet /></Suspense>
        </main>
      </div>

      <nav className="cx-tabs" aria-label="Console">
        {tabs.map(link)}
        <button type="button" className={`cx-link ${moreActive ? 'active' : ''}`} onClick={() => setDrawer(true)}><Icon name="more" size={20} /><span>More</span></button>
      </nav>

      {drawer && (
        <div className="cx-drawer-back" onPointerDown={(e) => e.target === e.currentTarget && setDrawer(false)}>
          <aside className="cx-drawer" role="dialog" aria-modal="true" aria-label="Console menu">
            <div className="cx-drawer-head">
              <Link to="/admin" className="cx-brand"><Logo size={28} /><span>Preplon<small>Console</small></span></Link>
              <button type="button" className="pk-x" onClick={() => setDrawer(false)} aria-label="Close the menu"><Icon name="x" size={18} /></button>
            </div>
            <nav className="cx-nav" aria-label="Console pages">{links}</nav>
            {foot}
          </aside>
        </div>
      )}
    </div>
  );
}

/** A console page for one staff power. Without it, staff see a locked panel instead. */
export function Need({ perm, owner = false, children }) {
  const { isOwner, can } = useAuth();
  if (owner ? isOwner : can(perm)) return children;
  const label = NAV.find((n) => n.perm === perm)?.label || 'This area';
  return (
    <section className="cx-locked">
      <div className="cx-lock-icon" aria-hidden="true">
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /><circle cx="12" cy="15.3" r="1.3" fill="currentColor" stroke="none" /><path d="M12 16.4v1.8" />
        </svg>
      </div>
      <span className="cx-lock-k">Locked</span>
      <h2>{label} is locked</h2>
      <p>Your account does not have access to this area yet. Contact your admin to request access.</p>
    </section>
  );
}
