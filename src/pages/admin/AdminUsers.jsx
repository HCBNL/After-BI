import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db, call } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { Info, Modal, useToast } from '../../components/ui';
import { RowsSkeleton } from '../../components/Skeleton';
import { NEW_STAFF_PERMS, PERMS, permsOf } from '../../lib/roles';

function PowerPicker({ value, onChange }) {
  return (
    <div className="cx-powers">
      {PERMS.map(([k, label, text]) => {
        const on = value.includes(k);
        return (
          <label key={k} className={`cx-power ${on ? 'on' : ''}`}>
            <input type="checkbox" checked={on} onChange={() => onChange(on ? value.filter((x) => x !== k) : [...value, k])} />
            <span><b>{label}</b><small>{text}</small></span>
          </label>
        );
      })}
    </div>
  );
}

/** The owner's staff team: create staff logins, give each a job title and powers, or remove them. */
export default function StaffTeam() {
  const { profile } = useAuth();
  const [f, setF] = useState({ name: '', email: '', phone: '', title: '', perms: NEW_STAFF_PERMS });
  const [busy, setBusy] = useState(false);
  const [staff, setStaff] = useState(null);
  const [invites, setInvites] = useState([]);
  const [edit, setEdit] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useToast();

  const load = () => {
    getDocs(query(collection(db, 'users'), where('isAdmin', '==', true)))
      .then((s) => setStaff(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.isSuperAdmin ? 1 : 0) - (a.isSuperAdmin ? 1 : 0))))
      .catch(() => setStaff([]));
    getDocs(collection(db, 'invites')).then((s) => setInvites(s.docs.map((d) => ({ id: d.id, ...d.data() })))).catch(() => setInvites([]));
  };
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await call('createStaff', f);
      setToast(r.created ? `Account created. ${f.email} gets an email to set a password.` : r.existing ? 'That person already had an account; they are now staff.' : 'They have a login but no profile yet; they become staff when they finish signing up.');
      setF({ name: '', email: '', phone: '', title: '', perms: NEW_STAFF_PERMS });
      setAdding(false);
      load();
    } catch (err) {
      setToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const savePowers = async () => {
    setBusy(true);
    try {
      await call('setPerms', { uid: edit.id, perms: edit.perms, title: edit.title });
      setToast(`Saved for ${edit.name}.`);
      setEdit(null);
      load();
    } catch (err) {
      setToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await call('setAdmin', { email: removing, admin: false });
      setToast('Staff access removed. Their login stays as a normal account.');
      setRemoving(null);
      load();
    } catch (err) {
      setToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="cx-card">
        <div className="cx-h-row">
          <h2 className="cx-h">Staff team<Info title="Staff team" icon="users">New staff get an email to set their password. Prices, payments, free access and the team always stay with you.</Info></h2>
          {!adding && <button type="button" className="btn btn-accent cx-save" onClick={() => setAdding(true)}>Add staff</button>}
        </div>
        {adding && (
          <form className="cx-form" onSubmit={create}>
            <div className="cx-form-grid">
              <div className="field"><label>Full name</label><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></div>
              <div className="field"><label>Job title</label><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Sales, Support, Content" maxLength={60} /></div>
              <div className="field"><label>Work email</label><input type="email" className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></div>
              <div className="field"><label>Phone (optional)</label><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
            </div>
            <label className="cx-label">What they can do</label>
            <PowerPicker value={f.perms} onChange={(perms) => setF({ ...f, perms })} />
            <div className="cx-acts">
              <button className="btn btn-accent" disabled={busy}>{busy ? 'Creating' : 'Create staff account'}</button>
              <button type="button" className="btn btn-ghost" onClick={() => setAdding(false)}>Cancel</button>
            </div>
          </form>
        )}

        {staff === null ? <RowsSkeleton rows={3} /> : (
          <div className="cx-people">
            {staff.map((a) => (
              <div key={a.id} className="cx-person static">
                <span className="cx-ava">{(a.name || '?').trim()[0]?.toUpperCase()}</span>
                <span className="cx-person-main">
                  <Link to={`/admin/people/${a.id}`} className="cx-name"><b>{a.name}</b></Link>
                  <small>{a.email}</small>
                  <span className="cx-tags" style={{ marginTop: 6 }}>
                    <span className={`cx-chip ${a.isSuperAdmin ? 'on' : ''}`}>{a.isSuperAdmin ? 'Owner' : a.staffTitle || 'Staff'}</span>
                    {!a.isSuperAdmin && PERMS.filter(([k]) => permsOf(a).includes(k)).map(([k, l]) => <span key={k} className="cx-chip">{l}</span>)}
                  </span>
                </span>
                {a.id !== profile?.id && !a.isSuperAdmin && (
                  <span className="cx-person-acts">
                    <button type="button" className="cx-ghost" onClick={() => setEdit({ id: a.id, name: a.name, title: a.staffTitle || '', perms: permsOf(a) })}>Edit powers</button>
                    <button type="button" className="cx-ghost" onClick={() => setRemoving(a.email)}>Remove</button>
                  </span>
                )}
              </div>
            ))}
            {invites.map((i) => (
              <div key={i.id} className="cx-person static">
                <span className="cx-ava">?</span>
                <span className="cx-person-main"><b>{i.id}</b><small>Becomes staff when they finish signing up{i.staffTitle ? ` · ${i.staffTitle}` : ''}</small></span>
                <span className="cx-person-acts"><button type="button" className="cx-ghost" onClick={() => setRemoving(i.id)}>Cancel</button></span>
              </div>
            ))}
          </div>
        )}
      </section>

      {edit && (
        <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && setEdit(null)}>
          <div className="modal cx-modal" role="dialog" aria-modal="true">
            <h3>{edit.name}</h3>
            <div className="field"><label>Job title</label><input className="input" value={edit.title} maxLength={60} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></div>
            <PowerPicker value={edit.perms} onChange={(perms) => setEdit({ ...edit, perms })} />
            <div className="acts">
              <button className="btn btn-ghost" onClick={() => setEdit(null)}>Cancel</button>
              <button className="btn btn-accent" disabled={busy} onClick={savePowers}>{busy ? 'Saving' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}
      {removing && (
        <Modal title="Remove staff access?" onClose={() => setRemoving(null)} actions={<>
          <button className="btn btn-ghost" onClick={() => setRemoving(null)}>Keep</button>
          <button className="btn btn-accent" disabled={busy} onClick={remove}>Remove</button>
        </>}>{removing} keeps their login but can no longer open the console.</Modal>
      )}
      {toast}
    </>
  );
}
