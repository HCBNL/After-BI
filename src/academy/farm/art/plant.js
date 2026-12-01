// One maize plant, drawn in code from a handful of numbers.
// formOf() turns the crop state (growth, health, water, manure) into a shape;
// drawPlant() paints that shape at any size, with the wind moving leaves and tassel only.
import { clamp, smooth, rgb, mix, css, lerp } from './util.js';

const C = {
  leafL: rgb('#8fd24c'), leafD: rgb('#2c8a2e'), rib: rgb('#c9ef9a'),
  thirstL: rgb('#a9b06a'), thirstD: rgb('#5f7a3a'),
  hungerL: rgb('#e2d55a'), hungerD: rgb('#a9a338'),
  sickL: rgb('#b9a75a'), sickD: rgb('#7d6a32'),
  dryL: rgb('#efd79a'), dryD: rgb('#b8925a'),
  stem: rgb('#6cb43e'), stemD: rgb('#3f8a2c'), stemDry: rgb('#cfae6e'),
  husk: rgb('#bde07a'), huskD: rgb('#78b44a'), huskDry: rgb('#f0dca8'), huskDryD: rgb('#c9a768'),
  silk: rgb('#f3d9a0'), silkOld: rgb('#b0553a'),
  tassel: rgb('#c9c46a'), tasselDry: rgb('#dcc184'),
  seed: rgb('#e2b45c'), seedD: rgb('#9c6a2c'), root: rgb('#f4efe0'),
  kern: rgb('#f7b51c'), kernL: rgb('#ffe27a'), kernD: rgb('#c27a06'), cobEnd: rgb('#e9c46a'),
};

// ---------- shape from state ----------
export function formOf(st) {
  const g = clamp(st.growth ?? 0);
  const health = clamp((st.health ?? 100) / 100);
  const thirst = clamp((32 - (st.water ?? 60)) / 32);
  const hunger = clamp((32 - (st.nutrients ?? 60)) / 32);
  const vigor = 0.62 + 0.38 * health;
  const veg = smooth((g - 0.03) / 0.57);
  const leafG = smooth((g - 0.03) / 0.45);
  return {
    g, vigor, thirst, hunger, sick: 1 - health,
    H: (0.04 + 2.1 * veg) * vigor,
    n: g < 0.03 ? 0 : Math.min(9, Math.round(2 + 7 * veg + (g > 0.07 ? 1 : 0))),
    len: (0.1 + 0.68 * leafG) * (0.75 + 0.25 * vigor),
    wRatio: 0.115 + 0.12 * (1 - leafG),
    roll: thirst * 0.45,
    droop: 1.35 + thirst * 1.2 + clamp((g - 0.9) / 0.1) * 0.5,
    young: 1 - leafG,
    tassel: smooth((g - 0.5) / 0.1),
    ear: smooth((g - 0.56) / 0.22),
    silkAge: clamp((g - 0.68) / 0.18),
    dry: clamp((g - 0.84) / 0.16),
    open: smooth((g - 0.88) / 0.1),
    seed: g < 0.17 ? 1 - smooth((g - 0.11) / 0.06) : 0,
    sprouted: g >= 0.012,
  };
}

// colours for every leaf of this plant, already lit for the moment (built once per change)
export function paletteOf(f, tone) {
  const pals = [];
  for (let v = 0; v < 3; v++) {
    const tint = 0.92 + v * 0.07;
    const list = [];
    const n = Math.max(1, f.n);
    for (let i = 0; i < n; i++) {
      const low = n === 1 ? 0.5 : 1 - i / (n - 1);
      let l = C.leafL, d = C.leafD;
      l = mix(l, C.thirstL, f.thirst * 0.6); d = mix(d, C.thirstD, f.thirst * 0.6);
      const y = f.hunger * clamp(low * 1.5 - 0.25);
      l = mix(l, C.hungerL, y); d = mix(d, C.hungerD, y);
      l = mix(l, C.sickL, f.sick * 0.35); d = mix(d, C.sickD, f.sick * 0.35);
      const dr = clamp(f.dry * 1.5 - (1 - low) * 1.1) * 0.85;
      l = mix(l, C.dryL, dr); d = mix(d, C.dryD, dr);
      l = l.map((c) => c * tint); d = d.map((c) => c * tint);
      list.push({ l: css(tone(l)), d: css(tone(d)), rib: css(tone(mix(l, C.rib, 0.5 - dr * 0.3))), dry: dr });
    }
    pals.push(list);
  }
  const stem = mix(mix(C.stem, C.stemDry, f.dry), C.thirstL, f.thirst * 0.3);
  const stemD = mix(mix(C.stemD, C.dryD, f.dry), C.thirstD, f.thirst * 0.3);
  const husk = mix(C.husk, C.huskDry, clamp(f.dry * 1.3)), huskD = mix(C.huskD, C.huskDryD, clamp(f.dry * 1.3));
  return {
    leaves: pals,
    stem: css(tone(stem)), stemD: css(tone(stemD)),
    husk: css(tone(husk)), huskD: css(tone(huskD)), huskL: css(tone(mix(husk, [255, 255, 230], 0.3))),
    silk: css(tone(mix(C.silk, C.silkOld, f.silkAge))),
    tassel: css(tone(mix(C.tassel, C.tasselDry, f.dry))),
    seed: css(tone(C.seed)), seedD: css(tone(C.seedD)), root: css(tone(C.root)),
    dryL: css(tone(C.dryL)), dryD: css(tone(C.dryD)), stemDry: css(tone(C.stemDry)),
  };
}

// a golden cob with rows of kernels, painted once and reused at any size
export function makeCobSprite(tone) {
  const w = 72, h = 230;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  const shape = () => {
    x.beginPath();
    x.moveTo(w / 2, 4);
    x.bezierCurveTo(w * 0.92, 18, w * 0.98, h * 0.55, w * 0.86, h - 10);
    x.quadraticCurveTo(w / 2, h + 4, w * 0.14, h - 10);
    x.bezierCurveTo(w * 0.02, h * 0.55, w * 0.08, 18, w / 2, 4);
    x.closePath();
  };
  shape();
  x.fillStyle = css(tone(C.kernD));
  x.fill();
  x.save();
  shape(); x.clip();
  const cols = 9, rows = 26;
  for (let r = 0; r < rows; r++) {
    const v = (r + 0.5) / rows;
    const yy = 6 + v * (h - 12);
    const half = (w / 2) * Math.min(1, Math.sin(Math.PI * Math.min(1, 0.06 + v * 0.98)) * 1.08);
    const kh = (h - 12) / rows;
    for (let q = 0; q < cols; q++) {
      const a = -Math.PI / 2 + ((q + (r % 2) * 0.5 + 0.25) / cols) * Math.PI;
      const xx = w / 2 + Math.sin(a) * half * 0.98;
      const kw = Math.max(2, Math.cos(a) * ((half * Math.PI) / cols) * 0.95);
      const lit = 0.55 + 0.45 * Math.cos(a + 0.35);
      const col = mix(C.kernD, C.kern, clamp(lit * 1.1));
      x.fillStyle = css(tone(col));
      x.beginPath();
      x.ellipse(xx, yy, kw / 2, kh * 0.47, 0, 0, Math.PI * 2);
      x.fill();
      if (lit > 0.6) {
        x.fillStyle = css(tone(C.kernL), 0.55 * lit);
        x.beginPath();
        x.ellipse(xx - kw * 0.12, yy - kh * 0.12, kw * 0.22, kh * 0.18, 0, 0, Math.PI * 2);
        x.fill();
      }
    }
  }
  x.restore();
  return c;
}

// ---------- drawing ----------
// o: { x, y } base on screen, k pixels per metre, f form, pal palette, P plant randoms,
// t seconds, wind lean in radians, lod 0 tiny, 1 simple, 2 full, cob sprite, day 0..1
export function drawPlant(ctx, o) {
  const { x, y, k, f, pal, P, t, lod } = o;
  const wind = o.wind || 0;
  if (lod >= 1 && o.day > 0.15) {
    ctx.fillStyle = `rgba(30,18,8,${0.22 * o.day})`;
    ctx.beginPath();
    ctx.ellipse(x + 0.1 * k * Math.min(1, f.H), y + 0.02 * k, Math.max(2, 0.2 * k * Math.min(1, f.H + 0.2)), Math.max(1, 0.05 * k), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (f.seed > 0.02) drawSeed(ctx, x + P.sx * k, y, k, f, pal, lod);
  if (!f.sprouted || f.n === 0) return;

  const H = f.H * P.h;
  const sway = wind * 0.14 * H; // metres the top of the stalk leans
  const stemAt = (hm) => x + sway * k * (hm / H) * (hm / H);
  const sw = Math.max(0.8, (0.012 + 0.016 * Math.min(1, H / 1.5)) * k * f.vigor);
  const n = f.n;
  const pl = pal.leaves[P.v];
  const flutterAmp = 0.05 + Math.abs(wind) * 0.35;

  const leaf = (i) => {
    const frac = n === 1 ? 1 : i / (n - 1);
    const nodeH = H * (0.05 + 0.88 * Math.pow(frac, 1.1));
    const side = (i % 2 ? 1 : -1) * P.flip;
    const L = f.len * (0.55 + 0.45 * Math.sin(Math.PI * (0.22 + 0.68 * frac))) * P.lj[i % 6] * P.h;
    const a0 = lerp(lerp(1.0, 0.5, frac), lerp(0.75, 0.3, frac), f.young) + P.aj[i % 6];
    const droop = f.droop * (0.6 + 0.6 * (1 - frac)) * (1 - f.young * 0.4);
    const xs = clamp(P.xs + 0.12 * Math.sin(i * 1.7 + P.ph), 0.3, 1);
    const flutter = flutterAmp * Math.sin(t * 4.6 + i * 1.9 + P.ph) * (0.6 + 0.4 * Math.sin(t * 1.3 + i));
    drawLeaf(ctx, stemAt(nodeH), y - nodeH * k, k, side, a0, L, L * f.wRatio * (1 - f.roll), droop, xs, wind * (0.9 + 0.3 * frac), flutter, pl[i], lod);
  };

  if (lod === 0) {
    // tiny: a stalk and a few strokes
    ctx.strokeStyle = pl[Math.floor(n / 2)].d;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(0.7, sw);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(stemAt(H), y - H * k); ctx.stroke();
    const step = Math.max(1, Math.floor(n / 4));
    for (let i = 0; i < n; i += step) leaf(i);
    if (f.tassel > 0.3) { ctx.fillStyle = pal.tassel; ctx.fillRect(stemAt(H) - 1, y - (H + 0.12 * f.tassel) * k, 2, Math.max(1, 0.12 * f.tassel * k)); }
    if (f.open > 0.5) { ctx.fillStyle = '#f2b51e'; ctx.beginPath(); ctx.arc(stemAt(H * 0.45) + 0.08 * k * P.flip, y - H * 0.45 * k, Math.max(1, 0.05 * k), 0, 7); ctx.fill(); }
    return;
  }

  // leaves behind the stalk first
  for (let i = 0; i < n; i += 3) leaf(i);
  // stalk
  if (H * k > 3) {
    const segs = 5;
    ctx.fillStyle = pal.stem;
    ctx.beginPath();
    for (let j = 0; j <= segs; j++) { const hm = (H * j) / segs; ctx.lineTo(stemAt(hm) - (sw / 2) * (1 - 0.45 * (j / segs)), y - hm * k); }
    for (let j = segs; j >= 0; j--) { const hm = (H * j) / segs; ctx.lineTo(stemAt(hm) + (sw / 2) * (1 - 0.45 * (j / segs)), y - hm * k); }
    ctx.closePath();
    ctx.fill();
    if (lod === 2 && sw > 3) {
      ctx.strokeStyle = pal.stemD; ctx.lineWidth = Math.max(0.8, sw * 0.22);
      for (let i = 0; i < n; i++) {
        const hm = H * (0.05 + 0.88 * Math.pow(n === 1 ? 1 : i / (n - 1), 1.1));
        ctx.beginPath(); ctx.moveTo(stemAt(hm) - sw / 2, y - hm * k); ctx.lineTo(stemAt(hm) + sw / 2, y - hm * k); ctx.stroke();
      }
    }
  }
  // the rest of the leaves in front
  for (let i = 0; i < n; i++) if (i % 3) leaf(i);
  // the ear sits in front, where you can see it
  if (f.ear > 0.02) {
    const eh = H * 0.42;
    const side = -P.flip;
    drawEar(ctx, stemAt(eh), y - eh * k, k, side, f, pal, o.cob, lod, wind, P);
  }
  if (f.tassel > 0.02) drawTassel(ctx, stemAt(H), y - H * k, k, f, pal, lod, wind * 1.5 + 0.06 * Math.sin(t * 3.1 + P.ph), P);
}

const BUF = { cx: new Float32Array(12), cy: new Float32Array(12), nx: new Float32Array(12), ny: new Float32Array(12), ww: new Float32Array(12) };
function drawLeaf(ctx, bx, by, k, side, a0, L, W, droop, xs, windA, flutter, pal, lod) {
  const N = lod === 2 ? 10 : lod === 1 ? 6 : 4;
  const ds = (L * k) / N;
  if (ds < 0.15) return;
  const cx = BUF.cx, cy = BUF.cy, nx = BUF.nx, ny = BUF.ny, ww = BUF.ww;
  let x = bx, y = by;
  for (let j = 0; j <= N; j++) {
    const s = j / N;
    const phi = side * (a0 + droop * Math.pow(s, 1.6)) + (windA + flutter) * Math.pow(s, 1.25);
    const sn = Math.sin(phi), cs = Math.cos(phi);
    const dx = sn * xs, dy = -cs;
    const len = Math.hypot(dx, dy) || 1;
    cx[j] = x; cy[j] = y;
    nx[j] = -dy / len; ny[j] = dx / len;
    ww[j] = W * k * (s < 0.14 ? 0.5 + s * 3.6 : 1 - Math.pow((s - 0.14) / 0.86, 1.7)) * 0.5;
    x += dx * ds; y += dy * ds;
  }
  if (lod === 0) {
    ctx.strokeStyle = pal.d;
    ctx.lineWidth = Math.max(0.6, W * k * 0.8);
    ctx.beginPath(); ctx.moveTo(cx[0], cy[0]);
    for (let j = 1; j <= N; j++) ctx.lineTo(cx[j], cy[j]);
    ctx.stroke();
    return;
  }
  // whole blade in the shade colour
  ctx.fillStyle = pal.d;
  ctx.beginPath();
  ctx.moveTo(cx[0] + nx[0] * ww[0], cy[0] + ny[0] * ww[0]);
  for (let j = 1; j <= N; j++) ctx.lineTo(cx[j] + nx[j] * ww[j], cy[j] + ny[j] * ww[j]);
  for (let j = N; j >= 0; j--) ctx.lineTo(cx[j] - nx[j] * ww[j], cy[j] - ny[j] * ww[j]);
  ctx.closePath();
  ctx.fill();
  // the top half catches the light
  const sg = -side;
  ctx.fillStyle = pal.l;
  ctx.beginPath();
  ctx.moveTo(cx[0], cy[0]);
  for (let j = 0; j <= N; j++) ctx.lineTo(cx[j] + nx[j] * ww[j] * sg, cy[j] + ny[j] * ww[j] * sg);
  for (let j = N; j >= 0; j--) ctx.lineTo(cx[j] - nx[j] * ww[j] * sg * 0.12, cy[j] - ny[j] * ww[j] * sg * 0.12);
  ctx.closePath();
  ctx.fill();
  if (lod === 2 && W * k > 4) {
    ctx.strokeStyle = pal.rib;
    ctx.lineWidth = Math.max(0.6, W * k * 0.09);
    ctx.beginPath(); ctx.moveTo(cx[0], cy[0]);
    for (let j = 1; j < N; j++) ctx.lineTo(cx[j], cy[j]);
    ctx.stroke();
  }
}

function drawSeed(ctx, x, y, k, f, pal, lod) {
  const r = Math.max(1.2, 0.03 * k);
  ctx.save();
  ctx.translate(x, y - r * 0.4);
  ctx.rotate(-0.5);
  ctx.globalAlpha = Math.min(1, f.seed * 1.4);
  ctx.fillStyle = pal.seed;
  ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.66, 0, 0, Math.PI * 2); ctx.fill();
  if (lod >= 1 && r > 3) {
    ctx.strokeStyle = pal.seedD; ctx.lineWidth = Math.max(0.6, r * 0.14);
    ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.05); ctx.quadraticCurveTo(0, r * 0.3, r * 0.7, 0); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.3, r * 0.3, r * 0.15, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (f.g < 0.03 && f.g > 0.004 && lod >= 1) {
    ctx.strokeStyle = pal.root; ctx.lineWidth = Math.max(0.6, r * 0.18);
    ctx.beginPath(); ctx.moveTo(r * 0.5, -r * 0.2); ctx.quadraticCurveTo(r * 0.9, -r * (0.8 + f.g * 30), r * 0.6, -r * (1 + f.g * 40)); ctx.stroke();
  }
  ctx.restore();
}

function drawEar(ctx, x, y, k, side, f, pal, cob, lod, wind, P) {
  const L = (0.14 + 0.2 * f.ear) * f.vigor * P.h;
  const Lp = L * k;
  if (Lp < 2) return;
  const ang = side * (0.32 + f.open * 0.32) + wind * 0.25;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const w = Lp * 0.32;
  if (f.open > 0.05 && cob) {
    // husk leaves fold back like petals, the golden cob shows
    const o = f.open;
    const petal = (a, len, fill) => {
      ctx.save(); ctx.rotate(a);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(-w * 0.35, -Lp * 0.05);
      ctx.quadraticCurveTo(-w * 0.55, -len * 0.55, 0, -len);
      ctx.quadraticCurveTo(w * 0.55, -len * 0.55, w * 0.35, -Lp * 0.05);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    };
    petal(-0.9 * o, Lp * 0.75, pal.huskD);
    petal(0.95 * o, Lp * 0.7, pal.huskD);
    petal(-0.35 * o, Lp * 0.85, pal.husk);
    ctx.drawImage(cob, -w * 0.62, -Lp * 1.12, w * 1.24, Lp * 1.06);
    if (lod === 2) { petal(-1.3 * o, Lp * 0.55, pal.huskL); petal(1.25 * o, Lp * 0.6, pal.husk); }
    // a short stem holding it
    ctx.fillStyle = pal.huskD;
    ctx.fillRect(-w * 0.2, -Lp * 0.06, w * 0.4, Lp * 0.1);
  } else {
    // green husk with silk at the tip
    ctx.fillStyle = pal.huskD;
    ctx.beginPath();
    ctx.moveTo(-w * 0.45, 0);
    ctx.bezierCurveTo(-w * 0.6, -Lp * 0.45, -w * 0.3, -Lp * 0.85, 0, -Lp);
    ctx.bezierCurveTo(w * 0.3, -Lp * 0.85, w * 0.6, -Lp * 0.45, w * 0.45, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = pal.husk;
    ctx.beginPath();
    ctx.moveTo(-w * 0.4, 0);
    ctx.bezierCurveTo(-w * 0.52, -Lp * 0.45, -w * 0.25, -Lp * 0.82, 0, -Lp * 0.98);
    ctx.bezierCurveTo(w * 0.05, -Lp * 0.6, w * 0.08, -Lp * 0.3, w * 0.06, 0);
    ctx.closePath(); ctx.fill();
    if (lod >= 1 && f.ear > 0.15) {
      ctx.strokeStyle = pal.silk; ctx.lineWidth = Math.max(0.5, Lp * 0.018); ctx.lineCap = 'round';
      for (let s = 0; s < 6; s++) {
        const a = (s - 2.5) * 0.22 + wind * 0.8;
        ctx.beginPath(); ctx.moveTo(0, -Lp * 0.97);
        ctx.quadraticCurveTo(Math.sin(a) * Lp * 0.14, -Lp * 1.1, Math.sin(a * 1.6) * Lp * 0.24, -Lp * (1.02 + 0.12 * Math.cos(a)));
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function drawTassel(ctx, x, y, k, f, pal, lod, lean, P) {
  const T = 0.32 * f.tassel * P.h;
  const Tp = T * k;
  if (Tp < 1.5) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean * 0.6);
  ctx.strokeStyle = pal.tassel;
  ctx.lineCap = 'round';
  const lw = Math.max(0.7, 0.008 * k);
  ctx.lineWidth = lw * 1.4;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(lean * Tp * 0.3, -Tp * 0.6, lean * Tp * 0.6, -Tp); ctx.stroke();
  if (lod >= 1) {
    if (lod === 2 && lw > 1.2) ctx.setLineDash([lw * 1.6, lw * 0.9]);
    ctx.lineWidth = lw;
    const br = lod === 2 ? 8 : 4;
    for (let b = 0; b < br; b++) {
      const side = b % 2 ? 1 : -1;
      const at = -Tp * (0.12 + 0.4 * (b / br));
      const a = side * (0.55 + 0.5 * (b / br)) + lean * 0.8;
      const len = Tp * (0.62 - 0.22 * (b / br));
      ctx.beginPath();
      ctx.moveTo(lean * Tp * 0.1, at);
      ctx.quadraticCurveTo(Math.sin(a) * len * 0.6, at - Math.cos(a) * len * 0.55, Math.sin(a) * len, at - Math.cos(a) * len * 0.25 + len * 0.25);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  ctx.restore();
}

// what is left in the field after harvest: cut stalks and a few dry leaves
export function drawStubble(ctx, x, y, k, pal, P, lod) {
  const H = 0.28 * P.h;
  const sw = Math.max(0.8, 0.022 * k);
  if (lod >= 1 && P.xs > 0.6) {
    // a dry leaf lying on the soil
    const a = P.ph, len = (0.25 + P.xs * 0.2) * k;
    ctx.strokeStyle = pal.dryD; ctx.lineWidth = Math.max(0.8, 0.028 * k); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5, y - 0.04 * k, x + Math.cos(a) * len, y + Math.sin(a) * len * 0.15); ctx.stroke();
  }
  ctx.fillStyle = pal.stemDry;
  ctx.fillRect(x - sw / 2, y - H * k, sw, H * k);
  ctx.fillStyle = pal.dryL;
  ctx.beginPath(); ctx.ellipse(x, y - H * k, sw / 2, Math.max(0.5, sw * 0.25), 0, 0, Math.PI * 2); ctx.fill();
}

// a woven basket full of golden cobs (for the harvest)
export function drawBasket(ctx, cx, by, w, cob, tone, seed = 1, fill = 1) {
  const h = w * 0.5;
  const rim = by - h;
  const wood = (c) => css(tone(rgb(c)));
  const cobs = (front) => {
    const n = 7;
    const show = Math.round(n * Math.max(0, Math.min(1, fill)));
    const order = [3, 2, 4, 1, 5, 0, 6]; // fill from the middle out
    for (let i = 0; i < n; i++) {
      if (order.indexOf(i) >= show) continue;
      const isFront = i % 2 === 1;
      if (isFront !== front) continue;
      const a = -1.25 + (i / (n - 1)) * 2.5 + Math.sin(seed * 7 + i) * 0.15;
      const len = w * (0.5 + 0.08 * Math.sin(i * 3 + seed));
      const px = cx + (i - (n - 1) / 2) * w * 0.12;
      const py = rim + h * 0.12 - (front ? 0 : w * 0.06);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(a * 0.9 + Math.PI / 2 * (i % 3 === 0 ? 0.15 : 0));
      ctx.fillStyle = wood('#e7cf96');
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-len * 0.12, -len * 0.4, -len * 0.05, -len * 0.75); ctx.lineTo(len * 0.04, -len * 0.3); ctx.closePath(); ctx.fill();
      ctx.drawImage(cob, -len * 0.16, -len, len * 0.32, len);
      ctx.restore();
    }
  };
  cobs(false);
  // body
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, rim);
  ctx.bezierCurveTo(cx - w * 0.5, by - h * 0.25, cx - w * 0.34, by, cx, by);
  ctx.bezierCurveTo(cx + w * 0.34, by, cx + w * 0.5, by - h * 0.25, cx + w / 2, rim);
  ctx.closePath();
  ctx.fillStyle = wood('#9a6a36');
  ctx.fill();
  ctx.clip();
  const bands = 7;
  for (let b = 0; b < bands; b++) {
    const yy = rim + (b / bands) * h;
    ctx.fillStyle = wood(b % 2 ? '#c99a5c' : '#b4813f');
    ctx.fillRect(cx - w / 2, yy, w, h / bands * 0.82);
  }
  ctx.strokeStyle = wood('#7a4e22');
  ctx.lineWidth = Math.max(1, w * 0.012);
  for (let s = -8; s <= 8; s++) {
    ctx.beginPath(); ctx.moveTo(cx + s * w * 0.06, rim); ctx.lineTo(cx + s * w * 0.045, by); ctx.stroke();
  }
  const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  g.addColorStop(0, 'rgba(0,0,0,.35)'); g.addColorStop(0.45, 'rgba(255,240,200,.08)'); g.addColorStop(1, 'rgba(0,0,0,.4)');
  ctx.fillStyle = g; ctx.fillRect(cx - w / 2, rim, w, h);
  ctx.restore();
  // rim
  ctx.fillStyle = wood('#c4904e');
  ctx.beginPath(); ctx.ellipse(cx, rim, w / 2, h * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = wood('#86592a'); ctx.lineWidth = Math.max(1, w * 0.014);
  ctx.beginPath(); ctx.ellipse(cx, rim, w / 2, h * 0.1, 0, 0, Math.PI); ctx.stroke();
  cobs(true);
}
