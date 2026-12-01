#!/usr/bin/env npx tsx
/**
 * Every way a string can come out in English, in one report.
 *
 *   npm run check:i18n-coverage              # counts, by class and area
 *   npm run check:i18n-coverage -- --list    # every offending string
 *   npm run check:i18n-coverage -- --list B  # one class only
 *
 * WHY THIS EXISTS WHEN THERE ARE ALREADY TWO I18N SCRIPTS
 *
 * `i18n-scan` finds English that never reaches `t()`. `i18n-missing` finds
 * keys that reach `t()` and have no French. Between them they miss the two
 * failure modes that actually produced a half-French portal, because both
 * assume the key is a literal written at the `t()` call site:
 *
 *   A  literal key, no French          `t('Save')`, dictionary has no "Save"
 *      — caught by i18n-missing.
 *
 *   B  CATALOGUE STRING, NO FRENCH     `tiles.ts` holds `label: 'Broadsheet'`
 *      and `NavRail` renders `t(action.label)`. The plumbing is right and the
 *      screen is still English, because nothing ever wrote a "Broadsheet"
 *      entry — and no tool could tell you, because the literal never appears
 *      next to a `t(`. This is what made the rail half-translated: the labels
 *      that happened to also be typed somewhere as `t('Notices')` got French,
 *      and their neighbours did not.
 *
 *   C  RAW LABEL IN A DATA OBJECT      `PortalHome` builds
 *      `{ label: 'On the roll', caption: '...' }` and `HomeSlides` renders
 *      `{item.label}`. No `t()` at either end. The codemod will not touch it
 *      (it is not JSX text and not a known attribute) and `i18n-missing`
 *      cannot see it. This is what left the three cards on the home screen in
 *      English under a French rail.
 *
 *   D  unwrapped JSX                   — counted by `i18n-wrap --dry`.
 *
 * B and C are the expensive ones precisely because they are invisible: the
 * code looks correct, the feature works, and the only symptom is a word in
 * the wrong language on somebody else's screen.
 *
 * WHAT IS DELIBERATELY NOT REPORTED
 *
 * `src/lib/curricula/` — the class ladders and subject lists. Those are
 * written into Firestore by `seedSchool`, so after setup they are the
 * school's own records, not the app's wording. Translating them at display
 * would make the screen disagree with the stored value, and a head teacher
 * would see "Mathématiques" on the dashboard and "Mathematics" on the report
 * card. The rule for this whole app is that its own wording changes language
 * and the school's data never does; curricula are data the moment they are
 * seeded. See `EXCLUDED` below.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';

const ROOT = new URL('..', import.meta.url).pathname;
const argv = process.argv.slice(2);
const LIST = argv.includes('--list');
const ONLY = argv.find((a) => /^[A-C]$/.test(a));

const DICTS = ['src/lib/i18n/dictionaries/fr-portal.ts', 'src/lib/i18n/dictionaries/fr.ts'];

/** Seeded into Firestore, therefore the school's data and never translated. */
const EXCLUDED = [/^src\/lib\/curricula\//, /^src\/lib\/i18n\//, /^src\/lib\/demo\//];

/**
 * Words that are the same in every language, and so are never "missing".
 *
 * Two kinds, and both are deliberate rather than laziness:
 *
 *   • PROPER NOUNS — the product, the company, a third-party service. A
 *     French school still taps WhatsApp and still visits getschool.app.
 *   • SPECIMEN RECORDS — the names, addresses and qualifications on the
 *     mock-up ID card, the sample staff file and the demo dashboard. They
 *     stand in for something a school will type, and the rule for this whole
 *     app is that the app's own wording changes language and a school's data
 *     never does. Translating "Mr. Chukwuma Eze" would be translating data.
 *     (The codemod wrapped these in `t()` on its way past, which is harmless
 *     — an entry that does not exist falls back to the English — but they
 *     should not be counted as work outstanding.)
 *
 * Anything added here should be one of those two things. If it is ordinary
 * wording that simply has not been translated yet, it belongs in the
 * dictionary, not in this list.
 */
const UNTRANSLATABLE = new Set([
  'GetSchool', 'GetSchool Technology Ltd.', 'GetSchool Technology Ltd. · RC 9844441',
  'getschool.app', 'WhatsApp', 'Facebook', 'POS',
  'Claude Haiku 4.5', 'Claude Opus 4.1', 'Claude Sonnet 4.5', 'Claude Sonnet 4.6',
  /* specimen records */
  'Collins C. Nwobodo', 'Mr. Chukwuma Eze', 'Chukwuemeka', 'Eze', 'Ifunanya',
  'Chinelo Okafor', 'Brighter Schools International',
  '27 Adeniyi Jones Avenue, Ikeja', 'Civil Engineer',
  'B.Ed Mathematics', 'B.Ed Mathematics, M.Sc Mathematics',
  'Mathematics', 'Igbo Language',
  'Crestfort', 'Crestfort International School', 'Crestfort International Schools',
  'Ifunanya College', 'Ifunanya Memorial College', 'Mrs Adebayo',
  '14 Adeniyi Jones Avenue, Ikeja, Lagos', 'Ikeja', 'Knowledge and Character',
  /*
   * Already French. These are the specimen values in the French-edition
   * fields of the blog editor — the placeholder a person sees when writing
   * the French version of an article. They are written in French in the
   * source because that is what they are specimens OF, so a dictionary entry
   * would be translating French into French.
   */
  'Titre', 'L\u2019article', 'La ligne sous le titre',
  /* Not prose: a Tailwind class list caught by a `text:` prop, and a
     specimen e-mail address. */
  'text-gold-600 dark:text-gold-300', 'you@school.ng',
  'Commencez par un paragraphe.\n\n## Un titre\n\n- un point\n- un autre point',
  'Pourquoi les cartes \u00e0 gratter sont la mauvaise fa\u00e7on de vendre un r\u00e9sultat',
  'Chaque naira d\u00e9pens\u00e9 par un parent pour une carte \u00e0 gratter est un naira que l\u2019\u00e9cole ne voit jamais.',
]);

/** Props whose string value a reader reads. */
const DISPLAY = new Set([
  'label', 'description', 'title', 'caption', 'hint', 'blurb', 'summary',
  'heading', 'subtitle', 'placeholder', 'note', 'group', 'cta', 'body', 'text',
]);

function walkDir(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      walkDir(path, out);
    } else if (/\.tsx?$/.test(entry.name)) {
      out.push(path);
    }
  }
  return out;
}

function parse(file: string): ts.SourceFile {
  return ts.createSourceFile(file, readFileSync(join(ROOT, file), 'utf8'), ts.ScriptTarget.Latest, true);
}

/* ------------------------------------------------------- the dictionary */

const KEYS = new Set<string>();
for (const file of DICTS) {
  const walk = (node: ts.Node): void => {
    if (ts.isObjectLiteralExpression(node)) {
      for (const prop of node.properties) {
        if (!ts.isPropertyAssignment(prop)) continue;
        const name = prop.name;
        if (ts.isStringLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name)) KEYS.add(name.text);
        else if (ts.isIdentifier(name)) KEYS.add(name.text);
      }
    }
    ts.forEachChild(node, walk);
  };
  walk(parse(file));
}

/** Does this function render anything? The honest test for "is a component". */
function holdsJsx(fn: ts.Node): boolean {
  let found = false;
  const visit = (node: ts.Node): void => {
    if (found) return;
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) {
      found = true;
      return;
    }
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(fn, visit);
  return found;
}

/** Prose a reader would notice, as opposed to an id, a class name or a path. */
const isProse = (s: string): boolean =>
  !UNTRANSLATABLE.has(s.trim()) &&
  s.trim().length > 1 &&
  /[A-Za-z]{2}/.test(s) &&
  !/^[a-z0-9_-]+$/.test(s) &&
  !/^[#./]/.test(s) &&
  !/^https?:/.test(s) &&
  !/^[A-Z0-9_]+$/.test(s) &&
  /*
   * `<` and `>` only — NOT `{` and `}`, which this rejected until it was
   * caught missing real work.
   *
   * A brace in a key is not markup, it is a SLOT: `'{n} things need you'` is
   * exactly how this app interpolates (see `translate.ts`), and interpolated
   * sentences are the ones most worth checking because they are the hardest
   * to translate well. Skipping them meant the report could read zero while
   * every counted sentence on a screen came out in English.
   */
  !/[<>]/.test(s);

type Finding = { file: string; text: string };
const A: Finding[] = [];
const B: Finding[] = [];
const C: Finding[] = [];

const files = walkDir('src');

for (const file of files) {
  if (EXCLUDED.some((re) => re.test(file))) continue;
  const src = parse(file);
  const isLib = file.startsWith('src/lib/') || file.startsWith('src/types');

  /** Is this node already inside a t(...) call? */
  const insideT = (node: ts.Node): boolean => {
    for (let p: ts.Node | undefined = node.parent; p; p = p.parent) {
      if (ts.isCallExpression(p)) {
        const fn = p.expression;
        const name = ts.isIdentifier(fn) ? fn.text : ts.isPropertyAccessExpression(fn) ? fn.name.text : '';
        if (name === 't' || name === 'useT') return true;
      }
    }
    return false;
  };

  const walk = (node: ts.Node): void => {
    /* A — literal key handed to t() with no French. */
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 't') {
      const arg = node.arguments[0];
      if (arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))) {
        if (isProse(arg.text) && !KEYS.has(arg.text)) A.push({ file, text: arg.text });
      }
    }

    /*
     * B2 — a LOOKUP TABLE of labels: `STATUS_LABEL`, `CHANNEL_LABEL`,
     * `ROLE_LABEL` and their like. `Record<Key, string>` whose values are
     * displayed, usually as `{STATUS_LABEL[x]}` with no `t()` anywhere near
     * it. Detected by shape — an exported const whose name ends in `_LABEL`
     * or `_NAME` — because that is the convention this codebase uses and a
     * value-only heuristic would sweep in every enum in the app.
     */
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      /_(LABEL|NAME|LABELS)$/.test(node.name.text) &&
      node.initializer
    ) {
      const init = ts.isAsExpression(node.initializer) ? node.initializer.expression : node.initializer;
      if (ts.isObjectLiteralExpression(init)) {
        for (const prop of init.properties) {
          if (!ts.isPropertyAssignment(prop)) continue;
          const v = prop.initializer;
          if ((ts.isStringLiteral(v) || ts.isNoSubstitutionTemplateLiteral(v)) && isProse(v.text) && !KEYS.has(v.text)) {
            B.push({ file, text: v.text });
          }
        }
      }
    }

    /* B and C — a display prop assigned a bare string literal. */
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && DISPLAY.has(node.name.text)) {
      const value = node.initializer;
      if ((ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) && isProse(value.text) && !insideT(value)) {
        /*
         * WHICH CLASS IT IS DEPENDS ON WHERE IT IS WRITTEN.
         *
         * In `lib/`, and in any table declared at MODULE level, the string is
         * data: it is painted by somebody else — `t(action.label)` in the
         * rail, `t(tab.label)` in `Tabs`, `t(option.label)` in
         * `SegmentedControl` — so the plumbing is already right and the only
         * question is whether the dictionary has an entry. That is class B.
         *
         * Inside a component the string is being built where a `t` is in
         * scope and nothing is translating it, so it is a wrapping defect
         * however complete the dictionary is. That is class C, and the
         * `--labels` pass of `i18n-wrap` is what fixes it.
         *
         * Getting this the wrong way round is what made the first version of
         * this report unhelpful: it kept listing tab labels as unfixed after
         * they had been fixed centrally, because it was looking at where they
         * were declared rather than at what paints them.
         */
        /*
         * "Inside a component", not "inside a function".
         *
         * The test used to be the latter and it was wrong in a way that made
         * the report lie: `tipsFor()` in PortalHome is a plain module-level
         * helper, so its labels were called a wrapping defect when no `t`
         * could possibly exist there — they are painted, and translated, by
         * `TipCard`. A component is UpperCamelCase by convention here, which
         * is the same rule `i18n-wrap` uses to decide where it may add a
         * hook; the two agree on purpose.
         */
        const inComponent = (() => {
          for (let p: ts.Node | undefined = value.parent; p; p = p.parent) {
            let name: string | undefined;
            if (ts.isFunctionDeclaration(p) && p.name) name = p.name.text;
            else if ((ts.isArrowFunction(p) || ts.isFunctionExpression(p)) && p.parent && ts.isVariableDeclaration(p.parent) && ts.isIdentifier(p.parent.name)) {
              name = p.parent.name.text;
            } else if (ts.isFunctionExpression(p) && p.name) name = p.name.text;
            /*
             * UpperCamelCase AND holding JSX. The name alone is not enough:
             * `const BLANK = (): Notice => ({ … })` in OwnerNotices is a
             * factory for a blank record, not a component, and its `cta`
             * default is a value that gets SAVED on the notice — data the
             * owner then edits, not wording the app chooses. Counting it as
             * a wrapping defect sent the report chasing something that must
             * not be translated. A component renders JSX; that is the test.
             */
            if (name && /^[A-Z]/.test(name) && holdsJsx(p)) return true;
          }
          return false;
        })();

        if (isLib || !inComponent) {
          if (!KEYS.has(value.text)) B.push({ file, text: value.text });
        } else {
          C.push({ file, text: value.text });
        }
      }
    }
    ts.forEachChild(node, walk);
  };
  walk(src);
}

/* ------------------------------------------------------------- report */

const byArea = (rows: Finding[]) => {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const area = r.file.split('/').slice(0, 3).join('/');
    counts.set(area, (counts.get(area) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]);
};

const CLASSES: [string, string, Finding[]][] = [
  ['A', 'literal t() key with no French', A],
  ['B', 'catalogue string with no French (rendered via t(value))', B],
  ['C', 'raw label in a data object (never reaches t() at all)', C],
];

let total = 0;
for (const [id, title, rows] of CLASSES) {
  if (ONLY && ONLY !== id) continue;
  const distinct = new Set(rows.map((r) => r.text));
  total += rows.length;
  console.log(`\n  ${id}  ${title}`);
  console.log(`      ${rows.length} occurrences · ${distinct.size} distinct`);
  for (const [area, n] of byArea(rows)) console.log(`      ${String(n).padStart(4)}  ${area}`);
  if (LIST) {
    for (const text of [...distinct].sort()) console.log(`         · ${text}`);
  }
}

console.log(`\n  French dictionary: ${KEYS.size} keys`);
console.log(`  ${total === 0 ? 'Nothing left in classes A-C.' : `${total} strings would come out in English.`}\n`);
process.exit(total === 0 ? 0 : 1);
