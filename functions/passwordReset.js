/**
 * The password reset email, sent by GetSchool rather than by Firebase.
 *
 * WHY THIS EXISTS AT ALL
 *
 * `sendPasswordResetEmail` in the client SDK asks Firebase to send its own
 * template. That template arrives from `noreply@<project>.firebaseapp.com`,
 * carries Google's wording, and cannot hold a logo — the console lets you edit
 * a subject line and a little body text, and nothing else. For somebody being
 * asked to trust a school's records to this product, the first email they ever
 * receive from it looking like a system notice from an unfamiliar domain is a
 * bad first impression, and a reasonable person deletes it as phishing.
 *
 * So the link is generated here with the Admin SDK and sent through Resend,
 * which is already sending report cards. Same link, same security properties,
 * on GetSchool's own paper.
 *
 * THE ONE THING THIS MUST NOT DO
 *
 * It must not say whether an address has an account. `generatePasswordResetLink`
 * throws `auth/user-not-found` for an unknown address, and returning that to
 * the browser would turn this endpoint into a way to test whether any given
 * person is a GetSchool user. Every outcome returns the same `{ ok: true }` and
 * the same message on screen; the difference is only whether an email is
 * actually sent.
 */

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { getAuth } = require('firebase-admin/auth');

const PORTAL_URL = process.env.PORTAL_URL || 'https://getschool.app';
const FROM = process.env.MAIL_FROM_AUTH || 'GetSchool <accounts@getschool.app>';

/*
 * An absolute URL on the production host, not a relative path and not a data
 * URI. An email is read outside the app, so a relative path resolves against
 * the mail client; and Gmail strips data URIs from <img>, which would leave a
 * broken-image icon exactly where the logo should be.
 */
const LOGO_URL = `${PORTAL_URL}/email-logo.png`;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * The GetSchool letterhead.
 *
 * Deliberately not the school-branded `layout()` in `notify.js`. That one is a
 * letter from a school to a parent and wears the school's colours; this is a
 * letter from GetSchool to one of its users about their account, and dressing
 * it in a school's crest would misattribute it.
 *
 * Tables and inline styles throughout, because Outlook renders with Word's
 * engine: no flexbox, no grid, no external stylesheet, and `<style>` blocks are
 * stripped by several webmail clients.
 */
function shell({ heading, body, action, footNote }) {
  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#f5f5f6;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f6;padding:28px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e6e6e8;">

        <tr><td align="center" style="padding:28px 24px 8px;">
          <!--
            Width and height are set as attributes as well as in the style.
            Outlook ignores CSS sizing on images and will otherwise render this
            at its full 440px, breaking the card.
            The alt text matters: several clients block images by default, and
            "GetSchool" is what the reader sees until they choose to load them.
          -->
          <img src="${LOGO_URL}" alt="GetSchool" width="200" height="41"
               style="display:block;width:200px;height:41px;border:0;outline:none;text-decoration:none;" />
        </td></tr>

        <tr><td style="padding:20px 28px 28px;">
          <h1 style="margin:0 0 14px;font-size:20px;line-height:1.3;color:#141414;font-weight:700;">${heading}</h1>
          ${body}
          ${
            action
              ? `<div style="margin-top:26px;">
                   <a href="${escapeHtml(action.url)}"
                      style="display:inline-block;background:#d81e2b;color:#ffffff;text-decoration:none;padding:14px 26px;border-radius:12px;font-weight:700;font-size:15px;">${escapeHtml(action.label)}</a>
                 </div>
                 <p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#8a8a8f;">
                   If the button does not work, copy this into your browser:<br>
                   <span style="color:#5a5a60;word-break:break-all;">${escapeHtml(action.url)}</span>
                 </p>`
              : ''
          }
        </td></tr>

        <tr><td style="padding:16px 28px;background:#fafafa;border-top:1px solid #ededf0;color:#8a8a8f;font-size:11.5px;line-height:1.7;">
          ${footNote}
        </td></tr>
      </table>

      <div style="max-width:520px;margin:14px auto 0;color:#a0a0a6;font-size:11px;line-height:1.6;text-align:center;">
        GETSCHOOL TECHNOLOGY LTD · RC 9844441 · Lagos, Nigeria
      </div>
    </td></tr>
  </table>
</body></html>`;
}

async function send({ to, subject, html, text }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, reason: 'RESEND_API_KEY is not set on the functions.' };

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [to], subject, html, text }),
  });

  if (!response.ok) {
    const detail = await response.text();
    console.error('[reset] resend rejected:', response.status, detail.slice(0, 300));
    return { ok: false, reason: `${response.status}` };
  }
  return { ok: true };
}

/**
 * Send one password reset email.
 *
 * Callable rather than an HTTP endpoint so the Firebase SDK handles CORS and
 * the App Check / origin plumbing that an open POST route would need doing by
 * hand.
 */
exports.sendPasswordReset = onCall(
  { region: 'europe-west1', secrets: ['RESEND_API_KEY'] },
  async (request) => {
    const email = String(request.data?.email ?? '').trim().toLowerCase();

    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      throw new HttpsError('invalid-argument', 'That does not look like an email address.');
    }

    let link;
    try {
      link = await getAuth().generatePasswordResetLink(email, {
        url: `${PORTAL_URL}/login`,
        handleCodeInApp: false,
      });
    } catch (error) {
      /*
       * Unknown address: say nothing, send nothing, and return the same shape
       * as success. See the note at the top of this file — the alternative
       * turns this into an account-enumeration endpoint.
       *
       * Logged, because an operator investigating "no email arrived" needs to
       * be able to tell "no such account" from "Resend refused it", and the
       * function log is not visible to the person asking.
       */
      console.log('[reset] no link generated:', error?.code ?? 'unknown');
      return { ok: true };
    }

    const html = shell({
      heading: 'Reset your password',
      body: `
        <p style="margin:0;font-size:15px;line-height:1.65;color:#3f3f45;">
          Somebody asked to reset the password for this GetSchool account. Press the button
          below to choose a new one. The link works once and expires in an hour.
        </p>`,
      action: { url: link, label: 'Choose a new password' },
      footNote: `If you did not ask for this, nothing has changed — you can ignore this email
                 and your password stays as it is.<br>
                 GetSchool will never ask you for your password.`,
    });

    const text = [
      'Reset your password',
      '',
      'Somebody asked to reset the password for this GetSchool account.',
      'Open this link to choose a new one. It works once and expires in an hour.',
      '',
      link,
      '',
      'If you did not ask for this, nothing has changed.',
      'GetSchool will never ask you for your password.',
    ].join('\n');

    const outcome = await send({
      to: email,
      subject: 'Reset your GetSchool password',
      html,
      text,
    });

    if (!outcome.ok) {
      /*
       * This one IS surfaced. A failure here is ours — a missing key, a refused
       * domain — and telling the person "check your inbox" when nothing was
       * sent leaves them waiting for an email that will never arrive.
       */
      throw new HttpsError('internal', 'The email could not be sent. Please try again shortly.');
    }

    return { ok: true };
  },
);
