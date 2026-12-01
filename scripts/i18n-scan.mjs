#!/usr/bin/env node
/**
 * Find English the reader can see that is not going through `t()`.
 *
 *   npm run i18n:scan            # the public site and the shell
 *   npm run i18n:scan -- --all   # every screen, portal included
 *   npm run i18n:scan -- --list  # print each string rather than a count
 *
 * WHAT COUNTS AS A STRING A READER SEES
 *
 * Text between tags, and the handful of attributes that are read out or
 * shown: placeholder, title, aria-label, alt, and the `label`, `title` and
 * `description` props the app's own components take. Everything else —
 * class names, keys, paths, ids, test hooks — is deliberately ignored.
 *
 * It is a scanner, not a parser: it works on the text of a file with
 * regular expressions rather than on a syntax tree. That makes it wrong at
 * the edges, which is why it reports rather than rewrites, and why the
 * number it prints is a guide to the work left and not a grade.
 */

import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const ALL = args.includes("--all");
const LIST = args.includes("--list");

/** The public site, the auth screens and the furniture around everything. */
const PUBLIC_AREAS = [
  "src/pages/public",
  "src/pages/auth",
  "src/components/marketing",
  "src/components/layout",
  "src/components/brand",
];

const SKIP_DIRS = new Set(["node_modules", "dist", "__harness", ".git"]);

async function walk(dir, out = []) {
  let entries;
  try {
    entries = await readdir(join(root, dir), { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const next = join(dir, entry.name);
    if (entry.isDirectory()) await walk(next, out);
    else if (/\.tsx$/.test(entry.name)) out.push(next);
  }
  return out;
}

/* A string worth translating: has a letter, has a space or is a real word,
   and is not an identifier, a path, a class list or a format token. */
function looksLikeProse(text) {
  const value = text.trim();
  if (value.length < 2) return false;
  if (!/[A-Za-z]/.test(value)) return false;
  if (/^[A-Z0-9_]+$/.test(value)) return false; // CONSTANT_CASE
  if (/^[a-z]+([A-Z][a-z]*)+$/.test(value)) return false; // camelCase
  if (/^[\w-]+\/[\w\-/.]*$/.test(value)) return false; // a path
  if (/^https?:|^mailto:|^tel:/.test(value)) return false;
  if (/^[\w-]+\.(tsx?|png|svg|jpg|webp|json|css)$/.test(value)) return false;
  if (/^#[0-9a-f]{3,8}$/i.test(value)) return false;
  /* A Tailwind class list: several tokens, all of them class-shaped. */
  const words = value.split(/\s+/);
  if (words.length > 1 && words.every((w) => /^[a-z0-9:[\]/.%-]+$/.test(w)))
    return false;
  if (words.length === 1 && !/^[A-Za-z][A-Za-z'’.!?-]*$/.test(value))
    return false;
  return true;
}

const TEXT_ATTRS = [
  "placeholder",
  "title",
  "aria-label",
  "alt",
  "label",
  "description",
  "heading",
  "hint",
  "empty",
];

function scan(source) {
  const found = [];
  /*
   * Strip what must never be reported: block comments (which are full of
   * English prose in this codebase), and `className=` values.
   */
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/className=(?:"[^"]*"|\{[^}]*\})/g, (m) =>
      m.replace(/[^\n]/g, " "),
    )
    .replace(/\bcn\([\s\S]*?\)/g, (m) => m.replace(/[^\n]/g, " "));

  /* Text between tags: >Hello there< */
  for (const match of code.matchAll(/>([^<>{}]+)</g)) {
    const text = match[1].replace(/\s+/g, " ").trim();
    if (looksLikeProse(text)) found.push({ kind: "text", text });
  }

  /* The attributes a reader hears or reads. */
  for (const attr of TEXT_ATTRS) {
    const re = new RegExp(
      `\\b${attr}=(?:"([^"]+)"|'([^']+)'|\\{'([^']+)'\\}|\\{"([^"]+)"\\})`,
      "g",
    );
    for (const match of code.matchAll(re)) {
      const text = (match[1] ?? match[2] ?? match[3] ?? match[4] ?? "").trim();
      if (looksLikeProse(text)) found.push({ kind: attr, text });
    }
  }

  return found;
}

const files = ALL
  ? await walk("src")
  : (await Promise.all(PUBLIC_AREAS.map((d) => walk(d)))).flat();

let total = 0;
const perFile = [];
const everything = new Set();

for (const file of files.sort()) {
  const source = await readFile(join(root, file), "utf8");
  const hits = scan(source);
  if (hits.length === 0) continue;
  total += hits.length;
  perFile.push({ file: relative(".", file), hits });
  for (const hit of hits) everything.add(hit.text);
}

for (const { file, hits } of perFile.sort(
  (a, b) => b.hits.length - a.hits.length,
)) {
  console.log(`${String(hits.length).padStart(4)}  ${file}`);
  if (LIST)
    for (const hit of hits) console.log(`        [${hit.kind}] ${hit.text}`);
}

console.log(
  `\n${total} untranslated strings in ${perFile.length} files · ${everything.size} distinct`,
);
if (!ALL)
  console.log(
    "(public site, auth and app furniture — pass --all for every screen)",
  );
