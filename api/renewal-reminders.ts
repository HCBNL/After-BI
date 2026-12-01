/**
 * GET /api/renewal-reminders — subscription renewal reminders, run daily by
 * Vercel Cron (see "crons" in vercel.json). No Firebase Cloud Functions, so it
 * works on the free Spark plan.
 *
 * For every school whose `renewsAt` date (set by the platform owner in the
 * Schools console) is 14, 7, 3 or 1 days away, due today, or 1 or 7 days
 * past, it emails every active super administrator of that school a reminder
 * to renew for the next term. Suspended schools are skipped.
 *
 * Each send is recorded in `renewalReminders/{schoolId}_{renewsAt}_{stage}`,
 * so a school is never emailed twice for the same stage. The browser cannot
 * read or write that collection (the security rules deny anything they do not
 * name).
 *
 * NEEDS, IN VERCEL (the first two are already set for the enquiry form):
 *   FIREBASE_SERVICE_ACCOUNT   the service-account JSON
 *   RESEND_API_KEY             sends the email
 *   CRON_SECRET                any long random text. Vercel sends it with
 *                              every cron call, so nobody else can trigger
 *                              the emails by opening this address.
 * Optional: MAIL_FROM, PORTAL_URL, BILLING_REPLY_TO.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore';

export const maxDuration = 60;

interface Plan {
  id: string;
  name?: string;
  perStudentPerTerm?: number;
  minimumPerTerm?: number;
}

interface School {
  name?: string;
  status?: string;
  renewsAt?: string;
  planId?: string;
  seats?: number;
  subscriptionFee?: number;
}

interface Admin {
  email?: string;
  status?: string;
  title?: string;
  firstName?: string;
  lastName?: string;
}

interface EmailInput {
  schoolName: string;
  adminName: string;
  renewsAt: string;
  days: number;
  fee: number | null;
  planName: string | null;
}

let app: App | null = null;

function firebaseApp(): App {
  if (app) return app;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set on this deployment.');
  const json = raw.trim().startsWith('{') ? raw.trim() : Buffer.from(raw.trim(), 'base64').toString('utf8');
  const parsed = JSON.parse(json) as { project_id: string; client_email: string; private_key: string };
  app =
    getApps()[0] ??
    initializeApp({
      credential: cert({
        projectId: parsed.project_id,
        clientEmail: parsed.client_email,
        // Vercel's UI turns a pasted newline into a literal \n.
        privateKey: parsed.private_key.replace(/\\n/g, '\n'),
      }),
    });
  return app;
}

function reply(res: ServerResponse, body: unknown, status: number): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

const PORTAL_URL = process.env.PORTAL_URL || 'https://getschool.app';
const FROM = process.env.MAIL_FROM || 'GetSchool <hello@getschool.app>';
const REPLY_TO = process.env.BILLING_REPLY_TO || 'info@getschool.app';
/* An absolute address: an email is read outside the site, so a relative path
   would resolve against the mail client. This icon ships with every deploy. */
const LOGO_URL = `${PORTAL_URL}/icon-192.png`;

/** Days before (positive) or after (negative) the renewal date that trigger an email. */
const STAGES: number[] = [14, 7, 3, 1, 0, -1, -7];

/* ------------------------------------------------------------------ dates */

/** Today's date in Lagos (UTC+1 all year), as YYYY-MM-DD. */
function lagosToday(now = new Date()): string {
  return new Date(now.getTime() + 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Whole days from `today` to `iso` (both YYYY-MM-DD). Negative once passed. */
function daysBetween(today: string, iso: string): number | null {
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

function longDate(iso: string): string {
  const when = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  return when.toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function naira(amount: number): string {
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}

/* ------------------------------------------------------------------ email */

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** The headline and the one-line summary, by how far away the date is. */
function wording(days: number, schoolName: string) {
  if (days > 1) {
    return {
      subject: `${schoolName}: your GetSchool subscription renews in ${days} days`,
      heading: `Your subscription renews in ${days} days`,
      lead: `This is a friendly reminder that ${esc(schoolName)}'s GetSchool subscription is due for renewal. Renewing before the date keeps the portal open for your staff and families into next term, with nothing to set up again.`,
      tone: '#b90f1b',
    };
  }
  if (days === 1) {
    return {
      subject: `${schoolName}: your GetSchool subscription renews tomorrow`,
      heading: 'Your subscription renews tomorrow',
      lead: `${esc(schoolName)}'s GetSchool subscription is due for renewal tomorrow. Renew now to keep the portal open for your staff and families into next term.`,
      tone: '#b90f1b',
    };
  }
  if (days === 0) {
    return {
      subject: `${schoolName}: your GetSchool subscription is due today`,
      heading: 'Your subscription is due today',
      lead: `${esc(schoolName)}'s GetSchool subscription is due for renewal today. Renew today so nobody at your school loses access next term.`,
      tone: '#b90f1b',
    };
  }
  const late = Math.abs(days);
  return {
    subject: `${schoolName}: your GetSchool subscription is ${late} day${late === 1 ? '' : 's'} overdue`,
    heading: `Your subscription is ${late} day${late === 1 ? '' : 's'} overdue`,
    lead: `${esc(schoolName)}'s GetSchool subscription passed its renewal date ${late === 1 ? 'yesterday' : `${late} days ago`}. Please renew as soon as you can. If a payment has already been made, reply to this email and we will confirm it.`,
    tone: '#9a3412',
  };
}

/**
 * The GetSchool letterhead.
 *
 * Tables and inline styles throughout: Outlook renders with Word's engine and
 * several webmail clients strip <style> blocks. The logo is an image with the
 * name beside it as live text, so the header still reads "GetSchool" when a
 * client blocks images.
 */
function renderEmail({ schoolName, adminName, renewsAt, days, fee, planName }: EmailInput) {
  const w = wording(days, schoolName);
  const rows: [string, string][] = [
    ['School', esc(schoolName)],
    ['Renewal date', esc(longDate(renewsAt))],
    ...(planName ? [['Plan', esc(planName)] as [string, string]] : []),
    ...(fee ? [['Amount due', `<strong>${esc(naira(fee))}</strong> per term`] as [string, string]] : []),
  ];
  const cells = rows
    .map(
      ([label, value]) => `
          <tr>
            <td style="padding:12px 0;border-bottom:1px solid #edeff3;width:150px;vertical-align:top;font:600 12px/1.5 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#6b7686;text-transform:uppercase;letter-spacing:.06em;">${label}</td>
            <td style="padding:12px 0;border-bottom:1px solid #edeff3;font:400 15px/1.6 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#14171c;">${value}</td>
          </tr>`,
    )
    .join('');

  const greeting = adminName ? `Dear ${esc(adminName)},` : 'Dear Administrator,';
  const mailto = `mailto:${REPLY_TO}?subject=${encodeURIComponent(`Renewal: ${schoolName}`)}`;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(w.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f6f8;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(w.heading)}: ${esc(longDate(renewsAt))}.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f8;padding:28px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e6e9ee;">

        <!-- letterhead -->
        <tr>
          <td style="background:#b90f1b;background-image:linear-gradient(135deg,#f2353c,#b90f1b);padding:22px 28px;">
            <table role="presentation" cellpadding="0" cellspacing="0"><tr>
              <td style="vertical-align:middle;"><img src="${LOGO_URL}" width="36" height="36" alt="" style="display:block;border:0;border-radius:9px;"></td>
              <td style="vertical-align:middle;padding-left:12px;font:800 20px/1 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#ffffff;letter-spacing:-.02em;">GetSchool<span style="color:#ffd2d5;">.</span></td>
            </tr></table>
          </td>
        </tr>

        <!-- body -->
        <tr>
          <td style="padding:32px 28px 8px;">
            <p style="margin:0 0 6px;font:700 12px/1.5 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:${w.tone};text-transform:uppercase;letter-spacing:.08em;">Subscription reminder</p>
            <h1 style="margin:0 0 18px;font:800 24px/1.3 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#14171c;">${esc(w.heading)}</h1>
            <p style="margin:0 0 14px;font:400 15px/1.65 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#414856;">${greeting}</p>
            <p style="margin:0 0 22px;font:400 15px/1.65 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#414856;">${w.lead}</p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #edeff3;">${cells}</table>
          </td>
        </tr>

        <!-- button -->
        <tr>
          <td style="padding:26px 28px 6px;">
            <table role="presentation" cellpadding="0" cellspacing="0"><tr>
              <td style="border-radius:12px;background:#d81e2b;">
                <a href="${mailto}" style="display:inline-block;padding:14px 26px;font:700 15px/1 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#ffffff;text-decoration:none;border-radius:12px;">Renew for next term</a>
              </td>
            </tr></table>
          </td>
        </tr>
        <tr>
          <td style="padding:14px 28px 30px;">
            <p style="margin:0;font:400 13.5px/1.7 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#6b7686;">
              Reply to this email or write to <a href="mailto:${REPLY_TO}" style="color:#b90f1b;text-decoration:none;">${REPLY_TO}</a> and we will send payment details and confirm your renewal. Already paid? Just reply and let us know.
            </p>
          </td>
        </tr>

        <!-- footer -->
        <tr>
          <td style="background:#0a0c10;padding:18px 28px;">
            <p style="margin:0 0 6px;font:400 12px/1.6 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#8a94a3;">
              You are receiving this because you are a super administrator of ${esc(schoolName)} on GetSchool.
              <a href="${PORTAL_URL}" style="color:#fa6570;text-decoration:none;">getschool.app</a>
            </p>
            <p style="margin:0;font:400 11px/1.6 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#6b7686;">
              GETSCHOOL TECHNOLOGY LTD &middot; RC 9844441 &middot; Federal Republic of Nigeria
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const text = [
    greeting,
    '',
    w.heading.toUpperCase(),
    '',
    w.lead.replace(/&#39;|&amp;|&lt;|&gt;|&quot;/g, (m) => ({ '&#39;': "'", '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"' })[m] ?? m),
    '',
    `School: ${schoolName}`,
    `Renewal date: ${longDate(renewsAt)}`,
    ...(planName ? [`Plan: ${planName}`] : []),
    ...(fee ? [`Amount due: ${naira(fee)} per term`] : []),
    '',
    `To renew, reply to this email or write to ${REPLY_TO}.`,
    '',
    'GetSchool · getschool.app',
  ].join('\n');

  return { subject: w.subject, html, text };
}

async function sendEmail({ to, subject, html, text }: { to: string; subject: string; html: string; text: string }): Promise<{ ok: boolean; reason?: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, reason: 'RESEND_API_KEY is not set' };
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [to], reply_to: REPLY_TO, subject, html, text }),
    });
    if (!response.ok) return { ok: false, reason: `${response.status} ${(await response.text()).slice(0, 160)}` };
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: String(error).slice(0, 160) };
  }
}

/* ------------------------------------------------------------------- run */

/** The price list in `site/pricing`, by plan id. */
async function priceList(db: Firestore): Promise<Map<string, Plan>> {
  try {
    const snap = await db.doc('site/pricing').get();
    const plans = (snap.data()?.plans ?? []) as Plan[];
    return new Map(plans.map((p) => [p.id, p]));
  } catch {
    return new Map();
  }
}

/**
 * What the school pays per term: the figure the owner agreed with it, or else
 * the plan's rate for its roll (the same sum as `feeFor()` in
 * src/lib/pricing.ts). Null when neither is known, and the line is left out.
 */
function termFee(school: School, plan: Plan | undefined): number | null {
  if (typeof school.subscriptionFee === 'number' && school.subscriptionFee > 0) return school.subscriptionFee;
  if (!plan || !school.seats) return null;
  const headline = (Number(plan.perStudentPerTerm) || 0) * school.seats;
  return Math.max(headline, Number(plan.minimumPerTerm) || 0) || null;
}

async function sendRenewalReminders(db: Firestore, now = new Date()) {
  const today = lagosToday(now);
  const report = { today, schools: 0, emails: 0, skipped: 0, failed: 0 };
  const plans = await priceList(db);

  const schools = await db.collection('schools').get();
  for (const doc of schools.docs) {
    const school = doc.data() as School;
    if (!school.renewsAt || school.status === 'suspended') continue;

    const days = daysBetween(today, school.renewsAt);
    if (days === null || !STAGES.includes(days)) continue;

    const stage = days >= 0 ? `before${days}` : `after${Math.abs(days)}`;
    const logRef = db.doc(`renewalReminders/${doc.id}_${String(school.renewsAt).slice(0, 10)}_${stage}`);
    if ((await logRef.get()).exists) continue;

    const admins = await db
      .collection('users')
      .where('schoolId', '==', doc.id)
      .where('role', '==', 'superadmin')
      .get();
    const recipients = admins.docs
      .map((d) => d.data() as Admin)
      .filter((u): u is Admin & { email: string } => Boolean(u.email) && u.status !== 'suspended');

    if (!recipients.length) {
      report.skipped += 1;
      await logRef.set({ schoolId: doc.id, stage, renewsAt: school.renewsAt, sentAt: FieldValue.serverTimestamp(), recipients: [], note: 'no super administrator with an email address' });
      continue;
    }

    report.schools += 1;
    const sent: string[] = [];
    const failures: string[] = [];
    for (const admin of recipients) {
      const message = renderEmail({
        schoolName: school.name || 'Your school',
        adminName: [admin.title, admin.firstName, admin.lastName].filter(Boolean).join(' ').trim(),
        renewsAt: school.renewsAt,
        days,
        fee: termFee(school, plans.get(school.planId ?? '')),
        planName: plans.get(school.planId ?? '')?.name ?? null,
      });
      const outcome = await sendEmail({ to: admin.email, ...message });
      if (outcome.ok) {
        sent.push(admin.email);
        report.emails += 1;
      } else {
        failures.push(`${admin.email}: ${outcome.reason}`);
        report.failed += 1;
      }
    }

    /* Logged only when at least one went out, so a failed day is retried tomorrow
       at the next stage rather than silently marked done. */
    if (sent.length) {
      await logRef.set({ schoolId: doc.id, stage, renewsAt: school.renewsAt, sentAt: FieldValue.serverTimestamp(), recipients: sent, failures });
    } else {
      console.error('[renewal] nothing sent for', doc.id, failures);
    }
  }

  return report;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return reply(res, { error: 'CRON_SECRET is not set on this deployment, so reminders are switched off.' }, 503);
  }
  if (req.headers.authorization !== `Bearer ${secret}`) {
    return reply(res, { error: 'Not allowed.' }, 401);
  }

  try {
    const report = await sendRenewalReminders(getFirestore(firebaseApp()), new Date());
    console.log('[renewal] done', JSON.stringify(report));
    return reply(res, report, 200);
  } catch (error) {
    console.error('[renewal] failed', error);
    return reply(res, { error: error instanceof Error ? error.message : 'Could not send reminders.' }, 500);
  }
}
