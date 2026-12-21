import { useState } from 'react';
import { EmailAuthProvider, deleteUser, reauthenticateWithCredential } from 'firebase/auth';
import { auth, call } from '../lib/firebase';
import { Info, Modal } from './ui';

/*
 * Delete my account (required by Google Play). The student confirms with their password and the word DELETE.
 * The server deletes their data first; then the sign in itself is deleted here, on the device.
 */
export default function DeleteAccount({ email }) {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const go = async () => {
    setErr('');
    setBusy(true);
    try {
      const user = auth.currentUser;
      if (!user) throw Object.assign(new Error('Please log in again.'), { code: 'auth' });
      try {
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(email, pw));
      } catch (e) {
        const net = String(e?.code || '').includes('network');
        throw new Error(net ? 'No internet connection. Check your network and try again.' : 'That password is not right.', { cause: e });
      }
      await call('deleteAccount', { confirm: 'DELETE' });
      try { await deleteUser(user); } catch { /* data is gone; the empty sign in is cleaned up by support */ }
      try { Object.keys(localStorage).filter((k) => k.startsWith('preplon.') || k.startsWith('pp.lock.')).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
      window.location.replace('/login?deleted=1');
    } catch (e) {
      setErr(e.message || 'Something went wrong. Try again.');
      setBusy(false);
    }
  };

  return (
    <div className="card-plain" style={{ marginTop: 32 }}>
      <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 14 }}>Delete account<Info title="What gets deleted" icon="alert" color="#e5484d">Your profile, progress, tests, Wraps and certificates go for good. This cannot be undone.</Info></div>
      <button className="btn btn-ghost" style={{ color: 'var(--danger)' }} onClick={() => { setOpen(true); setPw(''); setWord(''); setErr(''); }}>Delete my account</button>
      {open && (
        <Modal
          title="Delete your account?"
          onClose={() => !busy && setOpen(false)}
          actions={<>
            <button className="btn btn-ghost" disabled={busy} onClick={() => setOpen(false)}>Keep my account</button>
            <button className="btn btn-accent" style={{ background: 'var(--danger)', color: '#fff' }} disabled={busy || !pw || word.trim().toUpperCase() !== 'DELETE'} onClick={go}>
              {busy ? 'Deleting' : 'Delete for good'}
            </button>
          </>}
        >
          Everything in your account is deleted and cannot be brought back. Payment receipts are kept without your name, as the law requires.
          <div className="field" style={{ marginTop: 16 }}>
            <label>Your password</label>
            <input className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          </div>
          <div className="field">
            <label>Type DELETE to confirm</label>
            <input className="input" value={word} onChange={(e) => setWord(e.target.value)} autoCapitalize="characters" />
          </div>
          {err && <div className="err">{err}</div>}
        </Modal>
      )}
    </div>
  );
}
