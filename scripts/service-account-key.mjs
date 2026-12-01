/**
 * Turn the downloaded service-account file into one safe line to paste.
 *
 *     npm run key
 *
 * Why this exists: `FIREBASE_SERVICE_ACCOUNT` is 2 KB of JSON containing
 * quotes, braces and a private key full of \n escapes, and pasting that into a
 * web form goes wrong in ways nobody can see afterwards — a leading space, a
 * smart quote from a word processor, a paste cut short, or the *example code
 * snippet* from the Firebase page copied instead of the file. Every one of
 * those produces a different unhelpful error at 6am.
 *
 * Base64 has none of those characters. One line, nothing to mangle. The
 * endpoint accepts either form.
 *
 * This reads a file on your own computer and prints to your own terminal. It
 * sends nothing anywhere.
 */

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const RED = '[31m';
const GREEN = '[32m';
const DIM = '[2m';
const BOLD = '[1m';
const OFF = '[0m';

/** Where people actually leave the file. */
function findKeyFile() {
  const named = process.argv[2];
  if (named) return existsSync(named) ? named : null;

  const candidates = ['service-account.json', 'serviceAccountKey.json'];
  for (const name of candidates) if (existsSync(name)) return name;

  // Anything that looks like Firebase's own download name.
  const match = readdirSync('.').find(
    (f) => /firebase-adminsdk/.test(f) && f.endsWith('.json'),
  );
  return match ?? null;
}

const file = findKeyFile();

if (!file) {
  console.log(`
${RED}No service-account file found.${OFF}

  1. Firebase console → ⚙ Project settings → ${BOLD}Service accounts${OFF}
  2. Press ${BOLD}Generate new private key${OFF} → Generate key
  3. A .json file downloads. Move it into this folder, next to package.json.
  4. Run ${BOLD}npm run key${OFF} again.

${DIM}The grey code box on that page ("var admin = require...") is example code,
not the key. Ignore it — you want the file the button downloads.${OFF}

You can also point at it directly:  ${DIM}npm run key -- ~/Downloads/the-file.json${OFF}
`);
  process.exit(1);
}

let raw;
try {
  raw = readFileSync(file, 'utf8');
} catch (error) {
  console.log(`${RED}Could not read ${file}${OFF} — ${error.message}`);
  process.exit(1);
}

let parsed;
try {
  parsed = JSON.parse(raw);
} catch {
  console.log(`
${RED}${file} is not valid JSON.${OFF}

That usually means the file is not the key — the Firebase page also shows a
grey box of example JavaScript, and copying that into a file gives you this.
Generate a new private key and use the file the button downloads.
`);
  process.exit(1);
}

const missing = ['project_id', 'client_email', 'private_key'].filter((k) => !parsed[k]);
if (missing.length) {
  console.log(`
${RED}${file} is missing: ${missing.join(', ')}${OFF}

A service-account key has all three. If this file has "apiKey" and
"authDomain" in it, it is the ${BOLD}web app config${OFF} — a different thing, already
covered by the VITE_FIREBASE_* variables. Generate a service-account key
instead: Project settings → Service accounts → Generate new private key.
`);
  process.exit(1);
}

// Re-serialise rather than echoing the file: this strips any BOM, trailing
// newline or stray whitespace the file picked up, so what is printed is
// exactly what will parse on the other end.
const value = Buffer.from(JSON.stringify(parsed), 'utf8').toString('base64');

console.log(`
${GREEN}Key read.${OFF}  project ${BOLD}${parsed.project_id}${OFF}

${DIM}Check that project id matches VITE_FIREBASE_PROJECT_ID in Vercel. A key from
a different project verifies nobody's sign-in, and every teacher is told their
session expired no matter how often they sign in again.${OFF}

Copy everything between the lines — one line, ${value.length} characters — and paste it
into Vercel as the value of ${BOLD}FIREBASE_SERVICE_ACCOUNT${OFF}:

${DIM}────────────────────────────────────────────────────────────${OFF}
${value}
${DIM}────────────────────────────────────────────────────────────${OFF}

Then: tick Production, Preview and Development → Save → ${BOLD}Deployments → ⋯ → Redeploy${OFF}.
Saving alone does nothing; the value is baked in at build time.

Confirm at ${BOLD}/api/lesson-note${OFF} — you want "ready": true.
`);
