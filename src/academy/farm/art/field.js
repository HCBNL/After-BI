// The farm field art API.
//
//   const art = createFieldRenderer(canvas)
//   art.update({ growth: 0.4, health: 90, water: 60, nutrients: 50, hour: 14, view: 'field' })
//   art.destroy()
//
// Everything you see is drawn from these numbers. The camera (view) only changes where
// you stand; the crop, soil, sky and light come from the same state. The ground and the
// far crop are painted once per change; only the plants near you are redrawn each frame,
// so the wind moves leaves and tassels while the soil stays perfectly still.
import { clamp, hash, css, mix, lightOf, toner, makeCamera, VIEWS } from './util.js';
import { formOf, paletteOf, makeCobSprite, drawPlant, drawStubble, drawBasket } from './plant.js';
import { plotShares, splitBags, expectedBags } from '../sim.js';
import { drawSky, makeClouds, drawClouds, drawDistance, drawSoil, drawPlotMarks, fogMix } from './scenery.js';

export const DEFAULT_STATE = {
  view: 'field', // 'field' | 'row' | 'close' | 'seed' (follows the one plant you watch)
  plots: 1, // plots rented and planted
  land: 1, // plots the farm has room for; the ones not rented stay as grass
  perPlot: 1, // 1: one seed per plot, the plant you watch grow. 'rows': a full plot of rows
  planted: true,
  growth: 0.3, // 0 seed in the ground, 0.5 tassels, 0.75 cobs, 1 dry and ready
  health: 100, water: 60, nutrients: 60, // 0..100
  harvested: false,
  hour: 12, // real clock, 0..24
  cloud: 0.2, rain: 0, haze: false, // weather of the day (rain in mm)
  wind: 1, // 0 still air, 1 normal, 2 windy
  basket: 'none', // 'none' | 'empty' (harvest time, waiting to be picked) | 'full'
  plotBags: null, // bags from each plot: sets each plant's size and how full its basket is
  seed: 7,
};

const ROW_GAP = 1.0;
const PLANT_GAP = 0.55;
const PLOT_ROWS = 4, PLOT_D = 7, PATH = 1.2;

// the land cut into plots: a grid in front of you, nearest plots rented first
export function layoutOf(st) {
  const plots = clamp(Math.round(st.plots ?? 1), 0, 24);
  const land = Math.max(plots, 1, clamp(Math.round(st.land || plots || 1), 1, 24));
  const cols = land === 1 ? 1 : land <= 4 ? 2 : 3;
  const lines = Math.ceil(land / cols);
  const single = st.perPlot !== 'rows';
  // a plot for one seed is a small square bed; a plot of rows is a long strip
  const pw = single ? 2.2 : PLOT_ROWS * ROW_GAP, pd = single ? 2.6 : PLOT_D, path = single ? 0.8 : PATH;
  const step = pw + path, dstep = pd + path;
  const list = [];
  for (let i = 0; i < land; i++) {
    const r = Math.floor(i / cols), c = i % cols;
    const x0 = (c - cols / 2) * step + path / 2, z0 = 0.4 + r * dstep;
    list.push({ i, x0, x1: x0 + pw, z0, z1: z0 + pd, rented: i < plots, sx: x0 + pw / 2 + 0.02, sz: z0 + pd * 0.45 });
  }
  // the camera looks at the middle of the plots you farm (the front line of them)
  const front = list.filter((p) => p.rented && p.z0 < 1);
  const cx = front.length ? front.reduce((a, p) => a + (p.x0 + p.x1) / 2, 0) / front.length : 0;
  return { plots, land, cols, list, single, cx, rowsPerPlot: PLOT_ROWS, gap: ROW_GAP, width: cols * step, depth: 0.4 + lines * dstep };
}

// every plant spot: one per plot, or full rows
export function plantSpots(lay, seed) {
  const out = [];
  for (const pl of lay.list) {
    if (!pl.rented) continue;
    if (lay.single) { out.push({ x: pl.sx, z: pl.sz, r: pl.i * 10, j: 0 }); continue; }
    for (let k = 0; k < lay.rowsPerPlot; k++) {
      const x0 = pl.x0 + (k + 0.5) * lay.gap, r = pl.i * 10 + k;
      for (let j = 0, z = pl.z0 + 0.35; z < pl.z1 - 0.15; j++, z = pl.z0 + 0.35 + j * PLANT_GAP + (hash(seed, r, j, 0) - 0.5) * 0.12) {
        out.push({ x: x0 + (hash(seed, r, j, 9) - 0.5) * 0.06, z, r, j });
      }
    }
  }
  return out;
}

// the plant the seed view follows: the first one in the plot nearest you
function focusOf(lay, spots) {
  if (!spots.length) { const pl = lay.list[0]; return { x: pl.sx, z: pl.sz }; }
  let best = spots[0];
  for (const sp of spots) if (sp.r < 10 && (sp.z < best.z - 0.01 || (Math.abs(sp.z - best.z) < 0.3 && Math.abs(sp.x) < Math.abs(best.x)))) best = sp;
  return best;
}

// one plant's own little differences, always the same for the same spot
function plantRandoms(seed, r, j, plotScale = 1) {
  const a = (n) => hash(seed, r, j, n);
  return {
    h: (0.88 + a(1) * 0.22) * plotScale, flip: a(2) < 0.5 ? 1 : -1, xs: 0.45 + a(3) * 0.55, ph: a(4) * 6.28,
    v: Math.floor(a(5) * 3), sx: (a(6) - 0.5) * 0.12 + 0.05,
    lj: [0, 1, 2, 3, 4, 5].map((i) => 0.9 + hash(seed, r, j, 10 + i) * 0.22),
    aj: [0, 1, 2, 3, 4, 5].map((i) => (hash(seed, r, j, 20 + i) - 0.5) * 0.25),
  };
}

export function createFieldRenderer(canvas, opts = {}) {
  const ctx = canvas.getContext('2d');
  const sky = document.createElement('canvas');
  const land = document.createElement('canvas');
  const sctx = sky.getContext('2d'), lctx = land.getContext('2d');
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fps = opts.fps || 30;
  let st = { ...DEFAULT_STATE };
  let W = 0, H = 0, dpr = 1;
  let scene = null; // everything worked out for the current state
  let bakedKey = '';
  let raf = 0, last = 0, alive = true;
  let zAnimScale = 1, slow = 0, frames = 0;
  const t0 = performance.now();

  function size() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr || 1.75);
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    for (const c of [canvas, sky, land]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    bakedKey = '';
  }

  function keyOf() {
    const q = (v, s) => Math.round(v / s);
    return [W, H, dpr, st.view, st.plots, st.land, st.perPlot, st.planted, st.harvested, q(st.growth, 0.004), q(st.health, 4), q(st.water, 4), q(st.nutrients, 4),
      q(st.hour, 0.05), q(st.cloud, 0.05), q(st.rain, 2), st.haze, st.seed, JSON.stringify(st.inset || 0), st.basket, String(st.plotBags || ''), zAnimScale.toFixed(2)].join('|');
  }

  function bake() {
    const lay = layoutOf(st);
    const f = formOf(st);
    const spots = st.planted ? plantSpots(lay, st.seed) : [];
    // a stronger plot grows a bigger plant
    const bags = Array.isArray(st.plotBags) && st.plotBags.length ? st.plotBags : null;
    const bagMax = bags ? Math.max(1, ...bags) : 1, bagMean = bags ? Math.max(0.01, bags.reduce((x, y) => x + y, 0) / bags.length) : 1;
    const plotScale = (r) => { const i = Math.floor(r / 10); return bags && bags[i] != null ? Math.max(0.7, Math.min(1.2, Math.pow((bags[i] + 0.5) / (bagMean + 0.5), 0.6))) : 1; };
    // one basket beside the plant of every farmed plot, at harvest time
    const basketSpots = st.planted && st.basket !== 'none' ? lay.list.filter((pl) => pl.rented).map((pl) => {
      const sp = spots.find((q) => Math.floor(q.r / 10) === pl.i) || { x: pl.sx, z: pl.sz, r: pl.i * 10, j: 0 };
      return { i: pl.i, px: sp.x, pz: sp.z, r: sp.r, j: sp.j, bx: lay.single ? sp.x + 0.62 : pl.x0 + 0.45, bz: lay.single ? sp.z - 0.5 : pl.z0 - 0.3 };
    }) : [];
    let view = st.view;
    const inset = st.inset || null;
    const R2D = 180 / Math.PI;
    // is every point inside the part of the screen you can see?
    const fits = (V, pts, m = 0.04) => {
      const c = makeCamera(V, W, H, inset);
      const bw = c.box.x1 - c.box.x0, bh = c.box.y1 - c.box.y0;
      return pts.every(([x, y, z]) => {
        const p = c.project(x, y, z);
        return p && p.x > c.box.x0 + bw * m && p.x < c.box.x1 - bw * m && p.y > c.box.y0 + bh * m && p.y < c.box.y1 - bh * m * 0.5;
      });
    };
    // stand back from a point until it fits: look at it from a height angle (el) and side angle (yaw)
    const orbit = (px, pz, aimY, el, yawDeg, fov, pts, minDist) => {
      const yw = yawDeg / R2D;
      let V = null;
      for (let d = minDist; d < 120; d *= 1.06) {
        V = { x: px - Math.sin(yw) * d, y: aimY + d * Math.tan(el / R2D), z: pz - Math.cos(yw) * d, pitch: el, yaw: yawDeg, fov, zAnim: 30, zIndiv: 60 };
        if (fits(V, pts)) break;
      }
      return V;
    };
    // the steepest look that still shows a band of sky
    const elFit = (fov) => { const c = makeCamera({ x: 0, y: 1, z: 0, pitch: 0, yaw: 0, fov }, W, H, inset); return Math.atan((0.72 * (c.box.y1 - c.box.y0)) / 2 / c.f) * R2D; };
    const Hh = st.harvested ? 0.3 : st.planted ? Math.max(0.05, f.H) : 0.05;
    const top = Hh + Math.max(0.32 * f.tassel, f.len * 0.5 * (st.planted && !st.harvested ? 1 : 0)) + 0.08;
    if (view === 'seed' || (lay.single && view !== 'field')) {
      // the one plant you watch, framed whole: low for a seed, higher as it grows
      const fo = focusOf(lay, spots);
      const spread = st.planted && !st.harvested ? 0.12 + f.len * 0.95 : 0.4;
      const pts = [[fo.x - spread, 0, fo.z], [fo.x + spread, 0, fo.z], [fo.x, top, fo.z], [fo.x - spread * 0.7, top * 0.7, fo.z], [fo.x + spread * 0.7, top * 0.7, fo.z]];
      const fb = basketSpots.find((b) => Math.abs(b.px - fo.x) < 0.01 && Math.abs(b.pz - fo.z) < 0.01);
      if (fb) pts.push([fb.bx + 0.35, 0, fb.bz], [fb.bx + 0.35, 0.5, fb.bz]);
      const look = view === 'close' ? [Math.min(10, elFit(52)), 34, 52, 1.0] : view === 'row' ? [Math.min(14, elFit(56)), 0, 56, 1.6] : [Hh < 0.3 ? 22 : Math.min(12, elFit(50)), 0, 50, 0.35];
      view = orbit(fo.x + 0.03, fo.z, top * 0.45, look[0], look[1], look[2], pts, look[3]);
    } else if (lay.single && view === 'field') {
      // look down over the little beds so every plot is in the picture
      const xs = lay.list.flatMap((p) => [p.x0, p.x1]), zs = lay.list.flatMap((p) => [p.z0, p.z1]);
      const x0 = Math.min(...xs) - 0.3, x1 = Math.max(...xs) + 0.3, z0 = Math.min(...zs) - 0.3, z1 = Math.max(...zs);
      const pts = [[x0, 0, z0], [x1, 0, z0], [x0, top, z1], [x1, top, z1], [(x0 + x1) / 2, top, (z0 + z1) / 2]];
      view = orbit((x0 + x1) / 2, (z0 + z1) / 2, 0, Math.min(24, elFit(54)), 0, 54, pts, 2.5);
    } else {
      const base = VIEWS[view] || VIEWS.field;
      view = { ...base, x: base.x + lay.cx };
    }
    const cam = makeCamera(view, W, H, inset);
    const env = lightOf(st.hour, st.cloud, st.rain, st.haze);
    const tone = toner(env);
    const pal = paletteOf(f, tone);
    const cob = makeCobSprite(tone);
    const hor = fogMix(env);
    const seed = st.seed;

    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawSky(sctx, cam, env, seed);

    lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lctx.clearRect(0, 0, W, H);
    // land starts at the horizon; clouds pass behind it
    drawDistance(lctx, cam, env, tone, lay, seed);
    drawSoil(lctx, cam, env, tone, lay, st, seed);
    drawPlotMarks(lctx, cam, tone, lay);

    // every plant spot in the field: near ones move, the rest are painted into the land
    const V = typeof view === 'object' ? view : VIEWS[view] || VIEWS.field;
    const zAnim = V.zAnim * zAnimScale, zIndiv = V.zIndiv;
    const anim = [], still = [];
    const showPlants = st.planted;
    if (showPlants) {
      const Hm = st.harvested ? 0.3 : f.H;
      for (const sp of spots) {
        const { x, z, r, j } = sp;
        const c = cam.toCam(x, 0, z);
        const d = c[2];
        if (d < 0.3) continue;
        const k = cam.f / d;
        const sx = cam.cx + c[0] * k, sy = cam.cy - c[1] * k;
        const reach = (0.9 + Hm * 0.6) * k;
        if (sx + reach < 0 || sx - reach > W) continue;
        if (sy - (Hm + 0.6) * k > H) continue;
        if (d >= zIndiv) {
          const stride = Math.max(1, Math.floor(d / 14));
          if (j % stride) continue;
        }
        const item = { x: sx, y: sy, k, d, r, j, wx: x, wz: z, far: d >= zIndiv };
        if (!st.harvested && !item.far && d < zAnim && !reduced) anim.push(item); else still.push(item);
      }
      still.sort((a, b) => b.d - a.d);
      anim.sort((a, b) => b.d - a.d);
      const fogC = (c, d) => css(mix(c, hor, clamp((d - 18) / 160) * 0.7));
      const leafMid = tone([84, 168, 52]), leafLit = tone([140, 205, 80]);
      const dryMid = tone([196, 160, 96]), dryLit = tone([232, 206, 140]);
      const midC = mix(leafMid, dryMid, f.dry), litC = mix(leafLit, dryLit, f.dry);
      const tassC = tone([214, 196, 120]);
      let hazed = false;
      for (const it of still) {
        if (!hazed && !it.far) {
          // distance haze over everything far away, before the near plants
          hazed = true;
          const top = cam.horizon - H * 0.05, bot = cam.horizon + H * 0.2;
          const g = lctx.createLinearGradient(0, top, 0, bot);
          g.addColorStop(0, css(hor, 0)); g.addColorStop(0.22, css(hor, 0.32)); g.addColorStop(1, css(hor, 0));
          lctx.fillStyle = g; lctx.fillRect(0, top, W, bot - top);
        }
        const P = plantRandoms(seed, it.r, it.j, plotScale(it.r));
        if (st.harvested) {
          if (it.far) { lctx.fillStyle = fogC(dryMid, it.d); lctx.fillRect(it.x - 0.5, it.y - 0.3 * it.k, Math.max(1, 0.03 * it.k), 0.3 * it.k); }
          else drawStubble(lctx, it.x, it.y, it.k, pal, P, it.k * 0.3 > 12 ? 1 : 0);
          continue;
        }
        if (it.far) {
          if (f.H * it.k < 2.5) { farPuff(lctx, it, f, P, fogC, midC, litC, tassC); continue; }
          drawPlant(lctx, { x: it.x, y: it.y, k: it.k, f, pal, P, t: 0, wind: 0.04, lod: 0, cob, day: 0 });
          continue;
        }
        const lod = f.H * it.k > 28 ? 1 : 0;
        drawPlant(lctx, { x: it.x, y: it.y, k: it.k, f, pal, P, t: 0, wind: 0.04, lod, cob, day: env.day });
      }
    }
    const clouds = makeClouds(env, seed);
    const ps = anim.map((it) => ({ ...it, P: plantRandoms(seed, it.r, it.j, plotScale(it.r)) }));
    const flies = [];
    if (env.night > 0.6 && !st.rain && st.planted && !st.harvested) for (let i = 0; i < 26; i++) flies.push([hash(seed, i, 1), hash(seed, i, 2), hash(seed, i, 3)]);
    const baskets = basketSpots.map((b) => {
      const bp = cam.project(b.bx, 0, b.bz);
      const P = plantRandoms(seed, b.r, b.j, plotScale(b.r));
      const Hp = f.H * P.h;
      const ear = cam.project(b.px - P.flip * 0.14, Hp * 0.42 + 0.12, b.pz);
      const fill = st.basket === 'full' ? (bags ? (bags[b.i] > 0 ? 0.25 + 0.75 * bags[b.i] / bagMax : 0) : 1) : 0;
      const target = bags ? (bags[b.i] > 0 ? 0.25 + 0.75 * bags[b.i] / bagMax : 0) : 1;
      return bp && { x: bp.x, y: bp.y, w: 0.62 * bp.k, d: bp.d, ear, fill, target, i: b.i };
    }).filter(Boolean).sort((a, b) => b.d - a.d);
    scene = { cam, env, tone, f, pal, cob, anim: ps, clouds, flies, baskets, pickT0: scene?.pickT0 || 0 };
  }

  function farPuff(c, it, f, P, fogC, midC, litC, tassC) {
    const k = it.k, Hh = f.H * P.h;
    const hp = Hh * k;
    if (!f.sprouted || f.n === 0) return;
    if (Hh < 0.4) {
      c.fillStyle = fogC(midC, it.d);
      c.beginPath(); c.ellipse(it.x, it.y - hp * 0.45, Math.max(0.7, (0.08 + Hh * 0.4) * k), Math.max(0.6, hp * 0.5), 0, 0, Math.PI * 2); c.fill();
      return;
    }
    c.fillStyle = fogC(midC, it.d);
    c.beginPath(); c.ellipse(it.x, it.y - hp * 0.5, Math.max(0.9, 0.42 * k), hp * 0.55, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = fogC(litC, it.d);
    c.beginPath(); c.ellipse(it.x - 0.1 * k, it.y - hp * 0.62, Math.max(0.6, 0.26 * k), hp * 0.36, 0, 0, Math.PI * 2); c.fill();
    if (f.tassel > 0.3) {
      c.fillStyle = fogC(tassC, it.d);
      c.fillRect(it.x - Math.max(0.5, 0.02 * k), it.y - hp - 0.28 * f.tassel * k, Math.max(1, 0.04 * k), 0.28 * f.tassel * k);
    }
    if (f.open > 0.4) {
      c.fillStyle = fogC([246, 184, 32], it.d);
      c.beginPath(); c.arc(it.x + 0.12 * k * P.flip, it.y - hp * 0.5, Math.max(0.6, 0.07 * k), 0, Math.PI * 2); c.fill();
    }
  }

  function windAt(x, z, t) {
    const base = (0.05 + st.cloud * 0.06 + (st.rain > 0 ? 0.16 + Math.min(0.12, st.rain / 100) : 0) + (st.haze ? 0.04 : 0)) * (st.wind ?? 1);
    const sway = base * (0.55 + 0.45 * Math.sin(t * 0.9 + x * 0.07));
    const gust = base * 1.7 * Math.pow(Math.max(0, Math.sin(t * 0.55 - z * 0.16 - x * 0.05)), 4);
    return sway + gust + base * 0.25 * Math.sin(t * 1.7 + x * 1.3 + z);
  }

  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    if (now - last < 1000 / fps - 2) return;
    last = now;
    draw((now - t0) / 1000);
  }

  function draw(t) {
    if (!W || !H) return;
    const key = keyOf();
    if (key !== bakedKey || !scene) { bake(); bakedKey = key; }
    const { cam, env, f, pal, cob, anim, clouds, flies } = scene;
    const start = performance.now();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(sky, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawClouds(ctx, cam, env, clouds, reduced ? 0 : t);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(land, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const it of anim) {
      const lod = f.H * it.k > 70 ? 2 : 1;
      drawPlant(ctx, { x: it.x, y: it.y, k: it.k, f, pal, P: it.P, t, wind: windAt(it.wx, it.wz, t), lod, cob, day: env.day });
    }
    // baskets, and cobs flying into them while you pick
    const PICK = 1700;
    const pk = scene.pickT0 ? (performance.now() - scene.pickT0) / PICK : 2;
    for (const b of scene.baskets) {
      const fill = pk < 1 ? b.target * clamp((pk - 0.25) / 0.75) : b.fill;
      drawBasket(ctx, b.x, b.y, b.w, cob, scene.tone, b.i + 1, fill);
      if (pk < 1 && b.ear) {
        for (let c = 0; c < 3; c++) {
          const q = clamp((pk - c * 0.18) / 0.55);
          if (q <= 0 || q >= 1) continue;
          const tx = b.x, ty = b.y - b.w * 0.5;
          const x = b.ear.x + (tx - b.ear.x) * q;
          const y = b.ear.y + (ty - b.ear.y) * q - Math.sin(q * Math.PI) * b.w * 0.9;
          const L = Math.max(10, b.w * 0.55);
          ctx.save(); ctx.translate(x, y); ctx.rotate(q * 5 + c);
          ctx.drawImage(cob, -L * 0.16, -L / 2, L * 0.32, L);
          ctx.restore();
        }
      }
    }
    if (scene.pickT0 && pk >= 1) scene.pickT0 = 0;
    for (const [a, b, c] of flies) {
      const x = ((a * W + Math.sin(t * 0.4 + c * 9) * 60 + t * 8 * (c - 0.5)) % W + W) % W;
      const y = H * (0.5 + b * 0.45) + Math.sin(t * 0.7 + a * 20) * 18;
      const on = Math.max(0, Math.sin(t * (1.2 + c) + a * 30));
      if (on < 0.2) continue;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 7);
      g.addColorStop(0, `rgba(230,255,140,${(0.9 * on).toFixed(3)})`); g.addColorStop(1, 'rgba(230,255,140,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 7, y - 7, 14, 14);
    }
    // keep phones smooth: if drawing is slow, fewer plants move
    const spent = performance.now() - start;
    frames++;
    slow = slow * 0.95 + spent * 0.05;
    if (frames > 40 && slow > 24 && zAnimScale > 0.45) { zAnimScale *= 0.8; frames = 0; slow = 0; }
  }

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { size(); if (reduced) draw(0); }) : null;
  ro?.observe(canvas);
  size();
  if (reduced) draw(0); else raf = requestAnimationFrame(frame);

  return {
    update(next) { st = { ...st, ...next }; if (reduced) draw(0); },
    get state() { return { ...st }; },
    // draw one frame now (for still pictures and tests)
    render(t = 0) { draw(t); },
    // play the picking: cobs leave the plants and drop into the baskets
    pick() { if (scene) scene.pickT0 = performance.now(); },
    destroy() { alive = false; cancelAnimationFrame(raf); ro?.disconnect(); },
  };
}

// The farm game state turned into art numbers.
export function artFromSim(s, now, extra = {}) {
  const hour = now.getHours() + now.getMinutes() / 60;
  if (!s) return { ...DEFAULT_STATE, planted: false, hour, ...extra };
  const w = s.today || {};
  let growth = 0;
  if (s.phase === 'grow') growth = s.plant.progress * 0.92;
  else if (s.phase === 'harvest') growth = 0.92 + 0.08 * clamp((s.day - (s.matureDay || s.day)) / 12);
  else if (s.phase === 'sell' || s.phase === 'done') growth = 1;
  return {
    plots: s.plots || 1,
    land: Math.max(s.plots || 1, extra.land || 1),
    perPlot: 1,
    planted: s.phase !== 'plan',
    harvested: s.phase === 'sell' || s.phase === 'done',
    growth,
    health: s.plant?.health ?? 100,
    water: s.soil?.moisture ?? 60,
    nutrients: s.soil?.nutrients ?? 60,
    hour,
    cloud: w.cloud ?? 0.2,
    rain: w.rains ? w.mm || 5 : 0,
    haze: !!w.haze,
    seed: (s.seed || 7) % 997,
    basket: s.phase === 'harvest' ? 'empty' : s.phase === 'sell' || s.phase === 'done' ? 'full' : 'none',
    plotBags: s.phase === 'plan' ? null : splitBags(s.phase === 'sell' || s.phase === 'done' ? s.grain : expectedBags(s), plotShares(s)),
    ...extra,
  };
}

export { VIEWS };
export { VIEW_LIST } from './util.js';
