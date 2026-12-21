import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icons';

/*
 * Preplon's own pickers, used everywhere instead of the browser's: a dropdown, a date picker and a confirm box.
 * On a laptop the list opens under (or over) the field; on a phone it rises as a sheet from the bottom.
 * Keyboard: arrows move, Enter picks, Esc closes, typing jumps to a match (or searches long lists).
 */

const PHONE = '(max-width: 640px)';
const isPhone = () => typeof window !== 'undefined' && window.matchMedia(PHONE).matches;

/** Where the floating panel goes: under the trigger, or over it when there is more room above. */
function usePlace(trigger, open, want = 320, minWidth = 220, maxWidth = 9999) {
  const [place, setPlace] = useState(null);
  const measure = useCallback(() => {
    const el = trigger.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const up = below < want && above > below;
    const width = Math.min(Math.max(r.width, minWidth), maxWidth, window.innerWidth - 16);
    const left = Math.min(Math.max(8, r.left), window.innerWidth - width - 8);
    setPlace({ left, width, up, top: up ? undefined : r.bottom + 6, bottom: up ? window.innerHeight - r.top + 6 : undefined, max: Math.max(160, Math.min(want, up ? above : below)) });
  }, [trigger, want, minWidth, maxWidth]);
  useLayoutEffect(() => {
    if (!open) return undefined;
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [open, measure]);
  return place;
}

/** Closes when someone taps or clicks outside both the trigger and the panel. */
function useOutside(open, refs, close) {
  useEffect(() => {
    if (!open) return undefined;
    const fn = (e) => { if (!refs.some((r) => r.current && r.current.contains(e.target))) close(); };
    document.addEventListener('pointerdown', fn, true);
    return () => document.removeEventListener('pointerdown', fn, true);
  }, [open, refs, close]);
}

/** The panel: floating on a laptop, a bottom sheet on a phone. */
function Panel({ open, place, sheet, title, onClose, panelRef, className = '', children }) {
  useEffect(() => {
    if (!open || !sheet) return undefined;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = prev; };
  }, [open, sheet]);
  if (!open) return null;
  if (sheet) {
    return createPortal(
      <div className="pk-sheet-back" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
        <div ref={panelRef} className={`pk-sheet ${className}`} role="dialog" aria-modal="true" aria-label={title}>
          <div className="pk-grab" aria-hidden="true" />
          <div className="pk-sheet-head"><b>{title}</b><button type="button" className="pk-x" onClick={onClose} aria-label="Close"><Icon name="x" size={18} /></button></div>
          {children}
        </div>
      </div>, document.body);
  }
  if (!place) return null;
  return createPortal(
    <div ref={panelRef} className={`pk-pop ${place.up ? 'up' : ''} ${className}`} style={{ left: place.left, width: place.width, top: place.top, bottom: place.bottom, maxHeight: place.max }}>
      {children}
    </div>, document.body);
}

/**
 * The dropdown. options: [{ value, label, hint, icon }] (icon: an optional picture shown before the label). onChange gets the value.
 * variant: 'field' (a form field, the default) or 'pill' (a compact filter, as in the owner console).
 */
export function Dropdown({ value, options, onChange, placeholder = 'Choose', label, variant = 'field', search, disabled = false, className = '' }) {
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const trigger = useRef(null);
  const panel = useRef(null);
  const list = useRef(null);
  const typed = useRef({ s: '', t: 0 });
  const id = useId();
  const searchable = search ?? options.length > 10;
  const current = options.find((o) => o.value === value);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? options.filter((o) => String(o.label).toLowerCase().includes(t)) : options;
  }, [options, q]);
  const place = usePlace(trigger, open && !sheet, 340);
  const close = useCallback(() => { setOpen(false); setQ(''); }, []);
  useOutside(open && !sheet, [trigger, panel], close);

  const openUp = () => {
    if (disabled) return;
    setSheet(isPhone());
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const pick = (o) => { onChange?.(o.value); close(); trigger.current?.focus(); };

  // keep the highlighted row in view
  useEffect(() => {
    if (!open) return;
    list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);
  useEffect(() => { setActive(0); }, [q]);

  const onKey = (e) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); openUp(); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); close(); trigger.current?.focus(); return; }
    if (e.key === 'Tab') { close(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(shown.length - 1, a + 1)); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); return; }
    if (e.key === 'Home') { e.preventDefault(); setActive(0); return; }
    if (e.key === 'End') { e.preventDefault(); setActive(shown.length - 1); return; }
    if (e.key === 'Enter') { e.preventDefault(); if (shown[active]) pick(shown[active]); return; }
    if (!searchable && e.key.length === 1) {
      const now = Date.now();
      typed.current = { s: (now - typed.current.t < 700 ? typed.current.s : '') + e.key.toLowerCase(), t: now };
      const k = shown.findIndex((o) => String(o.label).toLowerCase().startsWith(typed.current.s));
      if (k >= 0) setActive(k);
    }
  };

  const body = (
    <>
      {searchable && (
        <div className="pk-search">
          <Icon name="search" size={16} />
          <input autoFocus={!sheet} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Search" aria-label="Search the list" />
        </div>
      )}
      <div className="pk-list" role="listbox" id={`${id}-list`} ref={list} aria-label={label || placeholder} aria-activedescendant={shown[active] ? `${id}-${active}` : undefined}>
        {shown.length === 0 && <div className="pk-empty">Nothing matches “{q}”</div>}
        {shown.map((o, i) => (
          <button key={String(o.value)} id={`${id}-${i}`} data-i={i} type="button" role="option" aria-selected={o.value === value}
            className={`pk-opt ${o.value === value ? 'sel' : ''} ${i === active ? 'act' : ''}`}
            onMouseEnter={() => setActive(i)} onClick={() => pick(o)}>
            {o.icon && <span className="pk-opt-ic">{o.icon}</span>}
            <span className="pk-opt-text">{o.label}{o.hint && <small>{o.hint}</small>}</span>
            {o.value === value && <Icon name="check" size={16} />}
          </button>
        ))}
      </div>
    </>
  );

  return (
    <div className={`dd pk v-${variant} ${open ? 'open' : ''} ${className}`}>
      <button ref={trigger} type="button" className="dd-btn" disabled={disabled} onClick={() => (open ? close() : openUp())} onKeyDown={onKey}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? `${id}-list` : undefined} aria-label={label ? `${label}: ${current ? current.label : placeholder}` : undefined}>
        <span className={current ? 'dd-val' : 'ph'}>{current?.icon && <span className="pk-opt-ic">{current.icon}</span>}{current ? current.label : placeholder}</span>
        <Icon name="chevron" size={18} />
      </button>
      <Panel open={open} place={place} sheet={sheet} title={label || placeholder} onClose={close} panelRef={panel}>{body}</Panel>
    </div>
  );
}

/* ------------------------------------------------------------------ date picker */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (s) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T12:00:00`) : null);

/** A date field with Preplon's own calendar. value and onChange use 'YYYY-MM-DD' ('' for none). */
export function DateField({ value, onChange, placeholder = 'Choose a date', label = 'Date', clearable = true }) {
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const chosen = parse(value);
  const [view, setView] = useState(() => { const d = chosen || new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const trigger = useRef(null);
  const panel = useRef(null);
  const place = usePlace(trigger, open && !sheet, 380, 300, 320);
  const close = useCallback(() => setOpen(false), []);
  useOutside(open && !sheet, [trigger, panel], close);
  const today = iso(new Date());

  const start = new Date(view);
  start.setDate(1 - ((view.getDay() + 6) % 7)); // weeks start on Monday
  const days = Array.from({ length: 42 }, (_, k) => { const d = new Date(start); d.setDate(start.getDate() + k); return d; });
  const pick = (d) => { onChange?.(iso(d)); close(); trigger.current?.focus(); };
  const shift = (n) => setView((v) => new Date(v.getFullYear(), v.getMonth() + n, 1));
  const shown = chosen ? chosen.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '';

  const body = (
    <div className="pk-cal" onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="pk-cal-head">
        <button type="button" className="pk-cal-nav" onClick={() => shift(-1)} aria-label="Previous month"><Icon name="back" size={16} /></button>
        <b>{MONTHS[view.getMonth()]} {view.getFullYear()}</b>
        <button type="button" className="pk-cal-nav" onClick={() => shift(1)} aria-label="Next month"><Icon name="forward" size={16} /></button>
      </div>
      <div className="pk-cal-grid" role="grid">
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <span key={d} className="pk-cal-wd">{d}</span>)}
        {days.map((d) => {
          const k = iso(d);
          return (
            <button key={k} type="button" className={`pk-day ${d.getMonth() !== view.getMonth() ? 'out' : ''} ${k === today ? 'today' : ''} ${k === value ? 'sel' : ''}`}
              onClick={() => pick(d)} aria-label={d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} aria-pressed={k === value}>{d.getDate()}</button>
          );
        })}
      </div>
      <div className="pk-cal-foot">
        <button type="button" onClick={() => pick(new Date())}>Today</button>
        <button type="button" onClick={() => { const d = new Date(); d.setDate(d.getDate() + 7); pick(d); }}>In a week</button>
        {clearable && value && <button type="button" onClick={() => { onChange?.(''); close(); }}>Clear</button>}
      </div>
    </div>
  );

  return (
    <div className={`dd pk v-field ${open ? 'open' : ''}`}>
      <button ref={trigger} type="button" className="dd-btn" onClick={() => { if (!open) { setSheet(isPhone()); if (chosen) setView(new Date(chosen.getFullYear(), chosen.getMonth(), 1)); } setOpen(!open); }}
        onKeyDown={(e) => { if (e.key === 'Escape') close(); }} aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${shown || 'none'}`}>
        <span className={shown ? '' : 'ph'}><Icon name="clock" size={16} />{shown || placeholder}</span>
        <Icon name="chevron" size={18} />
      </button>
      <Panel open={open} place={place} sheet={sheet} title={label} onClose={close} panelRef={panel} className="pk-date">{body}</Panel>
    </div>
  );
}

/* ------------------------------------------------------------------ confirm box */
/**
 * const [confirmBox, confirm] = useConfirm();
 * if (await confirm({ title: 'Delete this task?', text: '...', ok: 'Delete', danger: true })) ...
 * Render {confirmBox} somewhere in the page.
 */
export function useConfirm() {
  const [ask, setAsk] = useState(null);
  const confirm = useCallback((opts) => new Promise((resolve) => setAsk({ ...opts, resolve })), []);
  const done = (v) => { ask?.resolve(v); setAsk(null); };
  useEffect(() => {
    if (!ask) return undefined;
    const k = (e) => { if (e.key === 'Escape') done(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  const box = ask && createPortal(
    <div className="modal-back pk-confirm-back" onPointerDown={(e) => e.target === e.currentTarget && done(false)}>
      <div className="modal pk-confirm" role="alertdialog" aria-modal="true" aria-labelledby="pk-confirm-title">
        <div className={`pk-confirm-icon ${ask.danger ? 'danger' : ''}`} aria-hidden="true"><Icon name={ask.danger ? 'alert' : 'info'} size={22} /></div>
        <h3 id="pk-confirm-title">{ask.title}</h3>
        {ask.text && <p>{ask.text}</p>}
        <div className="acts">
          <button type="button" className="btn btn-ghost" onClick={() => done(false)}>{ask.cancel || 'Cancel'}</button>
          <button type="button" className={`btn ${ask.danger ? 'btn-danger' : 'btn-accent'}`} autoFocus onClick={() => done(true)}>{ask.ok || 'Confirm'}</button>
        </div>
      </div>
    </div>, document.body);
  return [box, confirm];
}

/* ------------------------------------------------------------------ info tip */
/**
 * A small round "i". Tap or click it to open the information pop-up (InfoDialog below). Keep the text to about
 * three lines. <Info title="Leaderboard" icon="users">Names are shortened to …</Info>
 */
// A flower-shaped badge: eight rounded petals with soft notches between them
const PETAL = (() => {
  const pts = [];
  for (let i = 0; i <= 160; i += 1) {
    const a = (i / 160) * Math.PI * 2;
    const r = 48 * (0.8 + 0.2 * Math.abs(Math.cos(4 * a)));
    pts.push(`${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join('L')}Z`;
})();

/** Black or white, whichever reads better on the colour. */
function inkOn(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#000';
  const n = parseInt(m[1], 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.62 ? '#000' : '#fff';
}

/**
 * Preplon's information pop-up: a petal badge with an icon, a short bold title, two or three lines of text, a full
 * width OK button and a close button. The colour follows what it is about (a subject's colour on a subject page);
 * otherwise Preplon lime. Every (i) in the app opens one of these.
 */
export function InfoDialog({ title, children, color = '#c8f531', icon = 'info', onClose }) {
  const box = useRef(null);
  const id = useId();
  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus();
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => { window.removeEventListener('keydown', k); before?.focus?.(); };
  }, [onClose]);
  const ink = inkOn(color);
  return createPortal(
    <div className="ip-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onClick={(e) => e.stopPropagation()}>
      <div ref={box} tabIndex={-1} className="ip" role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} style={{ '--ip': color, '--ip-ink': ink }}>
        <button type="button" className="ip-x" onClick={onClose} aria-label="Close"><Icon name="x" size={20} /></button>
        <span className="ip-badge" aria-hidden="true">
          <svg viewBox="0 0 100 100"><path d={PETAL} fill={color} /></svg>
          <span style={{ color: ink }}><Icon name={icon} size={26} /></span>
        </span>
        <h3 id={`${id}-t`}>{title}</h3>
        <div className="ip-text">{children}</div>
        <button type="button" className="ip-ok" onClick={onClose}>OK</button>
      </div>
    </div>,
    document.body,
  );
}

export function Info({ title, children, label = 'More information', size = 18, className = '', color, icon }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button type="button" className={`info-i ${open ? 'on' : ''} ${className}`} style={{ width: size, height: size }}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(true); }} aria-label={title ? `About ${title}` : label} aria-haspopup="dialog">
        <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="12" cy="7.6" r="1.35" fill="currentColor" /><path d="M12 11v6.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
      </button>
      {open && <InfoDialog title={title || label} color={color} icon={icon} onClose={close}>{children}</InfoDialog>}
    </>
  );
}
