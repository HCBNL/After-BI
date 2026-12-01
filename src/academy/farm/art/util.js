// Small helpers shared by the field art: numbers, seeded randomness, colour and the camera.

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

// a fixed random number for any list of integers (same input, same output)
export function hash(...n) {
  let h = 2166136261 >>> 0;
  for (const v of n) { h ^= (v * 374761393) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; }
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- colour ----------
export const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const css = (c, a = 1) => (a >= 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`);

// The light of the moment, worked out from the real hour and the weather.
// Every colour in the picture goes through tone(), so night, dusk, storm and haze
// colour the whole scene instead of a flat layer laid on top.
export function lightOf(hour, cloud, rain, haze) {
  const h = ((hour % 24) + 24) % 24;
  const sunUp = Math.sin(((h - 6) / 12) * Math.PI); // 1 at noon, 0 at 6 and 18, below 0 at night
  const day = smooth((sunUp + 0.12) / 0.4); // 0 deep night, 1 full day
  const warm = clamp(1 - Math.abs(sunUp - 0.08) / 0.28) * (h < 12 ? 0.8 : 1);
  const storm = clamp(rain > 0 ? 0.55 + rain / 40 : cloud > 0.6 ? (cloud - 0.6) * 0.9 : 0);
  return { h, sunUp, day, night: 1 - day, warm: warm * (1 - storm * 0.8), storm, cloud, rain, haze: haze ? 1 : 0 };
}

const NIGHT = [22, 32, 62];
const HAZE = [226, 210, 172];
const STORM = [92, 102, 112];
export function toner(env) {
  const bright = lerp(1, 0.72, env.storm) * lerp(1, 0.97, env.cloud);
  const n = env.night;
  return (c, extra = 0) => {
    let r = c[0] * bright, g = c[1] * bright, b = c[2] * bright;
    if (env.storm) { const s = env.storm * 0.28; r += (STORM[0] - r) * s; g += (STORM[1] - g) * s; b += (STORM[2] - b) * s; }
    if (env.haze) { const s = 0.22 + extra * 0.4; r += (HAZE[0] - r) * s; g += (HAZE[1] - g) * s; b += (HAZE[2] - b) * s; }
    if (env.warm) { const w = env.warm * 0.22; r = r * (1 + w * 0.7); g = g * (1 + w * 0.12); b = b * (1 - w * 0.55); }
    if (n) {
      const k = 1 - n * 0.84;
      r = r * k + NIGHT[0] * n * 0.55; g = g * k + NIGHT[1] * n * 0.55; b = b * k + NIGHT[2] * n * 0.55;
    }
    return [r > 255 ? 255 : r, g > 255 ? 255 : g, b > 255 ? 255 : b];
  };
}

// ---------- camera ----------
// Three ways to look at the same farm. Height and position are in metres.
export const VIEWS = {
  field: { x: 0, y: 2.5, z: -1.2, pitch: 9, yaw: 0, fov: 56, zAnim: 9, zIndiv: 26 },
  row: { x: 0, y: 1.45, z: -0.4, pitch: 2, yaw: 0, fov: 64, zAnim: 8, zIndiv: 22 },
  close: { x: -0.25, y: 1.25, z: -0.7, pitch: 3, yaw: 26, fov: 54, zAnim: 7, zIndiv: 20 },
};
// 'seed' is worked out from the plant you watch, so it follows that one seed as it grows
export const VIEW_LIST = ['field', 'row', 'close', 'seed'];

// inset: parts of the screen covered by menus ({ l, r, t, b } in px); the picture is framed
// for the part you can still see.
export function makeCamera(view, W, H, inset) {
  const I = { l: 0, r: 0, t: 0, b: 0, ...(inset || {}) };
  const Wv = Math.max(60, W - I.l - I.r), Hv = Math.max(60, H - I.t - I.b);
  const V = typeof view === 'object' ? view : VIEWS[view] || VIEWS.field;
  const p = (V.pitch * Math.PI) / 180, y = (V.yaw * Math.PI) / 180;
  const cp = Math.cos(p), sp = Math.sin(p), cy = Math.cos(y), sy = Math.sin(y);
  // fill the screen like a photo set to "cover": wide screens see more, tall phones see the middle
  const span = Math.max(Wv, Hv * 1.3);
  const f = span / 2 / Math.tan((V.fov * Math.PI) / 360);
  const cx = I.l + Wv / 2, cyS = I.t + Hv / 2;
  const toCam = (x, yy, z) => {
    const dx = x - V.x, dy = yy - V.y, dz = z - V.z;
    const x1 = dx * cy - dz * sy, z1 = dx * sy + dz * cy;
    return [x1, dy * cp + z1 * sp, -dy * sp + z1 * cp];
  };
  const fromCam = (c) => ({ x: cx + (f * c[0]) / c[2], y: cyS - (f * c[1]) / c[2], d: c[2], k: f / c[2] });
  return {
    V, W, H, f, yaw: y, cx, cy: cyS, box: { x0: I.l, x1: W - I.r, y0: I.t, y1: H - I.b },
    horizon: cyS - f * Math.tan(p),
    toCam, fromCam,
    project(x, yy, z) { const c = toCam(x, yy, z); return c[2] < 0.05 ? null : fromCam(c); },
    // screen x of a far away direction (for things on the horizon)
    dirX(angle) { return cx + f * Math.tan(angle - y); },
    // a flat shape on the ground, cut where it passes behind the camera
    ground(pts, near = 0.12) {
      const cam = pts.map((p) => toCam(p[0], p[1] || 0, p[2]));
      const out = [];
      for (let i = 0; i < cam.length; i++) {
        const a = cam[i], b = cam[(i + 1) % cam.length];
        const ina = a[2] >= near, inb = b[2] >= near;
        if (ina) out.push(a);
        if (ina !== inb) {
          const t = (near - a[2]) / (b[2] - a[2]);
          out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, near]);
        }
      }
      return out.map(fromCam);
    },
  };
}

export function poly(ctx, pts) {
  if (!pts.length) return false;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  return true;
}
