import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { toPng } from 'html-to-image';
import { useAuth } from '../context/AuthContext';
import { Empty, Loader, Logo, Ring } from '../components/ui';
import Icon from '../components/Icons';
import { CLASSES, PASS_MARK, classById, grade, subjectById, subjectName } from '../data/catalog';
import { certKey, classLong, topicInTrack, trackOf, yearName } from '../data/curricula';
import { call, db } from '../lib/firebase';
import { loadIndex, mergeTopics } from '../lib/libIndex';
import { GetAccess } from '../components/Checkout';
import { isPlayApp } from '../lib/site';
import Flag from '../components/Flag';

export default function Academy() {
  const { profile, track } = useAuth();
  const { progress } = useOutletContext() || {};
  const [topicsByClass, setTopicsByClass] = useState(null);
  const nav = useNavigate();

  useEffect(() => {
    Promise.all([
      loadIndex().catch(() => []),
      getDocs(query(collection(db, 'topics'), where('questionCount', '>', 0))).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() }))).catch(() => []),
    ]).then(([builtIn, fromDb]) => {
      const map = {};
      mergeTopics(builtIn.filter((t) => t.questionCount > 0), fromDb).filter((t) => topicInTrack(t, track)).forEach((t) => { (map[t.classId] = map[t.classId] || []).push(t.id); });
      setTopicsByClass(map);
    });
  }, [track]);

  if (!profile || !progress || !topicsByClass) return <Loader page />;
  return (
    <>
      <div className="hero" style={{ background: 'linear-gradient(180deg, #3d5a12, #1a2507)', minHeight: 280 }}>
        <span style={{ width: 160, height: 160, borderRadius: '50%', background: 'var(--accent)', color: 'var(--on-accent)', display: 'grid', placeItems: 'center' }}><Icon name="cap" size={80} /></span>
        <div>
          <div className="kind">School</div>
          <h1>Preplon Academy</h1>
          <div className="meta">Pass every topic in a class at <b>{PASS_MARK}%</b> to earn its report card and certificate. <span className="track-chip"><Flag id={track} size={13} /> {trackOf(track).long}</span></div>
        </div>
      </div>
      <div className="hero-wash">
        <table className="tracks" style={{ marginTop: 16 }}>
          <thead><tr><th style={{ textAlign: 'right' }}>#</th><th>Class</th><th className="hide-sm">Topics passed</th><th style={{ textAlign: 'right' }}>Progress</th></tr></thead>
          <tbody>
            {CLASSES.map((c, k) => {
              const ids = topicsByClass[c.id] || [];
              const passed = ids.filter((id) => progress.find((p) => p.topicId === id)?.passed).length;
              const pct = ids.length ? Math.round((passed / ids.length) * 100) : 0;
              const has = profile.certificates?.[certKey(c.id, track)];
              return (
                <tr key={c.id} className="row" onClick={() => nav(`/academy/${c.id}`)}>
                  <td>{k + 1}</td>
                  <td><div className={`title ${has ? 'done' : ''}`}>{c.long}</div><div style={{ fontSize: 13 }}>{has ? `Certificate ${has}` : ids.length ? `${ids.length} topics with questions` : 'Library being built'}</div></td>
                  <td className="hide-sm">{passed} / {ids.length}</td>
                  <td style={{ textAlign: 'right' }}><span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>{pct}%<Ring value={pct} size={22} color={pct === 100 ? 'var(--good)' : 'var(--accent)'} /></span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Shows a fixed size page (certificate, report card) shrunk to fit the screen. The page itself keeps its full size,
 *  so the downloaded picture is always sharp. */
function FitBox({ width, children, style }) {
  const box = useRef(null);
  const inner = useRef(null);
  const [k, setK] = useState(1);
  const [h, setH] = useState(undefined);
  useLayoutEffect(() => {
    const measure = () => {
      if (!box.current || !inner.current) return;
      const scale = Math.min(1, box.current.clientWidth / width);
      setK(scale);
      setH(inner.current.offsetHeight * scale);
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(box.current);
    return () => ro?.disconnect();
  }, [width]);
  return (
    <div ref={box} style={{ width: '100%', height: h, overflow: 'hidden', ...style }}>
      <div ref={inner} style={{ width, transform: `scale(${k})`, transformOrigin: 'top left' }}>{children}</div>
    </div>
  );
}

/* /academy-demo/SS1 shows a sample certificate and report card, to check the design (test links and local only) */
const DEMO_CERT = {
  name: 'Collins Nwobodo', certNo: 'PP-2026-004217', overall: 82, issuedAt: '2026-12-18T10:00:00Z',
  subjects: [['math', 14, 85], ['eng', 12, 79], ['phy', 16, 81], ['chem', 15, 84], ['bio', 13, 88], ['econ', 11, 76], ['gov', 10, 83]]
    .map(([subjectId, topics, average]) => ({ subjectId, topics, average })),
};

export function AcademyClass({ demo = false }) {
  const { classId } = useParams();
  const { paid, isAdmin, track = 'ng' } = useAuth() || {};
  const [state, setState] = useState(null);
  const [err, setErr] = useState('');
  const certRef = useRef(null);
  const reportRef = useRef(null);
  const cls = classById(classId);

  useEffect(() => {
    if (demo) { setState({ eligible: true, certificate: { ...DEMO_CERT, name: new URLSearchParams(window.location.search).get('name') || DEMO_CERT.name } }); return; }
    if (!paid && !isAdmin) { setState({ locked: true }); return; }
    call('issueCertificate', { classId, curriculum: track }).then(setState).catch((e) => setErr(e.message));
  }, [classId, paid, isAdmin, demo, track]);

  if (!cls) return <Empty title="Class not found" />;
  if (err) return <Empty title="Could not load">{err}</Empty>;
  if (!state) return <Loader page />;
  if (state.locked) return <Empty title={isPlayApp() ? 'Report cards and certificates are not on your current plan' : 'Report cards and certificates come with full access'}><GetAccess style={{ marginTop: 16 }} /></Empty>;
  if (!state.eligible) {
    return (
      <Empty title={`${cls.long}: ${state.passed} of ${state.total} topics passed`}>
        Pass every topic at {PASS_MARK}% or more to earn your report card and certificate.
        <div style={{ marginTop: 16 }}><Link to={`/class/${classId}/math`} className="btn btn-accent">Keep studying</Link></div>
      </Empty>
    );
  }

  const c = state.certificate;
  // The class as the certificate's own curriculum names it ("Key Stage 3, Year 8"), whatever the student's track is now
  const cur = c.curriculum || 'ng';
  // Certificates keep the school's own name for the year; on the blend, "Year 7 (JS1)"
  const clsName = cur === 'blend' ? `${yearName(classId)} (${classId})` : classLong(classId, cur);
  const curNote = cur === 'ng' ? '' : cur === 'blend' ? ' (Nigerian, Cambridge and British topics)' : ` (${trackOf(cur).long})`;
  const download = async (node, name) => {
    const url = await toPng(node, { pixelRatio: 2, cacheBust: true }).catch(() => toPng(node, { pixelRatio: 2, skipFonts: true }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
  };
  const issued = new Date(c.issuedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const verifyUrl = `${window.location.origin}/verify/${c.certNo}`;

  return (
    <>
      <h1 className="greet" style={{ marginTop: 0 }}>{cls.long} completed</h1>
      <div className="action-row" style={{ flexWrap: 'wrap', gap: 12 }}>
        <button className="btn btn-accent" onClick={() => download(certRef.current, `Preplon-Certificate-${classId}.png`)}><Icon name="download" size={18} />Certificate</button>
        <button className="btn btn-ghost" onClick={() => download(reportRef.current, `Preplon-Report-${classId}.png`)}><Icon name="download" size={18} />Report card</button>
      </div>

      <FitBox width={1000} style={{ marginBottom: 12 }}>
        <div ref={certRef} className="paper cert">
          <div className="frame" />
          <div style={{ textAlign: 'center', position: 'relative' }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}><Logo size={64} /></div>
            <div style={{ letterSpacing: '.3em', fontSize: 14, marginTop: 14 }}>PREPLON ACADEMY</div>
            <div style={{ fontSize: 44, marginTop: 26, fontStyle: 'italic' }}>Certificate of Completion</div>
            <div style={{ fontSize: 16, marginTop: 26 }}>This is to certify that</div>
            <div style={{ fontSize: 46, fontWeight: 700, margin: '10px 0', borderBottom: '1px solid #999', display: 'inline-block', padding: '0 40px 6px' }}>{c.name}</div>
            <div style={{ fontSize: 17, lineHeight: 1.6, maxWidth: 680, margin: '14px auto 0' }}>has completed every topic of <b>{clsName}</b>{curNote} on Preplon, passing each at {PASS_MARK}% or more, with an overall average of <b>{c.overall}% ({grade(c.overall)})</b>.</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 54, fontSize: 14 }}>
              <div style={{ textAlign: 'left' }}><div>{issued}</div><div style={{ borderTop: '1px solid #333', marginTop: 6, paddingTop: 4 }}>Date</div></div>
              <div style={{ textAlign: 'center', fontSize: 12 }}>Certificate no. <b>{c.certNo}</b><br />Verify at {verifyUrl.replace(/^https?:\/\//, '')}</div>
              <div style={{ textAlign: 'right' }}><div style={{ fontStyle: 'italic' }}>Preplon Academy</div><div style={{ borderTop: '1px solid #333', marginTop: 6, paddingTop: 4 }}>GETSCHOOL TECHNOLOGY LTD (RC 9844441)</div></div>
            </div>
          </div>
        </div>
      </FitBox>

      <FitBox width={800} style={{ marginTop: 24 }}>
        <div ref={reportRef} className="paper report">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Logo size={44} withName />
            <div style={{ textAlign: 'right', fontSize: 13 }}><b>PREPLON ACADEMY</b><br />Report card</div>
          </div>
          <div style={{ marginTop: 22, fontSize: 14, lineHeight: 1.8 }}>
            <div>Name: <b>{c.name}</b></div>
            <div>Class: <b>{clsName}</b>{curNote}</div>
            <div>Issued: <b>{issued}</b> · Certificate no. <b>{c.certNo}</b></div>
          </div>
          <table>
            <thead><tr><th>Subject</th><th>Topics</th><th>Average</th><th>Grade</th><th>Remark</th></tr></thead>
            <tbody>
              {c.subjects.map((s) => (
                <tr key={s.subjectId}><td>{subjectName(subjectById(s.subjectId), undefined, cur)}</td><td>{s.topics}</td><td>{s.average}%</td><td>{grade(s.average)}</td><td>{remark(s.average)}</td></tr>
              ))}
            </tbody>
          </table>
          <div style={{ fontSize: 14 }}>Overall average: <b>{c.overall}% ({grade(c.overall)})</b> · {remark(c.overall)}</div>
          <div style={{ fontSize: 11, color: '#666', marginTop: 18 }}>Issued by Preplon Academy, a name used by GETSCHOOL TECHNOLOGY LTD (RC 9844441), Nigeria. Verify at preplon.com/verify.{cur !== 'ng' && ' Preplon topics are aligned to the curriculum named above; this certificate is not issued or endorsed by Cambridge or any exam board.'} Grades: A1 75 to 100, B2 70 to 74, B3 65 to 69, C4 60 to 64, C5 55 to 59, C6 50 to 54, D7 45 to 49, E8 40 to 44, F9 0 to 39.</div>
        </div>
      </FitBox>
    </>
  );
}

function remark(score) {
  if (score >= 85) return 'Outstanding mastery';
  if (score >= 75) return 'Excellent work';
  if (score >= 70) return 'Very good, keep it up';
  return 'Good effort';
}
