import { useEffect, useMemo, useState } from 'react';
import { arrayRemove, arrayUnion, doc, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../lib/hooks';
import { loadIndex } from '../../lib/libIndex';
import Icon from '../../components/Icons';
import { Sk } from '../../components/Skeleton';
import { Dropdown, Info, useConfirm, useToast } from '../../components/ui';
import { CLASSES, SUBJECTS, subjectById } from '../../data/catalog';
import { AREAS, TRACKS, className, courseFor } from '../../data/curricula';
import { logActivity } from '../../lib/activity';
import Flag from '../../components/Flag';

/*
 * Curricula: how much of the Cambridge and British courses Preplon covers, class by class, and where the gaps are.
 *   Coverage  a grid of subjects × years for one curriculum; each cell counts its topics and syllabus areas
 *   Tags      pick a subject and year, then tick which curricula each topic covers and its syllabus area
 *   Review    new subjects stay hidden from students until marked live here, after a teacher's review
 */
const INTL = TRACKS.filter((t) => t.id === 'cam' || t.id === 'uk');

export default function Curricula() {
  const { can, isOwner } = useAuth();
  const settings = useSettings();
  const [index, setIndex] = useState(null);
  const [track, setTrack] = useState('cam');
  const [pick, setPick] = useState(null); // { subjectId, classId }
  const [toast, setToast] = useToast();
  const [confirmBox, confirm] = useConfirm();

  const reload = () => loadIndex(undefined, true).then(setIndex).catch(() => setIndex([]));
  useEffect(() => { reload(); }, []);

  // Subjects that have a course in this curriculum for at least one year
  const subjects = useMemo(() => SUBJECTS.filter((s) => CLASSES.some((c) => s.levels.includes(c.level) && courseFor(s.id, c.id, track))), [track]);
  const cell = (subjectId, classId) => {
    const s = subjectById(subjectId);
    const list = (index || []).filter((t) => t.classId === classId && (s?.from ? s.from.includes(t.subjectId) : t.subjectId === subjectId) && (t.cur || ['ng']).includes(track));
    const areas = AREAS[subjectId]?.[track] || [];
    const covered = areas.filter((a) => list.some((t) => t.area?.[track] === a));
    return { list, areas, covered, missing: areas.filter((a) => !covered.includes(a)) };
  };
  const totals = useMemo(() => Object.fromEntries(INTL.map((t) => [t.id, (index || []).filter((x) => (x.cur || ['ng']).includes(t.id)).length])), [index]);
  const review = SUBJECTS.filter((s) => s.review);
  const live = new Set(settings.liveSubjects || []);
  const setLive = async (s, on) => {
    if (on && !(await confirm({ title: `Show ${s.name} to students?`, text: 'Do this after a teacher has checked a sample of its lessons and questions. You can hide it again at any time.', ok: 'Make it live' }))) return;
    try {
      await setDoc(doc(db, 'settings', 'public'), { liveSubjects: on ? arrayUnion(s.id) : arrayRemove(s.id) }, { merge: true });
      logActivity(on ? 'Made a subject live' : 'Hid a subject', s.name);
      setToast(on ? `${s.name} is live for students.` : `${s.name} is hidden from students.`);
    } catch { setToast('Could not save. Check your connection and try again.'); }
  };

  return (
    <div className="cx-stack">
      <div className="cx-kpis">
        {INTL.map((t) => (
          <button key={t.id} type="button" className={`cx-kpi cx-kpi-btn ${track === t.id ? 'on' : ''}`} onClick={() => { setTrack(t.id); setPick(null); }}>
            <span className="cx-kpi-l"><Flag id={t.id} size={13} /> {t.long}</span>
            <span className="cx-kpi-v">{index ? totals[t.id].toLocaleString() : '…'}</span>
            <span className="cx-kpi-s">topics tagged</span>
          </button>
        ))}
        <div className="cx-kpi">
          <span className="cx-kpi-l">New subjects</span>
          <span className="cx-kpi-v">{review.filter((s) => live.has(s.id)).length} / {review.length}</span>
          <span className="cx-kpi-s">live for students</span>
        </div>
      </div>

      <section className="cx-card">
        <h2 className="cx-h">Coverage, {TRACKS.find((t) => t.id === track).long}
          <Info title="Reading the grid" icon="chart">Each cell is a subject in one year: topics tagged, and how much of the syllabus they cover. Click a cell to see gaps.</Info>
        </h2>
        {!index ? <Sk h={260} r={12} /> : (
          <div className="cur-grid-wrap">
            <table className="cur-grid">
              <thead><tr><th>Subject</th>{CLASSES.map((c) => <th key={c.id}>{className(c.id, track)}</th>)}</tr></thead>
              <tbody>
                {subjects.map((s) => (
                  <tr key={s.id}>
                    <th scope="row">{s.intlName || s.name}{s.review && <span className="cur-new">new</span>}</th>
                    {CLASSES.map((c) => {
                      if (!s.levels.includes(c.level) || !courseFor(s.id, c.id, track) || (s.seniorOnly && !s.seniorOnly.includes(c.id))) return <td key={c.id} className="na" aria-label="No course" />;
                      const x = cell(s.id, c.id);
                      const pct = x.areas.length ? Math.round((x.covered.length / x.areas.length) * 100) : x.list.length ? 100 : 0;
                      const on = pick?.subjectId === s.id && pick?.classId === c.id;
                      return (
                        <td key={c.id}>
                          <button type="button" className={`cur-cell ${on ? 'on' : ''} ${x.list.length ? '' : 'zero'}`} onClick={() => setPick(on ? null : { subjectId: s.id, classId: c.id })}
                            aria-label={`${s.name}, ${className(c.id, track)}: ${x.list.length} topics, ${pct}% of areas`}>
                            <b>{x.list.length}</b>
                            <i style={{ '--p': `${pct}%` }} />
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {pick && index && <Editor key={`${pick.subjectId}-${pick.classId}-${track}`} {...pick} track={track} index={index} cell={cell(pick.subjectId, pick.classId)}
        canEdit={can('content')} onSaved={reload} setToast={setToast} onClose={() => setPick(null)} />}

      <section className="cx-card">
        <h2 className="cx-h">New subjects
          <Info title="Why they wait" icon="eye">New subjects stay hidden until a teacher checks a sample and you mark them live. Staff can preview them in Student view.</Info>
        </h2>
        <div className="cx-rows">
          {review.map((s) => (
            <div key={s.id} className="cx-row cur-review">
              <span className="cur-dot" style={{ background: s.color }} aria-hidden="true" />
              <div style={{ minWidth: 0, flex: 1 }}>
                <b>{s.name}</b>
                <div className="cx-muted" style={{ fontSize: 13 }}>{(index || []).filter((t) => t.subjectId === s.id).length} topics · {INTL.filter((t) => CLASSES.some((c) => courseFor(s.id, c.id, t.id))).map((t) => <Flag key={t.id} id={t.id} size={11} className="cx-flag" />)}</div>
              </div>
              <span className={`cx-chip ${live.has(s.id) ? 'cx-good' : ''}`}>{live.has(s.id) ? 'Live' : 'Ready for review'}</span>
              {(isOwner || can('controls')) && (
                <button type="button" className={`btn ${live.has(s.id) ? 'btn-ghost' : 'btn-accent'}`} style={{ height: 36 }} onClick={() => setLive(s, !live.has(s.id))}>
                  {live.has(s.id) ? 'Hide' : 'Make live'}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
      {toast}
      {confirmBox}
    </div>
  );
}

/** The topics of one subject and year: which curricula each covers, and its area in each. Saves to settings/tags. */
function Editor({ subjectId, classId, track, index, cell, canEdit, onSaved, setToast, onClose }) {
  const s = subjectById(subjectId);
  const topics = useMemo(() => index.filter((t) => t.classId === classId && (s?.from ? s.from.includes(t.subjectId) : t.subjectId === subjectId))
    .sort((a, b) => a.term - b.term || a.order - b.order), [index, classId, subjectId, s]);
  const [edits, setEdits] = useState({});
  const [busy, setBusy] = useState(false);
  const val = (t) => ({ cur: t.cur || ['ng'], area: t.area || {}, ...(edits[t.id] || {}) });
  const flip = (t, k) => {
    const v = val(t);
    const cur = v.cur.includes(k) ? v.cur.filter((x) => x !== k) : [...v.cur, k];
    setEdits((e) => ({ ...e, [t.id]: { ...v, cur: cur.length ? cur : ['ng'] } }));
  };
  const setArea = (t, k, a) => { const v = val(t); setEdits((e) => ({ ...e, [t.id]: { ...v, area: { ...v.area, [k]: a || undefined } } })); };
  const changed = Object.keys(edits);
  const save = async () => {
    setBusy(true);
    try {
      const t = Object.fromEntries(changed.map((id) => {
        const v = edits[id];
        const area = Object.fromEntries(Object.entries(v.area).filter(([, a]) => a));
        return [id, { cur: ['ng', 'cam', 'uk'].filter((k) => v.cur.includes(k)), area }];
      }));
      await setDoc(doc(db, 'settings', 'tags'), { t }, { merge: true });
      logActivity('Changed curriculum tags', `${s.name}, ${classId}: ${changed.length} topics`);
      setEdits({});
      setToast(`Saved ${changed.length} topic${changed.length === 1 ? '' : 's'}.`);
      onSaved();
    } catch { setToast('Could not save. Check your connection and try again.'); } finally { setBusy(false); }
  };
  const areas = (k) => AREAS[s?.from ? 'bsc' : subjectId]?.[k] || AREAS[subjectId]?.[k] || [];

  return (
    <section className="cx-card">
      <div className="cx-h-row">
        <h2 className="cx-h">{s?.intlName || s?.name}, {className(classId, track)} · {courseFor(subjectId, classId, track)}</h2>
        <button type="button" className="pk-x" onClick={onClose} aria-label="Close"><Icon name="x" size={18} /></button>
      </div>
      {cell.missing.length > 0
        ? <p className="cx-muted" style={{ marginTop: 0 }}>Areas with no topic yet: <b style={{ color: 'var(--text)' }}>{cell.missing.join(', ')}</b></p>
        : cell.areas.length > 0 && <p className="cx-muted" style={{ marginTop: 0 }}>Every syllabus area has at least one topic.</p>}
      <div className="cur-edit">
        {topics.map((t) => {
          const v = val(t);
          return (
            <div key={t.id} className={`cur-edit-row ${edits[t.id] ? 'dirty' : ''}`}>
              <div className="cur-edit-title"><b>{t.title}</b><small>{t.id}{t.review ? ' · new' : ''}</small></div>
              <div className="cur-flags" role="group" aria-label="Curricula">
                {TRACKS.filter((k) => k.id !== 'blend').map((k) => (
                  <button key={k.id} type="button" disabled={!canEdit} className={v.cur.includes(k.id) ? 'on' : ''} aria-pressed={v.cur.includes(k.id)} onClick={() => flip(t, k.id)} data-tip={k.long} aria-label={k.long}><Flag id={k.id} size={14} /></button>
                ))}
              </div>
              {INTL.map((k) => v.cur.includes(k.id) && areas(k.id).length > 0 && (
                <div key={k.id} className="cur-area">
                  <Dropdown variant="pill" label={`${k.name} area`} placeholder={`${k.name} area`} value={v.area[k.id] || ''} disabled={!canEdit}
                    onChange={(a) => setArea(t, k.id, a)} options={[{ value: '', label: 'No area' }, ...areas(k.id).map((a) => ({ value: a, label: a }))]} />
                </div>
              ))}
            </div>
          );
        })}
        {!topics.length && <p className="cx-empty">No topics for this subject and year yet.</p>}
      </div>
      {canEdit && (
        <div className="cx-acts" style={{ marginTop: 16 }}>
          <button type="button" className="btn btn-accent" disabled={!changed.length || busy} onClick={save}>{busy ? 'Saving' : changed.length ? `Save ${changed.length} change${changed.length === 1 ? '' : 's'}` : 'No changes'}</button>
          {changed.length > 0 && <button type="button" className="btn btn-ghost" onClick={() => setEdits({})}>Undo</button>}
        </div>
      )}
    </section>
  );
}
