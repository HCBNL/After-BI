// The farm scene. The whole field is drawn in code by the field art API (src/farm/art),
// from the crop numbers of the game, the real clock and the weather of the day.
// On top: real looking rain, lightning in storms and a shower when you water or add manure.
import { useEffect, useRef } from 'react';
import { FieldArt } from './art/FieldArt.jsx';
import { artFromSim } from './art/field.js';
import { stageFor } from './data.js';

export function FarmScene({ farm, now, pulse, view = 'field', inset, pick = 0 }) {
  const finished = farm && (farm.phase === 'sell' || farm.phase === 'done');
  const raining = !!farm?.today?.rains && !finished;
  const art = artFromSim(farm, now, { view, inset, land: farm ? stageFor(farm.stage).maxPlots : 1 });
  return (
    <div className="fscene">
      <FieldArt state={art} pick={pick} />
      {raining && <Rain mm={farm.today.mm} />}
      {raining && farm.today.mm >= 14 && <div className="fscene-flash" style={{ animationDelay: `${(farm.day % 5) * 1.7}s` }} />}
      {pulse.water > 0 && <Spray key={'w' + pulse.water} kind="water" />}
      {pulse.manure > 0 && <Spray key={'m' + pulse.manure} kind="manure" />}
    </div>
  );
}

// Rain drawn on a canvas: far and near streaks at a slant, plus splashes on the ground.
export function Rain({ mm }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c.getContext('2d');
    let w = 0, hgt = 0, raf;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => { const r = c.getBoundingClientRect(); w = r.width; hgt = r.height; c.width = w * dpr; c.height = hgt * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize();
    window.addEventListener('resize', resize);
    const heavy = Math.min(1, 0.35 + mm / 30);
    const count = Math.round((w * hgt) / 2600 * heavy) + 80;
    const slant = 0.18;
    const drops = Array.from({ length: count }, () => {
      const near = Math.random() < 0.3;
      return {
        x: Math.random() * (w + 200) - 100, y: Math.random() * hgt,
        len: near ? 22 + Math.random() * 26 : 9 + Math.random() * 12,
        v: near ? 1300 + Math.random() * 500 : 850 + Math.random() * 300,
        a: near ? 0.35 + Math.random() * 0.3 : 0.18 + Math.random() * 0.18,
        wdt: near ? 1.3 : 0.8, near, ground: near ? 0.8 + Math.random() * 0.2 : 0.55 + Math.random() * 0.15,
      };
    });
    const splashes = [];
    let last = performance.now();
    const frame = (t) => {
      const dt = Math.max(0, Math.min(0.05, (t - last) / 1000)); last = t;
      ctx.clearRect(0, 0, w, hgt);
      ctx.lineCap = 'round';
      for (const d of drops) {
        d.y += d.v * dt; d.x -= d.v * slant * dt;
        if (d.y > hgt * d.ground) {
          if (d.near && splashes.length < 160) splashes.push({ x: d.x, y: d.y, r: 0, life: 1 });
          d.y = -d.len - Math.random() * 80; d.x = Math.random() * (w + 200) - 100;
        }
        ctx.strokeStyle = `rgba(215,230,245,${d.a})`; ctx.lineWidth = d.wdt;
        ctx.beginPath(); ctx.moveTo(d.x + d.len * slant, d.y - d.len); ctx.lineTo(d.x, d.y); ctx.stroke();
      }
      for (let i = splashes.length - 1; i >= 0; i--) {
        const s = splashes[i];
        s.r += 40 * dt; s.life -= 2.6 * dt;
        if (s.life <= 0) { splashes.splice(i, 1); continue; }
        ctx.strokeStyle = `rgba(220,235,250,${s.life * 0.5})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r * 1.6, s.r * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, [mm]);
  return <canvas ref={ref} className="fscene-rain" />;
}

// a short shower of water drops or manure over the field when you act
function Spray({ kind }) {
  return (
    <svg className="fscene-spray" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: 70 }, (_, i) => (
        <circle key={i} cx={(i * 47) % 1000} cy={330 + ((i * 53) % 260)} r={kind === 'water' ? 3.2 : 2.6}
          fill={kind === 'water' ? '#a9dcff' : '#5a3a1e'} className={kind === 'water' ? 'drop' : 'grain'} style={{ animationDelay: (i % 14) * 0.06 + 's' }} />
      ))}
    </svg>
  );
}
