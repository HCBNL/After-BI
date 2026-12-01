// Farm sounds made in code with the Web Audio API: no sound files, no licences.
// Rain, wind, thunder, crickets at night, birds by day, and short sounds for your actions.
//
//   const snd = createFarmSound()
//   snd.setEnabled(true)            // must follow a tap or click (browser rule)
//   snd.set({ rain: 12, wind: 0.6, night: false, storm: true })
//   snd.play('water' | 'manure' | 'coin' | 'thunder')
//   snd.destroy()

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

export function createFarmSound() {
  let ctx = null, master = null, buses = null;
  let enabled = false;
  let st = { rain: 0, wind: 0.3, night: false, storm: false, birds: true };
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };

  function noiseBuffer(kind) {
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return buf;
  }
  function loop(buf, ...nodes) {
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    let n = src;
    for (const x of nodes) { n.connect(x); n = x; }
    src.start();
    return src;
  }
  const filter = (type, f, q = 0.7) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
  const gain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };

  function build() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    ctx = new Ctx();
    master = gain(0);
    master.connect(ctx.destination);
    const white = noiseBuffer('white'), brown = noiseBuffer('brown');
    // rain: a hiss of many drops plus a soft roar for heavy rain
    const rainHiss = gain(0), rainRoar = gain(0);
    loop(white, filter('highpass', 900), filter('lowpass', 6500), rainHiss, master);
    loop(brown, filter('lowpass', 700), rainRoar, master);
    // wind: deep noise through a moving filter
    const windF = filter('bandpass', 380, 0.9), windG = gain(0);
    loop(brown, windF, windG, master);
    buses = { white, brown, rainHiss, rainRoar, windF, windG };
    return true;
  }

  // ---------- the moving parts ----------
  function apply() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const r = clamp(st.rain / 25);
    buses.rainHiss.gain.setTargetAtTime(st.rain > 0 ? 0.05 + r * 0.16 : 0, t, 0.8);
    buses.rainRoar.gain.setTargetAtTime(st.rain > 0 ? 0.08 + r * 0.35 : 0, t, 0.8);
  }

  function windTick() {
    if (!ctx) return;
    const t = ctx.currentTime;
    const w = clamp(st.wind);
    const gust = Math.random();
    buses.windG.gain.setTargetAtTime((0.03 + w * 0.22) * (0.5 + gust * 0.8), t, 1.2);
    buses.windF.frequency.setTargetAtTime(220 + w * 300 + gust * 380, t, 1.5);
    later(windTick, 1600 + Math.random() * 1800);
  }

  function dripTick() {
    if (ctx && st.rain > 0) {
      const n = 1 + Math.floor(Math.random() * (1 + st.rain / 8));
      for (let i = 0; i < n; i++) burst(buses.white, 2500 + Math.random() * 4000, 0.012 + Math.random() * 0.02, 0.03 + Math.random() * 0.05, Math.random() * 0.08);
    }
    later(dripTick, st.rain > 0 ? 70 + Math.random() * 120 : 500);
  }

  function natureTick() {
    if (ctx && st.rain === 0) {
      if (st.night) cricket(4300 + Math.random() * 500);
      else if (st.birds && Math.random() < 0.5) bird();
    }
    later(natureTick, st.night ? 900 + Math.random() * 900 : 2500 + Math.random() * 5000);
  }

  function thunderTick() {
    if (ctx && st.storm) thunder();
    later(thunderTick, st.storm ? 9000 : 3000);
  }

  // ---------- single sounds ----------
  function burst(buf, freq, dur, vol, delay = 0, type = 'bandpass') {
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = filter(type, freq, 1.2), g = gain(0);
    src.connect(f); f.connect(g); g.connect(master);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.start(t, Math.random() * 3, dur + 0.05);
  }

  function tone(freq, start, dur, vol, slideTo) {
    const o = ctx.createOscillator(), g = gain(0);
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, start);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    o.connect(g); g.connect(master);
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(vol, start + Math.min(0.02, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.start(start); o.stop(start + dur + 0.05);
  }

  function cricket(f) {
    const t = ctx.currentTime;
    for (let i = 0; i < 3; i++) tone(f, t + i * 0.055, 0.035, 0.018);
  }

  function bird() {
    const t = ctx.currentTime;
    const notes = 2 + Math.floor(Math.random() * 3);
    const base = 2200 + Math.random() * 1400;
    for (let i = 0; i < notes; i++) tone(base * (1 + Math.random() * 0.2), t + i * 0.16, 0.11, 0.025, base * (1.3 + Math.random() * 0.4));
  }

  function thunder() {
    const t = ctx.currentTime;
    // the crack
    burst(buses.white, 2500, 0.25, 0.25, 0, 'highpass');
    // the long rumble
    const src = ctx.createBufferSource();
    src.buffer = buses.brown;
    src.playbackRate.value = 0.6;
    const f = filter('lowpass', 260), g = gain(0);
    src.connect(f); f.connect(g); g.connect(master);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.9, t + 0.15);
    g.gain.setTargetAtTime(0.5, t + 0.5, 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 6);
    f.frequency.setValueAtTime(420, t);
    f.frequency.exponentialRampToValueAtTime(120, t + 5);
    src.start(t, Math.random() * 2, 6.2);
  }

  const SHOTS = {
    water: () => { for (let i = 0; i < 14; i++) burst(buses.white, 1800 + Math.random() * 3000, 0.08, 0.08, i * 0.035); },
    manure: () => { burst(buses.brown, 180, 0.35, 0.5, 0, 'lowpass'); burst(buses.brown, 140, 0.3, 0.35, 0.18, 'lowpass'); },
    coin: () => { const t = ctx.currentTime; tone(1568, t, 0.12, 0.08); tone(2093, t + 0.09, 0.35, 0.08); },
    thunder,
  };

  return {
    get enabled() { return enabled; },
    setEnabled(on) {
      enabled = !!on;
      if (enabled && !ctx) {
        if (!build()) { enabled = false; return; }
        windTick(); dripTick(); natureTick(); thunderTick();
      }
      if (!ctx) return;
      if (enabled) ctx.resume();
      master.gain.setTargetAtTime(enabled ? 0.9 : 0, ctx.currentTime, 0.4);
      apply();
    },
    // browsers keep sound asleep until the first tap; call this from a tap
    wake() { if (enabled && ctx && ctx.state !== 'running') ctx.resume(); },
    set(next) { st = { ...st, ...next }; apply(); },
    play(name) { if (enabled && ctx && SHOTS[name]) SHOTS[name](); },
    destroy() { timers.forEach(clearTimeout); timers.clear(); if (ctx) ctx.close(); ctx = null; },
  };
}

// the sound state from the farm game and the clock
export function soundFromSim(s, now) {
  const h = now.getHours();
  const w = s?.today || {};
  const rain = w.rains ? w.mm || 5 : 0;
  return {
    rain,
    storm: rain >= 14,
    wind: clamp(0.2 + (w.cloud ?? 0.2) * 0.3 + (rain ? 0.35 : 0) + (w.haze ? 0.15 : 0)),
    night: h < 6 || h >= 19,
    birds: h >= 6 && h < 18,
  };
}
