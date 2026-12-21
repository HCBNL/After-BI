import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTopic } from '../../lib/hooks';
import { Dropdown, Empty, Info, Loader, Modal, useToast } from '../../components/ui';
import Icon from '../../components/Icons';
import { FREE_PER_TOPIC, subjectById } from '../../data/catalog';
import { Diagram, Rich } from '../../lib/rich';
import { deleteQuestion, loadQuestions, questionProblem, saveQuestion } from '../../lib/library';
import { call } from '../../lib/firebase';
import { RowsSkeleton } from '../../components/Skeleton';

const KEYS = ['A', 'B', 'C', 'D'];
const BLANK = { stem: '', options: ['', '', '', ''], answer: -1, working: '', difficulty: 2, svg: '' };

export default function AdminTopic() {
  const { topicId } = useParams();
  const topic = useTopic(topicId);
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null); // null = closed, {} = new, question = edit
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useToast();

  const load = useCallback(() => {
    setItems(null);
    // Built in questions come from the library (read only here); questions added by hand stay in Firestore.
    Promise.all([
      call('libraryQuestions', { topicId }).then((r) => (r.questions || []).map((q) => ({ ...q, library: true, tier: q.seq <= FREE_PER_TOPIC ? 'free' : 'paid' }))).catch(() => []),
      loadQuestions(topicId).then((qs) => qs.filter((q) => q.source === 'manual')).catch(() => []),
    ]).then(([lib, hand]) => setItems([...lib, ...hand]));
  }, [topicId]);
  useEffect(load, [load]);

  const save = async (q) => {
    setBusy(true);
    try {
      const isNew = !editing?.id;
      const nextSeq = (items || []).reduce((m, x) => Math.max(m, x.seq || 0), 0) + 1;
      const freeNow = (items || []).filter((x) => x.tier === 'free').length;
      await saveQuestion(topic, { ...q, seq: nextSeq, tier: freeNow < FREE_PER_TOPIC ? 'free' : 'paid' }, isNew ? null : editing);
      setToast(isNew ? 'Question added and live.' : 'Question updated.');
      setEditing(null);
      load();
    } catch (e) {
      setToast(e.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await deleteQuestion(topicId, removing.id);
      setToast('Question deleted.');
      setRemoving(null);
      load();
    } catch (e) {
      setToast(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (topic === undefined) return <Loader page />;
  if (!topic) return <Empty title="Topic not found" />;
  if (editing) return <QuestionEditor initial={editing.id ? editing : BLANK} isNew={!editing.id} topic={topic} busy={busy} onCancel={() => setEditing(null)} onSave={save} />;

  return (
    <>
      <Link to="/admin/content" className="hint" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><Icon name="back" size={16} />Content desk</Link>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', margin: '10px 0 4px' }}>
        <div>
          <h1 className="greet" style={{ margin: 0 }}>{topic.title}</h1>
          <p className="hint" style={{ marginTop: 6 }}>{subjectById(topic.subjectId)?.name} · {topic.classId} · term {topic.term} · {items ? items.length : '…'} questions · first {FREE_PER_TOPIC} are free</p>
        </div>
        <button className="btn btn-accent" onClick={() => setEditing({})}><Icon name="plus" size={18} />Add question</button>
      </div>

      {items === null ? <RowsSkeleton /> : items.length === 0 ? (
        <Empty title="No questions yet">Add them one by one here, or import a library file from the owner section.</Empty>
      ) : items.map((q, n) => (
        <div key={q.id} className="result-item">
          <div className="result-head">
            <span className="chip" style={{ flexShrink: 0 }}>#{n + 1}</span>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                <span className="chip">Difficulty {q.difficulty || 1}</span>
                {q.tier === 'free' && <span className="chip accent">Free</span>}
                {q.svg && <span className="chip">Diagram</span>}
              </div>
              <Rich as="div" text={q.stem} />
            </div>
            {q.library ? <span className="chip" data-tip="Built into the library files">Library</span> : (
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="pill" onClick={() => setEditing(q)}>Edit</button>
                <button className="pill" onClick={() => setRemoving(q)}>Delete</button>
              </div>
            )}
          </div>
          <Diagram svg={q.svg} />
          <div style={{ marginTop: 10 }}>
            {q.options.map((o, k) => (
              <div key={k} className={`opt ${k === q.answer ? 'right' : ''}`} style={{ cursor: 'default' }}><span className="k">{KEYS[k]}</span><Rich text={o} /></div>
            ))}
          </div>
          <Rich as="div" className="working" text={q.working} />
        </div>
      ))}

      {removing && (
        <Modal title="Delete this question?" onClose={() => setRemoving(null)} actions={<>
          <button className="btn btn-ghost" onClick={() => setRemoving(null)}>Keep it</button>
          <button className="btn btn-accent" disabled={busy} onClick={remove}>Delete</button>
        </>}>It is removed from the bank straight away. Past test results keep their score.</Modal>
      )}
      {toast}
    </>
  );
}

function QuestionEditor({ initial, isNew, topic, busy, onCancel, onSave }) {
  const [q, setQ] = useState({ ...BLANK, ...initial, options: [...(initial.options || BLANK.options)] });
  const [err, setErr] = useState('');
  const setOpt = (k, v) => setQ((p) => ({ ...p, options: p.options.map((o, i) => (i === k ? v : o)) }));
  const submit = () => {
    const p = questionProblem(q);
    if (p) { setErr(p); return; }
    setErr('');
    onSave({ stem: q.stem, options: q.options, answer: q.answer, working: q.working, difficulty: q.difficulty, svg: q.svg });
  };
  return (
    <div style={{ maxWidth: 820 }}>
      <button className="hint" onClick={onCancel} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><Icon name="back" size={16} />{topic.title}</button>
      <h1 className="greet" style={{ margin: '10px 0 18px' }}>{isNew ? 'Add a question' : 'Edit question'}<Info size={20} title="Writing maths" icon="doc">Put maths between dollar signs, like $x^2 + 3x$. Each new line in the working becomes a step.</Info></h1>

      <div className="field"><label>Question</label><textarea className="input" rows={3} value={q.stem} onChange={(e) => setQ({ ...q, stem: e.target.value })} /></div>
      {q.stem && <div className="card-plain" style={{ marginBottom: 16 }}><div className="hint" style={{ fontSize: 12, marginBottom: 6 }}>Preview</div><Rich as="div" text={q.stem} /></div>}

      <label style={{ fontSize: 14, fontWeight: 700 }}>Options (tap the letter of the correct one)</label>
      {q.options.map((o, k) => (
        <div key={k} style={{ display: 'flex', gap: 10, alignItems: 'center', margin: '8px 0' }}>
          <button type="button" onClick={() => setQ({ ...q, answer: k })} className={`opt ${q.answer === k ? 'right' : ''}`} style={{ width: 'auto', margin: 0, padding: 8 }} aria-label={`Mark ${KEYS[k]} correct`}><span className="k">{KEYS[k]}</span></button>
          <input className="input" style={{ flex: 1 }} value={o} onChange={(e) => setOpt(k, e.target.value)} />
        </div>
      ))}

      <div className="row2" style={{ marginTop: 16 }}>
        <div className="field"><label>Difficulty</label><Dropdown value={q.difficulty} onChange={(v) => setQ({ ...q, difficulty: v })} options={[{ value: 1, label: 'Easy' }, { value: 2, label: 'Medium' }, { value: 3, label: 'Hard' }]} /></div>
        <div />
      </div>

      <div className="field"><label>Full working</label><textarea className="input" rows={6} value={q.working} onChange={(e) => setQ({ ...q, working: e.target.value })} /></div>
      {q.working && <Rich as="div" className="working" text={q.working} />}

      <div className="field" style={{ marginTop: 16 }}><label>Diagram (optional, SVG code)</label><textarea className="input" rows={4} placeholder="<svg viewBox=...>...</svg>" value={q.svg} onChange={(e) => setQ({ ...q, svg: e.target.value })} style={{ fontFamily: 'monospace', fontSize: 13 }} /></div>
      <Diagram svg={q.svg} />

      {err && <div className="err"><Icon name="info" size={16} />{err}</div>}
      <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
        <button className="btn btn-accent" disabled={busy} onClick={submit}>{busy ? 'Saving' : isNew ? 'Add question' : 'Save changes'}</button>
        <button className="btn btn-ghost" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}
