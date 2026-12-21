import SubjectMark from '../components/SubjectMark';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Icon from '../components/Icons';
import { CLASSES, classById, subjectById, subjectsForClass, subjectName } from '../data/catalog';
import { badgesFor, courseFor, searchWordsFor, topicInTrack } from '../data/curricula';
import { loadIndex } from '../lib/libIndex';
import Flag from '../components/Flag';

/* Every word typed must appear somewhere: "ks3 forces", "igcse algebra", "year 8 fractions". */
const words = (q) => q.toLowerCase().replace(/\bmaths?\b/g, 'mathematics').split(/\s+/).filter(Boolean);
const matches = (hay, ws) => ws.every((w) => hay.includes(w));

export default function Search() {
  const { profile, track } = useAuth();
  const [classId, setClassId] = useState(profile?.classId || 'JS1');
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const setQ = (v) => setParams(v ? { q: v } : {}, { replace: true });
  const ws = useMemo(() => words(q), [q]);
  // A subject matches on its name or the course names it goes by ("IGCSE Mathematics", "KS3 Science")
  const subjects = useMemo(
    () => subjectsForClass(classId).filter((s) => {
      const hay = [subjectName(s, profile?.country), s.name, courseFor(s.id, classId, 'cam'), courseFor(s.id, classId, 'uk')].filter(Boolean).join(' ').toLowerCase();
      return matches(hay, ws);
    }),
    [classId, ws, profile?.country],
  );
  // Topics of the class, in the student's track, found by title, curriculum, course, syllabus area or year name
  const [index, setIndex] = useState([]);
  useEffect(() => {
    let alive = true;
    loadIndex(classId).then((all) => alive && setIndex(all)).catch(() => alive && setIndex([]));
    return () => { alive = false; };
  }, [classId]);
  const topics = useMemo(() => {
    if (q.trim().length < 2) return [];
    return index.filter((t) => topicInTrack(t, track)).filter((t) => {
      const s = subjectById(t.subjectId);
      const hay = `${t.title} ${subjectName(s, profile?.country)} ${s?.name || ''} ${searchWordsFor(t)}`.toLowerCase();
      return matches(hay, ws);
    }).slice(0, 40);
  }, [index, q, ws, track, profile?.country]);
  return (
    <>
      <div className="hide-lg" style={{ position: 'relative', maxWidth: 420, marginBottom: 20 }}>
        <span style={{ position: 'absolute', left: 14, top: 12, color: 'var(--muted)' }}><Icon name="search" size={22} /></span>
        <input className="input" style={{ width: '100%', borderRadius: 999, paddingLeft: 46, background: '#242424', border: '1px solid transparent' }} placeholder="What do you want to study?" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="seg" style={{ marginBottom: 24 }}>
        {CLASSES.map((c) => (
          <button key={c.id} className={`pill ${c.id === classId ? 'on' : ''}`} onClick={() => setClassId(c.id)}>{c.name}</button>
        ))}
      </div>
      <h2 style={{ fontSize: 24, fontWeight: 800, marginBottom: 16 }}>Browse all, {classById(classId)?.name}</h2>
      <div className="tile-grid">
        {subjects.map((s) => (
          <Link key={s.id} to={`/class/${classId}/${s.id}`} className="tile" style={{ background: s.color }}>
            {subjectName(s, profile?.country)}
            <SubjectMark subjectId={s.id} fallback={s.glyph} className="glyph" />
          </Link>
        ))}
      </div>
      {topics.length > 0 && (
        <>
          <h2 style={{ fontSize: 24, fontWeight: 800, margin: '32px 0 12px' }}>Topics</h2>
          <div className="search-topics">
            {topics.map((t) => (
              <Link key={t.id} to={`/topic/${t.id}`} className="search-topic">
                <span className="dot" style={{ background: subjectById(t.subjectId)?.color }} aria-hidden="true" />
                <span style={{ minWidth: 0 }}>
                  <b>{t.title}</b>
                  <small>{subjectName(subjectById(t.subjectId), profile?.country)}{t.area?.[track] ? ` · ${t.area[track]}` : ''}</small>
                </span>
                {track === 'blend' && <span className="topic-cur" style={{ marginTop: 0 }}>{badgesFor(t.cur).map((b) => <span key={b.id} className="cur-badge" title={b.long}><Flag id={b.id} size={12} /></span>)}</span>}
              </Link>
            ))}
          </div>
        </>
      )}
      {!subjects.length && !topics.length && <p className="hint">Nothing matches “{q}”.</p>}
    </>
  );
}
