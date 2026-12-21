import { useEffect, useState } from 'react';
import { subjectById } from '../data/catalog';

export function Logo({ size = 32, withName = false }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <svg width={size} height={size} viewBox="0 0 512 512" aria-label="Preplon">
        <circle cx="256" cy="256" r="256" fill="#C8F532" />
        <path d="M179 371V141h96a77 77 0 0 1 0 154h-96" fill="none" stroke="#0A0A0A" strokeWidth="54" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M287 351l33 35 71-73" fill="none" stroke="#0A0A0A" strokeWidth="39" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {withName && <span style={{ fontWeight: 800, fontSize: size * 0.66, letterSpacing: '-.03em' }}>Preplon</span>}
    </span>
  );
}

/** Playlist style cover art for a subject. */
export function Cover({ subjectId, size = 160, label, badge, style }) {
  const s = subjectById(subjectId) || { color: '#535353', glyph: '?', name: '' };
  const fs = typeof size === 'number' ? size : 160;
  const bare = label === false || fs <= 60;
  // Text and art are sized from the cover itself (container units in app.css), so a small phone card is as calm as a big one
  return (
    <div className={`cover ${bare ? 'bare' : ''}`} style={{ width: size, height: typeof size === 'number' ? size : undefined, aspectRatio: '1', background: `linear-gradient(135deg, ${s.color} 0%, ${shade(s.color, -22)} 100%)`, ...style }}>
      {badge && !bare && <span className="badge">{/^(JS|SS)[1-3]$/.test(badge) ? yearName(badge) : badge}</span>}
      <SubjectMark subjectId={subjectId} fallback={s.glyph} />
      {!bare && <span className="label">{label || s.name}</span>}
    </div>
  );
}

export function shade(hex, pct) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(c + (pct / 100) * 255)));
  const r = f(n >> 16), g = f((n >> 8) & 255), b = f(n & 255);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/** page: centred in the screen (a whole screen is loading). Without it: a small loader in the flow of a page. */
export function Loader({ page = false }) {
  return <div className={`loader ${page ? 'page' : ''}`} role="status" aria-label="Loading"><span /><span /><span /><span /></div>;
}

export function Ring({ value = 0, size = 28, stroke = 3, color = 'var(--accent)' }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} className="ring" aria-label={`${value}%`}>
      <circle cx={size / 2} cy={size / 2} r={r} stroke="#3a3a3a" strokeWidth={stroke} fill="none" />
      <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, value) / 100)} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
  );
}

import { yearName } from '../data/curricula';
import SubjectMark from './SubjectMark';

// The dropdown, date picker and confirm box are Preplon's own (see Picker.jsx); re-exported here for existing imports.
export { Dropdown, DateField, Info, InfoDialog, useConfirm } from './Picker';

export function Modal({ title, children, onClose, actions }) {
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal" role="dialog" aria-modal="true">
        <h3>{title}</h3>
        <div className="hint" style={{ fontSize: 15, lineHeight: 1.6 }}>{children}</div>
        <div className="acts">{actions}</div>
      </div>
    </div>
  );
}

export function useToast() {
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!msg) return undefined;
    const t = setTimeout(() => setMsg(''), 3200);
    return () => clearTimeout(t);
  }, [msg]);
  return [msg ? <div className="toast">{msg}</div> : null, setMsg];
}

export function Empty({ title, children }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <div>{children}</div>
    </div>
  );
}

export function Toggle({ on, onClick, label }) {
  return (
    <button type="button" className={`toggle ${on ? 'on' : ''}`} onClick={onClick} aria-pressed={on}>
      <span className="sw" />
      {label}
    </button>
  );
}
