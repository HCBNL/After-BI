#!/usr/bin/env node
/**
 * The bell must not cost a single extra read.
 *
 *   npm run check:attention-reads
 *
 * WHY THIS CHECK EXISTS
 *
 * `useAttention` answers "what is waiting for this person", and it runs in the
 * shell — on every screen, for every signed-in person, for the whole visit.
 * On a school of five thousand pupils that is the most expensive place in the
 * app to be careless. The design is that it costs nothing: every loader in it
 * passes the SAME `qk.*` cache key the home screen already passes, so whichever
 * of the two renders first pays for the read and the other one is served from
 * the shared store in `lib/queryCache.ts`.
 *
 * That claim is one careless edit from being false, and the failure is silent:
 * a new `useAsync` with no `cache:`, or a key with one argument in a different
 * order, still renders a perfectly correct bell — it just doubles the reads on
 * every sign-in, and nothing on the screen says so. The bill says so, a month
 * later.
 *
 * So this file holds the claim to the source:
 *
 *   1  every `useAsync` in the hook passes a cache key;
 *   2  every one of those keys is character-for-character a key the home
 *      screen already uses, so the two share a cache entry rather than each
 *      filling their own;
 *   3  the hook calls no database helper the home screen does not already
 *      call, and touches Firestore through no other door — no `getDocs`, no
 *      `onSnapshot`, no `collection(`;
 *   4  nothing in the bell's own components reads anything at all; and
 *   5  `AttentionWatch`, which owns the dot counts, is mounted exactly once.
 *
 * Point 5 is here because it was a bug before it was a rule: two mounted bells
 * both wrote the counts, and the first one to unmount cleared them while the
 * other stayed up and had no reason to write them again. See the note at the
 * top of `useAttention.ts`.
 *
 * Node strips the types itself, so there is nothing to build and no framework
 * to install — a check that needs a toolchain is a check that stops being run.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const ROOT = new URL('..', import.meta.url).pathname;
const HOOK = 'src/hooks/useAttention.ts';
const HOME = 'src/pages/home/PortalHome.tsx';
const BELL = ['src/components/layout/AttentionBell.tsx', 'src/components/layout/AttentionWatch.tsx'];

let failures = 0;
function check(label, passed, detail = '') {
  if (passed) {
    console.log(`  \x1b[32mok\x1b[0m    ${label}`);
  } else {
    failures += 1;
    console.log(`  \x1b[31mFAIL\x1b[0m  ${label}`);
    if (detail) console.log(`        ${detail}`);
  }
}

function parse(rel) {
  const text = readFileSync(join(ROOT, rel), 'utf8');
  return { text, src: ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX) };
}

/** Every identifier called anywhere under a node. */
function callsIn(node) {
  const names = new Set();
  const walk = (n) => {
    if (ts.isCallExpression(n)) {
      const callee = n.expression;
      if (ts.isIdentifier(callee)) names.add(callee.text);
      else if (ts.isPropertyAccessExpression(callee)) names.add(callee.name.text);
    }
    ts.forEachChild(n, walk);
  };
  walk(node);
  return names;
}

/**
 * The `cache:` expression of every `useAsync` call in a file, flattened to a
 * comparable string: whitespace collapsed and parentheses dropped, so that
 * `qk.todo(role ?? '', (term?.id ?? ''), …)` and the same call written without
 * the inner brackets count as the one key they are.
 */
function cacheKeys(src) {
  const found = [];
  const walk = (n) => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'useAsync') {
      const options = n.arguments[2];
      let expr = null;
      if (options && ts.isObjectLiteralExpression(options)) {
        for (const prop of options.properties) {
          if (ts.isPropertyAssignment(prop) && prop.name.getText() === 'cache') {
            expr = prop.initializer.getText().replace(/[()\s]+/g, '');
          }
        }
      }
      found.push({ expr, line: src.getLineAndCharacterOfPosition(n.getStart()).line + 1, node: n });
    }
    ts.forEachChild(n, walk);
  };
  walk(src);
  return found;
}

console.log('\nThe bell reads nothing the home screen has not already read\n');

/* ------------------------------------------------------- 1 and 2: the keys */

const hook = parse(HOOK);
const home = parse(HOME);

const hookLoads = cacheKeys(hook.src);
const homeKeys = new Set(cacheKeys(home.src).map((k) => k.expr).filter(Boolean));

check(
  'the hook still loads something',
  hookLoads.length > 0,
  'no useAsync found in useAttention.ts — has it been renamed?',
);

for (const load of hookLoads) {
  check(
    `useAsync at line ${load.line} passes a cache key`,
    Boolean(load.expr),
    'an uncached loader in the shell is a fresh read on every screen',
  );
  if (load.expr) {
    check(
      `that key is one the home screen already uses`,
      homeKeys.has(load.expr),
      `${load.expr}\n        not among: ${[...homeKeys].join('\n                   ')}`,
    );
  }
}

/* ------------------------------------------- 3: no door of its own to Firestore */

const DIRECT = ['getDocs', 'getDoc', 'onSnapshot', 'collection', 'query', 'getCountFromServer'];
const hookCalls = callsIn(hook.src);
const homeCalls = callsIn(home.src);

for (const name of DIRECT) {
  check(`the hook does not call ${name}() itself`, !hookCalls.has(name), 'reads belong in lib/db.ts, behind a cache key');
}

/* Which `lib/db` helpers the hook imports, and whether home imports them too. */
function dbImports(src) {
  const names = new Set();
  const walk = (n) => {
    if (ts.isImportDeclaration(n) && /lib\/db/.test(n.moduleSpecifier.getText())) {
      const bindings = n.importClause?.namedBindings;
      if (bindings && ts.isNamedImports(bindings)) for (const el of bindings.elements) names.add(el.name.text);
    }
    ts.forEachChild(n, walk);
  };
  walk(src);
  return names;
}

const hookDb = dbImports(hook.src);
const homeDb = dbImports(home.src);
/* Pure helpers: they do arithmetic on data already in hand and read nothing. */
const PURE = new Set(['termPosition', 'teacherClasses']);

for (const name of hookDb) {
  if (PURE.has(name)) continue;
  check(
    `${name}() is a read the home screen already makes`,
    homeDb.has(name),
    'a loader home does not call is a new read for every signed-in person',
  );
}

/* ------------------------------------------------ 4: the bell itself loads nothing */

for (const rel of BELL) {
  const { src } = parse(rel);
  const loads = cacheKeys(src);
  check(`${rel.split('/').pop()} issues no load of its own`, loads.length === 0, `${loads.length} useAsync calls found`);
  const calls = callsIn(src);
  for (const name of DIRECT) {
    check(`${rel.split('/').pop()} does not call ${name}()`, !calls.has(name));
  }
}

/* ----------------------------------------- 5: one owner for the dot counts */

function walkFiles(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walkFiles(full, out);
    else if (/\.tsx?$/.test(entry)) out.push(full);
  }
  return out;
}

const mounts = [];
for (const file of walkFiles(join(ROOT, 'src'))) {
  const text = readFileSync(file, 'utf8');
  /* The JSX element, not the import and not the definition. */
  const hits = text.match(/<AttentionWatch[\s/>]/g);
  if (hits) mounts.push(`${file.slice(ROOT.length)} ×${hits.length}`);
}

check(
  'AttentionWatch is mounted exactly once in the whole app',
  mounts.length === 1 && mounts[0].endsWith('×1'),
  mounts.length ? mounts.join(', ') : 'not mounted anywhere — the dots will never light',
);

/*
 * The school context must be OPTIONAL.
 *
 * The bell is drawn by the home panel, and the home panel is shared with the
 * platform owner's console — which has no `SchoolProvider` above it, because
 * the owner belongs to no school. `useSchool()` throws there, and because it
 * throws during render it took the owner's whole home screen down with it:
 * "This screen did not load". `useOptionalSchool()` returns null instead, and
 * every branch in the hook is already guarded by the person's role.
 */
check(
  'the hook asks for the school optionally',
  !hookCalls.has('useSchool') && hookCalls.has('useOptionalSchool'),
  'useSchool() throws outside a SchoolProvider and the owner console has none',
);

/* Also: the hook must stay pure. The effect belongs to the watcher. The test
   is on calls found in the syntax tree, not on the text — the note at the top
   of the hook explains the bug by name and must not trip its own guard. */
check(
  'the hook sets no pending count itself',
  !hookCalls.has('setPending'),
  'two mounted bells would fight over the counts — see the note in useAttention.ts',
);

console.log('');
if (failures) {
  console.log(`\x1b[31m${failures} failed.\x1b[0m The bell is costing reads it should not.\n`);
  process.exit(1);
}
console.log('\x1b[32mAll good.\x1b[0m The bell rides on the home screen’s cache.\n');
