import { gp } from '@/academy/lib/paths.js';
// Keeps an eye on your running season while the site is open (any page, any tab),
// and tells you when the maize needs you: a phone or computer notification if you allowed
// them, and a banner in the app.
import { useEffect, useState } from 'react';
import { loadRun } from '../lib/store.js';
import { DAY_PACE, CROPS } from './data.js';
import { stepDay } from './sim.js';

const NOTE_KEY = (id) => 'gs_farm_note_' + id;
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch { return {}; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };

export const canNotify = () => typeof window !== 'undefined' && 'Notification' in window;
export const notifyState = () => (canNotify() ? Notification.permission : 'unsupported');

let swReg = null;
export async function setupNotifications(ask) {
  if (!canNotify()) return 'unsupported';
  if ('serviceWorker' in navigator && !swReg) { try { swReg = await navigator.serviceWorker.register('/sw.js'); } catch { /* ignore */ } }
  if (ask && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch { /* ignore */ } }
  return Notification.permission;
}

async function show(title, body, tag) {
  if (!canNotify() || Notification.permission !== 'granted') return;
  const opts = { body, tag, icon: '/icon-192.png', badge: '/icon-192.png', data: { url: gp('/app/farm/play') } };
  try {
    const reg = swReg || ('serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null);
    if (reg) await reg.showNotification(title, opts);
    else new Notification(title, opts);
  } catch { /* ignore */ }
}

// where the season stands right now, without changing the saved game
export function seasonNow(run) {
  if (!run || run.sim?.v !== 4 || run.sim.status !== 'playing') return null;
  const s = structuredClone(run.sim);
  const meta = run.meta || {};
  if (meta.plantedAt) {
    const target = Math.floor((Date.now() - meta.plantedAt) / (DAY_PACE[meta.pace] || DAY_PACE.day));
    let n = 0;
    while (s.day < target && (s.phase === 'grow' || s.phase === 'harvest') && n++ < 3000) { if (!stepDay(s)) break; }
  }
  return { s, runId: meta.runId };
}

// the one thing that needs you most, if any
export function needOf(s) {
  if (!s) return null;
  if (s.phase === 'harvest') {
    const left = CROPS[s.crop].harvestWindow - (s.day - s.matureDay);
    return left <= 0 ? { k: 'losing' } : left <= 3 ? { k: 'closing', n: left } : { k: 'ready' };
  }
  if (s.phase === 'sell') return { k: 'sell' };
  if (s.phase === 'grow' && s.soil.moisture < 25 && !s.auto.water) return { k: 'thirsty' };
  return null;
}

export function useFarmWatch(profile, t) {
  const [need, setNeed] = useState(null);
  useEffect(() => {
    if (!profile) return undefined;
    setupNotifications(false);
    const check = () => {
      const now = seasonNow(loadRun(profile.uid, 'farm'));
      const n = needOf(now?.s);
      setNeed(n);
      if (!n || !now.runId) return;
      // each message once per season (thirst at most once a farm week)
      const sent = read(NOTE_KEY(now.runId));
      const key = n.k === 'thirsty' ? 'thirsty' + Math.floor(now.s.day / 7) : n.k;
      if (sent[key]) return;
      sent[key] = Date.now();
      write(NOTE_KEY(now.runId), sent);
      show(t('note.' + n.k + '.title'), t('note.' + n.k + '.body', { n: n.n }), 'gs-farm-' + n.k);
    };
    check();
    const id = setInterval(check, 30000);
    const vis = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis); };
  }, [profile, t]);
  return need;
}
