/**
 * Refuse to build if a secret is sitting in the repository.
 *
 * This exists because it already happened. A Firebase service-account key —
 * `getschool-…-firebase-adminsdk-….json`, the file that grants full admin
 * access to every record in the project and bypasses every security rule — was
 * uploaded to GitHub alongside the source. `.gitignore` did not stop it,
 * because GitHub's web uploader does not consult `.gitignore`, and nothing
 * else in the pipeline looked.
 *
 * So the build looks. It runs as `prebuild`, which means it runs on Vercel
 * before every deployment: a repository containing a key cannot ship. Failing
 * the deploy is the correct outcome — a broken deploy is recoverable in five
 * minutes, a leaked admin key is not.
 *
 * It matches on *content*, not on filename, because the filename is whatever
 * the console happened to call the download.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();

/** Never walked: huge, generated, or full of legitimate key-shaped strings. */
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.vercel', '.firebase', 'build', '.next']);

/** Only these are worth opening. A key is text. */
const LOOK_AT = /\.(json|txt|pem|key|env|js|mjs|cjs|ts|tsx|yml|yaml)$|^\.env/;

/**
 * What a leaked credential actually looks like.
 *
 * Deliberately narrow. A false positive here blocks a deploy, so each pattern
 * has to be something that cannot plausibly appear in ordinary source.
 */
const SIGNATURES = [
  {
    test: /-----BEGIN (RSA |EC )?PRIVATE KEY-----/,
    what: 'a private key block',
  },
  {
    test: /"type"\s*:\s*"service_account"/,
    what: 'a Google service-account key',
  },
  {
    test: /\bsk-ant-[A-Za-z0-9_-]{20,}/,
    what: 'an Anthropic API key',
  },
];

/** Files that are allowed to *describe* these things without holding one. */
const ALLOWED = new Set(['scripts/guard-secrets.mjs', '.gitignore', '.env.example']);

const found = [];

function walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }

  for (const entry of entries) {
    if (SKIP_DIRS.has(entry)) continue;

    const full = join(dir, entry);
    let info;
    try {
      info = statSync(full);
    } catch {
      continue;
    }

    if (info.isDirectory()) {
      walk(full);
      continue;
    }

    const rel = relative(ROOT, full).split('\\').join('/');
    if (ALLOWED.has(rel)) continue;
    if (!LOOK_AT.test(entry)) continue;
    // A key is a couple of KB. Skip anything large rather than read it.
    if (info.size > 512 * 1024) continue;

    let text;
    try {
      text = readFileSync(full, 'utf8');
    } catch {
      continue;
    }

    for (const signature of SIGNATURES) {
      if (signature.test.test(text)) {
        found.push({ file: rel, what: signature.what });
        break;
      }
    }
  }
}

walk(ROOT);

if (!found.length) process.exit(0);

const list = found.map((f) => `      ${f.file}\n         → contains ${f.what}`).join('\n');

console.error(`
  ╔══════════════════════════════════════════════════════════════════╗
  ║  BUILD STOPPED — a secret is in this repository                  ║
  ╚══════════════════════════════════════════════════════════════════╝

${list}

  This build is refused on purpose. A file like this grants full admin
  access to your database and ignores every security rule you have
  written. It must not be in the repository, public or private.

  WHAT TO DO, IN THIS ORDER

  1. REVOKE THE KEY. Deleting the file is not enough — it stays in the
     commit history, and a public repository is scanned within minutes.

       console.cloud.google.com/iam-admin/serviceaccounts
       → your project → the firebase-adminsdk account → Keys → delete

  2. DELETE THE FILE from the repository and commit that.

  3. GENERATE A FRESH KEY in Firebase → Project settings →
     Service accounts → Generate new private key.

  4. PUT IT IN VERCEL ONLY, as the value of FIREBASE_SERVICE_ACCOUNT:
     Settings → Environment Variables. Never in a file in the repo.

  Once the file is gone, this build will pass.
`);

process.exit(1);
