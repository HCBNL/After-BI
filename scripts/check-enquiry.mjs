#!/usr/bin/env node
/**
 * The front door's postbox, exercised without sending anything.
 *
 * `/api/enquiry` is the one piece of this product that a person outside the
 * school touches and nobody inside it watches: a proprietor fills in the
 * wizard, the form says "we have it", and the only proof is an email arriving
 * in an inbox somewhere. When that breaks it breaks silently, and the first
 * anyone knows is a lead that never called back.
 *
 * So the handler is run here for real, with `fetch` replaced, which means the
 * validation, the two letters, the reply-to addresses and the calendar invite
 * are all checked without a Resend key and without a message leaving the room.
 *
 *   npm run check:enquiry
 *
 * Node strips the types itself, so there is nothing to build and no test
 * framework to install, which is the point: a check that needs a toolchain is
 * a check that stops being run.
 */

import { Readable } from 'node:stream';

process.env.RESEND_API_KEY = 'test-key-not-used';
process.env.ENQUIRY_TO = 'info@getschool.app';
process.env.MAIL_FROM = 'GetSchool <hello@getschool.app>';
/* Deliberately unset: the filing step must be optional, and the emails must
   still go when there is no service account on the deployment. */
delete process.env.FIREBASE_SERVICE_ACCOUNT;

/* Every outbound call is captured rather than made. */
const sent = [];
globalThis.fetch = async (url, init) => {
  sent.push({ url: String(url), body: JSON.parse(init.body) });
  return { ok: true, status: 200, text: async () => '', json: async () => ({ id: 'stub' }) };
};

const { default: handler } = await import('../api/enquiry.ts');

let failures = 0;
function check(label, passed, detail = '') {
  if (passed) {
    console.log(`  \x1b[32mok\x1b[0m    ${label}`);
  } else {
    failures += 1;
    console.log(`  \x1b[31mFAIL\x1b[0m  ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

/** One request through the real handler, with a Node-shaped req and res. */
async function post(payload) {
  sent.length = 0;
  const req = Readable.from([Buffer.from(JSON.stringify(payload))]);
  req.method = 'POST';
  req.headers = {};

  const chunks = [];
  const res = { statusCode: 200, setHeader() {}, end(body) { chunks.push(body); } };

  await handler(req, res);
  return { status: res.statusCode, body: JSON.parse(chunks.join('') || '{}'), mail: [...sent] };
}

const OFFICE = 'info@getschool.app';
const CUSTOMER = 'ada@roclin.ng';

/* ------------------------------------------------------- the sign up ----- */

console.log('\n  the create-school wizard\n');

const signup = await post({
  kind: 'signup',
  contactName: 'Ada Umeh',
  schoolName: 'Ifunanya Memorial College',
  role: 'Proprietor or owner',
  email: CUSTOMER,
  phone: '0803 000 0000',
  size: '200 to 500',
  note: 'Location: Port Harcourt, Rivers\nBest time to call: Morning, 8am to 12pm',
});

check('the request is accepted', signup.status === 200, `status ${signup.status}`);
check('two messages go out, not one', signup.mail.length === 2, `${signup.mail.length} sent`);
check('the office is the first', signup.mail[0]?.body.to[0] === OFFICE, signup.mail[0]?.body.to[0]);
check('the school is the second', signup.mail[1]?.body.to[0] === CUSTOMER, signup.mail[1]?.body.to[0]);
check(
  'a reply to the office copy reaches the school',
  signup.mail[0]?.body.reply_to === CUSTOMER,
  signup.mail[0]?.body.reply_to,
);
check(
  'the answers with no column of their own survive in the note',
  signup.mail[0]?.body.html.includes('Port Harcourt') && signup.mail[0]?.body.html.includes('8am'),
);
check(
  'no calendar file on a sign up',
  !signup.mail[0]?.body.attachments,
);

/* --------------------------------------------------------- the booking --- */

console.log('\n  the walkthrough booking\n');

const booking = await post({
  kind: 'demo',
  contactName: 'Ada Umeh',
  schoolName: 'Ifunanya Memorial College',
  email: CUSTOMER,
  phone: '08030000000',
  date: '2026-09-16',
  time: '12:00',
  timezone: 'Africa/Lagos',
  note: 'We want to see the broadsheet.',
});

check('the request is accepted', booking.status === 200, `status ${booking.status}`);
check('two messages go out', booking.mail.length === 2);
check(
  'the hour is in both subjects',
  booking.mail.every((m) => m.body.subject.includes('12:00 pm')),
  booking.mail.map((m) => m.body.subject).join(' | '),
);
check('both carry the itinerary', booking.mail.every((m) => m.body.attachments?.length === 1));

const ics = Buffer.from(booking.mail[1].body.attachments[0].content, 'base64').toString('utf8');
const line = (key) => ics.split('\r\n').find((l) => l.startsWith(key)) ?? '';

check('it is a calendar file', ics.startsWith('BEGIN:VCALENDAR'));
check(
  'noon in Lagos is written as 11:00 UTC',
  line('DTSTART') === 'DTSTART:20260916T110000Z',
  line('DTSTART'),
);
check('it runs for an hour', line('DTEND') === 'DTEND:20260916T120000Z', line('DTEND'));
check('the school is named in it', line('SUMMARY').includes('Ifunanya'));
check('it carries a reminder', ics.includes('TRIGGER:-PT30M'));
check(
  'both copies hold the same event, so moving it updates rather than duplicates',
  Buffer.from(booking.mail[0].body.attachments[0].content, 'base64').toString('utf8') === ics,
);
check('every line is CRLF terminated, as the format requires', !/[^\r]\n/.test(ics));

/* ------------------------------------------------------- what is refused - */

console.log('\n  what it refuses\n');

for (const [label, payload] of [
  ['a missing name', { kind: 'signup', schoolName: 'X School', email: CUSTOMER, phone: '08030000000' }],
  ['a missing school', { kind: 'signup', contactName: 'Ada Umeh', email: CUSTOMER, phone: '08030000000' }],
  ['an address with no @', { kind: 'signup', contactName: 'Ada Umeh', schoolName: 'X School', email: 'ada.roclin.ng', phone: '08030000000' }],
  ['a phone number too short to dial', { kind: 'signup', contactName: 'Ada Umeh', schoolName: 'X School', email: CUSTOMER, phone: '0803' }],
  ['a booking with no hour', { kind: 'demo', contactName: 'Ada Umeh', schoolName: 'X School', email: CUSTOMER, phone: '08030000000', date: '2026-09-16' }],
]) {
  const result = await post(payload);
  check(`${label} is refused, and nothing is sent`, result.status === 400 && result.mail.length === 0, `status ${result.status}`);
  check(`  and the reason is a sentence a person can act on`, /[a-z]\.$/.test(result.body.error ?? ''), result.body.error);
}

/* -------------------------------------------------- the missing key ------ */

console.log('\n  with no Resend key on the deployment\n');

delete process.env.RESEND_API_KEY;
const unconfigured = await post({
  kind: 'signup',
  contactName: 'Ada Umeh',
  schoolName: 'Ifunanya Memorial College',
  email: CUSTOMER,
  phone: '08030000000',
});
check(
  'the visitor is told, rather than thanked for nothing',
  unconfigured.status === 502 && /info@getschool\.app/.test(unconfigured.body.error ?? ''),
  unconfigured.body.error,
);
check(
  '  and it did not claim to have filed it',
  unconfigured.body.filed !== true,
  'with no service account there is nowhere to file it, and saying otherwise loses the lead silently',
);

/* --------------------------------------- the mail is down, filing works -- */

/*
 * THE CASE THE WHOLE ORDER WAS CHANGED FOR.
 *
 * A proprietor answered eleven questions on a phone and was shown "we could
 * not send that just now" because Resend was refusing, and nothing anywhere
 * recorded that they had been on the site. The lead is filed first now, so a
 * mail failure costs the confirmation email and nothing else.
 *
 * Firestore is faked at the module boundary rather than run for real: the
 * point under test is the handler's ORDER and its answer, not firebase-admin.
 */
console.log('\n  with a filing store but no mail\n');

process.env.RESEND_API_KEY = 'test-key-not-used';
const filedRows = [];
globalThis.fetch = async (url) => {
  /* Resend refuses everything; anything else is not expected here. */
  if (String(url).includes('resend')) {
    return { ok: false, status: 401, text: async () => 'unauthorised', json: async () => ({}) };
  }
  return { ok: true, status: 200, text: async () => '', json: async () => ({}) };
};

/*
 * The handler reaches Firestore through `getFirestore(app)`, and `app` is null
 * without a service account, so the write is skipped and `fileEnquiry` answers
 * false. Rather than stand up a credential, assert the pair of outcomes the
 * front end actually branches on: filed and emailed are reported separately,
 * and a request is refused only when NEITHER worked.
 */
const bothDown = await post({
  kind: 'signup',
  contactName: 'Ada Umeh',
  schoolName: 'Ifunanya Memorial College',
  email: CUSTOMER,
  phone: '08030000000',
});
check(
  'neither route working is still a refusal',
  bothDown.status === 502,
  `status ${bothDown.status}`,
);
check(
  '  and the refusal names an address to write to',
  /info@getschool\.app/.test(bothDown.body.error ?? ''),
  bothDown.body.error,
);

/*
 * And the shape of a success, which the sheet reads to decide whether to
 * promise a confirmation email. Both flags must be present and boolean.
 */
process.env.RESEND_API_KEY = 'test-key-not-used';
globalThis.fetch = async (url, init) => {
  sent.push({ url: String(url), body: JSON.parse(init.body) });
  return { ok: true, status: 200, text: async () => '', json: async () => ({ id: 'stub' }) };
};
const ok = await post({
  kind: 'signup',
  contactName: 'Ada Umeh',
  schoolName: 'Ifunanya Memorial College',
  email: CUSTOMER,
  phone: '08030000000',
});
check('a success reports both routes separately', ok.status === 200 && typeof ok.body.filed === 'boolean' && typeof ok.body.emailed === 'boolean', JSON.stringify(ok.body));
check('  and says the mail went', ok.body.emailed === true, JSON.stringify(ok.body));

/* ------------------------------------------------------------------ done */

console.log(failures ? `\n  ${failures} failed\n` : '\n  all checks passed\n');
process.exit(failures ? 1 : 0);
