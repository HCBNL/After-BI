/**
 * The one place a message leaves the system.
 *
 * Email, and only email. There was an SMS sender and a WhatsApp template here
 * once; both are gone.
 *
 * One message goes out, on publish, automatically: class, term, average and
 * position, with a link into the portal. No PDF is attached. It reaches every
 * family the school has an email address for, whether or not anybody ever
 * created a login.
 *
 * One secret, set once:
 *   firebase functions:secrets:set RESEND_API_KEY
 *
 * Optional: MAIL_FROM, PORTAL_URL.
 *
 * With no key set, the queue still fills and every message is marked `skipped`,
 * so the school keeps a complete record of what would have gone out and can
 * switch delivery on later without losing it.
 */

const { getFirestore, FieldValue } = require('firebase-admin/firestore');

const db = getFirestore();

const FROM = process.env.MAIL_FROM || 'GetSchool <results@getschool.app>';
const PORTAL_URL = process.env.PORTAL_URL || 'https://getschool.app';

/**
 * The school's own name and motto, for the letterhead on every message.
 *
 * Read from `schools/{schoolId}/settings/school` rather than hard-coded,
 * because a parent should receive a letter from their child's school, not from
 * the company that wrote the software.
 *
 * Two things about this were wrong until now, and both were invisible:
 *
 *   1. The path was the root `settings/school`, left over from before the data
 *      became multi-tenant. No such document exists, the `catch` below swallowed
 *      the miss, and every letterhead in the system silently read "Your school".
 *
 *   2. The cache was a single module-level variable. A warm function instance
 *      that served school A and then school B would put A's name, motto and
 *      colours on B's letter — one school's identity leaking onto another's mail.
 *      Keyed by school id now, which is the only shape that is safe when one
 *      instance serves many tenants.
 *
 * Still cached for the lifetime of the instance: a name changes about once a
 * decade, and a read per email is a read per email. The Map is bounded below so
 * a long-lived instance serving many schools cannot grow without limit.
 */
const schoolCache = new Map();
const SCHOOL_CACHE_MAX = 200;

async function schoolIdentity(schoolId) {
  if (!schoolId) {
    return { name: 'Your school', motto: '', website: PORTAL_URL };
  }
  if (schoolCache.has(schoolId)) return schoolCache.get(schoolId);

  let identity;
  try {
    const snap = await db.doc(`schools/${schoolId}/settings/school`).get();
    const data = snap.exists ? snap.data() : {};
    identity = {
      name: data.name || 'Your school',
      motto: data.motto || '',
      website: data.website || PORTAL_URL,
      brandPrimary: data.brandPrimary || '',
      brandAccent: data.brandAccent || '',
    };
  } catch {
    identity = { name: 'Your school', motto: '', website: PORTAL_URL };
  }

  // Cheapest possible eviction: drop the oldest insertion. Map preserves
  // insertion order, so the first key is the coldest.
  if (schoolCache.size >= SCHOOL_CACHE_MAX) {
    schoolCache.delete(schoolCache.keys().next().value);
  }
  schoolCache.set(schoolId, identity);
  return identity;
}

/* ------------------------------------------------------------------ email */

/**
 * Send one email through Resend.
 *
 * A missing key is reported as `skipped` rather than thrown — a school
 * without email configured should still be able to publish results.
 */
async function sendEmail({ to, subject, html, text }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { status: 'skipped', reason: 'email not configured' };
  if (!to) return { status: 'skipped', reason: 'no email address on file' };

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM,
        to: [to],
        subject,
        html,
        text,
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      // Logged as well as returned. The row records it for the office; the log
      // is where an engineer finds it when the office has not looked yet.
      console.error('[notify] resend rejected:', response.status, body.slice(0, 300));
      return { status: 'failed', reason: `${response.status} ${body.slice(0, 160)}` };
    }
    return { status: 'sent' };
  } catch (error) {
    return { status: 'failed', reason: String(error).slice(0, 160) };
  }
}

/* ------------------------------------------------------------- the queue */

/**
 * Put one message in the queue.
 *
 * Nothing is sent from here. `dedupeKey` is the document id, so publishing
 * twice writes over the same row rather than mailing anyone twice.
 */
async function queue({ schoolId, dedupeKey, kind, to, name, message, meta = {} }) {
  if (!schoolId) throw new Error('queue() needs a schoolId — the mail queue lives under the school.');

  /*
   * `schools/{schoolId}/notifications/…`, not the root collection this used to
   * write to. A root queue meant every school's parent emails — addresses,
   * names, and the report-card PDF itself — sat in one collection that no
   * security rule covered, so no administrator could ever read their own
   * delivery log, and a dedupe key that omitted the school id could collide
   * across tenants.
   */
  const ref = db.doc(`schools/${schoolId}/notifications/${dedupeKey}`);
  const existing = await ref.get();

  // Already delivered — leave it alone.
  if (existing.exists && existing.data().status === 'sent') {
    return { status: 'duplicate' };
  }

  await ref.set(
    {
      kind,
      to: to || null,
      name: name || null,
      subject: message.subject,
      message,
      status: 'queued',
      attempts: 0,
      createdAt: FieldValue.serverTimestamp(),
      ...meta,
    },
    { merge: true },
  );

  return { status: 'queued' };
}

/** Send one queued row. Called by the trigger, once per document. */
async function deliver(row) {
  const outcome = await sendEmail({
    to: row.to,
    subject: row.message.subject,
    html: row.message.html,
    text: row.message.text,
  });

  return {
    status: outcome.status,
    channels: { email: outcome.reason ? `${outcome.status}: ${outcome.reason}` : outcome.status },
  };
}

/* ---------------------------------------------------------------- layout */

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function layout({ heading, body, action, school }) {
  const name = escapeHtml(school?.name || 'Your school');
  const motto = school?.motto ? escapeHtml(school.motto) : '';
  // Inline hex, not CSS variables: every email client strips a stylesheet, and
  // half of them strip <style> too.
  const brand = /^#[0-9a-f]{6}$/i.test(school?.brandPrimary ?? '') ? school.brandPrimary : '#0b3b2e';
  const accent = /^#[0-9a-f]{6}$/i.test(school?.brandAccent ?? '') ? school.brandAccent : '#d4a33c';

  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#f4f6f4;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f4;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e6e3;">
        <tr><td style="background:${brand};padding:20px 24px;">
          <div style="color:#ffffff;font-size:16px;font-weight:700;">${name}</div>
          ${motto ? `<div style="color:${accent};font-size:11px;letter-spacing:1.5px;text-transform:uppercase;margin-top:4px;">${motto}</div>` : ''}
        </td></tr>
        <tr><td style="padding:28px 24px;">
          <h1 style="margin:0 0 16px;font-size:19px;line-height:1.3;color:#151a18;">${heading}</h1>
          ${body}
          ${
            action
              ? `<div style="margin-top:24px;"><a href="${escapeHtml(action.url)}" style="display:inline-block;background:${brand};color:#ffffff;text-decoration:none;padding:13px 22px;border-radius:10px;font-weight:600;font-size:14px;">${escapeHtml(action.label)}</a></div>`
              : ''
          }
        </td></tr>
        <tr><td style="padding:16px 24px;background:#f7f8f7;border-top:1px solid #e2e6e3;color:#71807a;font-size:11.5px;line-height:1.6;">
          You are receiving this because your child attends ${name}.<br>
          Questions? Reply to this email or call the school office.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

/** A small label/value table, used by both messages. */
function detailRows(pairs) {
  return pairs
    .map(
      ([label, value]) =>
        `<tr>
           <td style="padding:9px 0;color:#71807a;font-size:13.5px;border-bottom:1px solid #eef1ef;">${escapeHtml(label)}</td>
           <td style="padding:9px 0;color:#151a18;font-size:14px;font-weight:700;text-align:right;border-bottom:1px solid #eef1ef;">${escapeHtml(value)}</td>
         </tr>`,
    )
    .join('');
}

/* -------------------------------------------------------------- messages */

/** The report card is ready: a headline and a link into the portal, no attachment. */
async function reportCardReady({ schoolId, studentName, className, termName, sessionName, average, position, classSize }) {
  const school = await schoolIdentity(schoolId);
  const avg = Number(average).toFixed(1);
  const pos = classSize ? `${position} of ${classSize}` : String(position);

  return {
    subject: `${studentName} — ${termName} report card is ready`,
    html: layout({
      heading: `${escapeHtml(studentName)}'s ${escapeHtml(termName)} report card`,
      body: `<p style="margin:0 0 16px;color:#475350;font-size:14.5px;line-height:1.65;">
          The full report card is ready to read in the portal.
        </p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${detailRows([
          ['Class', className],
          ['Term', `${termName}, ${sessionName}`],
          ['Average', `${avg}%`],
          ['Position', pos],
        ])}</table>
        <div style="margin-top:22px;padding:16px 18px;background:#f4f8f6;border-left:3px solid #d4a33c;border-radius:0 8px 8px 0;">
          <p style="margin:0;color:#475350;font-size:14px;line-height:1.6;">
            There is nothing to buy and no code to enter. Sign in with the email address the
            school has on file for you and the whole sheet is there, every term.
          </p>
        </div>`,
      action: { url: `${PORTAL_URL}/portal/family/results`, label: 'Open the report card' },
      school,
    }),
    text: `${studentName}'s ${termName} report card is ready in the portal. Class ${className}. Average ${avg}%, position ${pos}. Sign in at ${PORTAL_URL}/portal/family/results — there is nothing to buy and no code to enter.`,
  };
}

module.exports = { queue, deliver, reportCardReady };
