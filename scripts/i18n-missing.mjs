#!/usr/bin/env node
/**
 * Which `t()` keys have no French yet.
 *
 *   npm run i18n:missing              # a count, by area
 *   npm run i18n:missing -- --list    # every key, one per line
 *   npm run i18n:missing -- --list src/pages/teacher
 *
 * `i18n-scan` finds English that is not going through `t()` at all.
 * This is the other half: English that *is* going through `t()` and comes
 * out in English anyway, because the dictionary has no entry for it. Both
 * have to reach zero for a screen to be finished, and they fail in
 * different places, so they are two scripts rather than one flag.
 *
 * Keys are read off the syntax tree, not matched with a regular expression,
 * so `t('Save')` inside a comment or a string does not count and a key
 * spanning two lines does.
 */

import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const LIST = argv.includes("--list");
const targets = argv.filter((a) => !a.startsWith("--"));
const roots = targets.length ? targets : ["src"];

const SKIP_DIRS = new Set(["node_modules", "dist", "__harness", ".git"]);

async function walk(dir, out = []) {
  let entries;
  try {
    entries = await readdir(join(root, dir), { withFileTypes: true });
  } catch {
    if (/\.tsx?$/.test(dir)) out.push(dir);
    return out;
  }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const next = join(dir, entry.name);
    if (entry.isDirectory()) await walk(next, out);
    else if (/\.tsx?$/.test(entry.name)) out.push(next);
  }
  return out;
}

/** Every `t('…')` key in a file, with the context suffix the translator sees. */
function keysIn(source, file) {
  const sf = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const out = [];
  const visit = (node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "t" &&
      node.arguments.length > 0 &&
      (ts.isStringLiteral(node.arguments[0]) ||
        ts.isNoSubstitutionTemplateLiteral(node.arguments[0]))
    ) {
      let key = node.arguments[0].text;
      /* `t('Open', { _: 'status' })` is keyed 'Open||status' — see translate.ts. */
      const opts = node.arguments[1];
      if (opts && ts.isObjectLiteralExpression(opts)) {
        for (const prop of opts.properties) {
          if (
            ts.isPropertyAssignment(prop) &&
            prop.name.getText() === "_" &&
            (ts.isStringLiteral(prop.initializer) ||
              ts.isNoSubstitutionTemplateLiteral(prop.initializer))
          ) {
            key = `${key}||${prop.initializer.text}`;
          }
        }
      }
      out.push(key);
    }
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(sf, visit);
  return out;
}

/* ------------------------------------------------------- the dictionary */
/*
 * Read as text and matched on the keys, rather than imported: the file is a
 * TypeScript module with a typed export, and spinning up a loader for it
 * here would make this script depend on the app's own build working.
 */
const dictFiles = (
  await readdir(join(root, "src/lib/i18n/dictionaries"))
).filter((f) => /^fr[\w-]*\.ts$/.test(f));
const dict = (
  await Promise.all(
    dictFiles.map((f) =>
      readFile(join(root, "src/lib/i18n/dictionaries", f), "utf8"),
    ),
  )
).join("\n");
const known = new Set();
/*
 * Three key shapes, because the dictionaries use all three: a quoted key,
 * a double-quoted one where the English has an apostrophe, and a bare
 * identifier where the English happens to be a single valid word (`Home:`,
 * `About:`). Missing the third made every one-word label in the file look
 * untranslated.
 */
for (const match of dict.matchAll(
  /^\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|([A-Za-z_$][\w$]*))\s*:/gm,
)) {
  const raw = match[1] ?? match[2] ?? match[3] ?? "";
  known.add(
    raw
      .replace(/\\n/g, "\n")
      .replace(/\\t/g, "\t")
      .replace(/\\r/g, "\r")
      .replace(/\\'/g, "'")
      .replace(/\\"/g, '"')
      /*
       * \\uXXXX, which was missing and produced phantom work.
       *
       * The key at the CALL SITE is read off the syntax tree, so TypeScript
       * has already cooked its escapes: `t('Take today\\u2019s register')`
       * arrives here as `Take today’s register`. The key in the DICTIONARY is
       * read out of the file as raw text by the regular expression above, so
       * `"Take today\\u2019s register"` stayed literal — and the two could
       * never match. Every entry written with a unicode escape was therefore
       * reported as untranslated no matter how carefully it had been
       * translated, which sends somebody looking for a bug that is in this
       * script rather than in the dictionary.
       *
       * Done before the backslash collapse below, so `\\\\u2019` — an escaped
       * backslash followed by a literal u2019 — is left alone.
       */
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/\\\\/g, "\\"),
  );
}

/* ------------------------------------------------------------------ run */

const files = (await Promise.all(roots.map((r) => walk(r)))).flat();
const missing = new Map(); /* key -> first file it appears in */

for (const file of files.sort()) {
  const source = await readFile(join(root, file), "utf8");
  for (const key of keysIn(source, file)) {
    if (known.has(key)) continue;
    if (!missing.has(key)) missing.set(key, relative(".", file));
  }
}

if (LIST) {
  for (const key of [...missing.keys()].sort()) console.log(key);
  console.error(`\n${missing.size} keys with no French.`);
  process.exit(0);
}

const byArea = new Map();
for (const file of missing.values()) {
  const area = file.split("/").slice(0, 3).join("/");
  byArea.set(area, (byArea.get(area) ?? 0) + 1);
}
for (const [area, n] of [...byArea].sort((a, b) => b[1] - a[1])) {
  console.log(`${String(n).padStart(5)}  ${area}`);
}
console.log(
  `\n${missing.size} keys with no French · ${known.size} already translated`,
);
