// Game screens: the scene fills the screen, tools live in a floating dock on the
// right, and the chosen tool's panel opens beside it. No sidebar.
import { ChevronDown, LogOut } from 'lucide-react';

export function GameDock({ tools, active, onPick, open, setOpen, title, children, onLeave, leaveLabel }) {
  return (
    <>
      {open && (
        <section className="dock-panel" aria-label={title}>
          <header className="dock-panel-head">
            <b>{title}</b>
            <button className="icon-btn" onClick={() => setOpen(false)} aria-label="lower"><ChevronDown size={20} /></button>
          </header>
          <div className="dock-panel-body">{children}</div>
        </section>
      )}
      <nav className="dock">
        <div className="dock-tools">
          {tools.map((it) => (
            <button key={it.id} className={'dock-btn' + (active === it.id && open ? ' on' : '') + (it.alert ? ' alert' : '')}
              onClick={() => { if (active === it.id) setOpen(!open); else { onPick(it.id); setOpen(true); } }}>
              <it.icon size={20} />
              <span>{it.label}</span>
            </button>
          ))}
        </div>
        {onLeave && (
          <button className="dock-btn leave" onClick={onLeave}><LogOut size={20} /><span>{leaveLabel}</span></button>
        )}
      </nav>
    </>
  );
}
