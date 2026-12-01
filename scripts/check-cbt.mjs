/**
 * The CBT sign-in rule, checked in both places it lives.
 *
 * The office writes `admissionKey` onto every PIN record with the copy in
 * `src/lib/cbt.ts`; the server matches what a pupil typed with the copy in
 * `api/exam.ts`. They are separate copies because the API is deployed on its
 * own and should not reach into the browser bundle's source. If they ever
 * differ, every pupil whose admission number has a lower-case letter or a
 * space in it is told their PIN is wrong — on exam morning.
 *
 *   npm run check:cbt
 */

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const body = (file) => {
  const text = readFileSync(resolve(root, file), 'utf8');
  const match = text.match(/function admissionKey\(raw: string\): string \{\s*([\s\S]*?)\n\}/);
  if (!match) throw new Error(`admissionKey not found in ${file}`);
  return match[1].replace(/\s+/g, ' ').trim();
};

const client = body('src/lib/cbt.ts');
const server = body('api/exam.ts');
const tries = (file) => Number(readFileSync(resolve(root, file), 'utf8').match(/MAX_PIN_TRIES = (\d+)/)?.[1]);

let bad = 0;
const check = (ok, name) => {
  if (!ok) bad += 1;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}`);
};

check(client === server, 'admissionKey is the same in src/lib/cbt.ts and api/exam.ts');
// eslint-disable-next-line no-new-func
const key = new Function('raw', client);
check(key(' gs/2024/ 0142 ') === 'GS/2024/0142', 'admissionKey upper-cases and drops spaces');
check(tries('src/lib/cbt.ts') === tries('api/exam.ts'), 'MAX_PIN_TRIES matches');

if (bad) process.exit(1);
