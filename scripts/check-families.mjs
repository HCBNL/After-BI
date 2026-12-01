/**
 * Family search, checked in both places it lives.
 *
 * The browser writes the search fields when it creates or edits a family
 * (`src/lib/familySearch.ts`); the server rewrites them on every change
 * (`functions/familySearch.js`). If the two ever disagree, the trigger and
 * the screen fight over the same document, and a family found yesterday is
 * not found today. Also checks the WhatsApp number rule, which the office
 * relies on to open the right parent's chat.
 *
 *   npm run check:families
 */

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const server = require('../functions/familySearch.js');
const client = await import('../src/lib/familySearch.ts');
const { whatsappNumber } = await import('../src/lib/whatsapp.ts');

let bad = 0;
const check = (ok, name, extra) => {
  if (!ok) bad += 1;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok ? '' : `  → ${JSON.stringify(extra)}`}`);
};

const people = [
  { firstName: 'Ngozi', lastName: 'Okafor', phone: '0803 123 4567' },
  { firstName: '  Mary  Ann ', lastName: 'ADE-BELLO', phone: '+234 (803) 123-4567' },
  { firstName: 'Tunde', lastName: 'Bakare' },
  { firstName: '', lastName: 'Eze', phone: '12345' },
];
for (const p of people) {
  const a = client.familySearchFields(p);
  const b = server.familySearchFields(p);
  check(JSON.stringify(a) === JSON.stringify(b), `same fields for ${JSON.stringify(p)}`, { a, b });
}
const f = client.familySearchFields(people[1]);
check(f.searchName === 'ade-bello mary ann' && f.searchNameAlt === 'mary ann ade-bello', 'names lower-cased, spaces collapsed', f);
check(client.phoneKey('0803 123 4567') === client.phoneKey('+2348031234567'), '0803… and +234803… are the same number');
check(client.phoneKey('12345') === null, 'a short number is not a key');
check(server.searchPatch({ role: 'teacher', firstName: 'A', lastName: 'B' }) === null, 'staff accounts get no search fields');
check(server.searchPatch({ role: 'pg', ...people[0], ...client.familySearchFields(people[0]) }) === null, 'an up-to-date family is not rewritten (no trigger loop)');

const wa = [
  ['0803 123 4567', '2348031234567'],
  ['+234 803 123 4567', '2348031234567'],
  ['234 0803 123 4567', '2348031234567'],
  ['8031234567', '2348031234567'],
  ['+44 7700 900123', '447700900123'],
  ['123', null],
  ['', null],
];
for (const [input, want] of wa) check(whatsappNumber(input) === want, `WhatsApp number for "${input}"`, whatsappNumber(input));

if (bad) process.exit(1);
