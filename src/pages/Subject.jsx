import { Fragment, useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Cover, Empty, Info, InfoDialog, Ring } from '../components/ui';
import Icon from '../components/Icons';
import { classById, subjectById, subjectName } from '../data/catalog';
import { TRACKS, badgesFor, courseFor, topicInTrack } from '../data/curricula';
import { useTopics } from '../lib/hooks';
import { RowsSkeleton } from '../components/Skeleton';
import Flag from '../components/Flag';

export default function Subject() {
  const { classId, subjectId } = useParams();
  const { profile, track } = useAuth();
  const { progress } = useOutletContext() || {};
  const nav = useNavigate();
  const { loading, topics: all, error } = useTopics(classId, subjectId);
  const [about, setAbout] = useState(false);
  // Every student can choose which curriculum's topics to see in a subject: All (the blend), Nigerian, Cambridge or
  // British. It starts on their own curriculum and remembers their choice for this subject on this device.
  const key = `preplon.subjectCur.${subjectId}`;
  const [pick, setPick] = useState(() => { try { return localStorage.getItem(key) || ''; } catch { return ''; } });
  const choose = (v) => { setPick(v); try { localStorage.setItem(key, v); } catch { /* storage off */ } };
  const view = pick || track || 'ng';
  const topics = all.filter((t) => topicInTrack(t, view));
  const shownIn = (k) => all.some((t) => topicInTrack(t, k) && k !== 'blend');
  const subject = subjectById(subjectId);
  const cls = classById(classId);
  if (!subject || !cls) return <Empty title="Not found">That subject or class does not exist.</Empty>;

  const prog = Object.fromEntries((progress || []).map((p) => [p.topicId, p]));
  const studied = topics.filter((t) => prog[t.id]?.studied).length;
  const passed = topics.filter((t) => prog[t.id]?.passed).length;
  const next = topics.find((t) => !prog[t.id]?.passed && (t.questionCount || 0) > 0) || topics[0];

  return (
    <>
      <div className="hero" style={{ background: `linear-gradient(180deg, ${subject.color} 0%, ${subject.color}99 100%)` }}>
        <Cover subjectId={subjectId} size={220} badge={classId} label={subjectName(subject, profile?.country)} />
        {subject.aka?.length > 0 && <button className="info-round" onClick={() => setAbout(true)} aria-label="Other names for this subject"><Icon name="info" size={26} /></button>}
        <div>
          <div className="kind">Subject</div>
          <h1>{subjectName(subject, profile?.country)}</h1>
          <div className="meta"><b>{cls.long}</b> · {topics.length} {topics.length === 1 ? 'topic' : 'topics'} · {studied} studied · {passed} passed</div>
          <Courses subjectId={subjectId} classId={classId} track={view} color={subject.color} />
        </div>
      </div>
      <div className="hero-wash" style={{ background: `linear-gradient(180deg, ${subject.color}55 0%, transparent 240px)` }}>
        <div className="action-row">
          <button className="play-big" disabled={!next} onClick={() => next && nav(`/topic/${next.id}`)} aria-label="Study next topic"><Icon name="play" size={26} /></button>
          {next && <span className="hint">Next up: <b style={{ color: 'var(--text)' }}>{next.title}</b></span>}
        </div>

        {!loading && all.length > 0 && TRACKS.filter((t) => t.id !== 'blend' && shownIn(t.id)).length > 1 && (
          <div className="cur-filter" role="radiogroup" aria-label="Show topics from" style={{ '--subj': subject.color }}>
            {[{ id: 'blend', name: 'All' }, ...TRACKS.filter((t) => t.id !== 'blend' && shownIn(t.id))].map((t) => (
              <button key={t.id} type="button" role="radio" className={`cur-pill ${view === t.id ? 'on' : ''}`} onClick={() => choose(t.id)} aria-checked={view === t.id}>
                {t.id !== 'blend' && <Flag id={t.id} size={13} />}{t.id === 'blend' ? 'All' : t.short || t.name}
              </button>
            ))}
          </div>
        )}
        {loading ? <RowsSkeleton rows={10} /> : topics.length === 0 ? (
          error
            ? <Empty title="Topics did not load">Check your connection and open this subject again.</Empty>
            : <Empty title={`No ${cls.name} topics yet`}>{profile?.isAdmin ? `Import this subject's ${cls.name} library file in the Owner section.` : 'This class is being added. Check back soon.'}</Empty>
        ) : (
          <table className="tracks">
            <thead><tr><th style={{ textAlign: 'right' }}>#</th><th>Topic</th><th className="hide-sm">Questions</th><th style={{ textAlign: 'right' }}>Best</th></tr></thead>
            <tbody>
              {[1, 2, 3].map((term) => {
                const list = topics.filter((t) => t.term === term);
                if (!list.length) return null;
                return (
                  <Fragment key={term}>
                    <tr className="term"><td colSpan={4}>{['First', 'Second', 'Third'][term - 1]} term</td></tr>
                    {list.map((t, i) => {
                      const p = prog[t.id];
                      return (
                        <tr key={t.id} className="row" onClick={() => nav(`/topic/${t.id}`)}>
                          <td>{i + 1}</td>
                          <td>
                            <div className={`title ${p?.passed ? 'done' : ''}`}>{t.title}</div>
                            {(t.area?.[view] || (view === 'blend' && t.cur)) && (
                              <div className="topic-cur">
                                {view === 'blend' && badgesFor(t.cur).map((b) => <span key={b.id} className="cur-badge" data-tip={b.long}><Flag id={b.id} size={12} /></span>)}
                                {t.area?.[view === 'blend' ? (t.area.uk ? 'uk' : 'cam') : view] && <span className="topic-area">{t.area[view === 'blend' ? (t.area.uk ? 'uk' : 'cam') : view]}</span>}
                              </div>
                            )}
                            <div style={{ fontSize: 13 }}>{p?.passed ? 'Passed' : p?.attempts ? `${p.attempts} test${p.attempts > 1 ? 's' : ''}` : p?.studied ? 'Studied' : 'Not started'}</div>
                          </td>
                          <td className="hide-sm">{t.questionCount || 0}</td>
                          <td style={{ textAlign: 'right' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>{p?.best != null ? `${p.best}%` : ''}<Ring value={p?.best || 0} size={22} color={p?.passed ? 'var(--good)' : 'var(--accent)'} /></span>
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
        {about && (
          <InfoDialog title={`Also called`} icon="globe" color={subject.color} onClose={() => setAbout(false)}>
            <p>{subject.aka.map(([n, where], k) => <span key={n}>{k > 0 && '; '}<b>{n}</b> ({where})</span>)}.</p>
          </InfoDialog>
        )}
        <p className="hint" style={{ marginTop: 24 }}>Report card and certificate<Info title="Report card and certificate" icon="cap" color={subject.color}>Pass every topic at 70% to unlock your {cls.name} report card and certificate in <Link to="/academy">Preplon Academy</Link>.</Info></p>
      </div>
    </>
  );
}

/** The Cambridge and British courses this subject matches for the class, e.g. "IGCSE Mathematics". */
function Courses({ subjectId, classId, track, color }) {
  const ks = track === 'blend' ? ['cam', 'uk'] : track === 'ng' ? [] : [track];
  const list = ks.map((k) => ({ k, name: courseFor(subjectId, classId, k), t: TRACKS.find((x) => x.id === k) })).filter((x) => x.name);
  if (!list.length) return null;
  return (
    <div className="course-line">
      {list.map((x) => <span key={x.k} className="course-chip"><Flag id={x.t.id} size={13} />{x.name}</span>)}
      <Info title="Aligned, not endorsed" icon="shield" color={color}>Our topics are written to match these courses. Cambridge and other exam boards do not approve or endorse Preplon.</Info>
    </div>
  );
}
