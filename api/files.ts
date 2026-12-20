/**
 * POST /api/files: evidence files in Cloudflare R2.
 *
 *   upload    { fileId }  a link to send the file to
 *   put       { fileId, data }  the file itself, base64, up to 3 MB: used
 *             when the browser cannot reach R2 directly (a CORS policy not
 *             yet set for this address, a strict network). Voice notes and
 *             photos, which are made small first, always fit.
 *   complete  { fileId }  confirm it arrived, at the size declared
 *   download  { fileId }  a short link to open it
 *   check     super admin: try the storage with a tiny file
 *
 * The browser first writes the file's record to Firestore, where the rules
 * decide whether this person may attach a file to that conversation, task,
 * count or case. Every call here then reads that record as the caller, so
 * the same rules decide who may open it.
 */
import { endpoint, Problem, readBody, text, worker } from './_lib/http.js';
import { readAsUser } from './_lib/asUser.js';
import { adminDb } from './_lib/admin.js';
import { checkStorage, deleteObject, objectKey, objectSize, putObject, signCheck, signDownload, signUpload } from './_lib/r2.js';

const MAX_BYTES = 25 * 1024 * 1024;
/** Files sent through the server must fit in one request (Vercel takes 4.5 MB, base64 adds a third). */
const MAX_RELAYED = 3 * 1024 * 1024;
const INLINE = /^(image\/(png|jpeg|gif|webp)|audio\/(webm|mp4|ogg|mpeg|aac|x-m4a)|application\/pdf|text\/plain)$/;

export default endpoint(['POST'], async (req) => {
  const who = await worker(req);
  const body = await readBody(req);

  /* Settings, super admin: is file storage working, from the server and from this browser? */
  if (body.action === 'check') {
    if (who.claims.r !== 'super_admin' && who.claims.r !== 'it') throw new Problem(403, 'Only IT or the super admin can check file storage.');
    const server = await checkStorage();
    return { ...server, browserUrl: server.ok ? await signCheck() : null };
  }

  const fileId = text(body.fileId, 'File', { max: 128 });
  if (!/^[A-Za-z0-9_-]+$/.test(fileId)) throw new Problem(400, 'That file reference is not valid.');

  const record = await readAsUser(who.idToken, `files/${fileId}`);
  if (!record) throw new Problem(404, 'That file does not exist, or you cannot open it.');
  const key = objectKey(fileId);
  const type = typeof record.type === 'string' && record.type ? record.type : 'application/octet-stream';
  const size = Number(record.size ?? 0);

  switch (body.action) {
    case 'upload': {
      if (record.uploadedBy !== who.uid) throw new Problem(403, 'Only the person adding a file can send it.');
      if (record.status !== 'pending') throw new Problem(409, 'That file has already been sent.');
      return { url: await signUpload(key, type), contentType: type };
    }

    case 'put': {
      if (record.uploadedBy !== who.uid) throw new Problem(403, 'Only the person adding a file can send it.');
      if (record.status !== 'pending') throw new Problem(409, 'That file has already been sent.');
      if (typeof body.data !== 'string') throw new Problem(400, 'The file did not arrive.');
      const bytes = Buffer.from(body.data, 'base64');
      if (bytes.length !== size) throw new Problem(422, 'The file that arrived does not match what was declared. Send it again.');
      if (bytes.length > MAX_RELAYED) throw new Problem(413, 'This file is too large to send this way. Ask your administrator to finish the storage setup.');
      await putObject(key, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, type);
      return { ok: true };
    }

    case 'complete': {
      if (record.uploadedBy !== who.uid) throw new Problem(403, 'Only the person adding a file can confirm it.');
      if (record.status === 'ready') return { ok: true };
      const stored = await objectSize(key);
      if (stored === null) throw new Problem(409, 'The file has not arrived yet. Try sending it again.');
      if (stored !== size || stored > MAX_BYTES) {
        await deleteObject(key);
        throw new Problem(422, 'The file that arrived does not match what was declared. Send it again.');
      }
      await adminDb().collection('files').doc(fileId).update({ status: 'ready' });
      return { ok: true };
    }

    case 'download': {
      if (record.status !== 'ready') throw new Problem(409, 'That file is still being sent.');
      const name = typeof record.name === 'string' ? record.name : fileId;
      return { url: await signDownload(key, name, INLINE.test(type)) };
    }

    default:
      throw new Problem(400, 'Unknown action.');
  }
});
