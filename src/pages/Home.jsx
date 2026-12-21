import { Link, useOutletContext } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Cover, Info, Loader, Ring } from '../components/ui';
import Icon from '../components/Icons';
import { CLASSES, classById, subjectById, subjectsForClass, subjectName } from '../data/catalog';
import { greeting } from '../lib/hooks';
import { GetAccess } from '../components/Checkout';
import { isPlayApp } from '../lib/site';

export default function Home() {
  const { profile, paid } = useAuth();
  const { progress } = useOutletContext() || {};
  if (!profile) return <Loader page />;
  const classId = profile.classId || 'JS1';
  const subjects = subjectsForClass(classId);
  const recent = (progress || []).slice(0, 8);
  const toRetake = (progress || []).filter((p) => p.attempts && !p.passed).slice(0, 10);
  const firstName = profile.name?.split(' ')[0];
  const color = subjectById(recent[0]?.subjectId)?.color || '#3d5a12';

  return (
    <>
      <div className="hero-wash" style={{ marginTop: -72, paddingTop: 80, background: `linear-gradient(180deg, ${color}aa 0%, transparent 320px)` }}>
        <h1 className="greet">{greeting()}, {firstName}</h1>
        {recent.length ? (
          <div className="quick">
            {recent.slice(0, 6).map((p) => (
              <Link key={p.id} to={`/topic/${p.topicId}`}>
                <Cover subjectId={p.subjectId} size={56} label={false} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.topicTitle}</span>
                <span className="ring" data-tip={`Best ${p.best || 0}%`}><Ring value={p.best || 0} size={24} color={p.passed ? 'var(--good)' : 'var(--accent)'} /></span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="card-plain" style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 15 }}>Pick a subject below, study a topic, then take your first test.</span>
            <Link to={`/class/${classId}/math`} className="btn btn-accent" style={{ height: 40 }}>Start with Mathematics</Link>
          </div>
        )}
      </div>

      <div className="section-head"><h2>Your subjects, {classById(classId)?.name}</h2><Link to="/search">Show all</Link></div>
      <div className="shelf">
        {subjects.map((s) => (
          <Link key={s.id} to={`/class/${classId}/${s.id}`} className="card">
            <Cover subjectId={s.id} size="100%" label={subjectName(s, profile.country)} badge={classId} />
            <div className="t">{subjectName(s, profile.country)}</div>
            <div className="s">{classById(classId)?.long}</div>
            <span className="hover-play"><Icon name="play" size={20} /></span>
          </Link>
        ))}
      </div>

      {toRetake.length > 0 && (
        <>
          <div className="section-head"><h2>Get these to 70%</h2><Link to="/library">Show all</Link></div>
          <div className="shelf">
            {toRetake.map((p) => (
              <Link key={p.id} to={`/topic/${p.topicId}/test`} className="card">
                <Cover subjectId={p.subjectId} size="100%" label={p.topicTitle} badge={`BEST ${p.best || 0}%`} />
                <div className="t">{p.topicTitle}</div>
                <div className="s">{subjectName(subjectById(p.subjectId), profile.country)} · {classById(p.classId)?.name}</div>
                <span className="hover-play"><Icon name="play" size={20} /></span>
              </Link>
            ))}
          </div>
        </>
      )}

      {!paid && !isPlayApp() && (
        <div className="card-plain" style={{ marginTop: 32, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap', background: 'linear-gradient(90deg, #2b3d0a, #181818)' }}>
          <div>
            <div style={{ fontSize: 20, fontWeight: 800 }}>Unlock the full question bank<Info title="Free plan and full access" icon="crown">Free: 10 questions per topic, 50 in total. Full access opens every question, report cards and certificates.</Info></div>
          </div>
          <GetAccess className="btn btn-white" />
        </div>
      )}

      <div className="section-head"><h2>Browse other classes</h2></div>
      <div className="tile-grid">
        {CLASSES.map((c, i) => (
          <Link key={c.id} to={`/class/${c.id}/math`} className="tile" style={{ background: ['#8d67ab', '#1e3264', '#e8115b', '#148a08', '#ba5d07', '#477d95'][i] }}>
            {c.long}
            <span className="glyph">{c.name}</span>
          </Link>
        ))}
      </div>
    </>
  );
}
