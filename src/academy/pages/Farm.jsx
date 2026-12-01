import { gp } from '@/academy/lib/paths.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useBlocker, Navigate } from 'react-router-dom';
import {
  Sprout, Droplets, CloudRain, Sun, Moon, CloudSun, Wind, Thermometer, Wallet, Store, ShoppingBasket, Handshake,
  BookOpen, LogOut, Menu, X, ArrowRight, ArrowLeft, Award, Trophy, Leaf, Wheat, Tractor, CalendarDays, Package,
  Lightbulb, ShieldCheck, Crown, Lock, NotebookPen, Users, RotateCcw, Umbrella, Waves, Heart, Mountain, Columns3, ZoomIn, Volume2, VolumeX, Bell,
} from 'lucide-react';
import { useApp, fmt } from '../lib/app.jsx';
import { getFarm, farmStart, farmSubmit, farmSync, farmRun, saveRun, loadRun, clearRun, errorText, LOCAL } from '../lib/store.js';
import * as F from '../farm/sim.js';
import { FarmScene } from '../farm/FarmScene.jsx';
import { createFarmSound, soundFromSim } from '../farm/sound.js';
import { setupNotifications, notifyState } from '../farm/watch.js';
import { STAGES, CROPS, COSTS, DAY_PACE, SEASONS, seasonFor, stageFor, WEIGHTS } from '../farm/data.js';
import { Money, Modal, Petal, Logo, Mark } from '../components/ui.jsx';
import { GameDock } from '../components/GameDock.jsx';
import { Hero } from '../components/Shell.jsx';
import { Stars } from './Home.jsx';

const MONTHS = { en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], fr: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'] };
const RUN_KEY = 'farm';
const isActive = (r) => !!(r && r.sim?.v === 4 && r.sim?.status === 'playing');
// the season on the server wins when it is newer than the one on this device
async function resumeRun(profile) {
  const run = await farmRun(profile);
  if (!run) return false;
  const local = loadRun(profile.uid, RUN_KEY);
  if (isActive(local) && local.meta?.runId === run.runId && (local.meta.log || []).length >= run.log.length) return true;
  const sim = F.replaySeason(run.profile, run.seed, run.log);
  if (sim.status !== 'playing') return false;
  saveRun(profile.uid, RUN_KEY, { sim, meta: { runId: run.runId, pace: run.pace, log: run.log, plantedAt: run.plantedAt } });
  return true;
}
function insetFor({ w, h }, panelOpen) {
  if (w > 760) return { l: 120, r: panelOpen ? Math.min(530, w * 0.5) : 110, t: 0, b: 0 };
  return { l: 46, r: 0, t: 0, b: panelOpen ? Math.round(h * 0.58 + 78) : 84 };
}
const VIEWS = ['field', 'row', 'close', 'seed'];
const VIEW_ICON = { field: Mountain, row: Columns3, close: ZoomIn, seed: Sprout };

// ================= farm home: the farmer's progress =================
export default function FarmHome() {
  const { t, profile, lang } = useApp();
  const nav = useNavigate();
  const [farm, setFarm] = useState(null);
  const [err, setErr] = useState('');
  const [pace, setPace] = useState('day');
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(() => isActive(profile ? loadRun(profile.uid, RUN_KEY) : null));

  useEffect(() => { if (profile) getFarm(profile).then(setFarm).catch((e) => setErr(errorText(t, e))); }, [profile, t]);
  // a season started on another device: rebuild it here from its saved moves
  useEffect(() => {
    if (!profile) return;
    resumeRun(profile).then((ok) => { if (ok) setActive(true); }).catch(() => {});
  }, [profile]);

  const stage = farm ? stageFor(farm.stage) : STAGES[0];
  const season = farm ? seasonFor(farm.seasonNo) : SEASONS[0];
  const locked = stage.premium && !profile?.premium;

  const [note, setNote] = useState(notifyState);
  const askNote = async () => setNote(await setupNotifications(true));
  const start = async () => {
    setBusy(true); setErr('');
    // the start tap is a good moment to ask once for notifications
    setupNotifications(true).then(setNote);
    try {
      const res = await farmStart(profile, pace);
      const sim = F.newSeason(res.profile, res.seed);
      saveRun(profile.uid, RUN_KEY, { sim, meta: { runId: res.runId, pace, log: [], plantedAt: null } });
      nav(gp('/app/farm/play'));
    } catch (e) { console.error(e); setErr(errorText(t, e)); }
    setBusy(false);
  };

  return (
    <div className="page">
      <Hero eyebrow={t('j.farmer')} title={t('farm.title')} line={t('farm.line')}
        info={{ title: t('farm.info.title'), body: <p>{t('farm.info.body')}</p> }} />

      <section className="block">
        <h2 className="block-title">{t('farm.path')}</h2>
        <div className="card pilgrim">
          <svg className="pilgrim-road" viewBox="0 0 1000 170" preserveAspectRatio="none" aria-hidden="true">
            <path d="M20 120 C 140 20, 230 150, 340 80 S 560 10, 660 90 S 860 150, 980 50" stroke="#e7e2d6" strokeWidth="22" fill="none" strokeLinecap="round" />
            <path d="M20 120 C 140 20, 230 150, 340 80 S 560 10, 660 90 S 860 150, 980 50" stroke="#c9bfa6" strokeWidth="2" strokeDasharray="8 10" fill="none" />
          </svg>
          <div className="pilgrim-stops">
            {STAGES.map((st) => {
              const state = !farm ? 'next' : st.id < farm.stage ? 'done' : st.id === farm.stage ? 'now' : 'next';
              return (
                <div key={st.id} className={'stop ' + state}>
                  <span className="stop-dot">{state === 'done' ? <Leaf size={18} /> : st.id}</span>
                  <b>{t('fs.' + st.key)}</b>
                  <span>{st.maxPlots === 1 ? t('farm.plot1') : t('farm.plots', { n: st.maxPlots })}</span>
                  {st.premium && <span className="tag gold sm"><Crown size={11} /> {t('premium')}</span>}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="block">
        <div className="two">
          <div className="card">
            <h3 className="card-title"><Tractor size={18} /> {t('farm.yourFarm')}</h3>
            {farm ? (
              <ul className="price-facts">
                <li><span>{t('farm.wallet')}</span><Money v={farm.wallet} /></li>
                <li><span>{t('farm.seedStore')}</span><b>{fmt(farm.seedBags)} {t('f.bags')}</b></li>
                <li><span>{t('farm.restaurants')}</span><b>{farm.restaurants}</b></li>
                <li><span>{t('farm.stage')}</span><b>{t('fs.' + stage.key)}</b></li>
                <li><span>{t('farm.seasonNo')}</span><b>{farm.seasonNo}</b></li>
              </ul>
            ) : <div className="center-pad"><span className="dots dark"><i /><i /><i /></span></div>}
          </div>
          <div className="card season-card">
            <h3 className="card-title"><CalendarDays size={18} /> {t('farm.nextSeason')}</h3>
            <div className={'season-pill ' + season.id}>
              {season.hard ? <Sun size={18} /> : <CloudRain size={18} />}
              <div><b>{t('season.' + season.id)}</b><span>{t('season.' + season.id + '.line', { m: MONTHS[lang][season.startMonth - 1] })}</span></div>
            </div>
            {note !== 'unsupported' && (
              <button className={'note-row' + (note === 'granted' ? ' on' : '')} onClick={askNote} disabled={note !== 'default'}>
                <Bell size={16} /> {t(note === 'granted' ? 'note.on' : note === 'denied' ? 'note.blocked' : 'note.enable')}
              </button>
            )}
            {active ? (
              <Link className="btn red big full mt" to={gp('/app/farm/play')}>{t('farm.continue')} <ArrowRight size={18} /></Link>
            ) : locked ? (
              <Link className="btn dark big full mt" to={gp('/app/premium')}><Crown size={18} /> {t('farm.unlock')}</Link>
            ) : (
              <>
                <div className="field-label mt">{t('farm.pace')}</div>
                <div className="choice-list">
                  {['fast', 'day', 'week'].map((k) => <Choice key={k} on={pace === k} onClick={() => setPace(k)} title={t('pace.' + k)} line={t('pace.' + k + '.hint')} />)}
                </div>
                <button className="btn red big full mt" onClick={start} disabled={busy || !farm}>
                  {busy ? <span className="dots"><i /><i /><i /></span> : <>{t('farm.startSeason')} <ArrowRight size={18} /></>}
                </button>
              </>
            )}
            {err && <p className="pc-msg bad mt">{err}</p>}
          </div>
        </div>
      </section>

      {farm?.history?.length > 0 && (
        <section className="block">
          <h2 className="block-title">{t('farm.history')}</h2>
          <div className="card">
            <ul className="price-facts">
              {farm.history.map((h, i) => (
                <li key={i}><span>{t('farm.seasonN', { n: h.seasonNo })} · {t('season.' + h.season)} · {t('fs.' + stageFor(h.stage).key)}</span>
                  <span className="vs"><Money v={h.profit} className={h.profit < 0 ? 'neg' : ''} /> <b className={h.passed ? '' : 'neg'}>{h.total}</b></span></li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}

// ================= the season, live =================
export function FarmPlay() {
  const { t, profile, lang, setProfile } = useApp();
  const nav = useNavigate();
  const simRef = useRef(null);
  const metaRef = useRef(null);
  const [loaded] = useState(() => {
    const saved = profile ? loadRun(profile.uid, RUN_KEY) : null;
    if (saved?.sim?.v === 4) { simRef.current = saved.sim; metaRef.current = saved.meta; return true; }
    return false;
  });
  const [, setVer] = useState(0);
  const bump = useCallback(() => setVer((v) => v + 1), []);
  const [tool, setTool] = useState('farm');
  const [panelOpen, setPanelOpen] = useState(true);
  const [now, setNow] = useState(new Date());
  const [pulse, setPulse] = useState({ water: 0, manure: 0 });
  const [pick, setPick] = useState(0);
  const [picking, setPicking] = useState(false);
  const [view, setView] = useState(() => { try { return localStorage.getItem('gs_farm_view') || 'field'; } catch { return 'field'; } });
  // sounds made in code: on unless the player turned them off
  const sound = useRef(null);
  const [soundOn, setSoundOn] = useState(() => { try { return localStorage.getItem('gs_farm_sound') !== 'off'; } catch { return true; } });
  useEffect(() => {
    const snd = createFarmSound();
    sound.current = snd;
    const wake = () => { if (snd.enabled) snd.wake(); };
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => { window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake); snd.destroy(); };
  }, []);
  useEffect(() => { sound.current?.setEnabled(soundOn); try { localStorage.setItem('gs_farm_sound', soundOn ? 'on' : 'off'); } catch { /* ignore */ } }, [soundOn]);
  const toggleSound = () => setSoundOn((v) => !v);
  // the parts of the screen the menus cover, so the camera frames the crop in the part you see
  const [screen, setScreen] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => { const on = () => setScreen({ w: window.innerWidth, h: window.innerHeight }); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  const nextView = () => setView((v) => { const n = VIEWS[(VIEWS.indexOf(v) + 1) % VIEWS.length]; try { localStorage.setItem('gs_farm_view', n); } catch { /* ignore */ } return n; });
  const [toast, setToast] = useState(null);

  const s = simRef.current;
  const syncTimer = useRef(0);
  const save = useCallback(() => {
    if (!profile || !simRef.current) return;
    saveRun(profile.uid, RUN_KEY, { sim: simRef.current, meta: metaRef.current });
    // send the moves online a moment later (one call for a burst of taps)
    clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => {
      const m = metaRef.current;
      if (m && simRef.current?.status === 'playing') farmSync(profile, m.runId, m.log, m.plantedAt).catch(() => {});
    }, 1200);
  }, [profile]);
  const live = s && s.status === 'playing';
  const blocker = useBlocker(({ currentLocation, nextLocation }) => !!live && currentLocation.pathname !== nextLocation.pathname);

  const doAct = useCallback((type, args = []) => {
    const st = simRef.current;
    const d = st.day;
    const res = F.act(st, type, args);
    if (res.ok) {
      metaRef.current.log.push({ d, t: type, a: args });
      if (type === 'plant') metaRef.current.plantedAt = Date.now();
      if (['plant', 'harvest', 'sellMarket', 'sellRestaurant'].includes(type)) sound.current?.play('coin');
      if (type === 'water') setPulse((p) => ({ ...p, water: p.water + 1 }));
      if (type === 'manure') setPulse((p) => ({ ...p, manure: p.manure + 1 }));
      if (type === 'harvest' || type === 'finish') { setTool('farm'); setPanelOpen(true); }
      save();
    } else if (res.error) setToast(t('f.err.' + res.error));
    bump();
    return res;
  }, [bump, save, t]);

  // the farm runs on real time: catch up every second, also after being away
  useEffect(() => {
    if (!s) return undefined;
    const tick = () => {
      const st = simRef.current, meta = metaRef.current;
      setNow(new Date());
      if (!st || st.status !== 'playing' || !meta.plantedAt) return;
      const ms = DAY_PACE[meta.pace] || DAY_PACE.normal;
      const target = Math.floor((Date.now() - meta.plantedAt) / ms);
      let changed = false, n = 0;
      const prevWater = st.spent.irrigation, prevManure = st.spent.manure, prevPhase = st.phase;
      while (st.day < target && (st.phase === 'grow' || st.phase === 'harvest') && n++ < 2000) { if (!F.stepDay(st)) break; changed = true; }
      if (changed) {
        if (st.spent.irrigation > prevWater) setPulse((p) => ({ ...p, water: p.water + 1 }));
        if (st.spent.manure > prevManure) setPulse((p) => ({ ...p, manure: p.manure + 1 }));
        if (prevPhase === 'grow' && st.phase === 'harvest') { setTool('farm'); setPanelOpen(true); }
        save(); bump();
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  // the weather and the hour set the sounds; water and manure make their own
  const sndKey = s ? `${s.day}|${s.today?.mm}|${s.today?.cloud}|${now.getHours()}` : '';
  useEffect(() => { if (s) sound.current?.set(soundFromSim(s, now)); }, [sndKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (pulse.water) sound.current?.play('water'); }, [pulse.water]);
  useEffect(() => { if (pulse.manure) sound.current?.play('manure'); }, [pulse.manure]);
  useEffect(() => { if (!toast) return undefined; const id = setTimeout(() => setToast(null), 2800); return () => clearTimeout(id); }, [toast]);

  if (!profile) return null;
  if (!s) return <Navigate to={gp('/app/farm')} replace />;

  const msDay = DAY_PACE[metaRef.current.pace] || DAY_PACE.normal;
  const nextIn = metaRef.current.plantedAt ? msDay - ((Date.now() - metaRef.current.plantedAt) % msDay) : null;
  // harvest: the cobs fly into the baskets first, then the harvest is booked
  const harvest = () => {
    if (picking) return;
    setPicking(true);
    setPick((n) => n + 1);
    sound.current?.play('manure');
    setTimeout(() => { doAct('harvest'); setPicking(false); }, 1700);
  };
  const props = { s, t, lang, doAct, msDay, nextIn, setTool, harvest, picking };

  const done = s.status === 'done';
  const tools = [
    { id: 'farm', icon: Sprout, alert: s.phase === 'plan' || s.phase === 'harvest' || s.phase === 'sell' || (s.phase === 'grow' && (s.soil.moisture < 30 || s.soil.nutrients < 30)) },
    { id: 'weather', icon: CloudSun }, { id: 'wallet', icon: Wallet },
    { id: 'diary', icon: NotebookPen }, { id: 'help', icon: BookOpen },
  ].map((x) => ({ ...x, label: t('ft.' + x.id) }));

  return (
    <div className="fgame">
      <FarmScene farm={s} now={now} pulse={pulse} view={view} inset={insetFor(screen, panelOpen)} pick={pick} />
      <header className="fgame-top">
        <span className="fgame-brand" title={t('j.farmer') + ' · ' + t('fs.' + stageFor(s.stage).key)}><Mark size={26} /></span>
        <FarmHud s={s} t={t} lang={lang} now={now} nextIn={nextIn} msDay={msDay} view={view} onView={nextView} />
      </header>
      {s.booking && s.booking.accepted === null && (
        <div className="booking-banner">
          <Handshake size={18} />
          <span>{t('f.bookingOffer', { n: fmt(s.booking.bags) })}</span>
          <button className="btn red sm" onClick={() => doAct('book', [true])}>{t('f.accept')}</button>
          <button className="btn light sm" onClick={() => doAct('book', [false])}>{t('f.decline')}</button>
        </div>
      )}
      {toast && <div className="toast bad">{toast}</div>}
      <button className={'mute-btn' + (soundOn ? '' : ' off')} onClick={toggleSound} aria-label={t(soundOn ? 'f.mute' : 'f.unmute')} aria-pressed={!soundOn}>
        {soundOn ? <Volume2 size={20} /> : <VolumeX size={20} />}
        <span className="mute-tip">{t(soundOn ? 'f.mute' : 'f.unmute')}</span>
      </button>
      <GameDock
        tools={tools} active={done ? 'farm' : tool} open={done || panelOpen} setOpen={setPanelOpen}
        onPick={(id) => setTool(id)} title={done ? t('f.res.title') : t('ft.' + tool)}
        onLeave={() => nav(gp('/app/farm'))} leaveLabel={t('f.leaveBtn')}>
        {done ? <SeasonResults s={s} meta={metaRef.current} save={save} t={t} profile={profile} setProfile={setProfile} nav={nav} /> : (
          <>
            {tool === 'farm' && <FarmPanel {...props} />}
            {tool === 'weather' && <WeatherPanel {...props} now={now} />}
            {tool === 'wallet' && <WalletPanel {...props} />}
            {tool === 'diary' && <DiaryPanel {...props} />}
            {tool === 'help' && <HelpPanel {...props} />}
          </>
        )}
      </GameDock>
      {blocker.state === 'blocked' && (
        <Modal>
          <div className="confirm">
            <Petal id="leave" icon={LogOut} size={56} />
            <h3 className="modal-title">{t('game.leave.title')}</h3>
            <p className="muted">{t('f.leave.line')}</p>
            <div className="confirm-actions">
              <button className="btn line" onClick={() => blocker.reset()}>{t('game.leave.stay')}</button>
              <button className="btn red" onClick={() => { save(); blocker.proceed(); }}>{t('game.leave.go')}</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ---------- overlay on the scene ----------
function WeatherIcon({ w, night, size = 18 }) {
  if (!w) return night ? <Moon size={size} /> : <Sun size={size} />;
  if (w.rains) return <CloudRain size={size} />;
  if (night) return <Moon size={size} />;
  if (w.haze) return <Wind size={size} />;
  return w.cloud > 0.5 ? <CloudSun size={size} /> : <Sun size={size} />;
}
const fmtDate = (s, d, lang) => { const x = F.dateOf(s, d); return `${x.date} ${MONTHS[lang][x.month - 1]}`; };
const clockStr = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
const mmss = (ms) => { const m = Math.floor(ms / 60000), sec = Math.floor((ms % 60000) / 1000); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}:${String(sec).padStart(2, '0')}`; };

function Gauge({ label, v, tone }) {
  return (
    <div className={'gauge ' + (tone || '')}>
      <span>{label}</span>
      <div className="gauge-bar"><i style={{ width: Math.round(Math.max(0, Math.min(100, v))) + '%' }} /></div>
    </div>
  );
}

// A round icon with a ring that fills like a gauge, and an optional small number.
// On hover (or focus) our own label slides out with the name and the detail.
function RailItem({ icon: Icon, v, value, tone, name, detail, spin, onClick }) {
  const pct = Math.max(0, Math.min(100, v ?? 0));
  const Tag = onClick ? 'button' : 'div';
  const R = 19, C = 2 * Math.PI * R;
  const more = detail ?? (value != null ? value : v != null ? Math.round(pct) + '%' : null);
  return (
    <Tag className={'rail-item ' + (tone || '') + (onClick ? ' click' : '')} aria-label={name + (more != null ? ', ' + more : '')} onClick={onClick} type={onClick ? 'button' : undefined} tabIndex={onClick ? undefined : 0}>
      <svg viewBox="0 0 46 46" className="rail-ring" aria-hidden="true">
        <circle cx="23" cy="23" r={R} className="ring-bg" />
        {v != null && <circle cx="23" cy="23" r={R} className="ring-fg" strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} />}
      </svg>
      <Icon size={18} className={spin ? 'spin-slow' : ''} />
      {value != null && <b className="rail-val">{value}</b>}
      <span className="rail-tip" role="tooltip"><b>{name}</b>{more != null && <span>{more}</span>}</span>
    </Tag>
  );
}

function FarmHud({ s, t, lang, now, nextIn, msDay, view, onView }) {
  const night = now.getHours() < 6 || now.getHours() >= 19;
  const w = s.today || F.weatherOn(s, Math.max(1, s.day));
  const growing = s.phase !== 'plan';
  const dayPct = nextIn != null && msDay ? 100 - (nextIn / msDay) * 100 : 0;
  return (
    <div className="rail">
      <RailItem icon={VIEW_ICON[view] || Mountain} tone="view" name={t('f.r.view')} detail={t('f.r.view.' + view)} onClick={onView} />
      <RailItem icon={Wallet} value={fmt(s.wallet)} tone={s.wallet < 10 ? 'bad' : 'gold'} name={t('farm.wallet')} detail={t('f.r.coins', { n: fmt(s.wallet) })} />
      <RailItem icon={CalendarDays} v={s.plant.progress * 100} value={growing ? s.day : 0} tone="yellow" name={t('f.dayN', { n: growing ? s.day : 0 })} detail={fmtDate(s, Math.max(1, s.day), lang)} />
      <RailItem icon={night ? Moon : Sun} v={dayPct} value={clockStr(now)} tone="clock" name={t('f.r.time')} detail={nextIn != null ? t('f.nextDay', { m: mmss(nextIn) }) : clockStr(now)} />
      <RailItem icon={() => <WeatherIcon w={w} night={night} size={18} />} value={w.temp + '°'} name={t('ft.weather')} detail={w.temp + '°'} />
      <RailItem icon={Umbrella} v={w.chance} value={w.chance + '%'} tone="blue" name={t('f.r.rain')} />
      <RailItem icon={Waves} v={w.hum} value={w.hum + '%'} tone="sky" name={t('f.r.hum')} />
      <div className="rail-gap" />
      <RailItem icon={Droplets} v={s.soil.moisture} tone={s.soil.moisture < 30 ? 'bad' : 'blue'} name={t('f.g.water')} />
      <RailItem icon={Package} v={s.soil.nutrients} tone={s.soil.nutrients < 30 ? 'bad' : 'brown'} name={t('f.g.food')} />
      <RailItem icon={Heart} v={s.plant.health} tone={s.plant.health < 50 ? 'bad' : 'green'} name={t('f.g.health')} />
      <RailItem icon={Sprout} v={s.plant.progress * 100} tone="yellow" name={t('f.growth')} detail={t('f.stage.' + F.stageName(s.plant)) + ' · ' + Math.round(s.plant.progress * 100) + '%'} />
    </div>
  );
}

// ---------- panels ----------
// One panel for the farm: it only shows what you can do right now, with plain buttons.
function FarmPanel(props) {
  const { s } = props;
  if (s.phase === 'plan') return <PlanStep {...props} />;
  if (s.phase === 'sell') return <SellStep {...props} />;
  return <GrowStep {...props} />;
}

function Choice({ on, onClick, title, line, right }) {
  return (
    <button className={'choice' + (on ? ' on' : '')} onClick={onClick} type="button">
      <span className="choice-dot" />
      <span className="choice-text"><b>{title}</b>{line && <small>{line}</small>}</span>
      {right}
    </button>
  );
}

function HandSwitch({ s, t, doAct, planning }) {
  const on = s.auto.water || s.auto.manure;
  return (
    <div className="card">
      <h3 className="card-title"><Users size={17} /> {t('f.hand')}</h3>
      <div className="choice-list">
        <Choice on={!on} onClick={() => doAct('auto', [false, false])} title={t('f.hand.self')} line={t('f.hand.selfLine')} />
        <Choice on={on} onClick={() => doAct('auto', [true, true])} title={t('f.hand.hire')}
          line={s.handPaid && !planning ? t('f.hand.paid') : t('f.hand.hireLine', { c: fmt(COSTS.farmHandPerPlot * s.plots) })} />
      </div>
    </div>
  );
}

function PlanStep({ s, t, doAct }) {
  const stage = stageFor(s.stage);
  const c = F.planCost(s);
  const short = s.wallet < c.total;
  return (
    <div className="panel-stack">
      <div className="card">
        <h3 className="card-title"><Sprout size={17} /> {t('f.plan.howMany')}</h3>
        <p className="muted small">{t('f.plan.oneSeed', { c: fmt(COSTS.rentPerPlot) })}</p>
        <div className="num-tiles mt">
          {Array.from({ length: stage.maxPlots }, (_, k) => k + 1).map((n) => (
            <button key={n} className={'num-tile' + (s.plots === n ? ' on' : '')} onClick={() => doAct('plots', [n])}>{n}</button>
          ))}
        </div>
      </div>
      <HandSwitch s={s} t={t} doAct={doAct} planning />
      <div className="card">
        <div className="pay-row"><span>{t('f.plan.pay')}</span><Money v={c.total} /></div>
        <div className="pay-row muted"><span>{t('f.plan.have')}</span><Money v={s.wallet} className={short ? 'neg' : ''} /></div>
        <button className="btn red big full mt" onClick={() => doAct('plant')} disabled={short}><Sprout size={18} /> {t('f.plant')}</button>
      </div>
    </div>
  );
}

function GrowStep({ s, t, doAct, harvest, picking }) {
  const wCost = F.irrigateCost(s, Math.max(1, s.day));
  const late = s.plant.progress >= 0.85;
  return (
    <div className="panel-stack">
      {s.phase === 'harvest' && (
        <div className="card harvest-card">
          <h3 className="card-title"><Wheat size={17} /> {t('f.ready')}</h3>
          <p className="muted small">{t('f.ready.line', { d: CROPS.maize.harvestWindow })}</p>
          <button className="btn red big full mt" onClick={harvest} disabled={picking}><Wheat size={18} /> {picking ? t('f.picking') : t('f.harvest', { c: fmt(COSTS.harvestPerPlot * s.plots) })}</button>
        </div>
      )}
      <TipCard s={s} t={t} />
      {s.phase === 'grow' && (
        <div className="card">
          <div className="act-row">
            <div className="act-info"><Droplets size={18} /><Gauge label={t('f.g.water')} v={s.soil.moisture} tone={s.soil.moisture < 30 ? 'bad' : 'blue'} /></div>
            <button className="btn dark" onClick={() => doAct('water')}>{t('f.water.do')} <Money v={wCost} /></button>
          </div>
          <div className="act-row">
            <div className="act-info"><Package size={18} /><Gauge label={t('f.g.food')} v={s.soil.nutrients} tone={s.soil.nutrients < 30 ? 'bad' : 'brown'} /></div>
            <button className="btn dark" onClick={() => doAct('manure')} disabled={late}>{t('f.manure.do')} <Money v={COSTS.manurePerPlot * s.plots} /></button>
          </div>
        </div>
      )}
      <div className="card">
        <ul className="price-facts">
          <li><span>{t('f.growth')}</span><b>{t('f.stage.' + F.stageName(s.plant))} · {Math.round(s.plant.progress * 100)}%</b></li>
          <li><span>{t('f.g.health')}</span><b className={s.plant.health < 50 ? 'neg' : ''}>{Math.round(s.plant.health)}%</b></li>
          <li><span>{t('f.expected')}</span><b>{fmt(F.expectedBags(s))} {t('f.bags')}</b></li>
          <li><span>{t('f.price')}</span><Money v={F.priceOn(s, Math.max(1, s.day))} /></li>
        </ul>
      </div>
      <PlotsCard s={s} t={t} />
      {s.phase === 'grow' && <HandSwitch s={s} t={t} doAct={doAct} />}
    </div>
  );
}

function SellStep({ s, t, doAct }) {
  const price = F.priceOn(s, s.day);
  const left = F.left(s);
  const need = s.plots * CROPS.maize.seedPerPlot;
  const keep = Math.min(need, left + s.reserve);
  return (
    <div className="panel-stack">
      <div className="card">
        <h3 className="card-title"><Wheat size={17} /> {t('f.harvested', { n: fmt(s.grain) })}</h3>
        <ul className="price-facts">
          <li><span>{t('f.price')}</span><Money v={price} /></li>
          {s.sold.booked > 0 && <li><span>{t('f.soldBooked')}</span><b>{fmt(s.sold.booked)} {t('f.bags')}</b></li>}
          <li><span>{t('f.leftToSell')}</span><b>{fmt(left)} {t('f.bags')}</b></li>
        </ul>
      </div>
      <PlotsCard s={s} t={t} />
      <div className="card">
        <h3 className="card-title"><Sprout size={17} /> {t('f.reserve')}</h3>
        <div className="choice-list">
          <Choice on={s.reserve > 0} onClick={() => doAct('reserve', [keep])} title={t('f.keepSeed', { n: keep })} line={t('f.keepSeedLine')} />
          <Choice on={s.reserve === 0} onClick={() => doAct('reserve', [0])} title={t('f.keepNone')} />
        </div>
      </div>
      <div className="card">
        <h3 className="card-title"><Store size={17} /> {t('f.sellTitle')}</h3>
        <div className="sell-list">
          {s.restaurants > 0 && (
            <button className="sell-btn" disabled={left <= 0} onClick={() => doAct('sellRestaurant', [s.restaurants])}>
              <b>{t('f.sell.known', { n: s.restaurants })}</b><small>{t('f.sell.knownLine', { n: fmt(Math.min(left, s.restaurants * COSTS.restaurantBags)) })}</small>
            </button>
          )}
          <button className="sell-btn" disabled={left <= 0} onClick={() => doAct('sellRestaurant', [s.restaurants + 1])}>
            <b>{t('f.sell.newRest')}</b><small>{t('f.sell.newRestLine', { c: fmt(COSTS.restaurantOutreach), n: COSTS.restaurantBags })}</small>
          </button>
          <button className="sell-btn" disabled={left <= 0} onClick={() => doAct('sellMarket', [Math.min(5, left)])}>
            <b>{t('f.sell.market5', { n: Math.min(5, left) })}</b><small>{t('f.sell.marketLine', { f: Math.round(COSTS.marketFee * 100) })}</small>
          </button>
          {left > 5 && (
            <button className="sell-btn" onClick={() => doAct('sellMarket', [left])}>
              <b>{t('f.sell.marketAll', { n: fmt(left) })}</b><small>{t('f.sell.marketLine', { f: Math.round(COSTS.marketFee * 100) })}</small>
            </button>
          )}
        </div>
      </div>
      <button className="btn red big full" onClick={() => doAct('finish')}>{t('f.finish')} <ArrowRight size={18} /></button>
    </div>
  );
}

// what every plot gives: expected while growing, real bags after the harvest
function PlotsCard({ s, t }) {
  if (s.plots < 2) return null;
  const done = s.phase === 'sell' || s.phase === 'done';
  const bags = F.splitBags(done ? s.grain : F.expectedBags(s), F.plotShares(s));
  const max = Math.max(1, ...bags);
  return (
    <div className="card">
      <h3 className="card-title"><Sprout size={17} /> {t(done ? 'f.plots.got' : 'f.plots.expect')}</h3>
      <ul className="plot-list">
        {bags.map((b, i) => (
          <li key={i}>
            <span className="plot-tag">{i + 1}</span>
            <span className="plot-bar"><i style={{ width: (b / max) * 100 + '%' }} /></span>
            <b>{fmt(b)} {t('f.bags')}</b>
          </li>
        ))}
      </ul>
      <p className="muted small mt">{t('f.plots.why')}</p>
    </div>
  );
}

function TipCard({ s, t }) {
  let k = 'fine';
  if (s.soil.moisture < 30) k = 'thirsty';
  else if (s.soil.nutrients < 30 && s.plant.progress < 0.62) k = 'hungry';
  else if (s.today && s.today.sun < 0.45) k = 'cloudy';
  else if (s.phase === 'harvest') k = 'harvest';
  return <div className="panel-tip"><Lightbulb size={16} /><span>{t('f.tip.' + k)}</span></div>;
}

// what a forecast would say: sure about tomorrow, less sure further out
function forecastChance(s, w, ahead) {
  if (ahead === 0) return w.rains ? 100 : w.chance;
  const sure = w.rains ? 85 : 8;
  return Math.round(sure + (w.chance - sure) * Math.min(1, (ahead - 1) / 4 + 0.15));
}
function conditionOf(w, chance) {
  if (chance >= 55) return 'rain';
  if (w.haze) return 'haze';
  return w.cloud > 0.5 ? 'cloud' : 'sun';
}

function WeatherPanel({ s, t, lang, now }) {
  const start = Math.max(1, s.day);
  const days = Array.from({ length: 6 }, (_, i) => F.weatherOn(s, start + i));
  const today = days[0];
  const night = now.getHours() < 6 || now.getHours() >= 19;
  const cond = conditionOf(today, today.rains ? 100 : 0);
  const dry = days.some((w) => w.spell);
  return (
    <div className="panel-stack">
      <div className={'wx-today ' + cond + (night ? ' night' : '')}>
        <div className="wx-top">
          <div>
            <span className="wx-when">{t('f.today')} · {fmtDate(s, today.day, lang)}</span>
            <b className="wx-temp">{today.temp}°</b>
            <span className="wx-cond">{today.rains ? t('f.cond.rainMm', { mm: today.mm }) : t('f.cond.' + cond)}</span>
          </div>
          <WeatherIcon w={today} night={night && !today.rains} size={56} />
        </div>
        <div className="wx-chips">
          <span><Umbrella size={14} /> {forecastChance(s, today, 0)}%</span>
          <span><Waves size={14} /> {today.hum}%</span>
          <span><Sun size={14} /> {Math.round(today.sun * 100)}%</span>
        </div>
      </div>
      <div className="card">
        <h3 className="card-title"><CalendarDays size={17} /> {t('f.next5')}</h3>
        <ul className="wx-list">
          {days.slice(1).map((w, i) => {
            const ch = forecastChance(s, w, i + 1);
            const c = conditionOf(w, ch);
            return (
              <li key={w.day}>
                <span className="wx-day">{fmtDate(s, w.day, lang)}</span>
                <WeatherIcon w={{ ...w, rains: c === 'rain', cloud: c === 'cloud' ? 1 : w.cloud }} size={22} />
                <span className="wx-rain"><i style={{ width: ch + '%' }} /></span>
                <span className="wx-pct">{ch}%</span>
                <b className="wx-t">{w.temp}°</b>
              </li>
            );
          })}
        </ul>
        <p className="muted small mt">{t('f.forecast.info2')}</p>
      </div>
      <div className={'panel-tip' + (dry ? ' warn' : '')}><Lightbulb size={16} /><span>{dry ? t('f.spell') : t('season.' + s.season + '.plan')}</span></div>
    </div>
  );
}

function WalletPanel({ s, t }) {
  const sp = s.spent;
  const rows = [['rent', sp.rent], ['seed', sp.seed], ['planting', sp.planting], ['farmHand', sp.farmHand], ['irrigation', sp.irrigation], ['manure', sp.manure], ['harvest', sp.harvest], ['selling', sp.selling]].filter(([, v]) => v > 0);
  const costs = rows.reduce((a, [, v]) => a + v, 0);
  const start = s.walletStart ?? s.wallet + costs - s.revenue;
  return (
    <div className="panel-stack">
      <div className="card statement">
        <div className="st-row st-start"><span>{t('f.w.start')}</span><Money v={start} /></div>
        <div className="st-head">{t('f.spent')}</div>
        {rows.length === 0 && <div className="st-row"><span>{t('f.w.none')}</span></div>}
        {rows.map(([k, v]) => <div key={k} className="st-row out"><span>{t('f.sp.' + k)}</span><Money v={v} /></div>)}
        {rows.length > 0 && <div className="st-row st-sum out"><span>{t('f.w.totalSpent')}</span><Money v={costs} /></div>}
        {s.revenue > 0 && <div className="st-row in"><span>{t('f.w.sales')}</span><Money v={s.revenue} /></div>}
        <div className="st-row st-left"><span>{t('f.w.left')}</span><Money v={s.wallet} className={s.wallet < 0 ? 'neg' : ''} /></div>
      </div>
      <div className="card"><ul className="price-facts"><li><span>{t('farm.seedStore')}</span><b>{fmt(s.seedBags)} {t('f.bags')}</b></li><li><span>{t('farm.restaurants')}</span><b>{s.restaurants}</b></li></ul></div>
    </div>
  );
}

function DiaryPanel({ s, t, lang }) {
  if (!s.feed.length) return <div className="card"><p className="empty-line">{t('f.diary.empty')}</p></div>;
  return (
    <div className="card">
      <h3 className="card-title"><NotebookPen size={17} /> {t('ft.diary')}</h3>
      <ul className="diary">
        {s.feed.map((e, i) => (
          <li key={i}><span className="diary-d">{e.day ? fmtDate(s, e.day, lang) : t('f.day0')}</span><span>{t('fd.' + e.k, { c: e.c ? fmt(e.c) : '', n: e.n || '', mm: e.mm || '' })}</span></li>
        ))}
      </ul>
    </div>
  );
}

function HelpPanel({ s, t }) {
  return (
    <div className="panel-stack">
      {['time', 'grow', 'water', 'sell', 'land', 'score'].map((k) => (
        <div className="card" key={k}>
          <h3 className="card-title">{t('fh.' + k)}</h3>
          <p className="small">{t('fh.' + k + '.body', { w: Object.entries(WEIGHTS).map(([a, v]) => `${t('fsk.' + a)} ${v}`).join(', '), pass: stageFor(s.stage).pass })}</p>
        </div>
      ))}
    </div>
  );
}

// ---------- end of season ----------
const inFlight = new Set();
function SeasonResults({ s, meta, save, t, profile, setProfile, nav }) {
  const local = F.finalScore(s);
  const score = meta.serverScore || local;
  const [, setV] = useState(0);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (meta.saved || inFlight.has(meta.runId)) return;
    inFlight.add(meta.runId);
    (async () => {
      try {
        const res = await farmSubmit(profile, meta.runId, meta.log);
        Object.assign(meta, { saved: true, saveError: null, serverScore: res.score, certCode: res.certCode, next: res.profile });
        if (res.progress) setProfile({ ...profile, progress: res.progress });
      } catch (e) {
        console.error(e);
        Object.assign(meta, { saved: e?.code === 'already', saveError: errorText(t, e) });
      }
      inFlight.delete(meta.runId);
      save(); setV((v) => v + 1);
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
  const angle = Math.round((score.total / 100) * 360);
  const finishSeason = () => { clearRun(profile.uid, RUN_KEY); nav(gp('/app/farm')); };
  return (
    <div className="panel-stack">
      <div className="card res-score">
        <h3 className="card-title">{score.passed ? t('f.res.passed') : t('f.res.failed')}</h3>
        <div className="ring" style={{ background: `conic-gradient(${score.passed ? '#1c1d21' : '#e5252a'} ${angle}deg, #eceef2 0)` }}>
          <div className="ring-in"><b>{score.total}</b><span>/ 100</span></div>
        </div>
        <Stars n={score.stars} />
        {meta.serverScore && !LOCAL && <span className="verified"><ShieldCheck size={15} /> {t('res.server')}</span>}
        <ul className="res-facts">
          <li><span>{t('f.res.harvest')}</span><b>{fmt(score.grain)} / {fmt(score.maxBags)} {t('f.bags')}</b></li>
          <li><span>{t('res.profit')}</span><Money v={score.profit} className={score.profit < 0 ? 'neg' : ''} /></li>
          <li><span>{t('res.target')}</span><Money v={score.target} /></li>
          <li><span>{t('farm.wallet')}</span><Money v={score.wallet} /></li>
        </ul>
      </div>
      <div className="card">
        <h3 className="card-title">{t('res.competence')}</h3>
        {Object.entries(score.parts).map(([k, v]) => (
          <div key={k} className="part">
            <div className="part-top"><span>{t('fsk.' + k)}</span><b>{v}</b></div>
            <div className="part-bar"><i style={{ width: v + '%' }} className={v < 50 ? 'low' : ''} /></div>
            <p>{t('fsk.' + k + '.line', { s: score.sellShare, n: fmt(score.seedBags), need: score.need })}</p>
          </div>
        ))}
      </div>
      {!meta.saved && !meta.saveError && <span className="saving"><span className="dots dark"><i /><i /><i /></span> {t('res.saving')}</span>}
      {meta.saveError && <p className="neg">{meta.saveError}</p>}
      {meta.saveError && !meta.saved && <button className="btn line full" onClick={() => { meta.saveError = null; setAttempt((a) => a + 1); }}><RotateCcw size={16} /> {t('res.retry')}</button>}
      {meta.certCode && <Link className="btn red big full" to={gp('/verify/') + meta.certCode}><Award size={18} /> {t('res.cert')}</Link>}
      {meta.saved && <p className="small">{score.passed ? t('f.res.up', { s: t('fs.' + stageFor(Math.min(6, s.stage + 1)).key) }) : t('f.res.stay')}</p>}
      <button className="btn dark big full" onClick={finishSeason} disabled={!meta.saved}>{t('f.res.next')} <ArrowRight size={18} /></button>
      <Link className="btn line big full" to={gp('/app/leaderboard')}><Trophy size={17} /> {t('nav.leaderboard')}</Link>
    </div>
  );
}

