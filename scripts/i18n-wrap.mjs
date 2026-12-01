#!/usr/bin/env node
/**
 * Put `t()` round the English a reader can see.
 *
 *   node scripts/i18n-wrap.mjs --dry  src/pages/teacher
 *   node scripts/i18n-wrap.mjs        src/pages/teacher src/pages/admin
 *   node scripts/i18n-wrap.mjs --keys src/pages/teacher   # just list the strings
 *
 * THIS IS A PARSER, NOT A SCANNER
 *
 * `i18n-scan.mjs` works on the text of a file with regular expressions, which
 * is fine for counting work that is left and completely unfit for rewriting:
 * it cannot tell a string in a comment from one on the screen, or an argument
 * to `cn()` from a label, without a growing pile of exceptions. This walks the
 * real TypeScript syntax tree instead, so it knows exactly what every string
 * is, and it only ever edits the two shapes it fully understands:
 *
 *   <p>Pupils on roll</p>        ->  <p>{t('Pupils on roll')}</p>
 *   <Field label="Full name">    ->  <Field label={t('Full name')}>
 *
 * WHAT IT REFUSES TO TOUCH, AND WHY
 *
 * A hook can only be called from a component, so a string is only wrapped
 * when the function enclosing it is one: named in UpperCamelCase, and not a
 * bare module-level constant. Anything outside a component — an options array
 * at the top of a file, a helper that formats a label, a class name — is left
 * alone and listed at the end as `skipped`, for a person to decide on. The
 * codemod never guesses in a place where guessing produces a crash at runtime
 * rather than an error at build time.
 *
 * It also leaves alone any string already inside a `t(...)` call, anything
 * with a `{...}` expression mixed into it (those need a named slot, which is
 * a judgement about word order, not a mechanical edit), and anything that
 * does not look like prose a human reads.
 *
 * WHAT IT ADDS
 *
 * `const t = useT();` at the top of every component it edited that did not
 * already have one, and the `useT` import if the file lacked it. Forgetting
 * this in a nested sub-component was the single most repeated mistake when
 * this was done by hand.
 */

import { readdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const DRY = argv.includes("--dry");
const KEYS_ONLY = argv.includes("--keys");
/*
 * `--labels` also wraps display props inside OBJECT LITERALS.
 *
 * The original tool handled the two shapes it fully understood — JSX text and
 * a JSX attribute — and deliberately left everything else. That was right,
 * and it left a whole class of English on screen that nothing could see:
 *
 *   const tabs = [{ id: 'roll', label: 'On the roll' }]   ->   label: t('On the roll')
 *
 * A tab strip, a filter row, a segmented control and a summary card are all
 * built this way, and the string is rendered far from where it is written, so
 * neither the scanner (it is not JSX text) nor `i18n-missing` (it is not a
 * literal at a `t()` call) reports it. It is class C in
 * `check:i18n-coverage`, and it is the reason a fully translated rail sat
 * above three English cards.
 *
 * The same component rule applies: the object has to be built inside a
 * component, or there is no `t` to call and no hook may be added. An options
 * array at the top of a file is still listed as skipped, for a person.
 */
const LABELS = argv.includes("--labels");
const targets = argv.filter((a) => !a.startsWith("--"));

if (targets.length === 0) {
  console.error("Give at least one file or directory under src/.");
  process.exit(1);
}

/** The attributes whose string value a reader reads or hears. */
const TEXT_ATTRS = new Set([
  "placeholder",
  "title",
  "subtitle",
  "aria-label",
  "alt",
  "label",
  "description",
  "heading",
  "hint",
  "empty",
  "emptyText",
  "note",
  "confirmLabel",
  "cancelLabel",
  "summary",
  "caption",
  "legend",
  "tooltip",
]);

const SKIP_DIRS = new Set(["node_modules", "dist", "__harness", ".git"]);

async function walk(dir, out = []) {
  let entries;
  try {
    entries = await readdir(join(root, dir), { withFileTypes: true });
  } catch {
    /* A file was given rather than a directory. */
    if (/\.tsx$/.test(dir)) out.push(dir);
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

/*
 * Prose, as opposed to an identifier, a path, a class list or a token.
 *
 * Deliberately the same rules as the scanner, so the two agree about what
 * the work is: a string the scanner counts is a string this wraps, and the
 * count going to zero means the same thing in both.
 */
function looksLikeProse(text) {
  const value = text.trim();
  if (value.length < 2) return false;
  if (!/[A-Za-z]/.test(value)) return false;
  if (/^[A-Z0-9_]+$/.test(value)) return false;
  if (/^[a-z]+([A-Z][a-z]*)+$/.test(value)) return false;
  if (/^[\w-]+\/[\w\-/.]*$/.test(value)) return false;
  if (/^https?:|^mailto:|^tel:/.test(value)) return false;
  if (/^[\w-]+\.(tsx?|png|svg|jpg|webp|json|css)$/.test(value)) return false;
  if (/^#[0-9a-f]{3,8}$/i.test(value)) return false;
  const words = value.split(/\s+/);
  if (words.length > 1 && words.every((w) => /^[a-z0-9:[\]/.%-]+$/.test(w)))
    return false;
  if (words.length === 1 && !/^[A-Za-z][A-Za-z'’.!?-]*$/.test(value))
    return false;
  return true;
}

/** A React component: UpperCamelCase, and holding JSX somewhere inside. */
function componentName(node) {
  if (ts.isFunctionDeclaration(node) && node.name) return node.name.text;
  if (ts.isFunctionExpression(node) && node.name) return node.name.text;
  if (
    (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) &&
    node.parent &&
    ts.isVariableDeclaration(node.parent) &&
    ts.isIdentifier(node.parent.name)
  ) {
    return node.parent.name.text;
  }
  return null;
}

function isComponentLike(node) {
  const name = componentName(node);
  return Boolean(name && /^[A-Z]/.test(name));
}

/** The function a node sits in, and whether it is a component we may add a hook to. */
function enclosingFunction(node) {
  let at = node.parent;
  while (at) {
    if (
      ts.isFunctionDeclaration(at) ||
      ts.isArrowFunction(at) ||
      ts.isFunctionExpression(at)
    )
      return at;
    at = at.parent;
  }
  return null;
}

/**
 * The component a node belongs to.
 *
 * Walks out through any plain callbacks on the way — a string inside
 * `rows.map(r => <td>Total</td>)` belongs to the component the `map` is
 * written in, and that is where the hook goes.
 */
function owningComponent(node) {
  let fn = enclosingFunction(node);
  while (fn) {
    if (isComponentLike(fn)) return fn;
    fn = enclosingFunction(fn);
  }
  return null;
}

/** Already going through `t(...)`, so leave it entirely alone. */
function insideT(node) {
  let at = node.parent;
  while (at) {
    if (
      ts.isCallExpression(at) &&
      ts.isIdentifier(at.expression) &&
      at.expression.text === "t"
    )
      return true;
    at = at.parent;
  }
  return false;
}

/** The body of a component already calls `useT`. */
function hasUseT(fn) {
  let found = false;
  const visit = (node) => {
    if (found) return;
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "useT"
    ) {
      found = true;
      return;
    }
    /* Do not look inside nested components: their hook is their own. */
    if (
      node !== fn &&
      (ts.isFunctionDeclaration(node) ||
        ts.isArrowFunction(node) ||
        ts.isFunctionExpression(node))
    ) {
      if (isComponentLike(node)) return;
    }
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(fn, visit);
  return found;
}

/**
 * A single-quoted TS string literal for `text`.
 *
 * The line breaks matter. `literal.text` hands back the *cooked* value, so a
 * source string written as `'One line.\n\nAnother.'` arrives here carrying
 * two real newline characters — and a real newline inside '…' is a parse
 * error, not a long string. Putting the escapes back is what makes a
 * multi-line placeholder survive the round trip.
 */
function quote(text) {
  return `'${text
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t")}'`;
}

async function processFile(file) {
  const source = await readFile(join(root, file), "utf8");
  const sf = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );

  /** {start, end, replacement} — applied back to front so offsets stay valid. */
  const edits = [];
  const keys = new Set();
  const skipped = [];
  const needHook = new Set();

  const visit = (node) => {
    /* ------------------------------------------------- text between tags */
    if (ts.isJsxText(node)) {
      const raw = node.getFullText();
      const text = raw.replace(/\s+/g, " ").trim();
      if (looksLikeProse(text) && !insideT(node)) {
        const comp = owningComponent(node);
        if (!comp) {
          skipped.push({ text, why: "not inside a component" });
        } else {
          /*
           * Keep the surrounding whitespace exactly as it was: it carries the
           * indentation of the line, and JSX turns a leading newline into
           * nothing but a space between two inline elements into a real
           * space. Replacing only the trimmed middle leaves both intact.
           */
          const lead = raw.length - raw.trimStart().length;
          const trail = raw.length - raw.trimEnd().length;
          edits.push({
            start: node.getFullStart() + lead,
            end: node.getFullStart() + raw.length - trail,
            replacement: `{t(${quote(text)})}`,
          });
          keys.add(text);
          needHook.add(comp);
        }
      }
    }

    /* ------------------------------- display props in an object literal */
    if (
      LABELS &&
      ts.isPropertyAssignment(node) &&
      ts.isIdentifier(node.name) &&
      TEXT_ATTRS.has(node.name.text)
    ) {
      const v = node.initializer;
      if (
        (ts.isStringLiteral(v) || ts.isNoSubstitutionTemplateLiteral(v)) &&
        looksLikeProse(v.text) &&
        !insideT(v)
      ) {
        const comp = owningComponent(v);
        if (!comp) {
          skipped.push({ text: v.text, why: "object outside a component" });
        } else {
          edits.push({
            start: v.getStart(),
            end: v.getEnd(),
            replacement: `t(${quote(v.text)})`,
          });
          keys.add(v.text);
          needHook.add(comp);
        }
      }
    }

    /* ------------------------------------------------------- attributes */
    if (ts.isJsxAttribute(node) && node.initializer) {
      const name = node.name.getText();
      if (TEXT_ATTRS.has(name)) {
        let literal = null;
        if (ts.isStringLiteral(node.initializer)) literal = node.initializer;
        else if (
          ts.isJsxExpression(node.initializer) &&
          node.initializer.expression &&
          ts.isStringLiteral(node.initializer.expression)
        ) {
          literal = node.initializer.expression;
        }
        if (literal && looksLikeProse(literal.text) && !insideT(literal)) {
          const comp = owningComponent(node);
          if (!comp) {
            skipped.push({
              text: literal.text,
              why: `${name}= outside a component`,
            });
          } else {
            edits.push({
              start: node.initializer.getStart(sf),
              end: node.initializer.getEnd(),
              replacement: `{t(${quote(literal.text)})}`,
            });
            keys.add(literal.text);
            needHook.add(comp);
          }
        }
      }
    }

    /* ----------------------------------------------------------- toasts */
    /*
     * `toast.success('Saved', 'Everybody sees it from their next page.')`
     *
     * Neither of the other two tools can see these: the scanner only reads
     * JSX, and so did this until now. They are some of the most-read strings
     * in the app — every save, every failure — and they were the whole of
     * the French that was still missing once the screens themselves were
     * done. Only direct string arguments are touched; anything built from a
     * variable or an error message is left alone.
     */
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === "toast" &&
      ["success", "error", "warning", "info"].includes(
        node.expression.name.text,
      )
    ) {
      for (const arg of node.arguments) {
        if (!ts.isStringLiteral(arg)) continue;
        if (!looksLikeProse(arg.text)) continue;
        const comp = owningComponent(arg);
        if (!comp) {
          skipped.push({ text: arg.text, why: "toast outside a component" });
          continue;
        }
        edits.push({
          start: arg.getStart(sf),
          end: arg.getEnd(),
          replacement: `t(${quote(arg.text)})`,
        });
        keys.add(arg.text);
        needHook.add(comp);
      }
    }

    ts.forEachChild(node, visit);
  };

  ts.forEachChild(sf, visit);

  if (edits.length === 0) return { file, edits: 0, keys, skipped };

  /* ------------------------------------- the hook, in each component edited */
  for (const comp of needHook) {
    if (hasUseT(comp)) continue;
    const body = comp.body;
    if (!body || !ts.isBlock(body)) {
      /*
       * A concise arrow — `const Row = () => <td>Total</td>`. There is no
       * block to put a statement in, and rewriting it into one is a bigger
       * change than this should make unasked.
       */
      skipped.push({
        text: componentName(comp) ?? "(anonymous)",
        why: "concise arrow body — add useT() by hand",
      });
      continue;
    }
    const open = body.getStart(sf) + 1;
    edits.push({
      start: open,
      end: open,
      replacement: `\n  const t = useT();`,
    });
  }

  /* ------------------------------------------------------------ the import */
  let out = source;
  const sorted = edits.sort((a, b) => b.start - a.start || b.end - a.end);
  for (const edit of sorted) {
    out = out.slice(0, edit.start) + edit.replacement + out.slice(edit.end);
  }

  if (!/from '@\/lib\/i18n'/.test(out)) {
    const firstImport = out.indexOf("\nimport ");
    const at = firstImport === -1 ? 0 : firstImport + 1;
    out =
      out.slice(0, at) + `import { useT } from '@/lib/i18n';\n` + out.slice(at);
  } else if (!/\buseT\b[^\n]*from '@\/lib\/i18n'/.test(out)) {
    /* The module is imported, but not the hook: widen the existing clause. */
    out = out.replace(/import \{([^}]*)\} from '@\/lib\/i18n';/, (m, inner) =>
      /\buseT\b/.test(inner)
        ? m
        : `import {${inner.trimEnd()}, useT } from '@/lib/i18n';`,
    );
  }

  if (!DRY && !KEYS_ONLY) await writeFile(join(root, file), out, "utf8");
  return { file, edits: edits.length, keys, skipped };
}

/* ------------------------------------------------------------------ run */

const files = (await Promise.all(targets.map((t) => walk(t)))).flat();
const allKeys = new Set();
const allSkipped = [];
let touched = 0;
let total = 0;

for (const file of files.sort()) {
  const result = await processFile(file);
  for (const k of result.keys) allKeys.add(k);
  for (const s of result.skipped)
    allSkipped.push({ ...s, file: relative(".", file) });
  if (result.edits > 0) {
    touched += 1;
    total += result.edits;
    if (!KEYS_ONLY)
      console.log(
        `${String(result.edits).padStart(4)}  ${relative(".", file)}`,
      );
  }
}

if (KEYS_ONLY) {
  for (const key of [...allKeys].sort()) console.log(key);
  process.exit(0);
}

console.log(
  `\n${total} edits in ${touched} files · ${allKeys.size} distinct strings${DRY ? " (dry run)" : ""}`,
);

if (allSkipped.length) {
  console.log(`\n${allSkipped.length} left for a person:`);
  const seen = new Set();
  for (const s of allSkipped) {
    const line = `  ${s.file}: ${s.why} — ${s.text.slice(0, 60)}`;
    if (seen.has(line)) continue;
    seen.add(line);
    console.log(line);
  }
}
