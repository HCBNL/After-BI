// Sky, clouds, far away farm buildings, the ground and the soil.
import { clamp, lerp, mix, css, rgb, hash, rng, poly } from './util.js';

// ---------- sky ----------
const SKY = {
  dayTop: rgb('#2f7be0'), dayHor: rgb('#b4dcfb'),
  warmTop: rgb('#4d5fa8'), warmHor: rgb('#ffb36e'),
  nightTop: rgb('#04081c'), nightHor: rgb('#1b2650'),
  stormTop: rgb('#5d6673'), stormHor: rgb('#9aa3ab'),
  hazeHor: rgb('#e3d3ab'),
};
export function skyColors(env) {
  let top = mix(SKY.nightTop, SKY.dayTop, env.day);
  let hor = mix(SKY.nightHor, SKY.dayHor, env.day);
  top = mix(top, SKY.warmTop, env.warm * 0.55);
  hor = mix(hor, SKY.warmHor, env.warm * 0.85);
  const st = env.storm * (0.35 + 0.65 * env.day);
  top = mix(top, SKY.stormTop.map((c) => c * (0.35 + 0.65 * env.day)), st);
  hor = mix(hor, SKY.stormHor.map((c) => c * (0.35 + 0.65 * env.day)), st);
  if (env.haze) hor = mix(hor, SKY.hazeHor.map((c) => c * (0.3 + 0.7 * env.day)), 0.6);
  return { top, hor };
}

export function drawSky(ctx, cam, env, seed) {
  const { W, H } = cam;
  const hz = Math.max(cam.horizon, 30);
  const { top, hor } = skyColors(env);
  const g = ctx.createLinearGradient(0, 0, 0, hz);
  g.addColorStop(0, css(top));
  g.addColorStop(0.7, css(mix(top, hor, 0.65)));
  g.addColorStop(1, css(hor));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, hz + 2);
  ctx.fillStyle = css(hor);
  ctx.fillRect(0, hz, W, H - hz);

  const clear = 1 - clamp(env.cloud * 0.9 + env.storm);
  // stars
  if (env.night > 0.35 && clear > 0.05) {
    const r = rng(seed * 7 + 3);
    const a = (env.night - 0.35) / 0.65 * clear;
    for (let i = 0; i < 220; i++) {
      const x = r() * W, y = r() * hz * 0.95, s = r();
      ctx.fillStyle = `rgba(255,255,240,${(a * (0.25 + s * 0.75) * (1 - y / hz * 0.6)).toFixed(3)})`;
      const sz = s > 0.96 ? 1.8 : s > 0.8 ? 1.2 : 0.8;
      ctx.fillRect(x, y, sz, sz);
    }
  }
  // sun
  if (env.sunUp > -0.08) {
    const p = clamp((env.h - 6) / 12);
    const sx = W * (0.1 + 0.8 * p);
    const sy = hz - Math.max(-0.05, env.sunUp) * hz * 0.92 + 6;
    const R = Math.max(14, Math.min(W, H) * 0.028);
    const vis = clear * 0.85 + 0.15;
    const glow = ctx.createRadialGradient(sx, sy, R * 0.4, sx, sy, R * 7);
    const gc = env.warm > 0.3 ? [255, 190, 110] : [255, 248, 220];
    glow.addColorStop(0, css(gc, 0.65 * vis));
    glow.addColorStop(0.25, css(gc, 0.22 * vis));
    glow.addColorStop(1, css(gc, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(sx - R * 7, sy - R * 7, R * 14, R * 14);
    if (clear > 0.15) {
      ctx.fillStyle = css(env.warm > 0.3 ? [255, 214, 150] : [255, 252, 236], clamp(clear * 1.3));
      ctx.beginPath(); ctx.arc(sx, sy, R, 0, Math.PI * 2); ctx.fill();
    }
  }
  // moon: a real crescent with a soft halo, only when the sky is dark
  if (env.night > 0.45) {
    const hh = (env.h + 6) % 24; // 18:00 -> 0, 06:00 -> 12
    const p = clamp(hh / 12);
    const mx = W * (0.12 + 0.76 * p);
    const my = hz * (0.75 - Math.sin(p * Math.PI) * 0.55);
    const R = Math.max(11, Math.min(W, H) * 0.022);
    const a = clamp((env.night - 0.45) / 0.4) * (0.35 + clear * 0.65);
    const halo = ctx.createRadialGradient(mx, my, R, mx, my, R * 6);
    halo.addColorStop(0, `rgba(200,215,255,${(0.28 * a).toFixed(3)})`);
    halo.addColorStop(1, 'rgba(200,215,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(mx - R * 6, my - R * 6, R * 12, R * 12);
    if (clear > 0.1) {
      ctx.save();
      ctx.beginPath(); ctx.arc(mx, my, R, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = `rgba(242,238,214,${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(mx, my, R, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = css(mix(top, hor, 0.3));
      ctx.beginPath(); ctx.arc(mx - R * 0.55, my - R * 0.25, R * 0.95, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
}

// soft cumulus clouds, painted once for the current light
export function makeClouds(env, seed) {
  const r = rng(seed * 13 + 5);
  const n = 7;
  const storm = env.storm;
  const lit = env.night > 0.6
    ? [72 + storm * 10, 82, 112]
    : mix(mix([255, 255, 255], [255, 198, 160], env.warm * 0.8), [128, 136, 146], storm);
  const shade = env.night > 0.6 ? [34, 42, 70] : mix(mix([190, 205, 228], [170, 130, 150], env.warm * 0.6), [74, 82, 92], storm);
  const dim = lerp(1, 0.55, env.night);
  const out = [];
  for (let i = 0; i < n; i++) {
    const w = 320 + r() * 260, h = w * 0.5;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    const puffs = 9 + Math.floor(r() * 7);
    const pts = [];
    for (let p = 0; p < puffs; p++) {
      const t = p / (puffs - 1);
      const rr = h * (0.13 + 0.17 * Math.sin(Math.PI * t) + r() * 0.06);
      pts.push([w * (0.14 + 0.72 * t) + (r() - 0.5) * w * 0.05, h * 0.74 - rr * (0.3 + r() * 0.5), rr]);
    }
    // shadow side first, then the lit tops
    x.fillStyle = css(shade.map((v) => v * dim));
    for (const [px, py, pr] of pts) { x.beginPath(); x.arc(px, py + pr * 0.12, pr, 0, Math.PI * 2); x.fill(); }
    x.fillRect(w * 0.14, h * 0.66, w * 0.72, h * 0.1);
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, css(lit.map((v) => v * dim)));
    g.addColorStop(0.75, css(mix(lit, shade, 0.4).map((v) => v * dim)));
    g.addColorStop(1, css(shade.map((v) => v * dim), 0));
    x.fillStyle = g;
    for (const [px, py, pr] of pts) { x.beginPath(); x.arc(px - pr * 0.12, py - pr * 0.1, pr * 0.9, 0, Math.PI * 2); x.fill(); }
    out.push({ c, w, h, y: r(), speed: 4 + r() * 8, x0: r(), scale: 0.55 + r() * 0.7 });
  }
  return out;
}

export function drawClouds(ctx, cam, env, clouds, t) {
  const hz = cam.horizon;
  if (hz < 20) return;
  const count = Math.round(2 + clamp(env.cloud + env.storm * 0.6) * (clouds.length - 2));
  const big = env.storm > 0.4;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, cam.W, hz + 4); ctx.clip();
  if (big) {
    // a heavy grey ceiling for rain
    const { top } = skyColors(env);
    const g = ctx.createLinearGradient(0, 0, 0, hz);
    g.addColorStop(0, css(top.map((v) => v * 0.8), 0.9));
    g.addColorStop(1, css(top, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cam.W, hz);
  }
  for (let i = 0; i < count; i++) {
    const cl = clouds[i % clouds.length];
    const s = (cl.scale * (big ? 1.5 : 1) * Math.max(cam.W, 600)) / 2000;
    const w = cl.w * s, h = cl.h * s;
    const span = cam.W + w;
    const x = (((cl.x0 * span + t * cl.speed * (big ? 2 : 1)) % span) + span) % span - w;
    const y = hz * (0.02 + cl.y * 0.55) - h * 0.45;
    ctx.globalAlpha = big ? 0.95 : 0.92;
    ctx.drawImage(cl.c, x, y, w, h);
  }
  ctx.restore();
}

// ---------- far away land and buildings ----------
export function drawDistance(ctx, cam, env, tone, lay, seed) {
  const { W, H } = cam;
  const hz = cam.horizon;
  const { hor } = skyColors(env);
  const fog = (c, d) => mix(tone(c), hor, clamp(d / 520) * 0.75);
  // grass plain from the horizon down
  const g = ctx.createLinearGradient(0, hz, 0, H);
  g.addColorStop(0, css(fog([120, 168, 72], 300)));
  g.addColorStop(0.25, css(tone([104, 156, 58])));
  g.addColorStop(1, css(tone([82, 132, 46])));
  ctx.fillStyle = g;
  ctx.fillRect(0, hz, W, H - hz);

  // tree line on the horizon
  const zt = lay.depth + 150;
  const r = rng(seed * 31 + 1);
  for (let pass = 0; pass < 2; pass++) {
    for (let x = -420; x <= 420; x += 6 + r() * 6) {
      const z = zt + pass * 40 + r() * 30;
      const p = cam.project(x, 0, z);
      if (!p || p.x < -80 || p.x > W + 80) continue;
      const rad = (4 + r() * 5) * p.k;
      const c = fog(pass ? [52, 104, 46] : [44, 92, 40], z);
      ctx.fillStyle = css(c);
      ctx.beginPath(); ctx.ellipse(p.x, p.y - rad * 0.8, rad * 1.1, rad, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(p.x - rad * 1.1, p.y - rad * 0.8, rad * 2.2, rad * 0.8);
    }
  }
  // a big shade tree
  tree(ctx, cam, -24, lay.depth + 34, 9, tone, fog);
  tree(ctx, cam, 46, lay.depth + 70, 7, tone, fog);

  // buildings grow with the farm
  const night = env.night;
  house(ctx, cam, -12, lay.depth + 55, tone, fog, night);
  if (lay.land >= 3) barn(ctx, cam, 10, lay.depth + 75, tone, fog, night);
  if (lay.land >= 5) silos(ctx, cam, 24, lay.depth + 85, tone, fog);
  if (lay.land >= 8) pivot(ctx, cam, lay, tone, fog);
}

function tree(ctx, cam, x, z, s, tone, fog) {
  const p = cam.project(x, 0, z);
  if (!p) return;
  const k = p.k;
  ctx.fillStyle = css(fog([92, 64, 40], z));
  ctx.fillRect(p.x - 0.35 * k, p.y - s * 0.55 * k, 0.7 * k, s * 0.55 * k);
  const blobs = [[0, 0.75, 0.42], [-0.32, 0.62, 0.32], [0.32, 0.62, 0.32], [0, 0.95, 0.3]];
  for (const [bx, by, br] of blobs) {
    ctx.fillStyle = css(fog([58, 120, 48], z));
    ctx.beginPath(); ctx.arc(p.x + bx * s * k, p.y - by * s * k, br * s * k, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = css(fog([96, 160, 64], z));
    ctx.beginPath(); ctx.arc(p.x + bx * s * k - br * s * k * 0.2, p.y - by * s * k - br * s * k * 0.25, br * s * k * 0.65, 0, Math.PI * 2); ctx.fill();
  }
}

function box(ctx, cam, x, z, w, h, roof, wall, roofC, tone, fog) {
  const p = cam.project(x, 0, z);
  if (!p) return null;
  const k = p.k;
  const W = w * k, Hh = h * k;
  ctx.fillStyle = css(fog(wall, z));
  ctx.fillRect(p.x - W / 2, p.y - Hh, W, Hh);
  ctx.fillStyle = css(fog(wall.map((c) => c * 0.75), z));
  ctx.fillRect(p.x + W / 2, p.y - Hh, W * 0.35, Hh);
  ctx.fillStyle = css(fog(roofC, z));
  ctx.beginPath();
  ctx.moveTo(p.x - W / 2 - W * 0.05, p.y - Hh);
  ctx.lineTo(p.x, p.y - Hh - roof * k);
  ctx.lineTo(p.x + W / 2 + W * 0.05, p.y - Hh);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = css(fog(roofC.map((c) => c * 0.8), z));
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - Hh - roof * k);
  ctx.lineTo(p.x + W * 0.35, p.y - Hh - roof * k);
  ctx.lineTo(p.x + W / 2 + W * 0.4, p.y - Hh);
  ctx.lineTo(p.x + W / 2 + W * 0.05, p.y - Hh);
  ctx.closePath(); ctx.fill();
  return { p, k, W, Hh };
}

function windows(ctx, b, list, night, fog, z) {
  for (const [wx, wy, ww, wh] of list) {
    const x = b.p.x + wx * b.k, y = b.p.y - wy * b.k;
    if (night > 0.4) {
      const g = ctx.createRadialGradient(x + ww * b.k / 2, y + wh * b.k / 2, 0, x + ww * b.k / 2, y + wh * b.k / 2, ww * b.k * 3);
      g.addColorStop(0, `rgba(255,200,110,${(0.45 * night).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255,200,110,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - ww * b.k * 3, y - wh * b.k * 3, ww * b.k * 7, wh * b.k * 7);
      ctx.fillStyle = `rgba(255,214,130,${(0.5 + 0.5 * night).toFixed(3)})`;
    } else ctx.fillStyle = css(fog([60, 60, 66], z));
    ctx.fillRect(x, y, ww * b.k, wh * b.k);
  }
}

function house(ctx, cam, x, z, tone, fog, night) {
  const b = box(ctx, cam, x, z, 7, 3.2, 2.4, [214, 196, 168], [120, 70, 52], tone, fog);
  if (b) windows(ctx, b, [[-2.6, 2.3, 1, 1], [1.4, 2.3, 1, 1], [-0.5, 2.1, 1, 2.1]], night, fog, z);
}
function barn(ctx, cam, x, z, tone, fog, night) {
  const b = box(ctx, cam, x, z, 11, 5, 3.6, [164, 52, 40], [86, 70, 64], tone, fog);
  if (!b) return;
  ctx.strokeStyle = css(fog([240, 232, 220], z));
  ctx.lineWidth = Math.max(1, 0.25 * b.k);
  ctx.strokeRect(b.p.x - 1.6 * b.k, b.p.y - 3.4 * b.k, 3.2 * b.k, 3.4 * b.k);
  ctx.beginPath(); ctx.moveTo(b.p.x - 1.6 * b.k, b.p.y - 3.4 * b.k); ctx.lineTo(b.p.x + 1.6 * b.k, b.p.y); ctx.moveTo(b.p.x + 1.6 * b.k, b.p.y - 3.4 * b.k); ctx.lineTo(b.p.x - 1.6 * b.k, b.p.y); ctx.stroke();
  windows(ctx, b, [[-0.6, 6.4, 1.2, 1]], night, fog, z);
}
function silos(ctx, cam, x, z, tone, fog) {
  for (const [dx, h, r] of [[0, 14, 2.2], [5, 12, 2], [9.4, 10, 1.7]]) {
    const p = cam.project(x + dx, 0, z);
    if (!p) continue;
    const k = p.k;
    const g = ctx.createLinearGradient(p.x - r * k, 0, p.x + r * k, 0);
    g.addColorStop(0, css(fog([150, 156, 164], z)));
    g.addColorStop(0.4, css(fog([236, 238, 240], z)));
    g.addColorStop(1, css(fog([120, 126, 134], z)));
    ctx.fillStyle = g;
    ctx.fillRect(p.x - r * k, p.y - h * k, 2 * r * k, h * k);
    ctx.beginPath(); ctx.ellipse(p.x, p.y - h * k, r * k, r * 0.9 * k, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = css(fog([120, 126, 134], z), 0.6); ctx.lineWidth = Math.max(0.5, 0.08 * k);
    for (let b = 1; b < 6; b++) { const yy = p.y - (h * k * b) / 6; ctx.beginPath(); ctx.moveTo(p.x - r * k, yy); ctx.lineTo(p.x + r * k, yy); ctx.stroke(); }
  }
}
function pivot(ctx, cam, lay, tone, fog) {
  const z = lay.depth + 14;
  const x0 = -lay.width / 2 - 26, x1 = -lay.width / 2 - 4;
  const a = cam.project(x0, 3.2, z), b = cam.project(x1, 3.2, z);
  if (!a || !b) return;
  const col = css(fog([196, 204, 214], z));
  ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, 0.12 * a.k);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  const spans = 6;
  for (let i = 0; i <= spans; i++) {
    const x = x0 + ((x1 - x0) * i) / spans;
    const top = cam.project(x, 3.2, z), base = cam.project(x, 0, z);
    if (!top || !base) continue;
    ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(base.x - 0.8 * base.k, base.y); ctx.moveTo(top.x, top.y); ctx.lineTo(base.x + 0.8 * base.k, base.y); ctx.stroke();
    if (i < spans) {
      const mid = cam.project(x + (x1 - x0) / spans / 2, 1.6, z);
      if (mid) { ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(mid.x, mid.y); ctx.lineTo(cam.project(x + (x1 - x0) / spans, 3.2, z)?.x ?? mid.x, top.y); ctx.stroke(); }
    }
    ctx.fillStyle = css(fog([70, 72, 78], z));
    ctx.beginPath(); ctx.arc(base.x, base.y - 0.32 * base.k, Math.max(1, 0.32 * base.k), 0, Math.PI * 2); ctx.fill();
  }
}

// ---------- the soil of the field ----------
const SOIL = { dry: rgb('#b38a5a'), mid: rgb('#7c4a2a'), wet: rgb('#4c2c19') };
export function soilColor(water) {
  const w = clamp(water / 100);
  return w < 0.45 ? mix(SOIL.dry, SOIL.mid, w / 0.45) : mix(SOIL.mid, SOIL.wet, (w - 0.45) / 0.55);
}

const rect = (x0, x1, z0, z1) => [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]];

// The land, cut into plots. Rented plots are tilled (with a ridge under every row, or one
// mound for a single seed); plots not rented yet stay as grass. Pegs and a string mark each plot.
export function drawSoil(ctx, cam, env, tone, lay, st, seed) {
  const { W, H } = cam;
  const { hor } = skyColors(env);
  const soil = soilColor(st.water);
  const furrow = tone(soil.map((c) => c * 0.82));
  const ridge = tone(soil.map((c) => c * 1.12));
  const grad = (base, a = 0.35) => {
    const g = ctx.createLinearGradient(0, cam.horizon, 0, H);
    g.addColorStop(0, css(mix(base, hor, a)));
    g.addColorStop(0.35, css(base));
    g.addColorStop(1, css(base.map((c) => c * 0.92)));
    return g;
  };
  const r = rng(seed * 17 + 9);
  const dryness = clamp((32 - st.water) / 30);
  const wet = clamp((st.water - 72) / 22) + (st.rain > 0 ? 0.6 : 0);

  for (const pl of lay.list) {
    if (!pl.rented) {
      // fallow plot: rough grass waiting for a farmer
      if (poly(ctx, cam.ground(rect(pl.x0, pl.x1, pl.z0, pl.z1)))) { ctx.fillStyle = grad(tone([132, 156, 70]), 0.3); ctx.fill(); }
      for (let i = 0; i < 70; i++) {
        const p = cam.project(pl.x0 + r() * (pl.x1 - pl.x0), 0, pl.z0 + r() * (pl.z1 - pl.z0));
        if (!p || p.k < 6) continue;
        ctx.strokeStyle = css(tone([96 + r() * 40, 136 + r() * 30, 50]));
        ctx.lineWidth = Math.max(0.6, 0.012 * p.k);
        const h = (0.08 + r() * 0.12) * p.k;
        ctx.beginPath(); ctx.moveTo(p.x - h * 0.3, p.y - h); ctx.lineTo(p.x, p.y); ctx.lineTo(p.x + h * 0.25, p.y - h * 0.9); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - h * 1.1); ctx.stroke();
      }
      continue;
    }
    if (poly(ctx, cam.ground(rect(pl.x0, pl.x1, pl.z0, pl.z1)))) { ctx.fillStyle = grad(lay.single ? ridge : furrow); ctx.fill(); }
    if (lay.single) {
      // one mound for the one seed
      const q = [];
      for (let a = 0; a < 18; a++) { const an = (a / 18) * Math.PI * 2; q.push([pl.sx + Math.cos(an) * 0.42, 0, pl.sz + Math.sin(an) * 0.42]); }
      if (poly(ctx, cam.ground(q))) { ctx.fillStyle = css(tone(soil.map((c) => c * 0.86))); ctx.fill(); }
      const q2 = q.map(([x, , z]) => [pl.sx + (x - pl.sx) * 0.72, 0, pl.sz + (z - pl.sz) * 0.72 - 0.03]);
      if (poly(ctx, cam.ground(q2))) { ctx.fillStyle = css(tone(soil.map((c) => c * 1.0))); ctx.fill(); }
    } else {
      for (let k = 0; k < lay.rowsPerPlot; k++) {
        const x = pl.x0 + (k + 0.5) * lay.gap;
        if (poly(ctx, cam.ground(rect(x - 0.3, x + 0.3, pl.z0, pl.z1)))) { ctx.fillStyle = grad(ridge, 0.3); ctx.fill(); }
      }
    }
    const area = (pl.x1 - pl.x0) * (pl.z1 - pl.z0);
    // clods and stones
    for (let i = 0; i < area * 2.6; i++) {
      const x = pl.x0 + r() * (pl.x1 - pl.x0), z = pl.z0 + r() * (pl.z1 - pl.z0), sz = 0.02 + r() * r() * 0.1;
      const p = cam.project(x, 0, z);
      if (!p || p.x < -20 || p.x > W + 20 || p.y > H + 10) continue;
      const rx = sz * p.k, ry = rx * 0.55;
      if (rx < 0.6) continue;
      const base = soil.map((c) => c * (0.88 + r() * 0.2));
      ctx.fillStyle = css(tone(base.map((c) => c * 0.62)));
      ctx.beginPath(); ctx.ellipse(p.x, p.y + ry * 0.3, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = css(tone(mix(base, [205, 170, 130], 0.18)));
      ctx.beginPath(); ctx.ellipse(p.x - rx * 0.1, p.y - ry * 0.15, rx * 0.85, ry * 0.75, 0, 0, Math.PI * 2); ctx.fill();
    }
    // dry cracks
    if (dryness > 0.05) {
      ctx.strokeStyle = css(tone(soil.map((c) => c * 0.45)), 0.35 + dryness * 0.5);
      ctx.lineCap = 'round';
      for (let i = 0; i < area * 1.6 * dryness; i++) {
        let x = pl.x0 + r() * (pl.x1 - pl.x0), z = pl.z0 + r() * (pl.z1 - pl.z0);
        const p0 = cam.project(x, 0, z);
        if (!p0 || p0.x < -40 || p0.x > W + 40 || p0.y > H + 20) continue;
        ctx.lineWidth = Math.max(0.5, 0.012 * p0.k);
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y);
        let a = r() * Math.PI * 2;
        for (let s2 = 0; s2 < 4; s2++) {
          a += (r() - 0.5) * 1.6;
          x = clamp(x + Math.cos(a) * 0.12, pl.x0, pl.x1); z = clamp(z + Math.sin(a) * 0.12, pl.z0, pl.z1);
          const p = cam.project(x, 0, z); if (p) ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }
    }
    // puddles after rain
    if (wet > 0.05) {
      const sky = mix(hor, [255, 255, 255], 0.15 * env.day);
      const lanes = lay.single ? [pl.x0 + 0.35, pl.x1 - 0.35] : Array.from({ length: lay.rowsPerPlot - 1 }, (_, k) => pl.x0 + (k + 1) * lay.gap);
      for (const x of lanes) {
        for (let z = pl.z0 + 0.3 + r() * 1.5; z < pl.z1 - 0.4; z += 1.2 + r() * 2.5) {
          if (r() > wet) continue;
          const len = Math.min(pl.z1 - z, lay.single ? 0.25 + r() * 0.4 : 0.4 + r() * 1.2);
          const q = [];
          for (let a = 0; a < 12; a++) { const an = (a / 12) * Math.PI * 2; q.push([x + Math.cos(an) * 0.13, 0, z + len / 2 + (Math.sin(an) * len) / 2]); }
          const pp = cam.ground(q);
          if (!poly(ctx, pp)) continue;
          ctx.fillStyle = css(tone(soil.map((c) => c * 0.45)));
          ctx.fill();
          ctx.save(); ctx.translate(0, -0.8);
          poly(ctx, pp);
          ctx.fillStyle = css(mix(sky, tone(soil.map((c) => c * 0.4)), 0.86), 0.92);
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }
}

// pegs at the corners of every plot, with a string between them
export function drawPlotMarks(ctx, cam, tone, lay) {
  const wood = css(tone([150, 104, 58])), woodL = css(tone([196, 148, 92])), str = css(tone([240, 236, 222]), 0.85);
  for (const pl of lay.list) {
    const c = [[pl.x0, pl.z0], [pl.x1, pl.z0], [pl.x1, pl.z1], [pl.x0, pl.z1]];
    ctx.strokeStyle = str;
    for (let i = 0; i < 4; i++) {
      const a = c[i], b = c[(i + 1) % 4];
      const seg = cam.ground([[a[0], 0.22, a[1]], [b[0], 0.22, b[1]], [b[0], 0.22, b[1]]]);
      const pa = cam.project(a[0], 0.22, a[1]), pb = cam.project(b[0], 0.22, b[1]);
      if (!pa || !pb || !seg.length) continue;
      ctx.lineWidth = Math.min(1.6, Math.max(0.5, 0.008 * Math.min(pa.k, pb.k)));
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
    }
    for (const [x, z] of c) {
      const p = cam.project(x, 0, z);
      if (!p || p.x < -20 || p.x > cam.W + 20) continue;
      const w = Math.max(1, 0.05 * p.k), h = 0.3 * p.k;
      ctx.fillStyle = wood; ctx.fillRect(p.x - w / 2, p.y - h, w, h);
      ctx.fillStyle = woodL; ctx.fillRect(p.x - w / 2, p.y - h, w / 2, h);
    }
    // a number tag on the front peg of every farmed plot, to match the list of plots
    if (pl.rented && (lay.plots > 1 || lay.land > 1)) {
      const p = cam.project(pl.x0, 0.32, pl.z0);
      if (p && p.x > -20 && p.x < cam.W + 20 && p.y > 0) {
        const fs = Math.max(11, Math.min(18, 0.16 * p.k));
        const tw = fs * 1.7, th = fs * 1.45;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.roundRect(p.x - tw / 2, p.y - th, tw, th, th * 0.3); ctx.fill();
        ctx.fillStyle = '#1d1f27';
        ctx.font = `800 ${fs}px "Plus Jakarta Sans", system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(pl.i + 1), p.x, p.y - th / 2 + 0.5);
      }
    }
  }
}

export function fogMix(env) { return skyColors(env).hor; }
export { hash };
