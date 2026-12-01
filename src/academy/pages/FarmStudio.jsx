import { gp } from '@/academy/lib/paths.js';
// Farm art studio: every number of the field art on a slider, to see the crop at any
// point of its life, in any weather, at any hour, from any of the three views.
// Values can also come from the address, for example /farm-studio?growth=0.8&hour=21&view=row
import { useEffect, useMemo, useRef, useState } from 'react';
import { createFarmSound } from '../farm/sound.js';
import { Link } from 'react-router-dom';
import { ChevronLeft, SlidersHorizontal, X } from 'lucide-react';
import { FieldArt } from '../farm/art/FieldArt.jsx';
import { DEFAULT_STATE, VIEW_LIST } from '../farm/art/field.js';
import { Rain } from '../farm/FarmScene.jsx';

const SLIDERS = [
  ['growth', 'Growth', 0, 1, 0.005],
  ['health', 'Health', 0, 100, 1],
  ['water', 'Soil water', 0, 100, 1],
  ['nutrients', 'Manure', 0, 100, 1],
  ['hour', 'Hour', 0, 23.99, 0.05],
  ['cloud', 'Cloud', 0, 1, 0.01],
  ['rain', 'Rain mm', 0, 30, 1],
  ['wind', 'Wind', 0, 2, 0.05],
  ['plots', 'Plots rented', 0, 12, 1],
  ['land', 'Land (plots)', 1, 12, 1],
];

function fromUrl() {
  const q = new URLSearchParams(window.location.search);
  const s = { ...DEFAULT_STATE, hour: new Date().getHours() + new Date().getMinutes() / 60 };
  for (const [k] of SLIDERS) if (q.has(k)) s[k] = Number(q.get(k));
  if (q.has('view')) s.view = q.get('view');
  if (q.has('basket')) s.basket = q.get('basket');
  if (q.has('plotBags')) s.plotBags = q.get('plotBags').split(',').map(Number);
  if (q.has('perPlot')) s.perPlot = q.get('perPlot') === 'rows' ? 'rows' : 1;
  for (const k of ['haze', 'harvested', 'planted']) if (q.has(k)) s[k] = q.get(k) === '1';
  return s;
}

export default function FarmStudio() {
  const [st, setSt] = useState(fromUrl);
  const [open, setOpen] = useState(!new URLSearchParams(window.location.search).has('hide'));
  const set = (k, v) => setSt((s) => ({ ...s, [k]: v }));
  const state = useMemo(() => ({ ...st }), [st]);
  const hh = Math.floor(st.hour), mm = Math.round((st.hour - hh) * 60);
  // the same sound engine as the game, driven by the sliders
  const snd = useRef(null);
  const [soundOn, setSoundOn] = useState(false);
  useEffect(() => { snd.current = createFarmSound(); return () => snd.current.destroy(); }, []);
  useEffect(() => { snd.current?.setEnabled(soundOn); }, [soundOn]);
  useEffect(() => {
    snd.current?.set({ rain: st.rain, storm: st.rain >= 14, wind: Math.min(1, 0.15 + st.wind * 0.3 + st.cloud * 0.2 + (st.rain ? 0.3 : 0)), night: st.hour < 6 || st.hour >= 19, birds: st.hour >= 6 && st.hour < 18 });
  }, [st.rain, st.wind, st.cloud, st.hour]);

  return (
    <div className="studio">
      <FieldArt state={state} />
      {st.rain > 0 && !st.harvested && <Rain mm={st.rain} />}
      <Link to={gp('/app/farm')} className="studio-back" aria-label="Back"><ChevronLeft size={20} /></Link>
      <button className="studio-toggle" onClick={() => setOpen((o) => !o)} aria-label="Controls">{open ? <X size={18} /> : <SlidersHorizontal size={18} />}</button>
      {open && (
        <aside className="studio-panel">
          <h3>Farm art studio</h3>
          <div className="studio-views">
            {VIEW_LIST.map((v) => <button key={v} className={st.view === v ? 'on' : ''} onClick={() => set('view', v)}>{v}</button>)}
          </div>
          {SLIDERS.map(([k, label, min, max, step]) => (
            <label key={k} className="studio-row">
              <span>{label}<b>{k === 'hour' ? `${String(hh).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}` : Number(st[k]).toFixed(step < 1 ? 2 : 0)}</b></span>
              <input type="range" min={min} max={max} step={step} value={st[k]} onChange={(e) => set(k, Number(e.target.value))} />
            </label>
          ))}
          <div className="studio-checks">
            {['planted', 'harvested', 'haze'].map((k) => (
              <label key={k}><input type="checkbox" checked={!!st[k]} onChange={(e) => set(k, e.target.checked)} /> {k}</label>
            ))}
          </div>
          <label className="studio-row"><span>Basket</span>
            <div className="studio-views">
              {['none', 'empty', 'full'].map((b) => <button key={b} className={st.basket === b ? 'on' : ''} onClick={() => set('basket', b)}>{b}</button>)}
            </div>
          </label>
          <label className="studio-row"><span>Seeds</span>
            <div className="studio-views">
              <button className={st.perPlot !== 'rows' ? 'on' : ''} onClick={() => set('perPlot', 1)}>1 per plot</button>
              <button className={st.perPlot === 'rows' ? 'on' : ''} onClick={() => set('perPlot', 'rows')}>Rows</button>
            </div>
          </label>
          <div className="studio-views">
            <button className={soundOn ? 'on' : ''} onClick={() => setSoundOn((v) => !v)}>Sound {soundOn ? 'on' : 'off'}</button>
            <button onClick={() => snd.current?.play('thunder')} disabled={!soundOn}>Thunder</button>
          </div>
          <button className="btn line sm" onClick={() => set('hour', new Date().getHours() + new Date().getMinutes() / 60)}>Use my clock</button>
        </aside>
      )}
    </div>
  );
}
