/**
 * The front door's postbox.
 *
 * Two things arrive here and both end the same way: a school asking to be set
 * up, and a school asking for a walkthrough at a particular hour. Each one
 * sends two emails, one to the office and one straight back to the person who
 * filled the form in, and each one is filed as a product enquiry so the owner
 * console keeps a single list of leads.
 *
 * WHY THIS IS A SERVER ROUTE AND NOT A FIRESTORE WRITE FROM THE BROWSER
 *
 * Three reasons, in order of how much they matter.
 *
 *   1. The email. Resend's key is a secret, and a secret in a `VITE_`
 *      variable is a secret in the bundle. The browser cannot send this.
 *   2. The record shape. `productEnquiries` accepts a fixed set of keys and
 *      the rule refuses anything else outright, so the extra answers the
 *      wizard collects have to be folded into the note before they are
 *      written. Doing that here means one place gets it right rather than
 *      every caller getting it right separately.
 *   3. The confirmation is a promise. A form that says "we will be in touch"
 *      and sends nothing is worse than a form that says nothing at all, and
 *      the only way to know the message left the building is to send it from
 *      somewhere that can report a failure.
 *
 * THE ORDER, AND WHY IT CHANGED
 *
 * File first. Email second. Both emails are a courtesy on top of a record that
 * already exists.
 *
 * It used to be the other way round: two emails, then the filing, and a `502`
 * returned the moment the office email failed, before the filing ran at all.
 * That turned every mail problem into LOST BUSINESS. An unset key, an
 * unverified sending domain, or five minutes of Resend being down, and a
 * proprietor who had just answered eleven questions on a phone was told "we
 * could not send that just now" while nothing anywhere recorded that they had
 * been here.
 *
 * A Firestore write to a project this function already holds a credential for
 * is the cheapest and most reliable step of the three, and the owner console
 * reads exactly the same fields the email would have carried. So the record is
 * written first, and the request now fails only when BOTH the filing and the
 * office email failed, which is the only case where the enquiry really would
 * vanish with nobody knowing.
 *
 * Environment variables, none of them prefixed `VITE_`:
 *
 *   RESEND_API_KEY            required. resend.com -> API keys
 *   MAIL_FROM                 optional. Defaults to GetSchool <hello@getschool.app>
 *                             The domain must be verified in Resend.
 *   ENQUIRY_TO                optional. Defaults to info@getschool.app
 *   FIREBASE_SERVICE_ACCOUNT  Set it. Without it nothing reaches the owner
 *                             console and a mail outage loses the lead.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

export const maxDuration = 20;

const OFFICE = process.env.ENQUIRY_TO || 'info@getschool.app';
const FROM = process.env.MAIL_FROM || 'GetSchool <hello@getschool.app>';
const SITE = 'https://getschool.app';

/** Africa/Lagos is UTC+1 all year: no daylight saving to track. */
const LAGOS_OFFSET_HOURS = 1;

/* ------------------------------------------------------------------ shapes */

interface Incoming {
  kind?: string;
  contactName?: string;
  schoolName?: string;
  role?: string;
  email?: string;
  phone?: string;
  size?: string;
  note?: string;
  date?: string;
  time?: string;
  timezone?: string;
}

/** What survived validation. Every field is trimmed and length capped. */
interface Enquiry {
  kind: 'signup' | 'demo' | 'partner' | 'custom';
  contactName: string;
  schoolName: string;
  role: string;
  email: string;
  phone: string;
  size: string;
  note: string;
  date: string;
  time: string;
  timezone: string;
}

/* ------------------------------------------------------------- plumbing */

function json(res: ServerResponse, body: unknown, status: number): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/** Vercel pre-parses JSON onto `req.body`, leaving the stream empty. */
async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const pre = (req as IncomingMessage & { body?: unknown }).body;
  if (pre && typeof pre === 'object') return pre;
  if (typeof pre === 'string' && pre) return JSON.parse(pre);

  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

const clean = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

/**
 * Good enough to catch a typo, not an attempt at RFC 5322.
 *
 * The real validation is the confirmation email: an address that does not
 * exist gets no confirmation, and the office copy still arrives with the phone
 * number on it, which is how somebody is reached anyway.
 */
const looksLikeEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);

/** HTML escaping, because every value below was typed by a stranger. */
function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Newlines from a textarea, as paragraph breaks in an email. */
function escMultiline(value: string): string {
  return esc(value).replace(/\r?\n/g, '<br />');
}

function readableDate(iso: string): string {
  const when = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(when.getTime())) return iso;
  return when.toLocaleDateString('en-NG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function readableTime(value: string): string {
  const [rawHour, minute] = value.split(':');
  const hour = Number(rawHour);
  if (!Number.isFinite(hour)) return value;
  const suffix = hour >= 12 ? 'pm' : 'am';
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve}:${minute} ${suffix}`;
}

/* -------------------------------------------------------------- the email */

/**
 * One letterhead for both messages.
 *
 * Plain table markup and inline styles, because an email client is a browser
 * from 2004 that has opinions. No web font: the mark is drawn as a red block
 * with a letter in it, which survives an image blocker.
 */
function letter(title: string, intro: string, rows: [string, string][], footer: string): string {
  const cells = rows
    .filter(([, value]) => Boolean(value))
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:10px 0;border-bottom:1px solid #edeff3;vertical-align:top;width:170px;font:600 12px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;color:#6b7686;text-transform:uppercase;letter-spacing:.06em;">${esc(label)}</td>
          <td style="padding:10px 0;border-bottom:1px solid #edeff3;font:400 15px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;color:#14171c;">${value}</td>
        </tr>`,
    )
    .join('');

  return `<!doctype html>
<html><body style="margin:0;background:#f4f6f8;padding:28px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e6e9ee;">
    <tr>
      <td style="background:linear-gradient(135deg,#f2353c,#b90f1b);padding:22px 26px;">
        <span style="display:inline-block;width:30px;height:30px;border-radius:8px;background:rgba(255,255,255,.22);color:#fff;text-align:center;font:800 16px/30px -apple-system,Segoe UI,Roboto,sans-serif;">G</span>
        <span style="color:#fff;font:800 17px/30px -apple-system,Segoe UI,Roboto,sans-serif;vertical-align:top;margin-left:10px;">GetSchool</span>
      </td>
    </tr>
    <tr>
      <td style="padding:28px 26px 8px;">
        <h1 style="margin:0 0 10px;font:800 22px/1.3 -apple-system,Segoe UI,Roboto,sans-serif;color:#14171c;">${esc(title)}</h1>
        <p style="margin:0 0 18px;font:400 15px/1.65 -apple-system,Segoe UI,Roboto,sans-serif;color:#414856;">${intro}</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${cells}</table>
      </td>
    </tr>
    <tr>
      <td style="padding:18px 26px 28px;">
        <p style="margin:0;font:400 13.5px/1.7 -apple-system,Segoe UI,Roboto,sans-serif;color:#6b7686;">${footer}</p>
      </td>
    </tr>
    <tr>
      <td style="background:#0a0c10;padding:16px 26px;">
        <p style="margin:0 0 6px;font:400 12px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;color:#8a94a3;">
          GetSchool, school management for schools across Africa.
          <a href="${SITE}" style="color:#fa6570;text-decoration:none;">getschool.app</a>
        </p>
        <!--
          The registered company, on every letter that leaves the building.

          A proprietor who has just handed over their phone number is deciding
          whether this is a real business, and the first message they get from
          it is the cheapest place to answer that. It also keeps the message
          out of the spam heuristics that treat an unidentifiable sender as a
          signal, which for a transactional email is worth more than the line
          costs.
        -->
        <p style="margin:0;font:400 11px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;color:#6b7686;">
          GETSCHOOL TECHNOLOGY LTD &middot; RC 9844441 &middot; Federal Republic of Nigeria
        </p>
      </td>
    </tr>
  </table>
</body></html>`;
}

/* ----------------------------------------------------------- the diary */

/**
 * The booking as a calendar file, attached to both messages.
 *
 * WHY AN .ics AND NOT JUST THE TIME IN THE TEXT
 *
 * A time in a sentence has to be copied into a diary by hand, and the booking
 * that is not in a diary is the booking that is missed. Every mail client on
 * every platform understands this format: the person opens the attachment and
 * the hour is in their calendar with a reminder on it, and the office copy
 * puts the same hour in ours.
 *
 * WEST AFRICA TIME, WRITTEN AS UTC
 *
 * The slots are offered in Africa/Lagos, which is UTC+1 all year: the country
 * has no daylight saving, so the offset is a constant rather than something
 * that has to be looked up per date. Subtracting the hour and stamping the
 * result with `Z` is therefore exact, and it is also the one form no client
 * can misread. A floating local time would land an hour out for anybody
 * reading it from another country, which for a demo booking is the difference
 * between a meeting and an empty room.
 */
function calendarInvite(input: {
  uid: string;
  date: string;
  time: string;
  schoolName: string;
  contactName: string;
  organiser: string;
  attendee: string;
}): string {
  const [year, month, day] = input.date.split('-').map(Number);
  const [hour, minute] = input.time.split(':').map(Number);

  const start = new Date(Date.UTC(year, month - 1, day, hour - LAGOS_OFFSET_HOURS, minute));
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const stamp = (when: Date) => `${when.toISOString().replace(/[-:]/g, '').split('.')[0]}Z`;

  /* Long lines are folded at 75 octets and commas escaped: both are required
     by the format, and Outlook is the client that enforces them. */
  const esc = (value: string) => value.replace(/([,;\\])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const fold = (line: string) =>
    line.length <= 75 ? line : line.match(/.{1,74}/g)!.join('\r\n ');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//GetSchool//Walkthrough//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${input.uid}@getschool.app`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    fold(`SUMMARY:${esc(`GetSchool walkthrough with ${input.schoolName}`)}`),
    fold(
      `DESCRIPTION:${esc(
        `A one hour walkthrough of GetSchool, set up on a school the size of ${input.schoolName}. The meeting link follows by email before we start. Reply to the confirmation to move it.`,
      )}`,
    ),
    'LOCATION:Online',
    `ORGANIZER;CN=GetSchool:mailto:${input.organiser}`,
    fold(`ATTENDEE;CN=${esc(input.contactName)};RSVP=TRUE:mailto:${input.attendee}`),
    'STATUS:CONFIRMED',
    'SEQUENCE:0',
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    'DESCRIPTION:GetSchool walkthrough in 30 minutes',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

interface SendResult {
  ok: boolean;
  reason?: string;
}

async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  /** `content` is base64, which is the only encoding Resend accepts. */
  attachments?: { filename: string; content: string; contentType?: string }[];
}): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, reason: 'RESEND_API_KEY is not set on this deployment.' };

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
        /*
         * Resend names this field `content_type`, not `contentType`.
         *
         * The camelCase spelling was silently dropped, so the calendar invite
         * on a walkthrough booking went out with no MIME type and arrived as
         * an unrecognised octet-stream attachment instead of an event the
         * recipient could add to their diary. Mapped here rather than at the
         * call sites so the rest of this file keeps its own naming.
         */
        ...(input.attachments?.length
          ? {
              attachments: input.attachments.map((a) => ({
                filename: a.filename,
                content: a.content,
                ...(a.contentType ? { content_type: a.contentType } : {}),
              })),
            }
          : {}),
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      return { ok: false, reason: `${response.status} ${body.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: String(error).slice(0, 200) };
  }
}

/* ----------------------------------------------------------- the filing */

let app: App | null = null;

function firebaseApp(): App | null {
  if (app) return app;

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;

  try {
    const json = raw.trim().startsWith('{')
      ? raw.trim()
      : Buffer.from(raw.trim(), 'base64').toString('utf8');
    const parsed = JSON.parse(json) as {
      project_id: string;
      client_email: string;
      private_key: string;
    };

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
  } catch {
    return null;
  }
}

/**
 * File the lead where the owner console reads it.
 *
 * Best effort on purpose, and it writes exactly the keys the security rule
 * allows even though an admin credential is not subject to that rule. Writing
 * a shape the rule would refuse is how a collection ends up with two kinds of
 * document in it and a console that crashes on the second one.
 */
async function fileEnquiry(enquiry: Enquiry): Promise<boolean> {
  /*
   * RETURNS WHETHER IT ACTUALLY WROTE, AND THAT IS NOT PEDANTRY.
   *
   * This used to return `void` and to return EARLY, silently, when there was
   * no service account on the deployment. That was harmless while the filing
   * was a footnote after two emails. It stopped being harmless the moment the
   * handler started deciding whether to accept the request on the strength of
   * it: a deployment with no Firebase credential would have reported the lead
   * as filed, accepted a submission that reached nobody at all, and told the
   * visitor their school was on its way.
   *
   * `npm run check:enquiry` runs with no service account precisely so that
   * this case is exercised on every run.
   */
  const instance = firebaseApp();
  if (!instance) return false;

  const id = `pe-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  await getFirestore(instance)
    .doc(`productEnquiries/${id}`)
    .set({
      id,
      schoolName: enquiry.schoolName,
      contactName: enquiry.contactName,
      role: enquiry.role,
      email: enquiry.email,
      phone: enquiry.phone,
      size: enquiry.size,
      note: enquiry.note.slice(0, 1900),
      createdAt: new Date().toISOString(),
      status: 'new',
    });

  return true;
}

/**
 * One address from the blog, filed under its own name so it is a list the
 * owner can read rather than a lead the office has to sort out of the queue.
 * The address is the document's id, so subscribing twice changes nothing.
 */
async function subscribe(res: ServerResponse, email: string): Promise<void> {
  if (!looksLikeEmail(email)) {
    return json(res, { error: 'That email address does not look right. Check it and try again.' }, 400);
  }

  const instance = firebaseApp();
  if (!instance) return json(res, { error: 'Subscriptions are not set up on this deployment.' }, 503);

  try {
    await getFirestore(instance)
      .collection('subscribers')
      .doc(email)
      .set({ email, source: 'blog', createdAt: new Date().toISOString() }, { merge: true });
  } catch {
    return json(res, { error: 'We could not save that just now. Please try again.' }, 502);
  }

  return json(res, { ok: true }, 200);
}

/* ---------------------------------------------------------------- handler */

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') return json(res, { error: 'Use POST.' }, 405);

  let body: Incoming;
  try {
    body = (await readJsonBody(req)) as Incoming;
  } catch {
    return json(res, { error: 'Could not read that request.' }, 400);
  }

  /* The blog's email box: one address, filed for the office, nothing emailed. */
  if (body.kind === 'subscribe') return subscribe(res, clean(body.email, 160).toLowerCase());

  const kind =
    body.kind === 'demo' ? 'demo' : body.kind === 'partner' ? 'partner' : body.kind === 'custom' ? 'custom' : 'signup';
  /* A school asking GetSchool to build its own system (Pricing → GetSchool Custom). */
  const custom = kind === 'custom';
  /*
   * A Partner Programme application, from /partners. Same postbox, same
   * filing, its own emails. There is no school yet, so the organisation (or
   * the person's own name) stands in the school's place and the note starts
   * with a line the owner console can recognise.
   */
  const partner = kind === 'partner';

  const enquiry: Enquiry = {
    kind,
    contactName: clean(body.contactName, 120),
    schoolName: partner
      ? `Partner: ${clean(body.schoolName, 140) || clean(body.contactName, 120)}`
      : clean(body.schoolName, 160),
    role: clean(body.role, 80),
    email: clean(body.email, 160).toLowerCase(),
    phone: clean(body.phone, 40),
    size: clean(body.size, 60),
    note: partner
      ? `Partner programme application.\n\n${clean(body.note, 1900)}`.trim()
      : custom
        ? `Custom build enquiry.\n\n${clean(body.note, 1900)}`.trim()
        : clean(body.note, 2000),
    date: clean(body.date, 10),
    time: clean(body.time, 5),
    timezone: clean(body.timezone, 60) || 'Africa/Lagos',
  };

  if (enquiry.contactName.length < 2) return json(res, { error: 'Tell us your name first.' }, 400);
  if (enquiry.schoolName.length < 2) return json(res, { error: 'Tell us the school’s name.' }, 400);
  if (!looksLikeEmail(enquiry.email)) {
    return json(res, { error: 'That email address does not look right. Check it and try again.' }, 400);
  }
  if (enquiry.phone.replace(/\D/g, '').length < 7) {
    return json(res, { error: 'That phone number does not look right. Check it and try again.' }, 400);
  }
  if (kind === 'demo') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(enquiry.date) || !/^\d{2}:\d{2}$/.test(enquiry.time)) {
      return json(res, { error: 'Pick a date and a time for the walkthrough.' }, 400);
    }
  }

  const when = kind === 'demo' ? `${readableDate(enquiry.date)}, ${readableTime(enquiry.time)}` : '';

  /* ------------------------------------------------------ the office copy */

  const officeRows: [string, string][] = [
    ['Name', esc(enquiry.contactName)],
    [partner ? 'Organisation' : 'School', esc(enquiry.schoolName)],
    [partner ? 'Package' : 'Role', esc(enquiry.role)],
    ['Email', `<a href="mailto:${esc(enquiry.email)}" style="color:#b90f1b;">${esc(enquiry.email)}</a>`],
    ['Phone', `<a href="tel:${esc(enquiry.phone.replace(/\s/g, ''))}" style="color:#b90f1b;">${esc(enquiry.phone)}</a>`],
    [partner ? 'Reach' : 'Pupils', esc(enquiry.size)],
    ...(kind === 'demo'
      ? ([['Requested', `${esc(when)} <span style="color:#6b7686;">(${esc(enquiry.timezone)})</span>`]] as [
          string,
          string,
        ][])
      : []),
    ['Details', escMultiline(enquiry.note)],
  ];

  const officeSubject =
    kind === 'demo'
      ? `Demo request: ${enquiry.schoolName}, ${when}`
      : partner
        ? `Partner application: ${enquiry.contactName}`
        : custom
          ? `Custom build enquiry: ${enquiry.schoolName}`
          : `New school sign up: ${enquiry.schoolName}`;

  /*
   * The itinerary, built once and attached to both copies.
   *
   * The same file goes to the office and to the school, so the two diaries
   * hold the same event with the same UID: moving it later updates one entry
   * rather than creating a second one beside it.
   */
  const invite =
    kind === 'demo'
      ? [
          {
            filename: 'getschool-walkthrough.ics',
            contentType: 'text/calendar; method=REQUEST; charset=utf-8',
            content: Buffer.from(
              calendarInvite({
                uid: `demo-${enquiry.date}-${enquiry.time.replace(':', '')}-${enquiry.email}`,
                date: enquiry.date,
                time: enquiry.time,
                schoolName: enquiry.schoolName,
                contactName: enquiry.contactName,
                organiser: OFFICE,
                attendee: enquiry.email,
              }),
              'utf8',
            ).toString('base64'),
          },
        ]
      : undefined;

  /* ------------------------------------------------------- the filing ---
   *
   * FIRST, AND THAT IS THE WHOLE FIX.
   *
   * This used to be the last thing the handler did, and it was skipped
   * entirely when the office email failed, because the handler returned 502
   * before reaching it. So a Resend outage, an unset API key or an unverified
   * sending domain did not merely fail to deliver a message: it THREW THE LEAD
   * AWAY. A proprietor answered eleven questions on a phone, pressed Send, and
   * got "we could not send that just now, please write to info@" — and nothing
   * anywhere recorded that they had ever been on the site.
   *
   * Filing is also the cheapest and most reliable of the three steps: one
   * Firestore write to a project this function already holds a credential for,
   * with no third party in the path. So it goes first, and the two emails
   * become what they always should have been, a courtesy on top of a record
   * that already exists.
   */
  let filed = false;
  try {
    filed = await fileEnquiry({
      ...enquiry,
      note:
        kind === 'demo'
          ? `Walkthrough requested for ${when} (${enquiry.timezone}).\n\n${enquiry.note}`.trim()
          : enquiry.note,
    });
  } catch {
    /* Fall through. The emails may still get it there. */
  }

  const officeEmail = await sendEmail({
    attachments: invite,
    to: OFFICE,
    replyTo: enquiry.email,
    subject: officeSubject,
    html: letter(
      kind === 'demo'
        ? 'A school has asked for a walkthrough'
        : partner
          ? 'Somebody wants to become a partner'
          : custom
            ? 'A school wants its own system built'
            : 'A school wants to get started',
      kind === 'demo'
        ? 'They picked an hour from the calendar on the site. Confirm it with them, or offer the nearest one that works.'
        : partner
          ? 'They applied on the Partners page. Register them and send the partner letter from Owner → Proposals.'
          : custom
            ? 'They asked about GetSchool Custom on the Pricing page. Call them to scope the project.'
            : 'They finished the sign up questions on the site. Everything they answered is below.',
      officeRows,
      'Reply to this message to write straight back to them.',
    ),
    text: [
      officeSubject,
      '',
      `Name: ${enquiry.contactName}`,
      `${partner ? 'Organisation' : 'School'}: ${enquiry.schoolName}`,
      `${partner ? 'Package' : 'Role'}: ${enquiry.role}`,
      `Email: ${enquiry.email}`,
      `Phone: ${enquiry.phone}`,
      `${partner ? 'Reach' : 'Pupils'}: ${enquiry.size}`,
      kind === 'demo' ? `Requested: ${when} (${enquiry.timezone})` : '',
      '',
      enquiry.note,
    ]
      .filter(Boolean)
      .join('\n'),
  });

  /*
   * REFUSE ONLY WHEN BOTH ROUTES FAILED.
   *
   * The visitor's question is "have you got my details", and the honest answer
   * is yes as soon as the record is filed: the owner console shows it on the
   * next reload, with the same fields the email would have carried. Failing
   * the request because a mail relay is down would be telling somebody their
   * details were lost when they are sitting in the inbox.
   *
   * When neither worked, nothing recorded them anywhere, and then the old
   * message is the right one.
   */
  /*
   * SAY WHY, IN THE ONE PLACE SOMEBODY CAN READ IT.
   *
   * When filing succeeded and the email did not, this function returned
   * `{ ok: true, emailed: false }` and threw `officeEmail.reason` away. That
   * is the correct answer to give the visitor — their details ARE safe — but
   * it left the operator with a form that reports success and an inbox that
   * stays empty, and no way to find out which of a dozen causes it was.
   *
   * Resend's own words go to the function log, where `vercel logs` and the
   * dashboard both show them. Never to the browser: the reason can name the
   * sending domain and the account, and the visitor can do nothing with it.
   */
  if (!officeEmail.ok) {
    console.error('[enquiry] office email failed:', officeEmail.reason);
  }

  if (!filed && !officeEmail.ok) {
    return json(
      res,
      {
        error: `We could not send that just now. Please write to ${OFFICE} and we will pick it up straight away.`,
      },
      502,
    );
  }

  /* ------------------------------------------------- the customer's copy */

  const customerRows: [string, string][] =
    kind === 'demo'
      ? [
          ['Walkthrough', '1 hour, online'],
          ['Date', esc(when.split(', ').slice(0, -1).join(', '))],
          ['Time', `${esc(readableTime(enquiry.time))} <span style="color:#6b7686;">West Africa Time</span>`],
          ['School', esc(enquiry.schoolName)],
        ]
      : partner
        ? [
            ['Name', esc(enquiry.contactName)],
            ['Package', esc(enquiry.role)],
            ['Phone', esc(enquiry.phone)],
          ]
        : [
            ['School', esc(enquiry.schoolName)],
            ['Contact', esc(enquiry.contactName)],
            ['Phone', esc(enquiry.phone)],
            ['Pupils', esc(enquiry.size)],
          ];

  const customerEmail = await sendEmail({
    attachments: invite,
    to: enquiry.email,
    replyTo: OFFICE,
    subject:
      kind === 'demo'
        ? `Your GetSchool walkthrough, ${when}`
        : partner
          ? `Your GetSchool partner application, ${enquiry.contactName.split(' ')[0]}`
          : custom
            ? `Your GetSchool Custom enquiry, ${enquiry.contactName.split(' ')[0]}`
            : `Welcome to GetSchool, ${enquiry.contactName.split(' ')[0]}`,
    html: letter(
      kind === 'demo'
        ? 'Your walkthrough is booked'
        : partner
          ? 'Thank you for applying'
          : custom
            ? 'We have your enquiry'
            : 'We have your details',
      kind === 'demo'
        ? `Thank you, ${esc(enquiry.contactName.split(' ')[0])}. We have put the hour below aside for ${esc(enquiry.schoolName)} and we will send the meeting link to this address before it starts. The calendar file attached to this message adds it to your diary with a reminder. If the time stops working, reply here and we will move it.`
        : custom
          ? `Thank you, ${esc(enquiry.contactName.split(' ')[0])}. We have your enquiry about a custom system for ${esc(enquiry.schoolName)}. Somebody from GetSchool will call you on the number below within two working days to understand what you need and arrange a scoping meeting.`
          : partner
          ? `Thank you, ${esc(enquiry.contactName.split(' ')[0])}. We have your application for the GetSchool Partner Programme. Somebody from GetSchool will call you on the number below within two working days to register you and send your partner letter with the full terms.`
          : `Thank you, ${esc(enquiry.contactName.split(' ')[0])}. Somebody from GetSchool will call you on the number below within 24 hours to set up ${esc(enquiry.schoolName)} with you.`,
      customerRows,
      `If any of this is wrong, reply to this message and we will fix it. You can reach us any time at <a href="mailto:${esc(OFFICE)}" style="color:#b90f1b;">${esc(OFFICE)}</a>.`,
    ),
    text:
      kind === 'demo'
        ? `Your GetSchool walkthrough is booked for ${when} (West Africa Time). We will send the meeting link to this address before it starts. Reply to this message to move it.`
        : custom
          ? `Thank you for your GetSchool Custom enquiry. We will call ${enquiry.phone} within two working days to scope the project. Reply to this message any time.`
          : partner
          ? `Thank you for applying to the GetSchool Partner Programme. We will call ${enquiry.phone} within two working days to register you. Reply to this message any time.`
          : `Thank you. Somebody from GetSchool will call ${enquiry.phone} within 24 hours to set up ${enquiry.schoolName}. Reply to this message any time.`,
  });

  /*
   * `filed` and `emailed` are reported so the sheet can say the right thing.
   *
   * A visitor whose details reached the console but not their own inbox should
   * not be told to watch for a confirmation email that is not coming. The
   * front end reads these two booleans and changes one sentence.
   */
  if (!customerEmail.ok) {
    console.error('[enquiry] customer copy failed:', customerEmail.reason);
  }

  // `emailed` drives the "confirmation is in your inbox" sentence, so it is
  // the VISITOR's copy that decides it, not the office's.
  return json(res, { ok: true, filed, emailed: customerEmail.ok }, 200);
}
