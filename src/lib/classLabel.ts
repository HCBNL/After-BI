/**
 * What to call a class on screen.
 *
 * THE PROBLEM THIS SOLVES
 *
 * A Nigerian private school very often does not say "Grade 5". It says
 * Diamond, or Ruby, or Set B, or Cambridge. That is the word painted on the
 * classroom door, the word used at assembly and the word a parent says on the
 * phone. Until now the product insisted on the canonical level everywhere,
 * which meant the office spent all day translating between the app and the
 * building.
 *
 * THE RULE
 *
 * The canonical level never moves. `level` is a key, not a label: a teacher's
 * allocation is stored as level strings, a scheme of work is keyed by one,
 * promotion walks `levelOrder`, and the grading scale is picked from
 * `section`. A school typing "Diamond" over "Grade 5" would silently break
 * every one of those. So the alias sits BESIDE the level and is used only for
 * display, and it is never written into a stored record.
 *
 * THREE FUNCTIONS, THREE SITUATIONS
 *
 *   classLabel      the everyday one. Lists, pickers, headings, toasts.
 *                   "Diamond" when the school has set one, "Grade 5" when not.
 *
 *   classFullLabel  where identity has to be unambiguous and permanent: a
 *                   report card, a transcript, a PDF that leaves the building
 *                   and is read by somebody who has never heard of Diamond.
 *                   "Diamond (Grade 5)".
 *
 *   classLabelFor   for the screens that only have the denormalised string.
 *                   `student.className` and `result.className` hold the
 *                   canonical level, deliberately, so this looks the class up
 *                   and falls back to the string it was given. A pupil whose
 *                   class has since been retired still gets a sensible label
 *                   rather than a blank.
 *
 * Kept free of every import so it can be exercised on its own by
 * `npm run check:classes`.
 */

interface Labelled {
  level?: string;
  name?: string;
  alias?: string;
}

/** An alias only counts when it is a real word, not a stray space. */
function aliasOf(cls: Labelled | null | undefined): string {
  const alias = cls?.alias?.trim();
  return alias && alias !== canonicalOf(cls) ? alias : '';
}

function canonicalOf(cls: Labelled | null | undefined): string {
  return (cls?.name || cls?.level || '').trim();
}

/**
 * The everyday label. What this school calls the class.
 *
 * Falls back to the canonical level, so a class with no alias reads exactly as
 * it always has and no screen has to ask whether one is set.
 */
export function classLabel(cls: Labelled | null | undefined): string {
  return aliasOf(cls) || canonicalOf(cls);
}

/**
 * The label with the canonical level in brackets, when the two differ.
 *
 * For anything that leaves the building. A report card that says only
 * "Diamond" is a report card a secondary school admissions officer cannot
 * read, and a transcript is precisely the document that has to survive the
 * school changing its mind about nicknames.
 */
export function classFullLabel(cls: Labelled | null | undefined): string {
  const alias = aliasOf(cls);
  const canonical = canonicalOf(cls);
  if (!alias) return canonical;
  if (!canonical) return alias;
  return `${alias} (${canonical})`;
}

/**
 * The label for a stored class name, given the classes currently on the roll.
 *
 * `student.className` and `result.className` are frozen copies of the
 * canonical level, and that is on purpose: a school that renames Grade 5 next
 * term must not thereby rewrite last term's report cards. So the alias is
 * applied at the moment of display, by looking the class up.
 *
 * Matching is on the canonical level, case-insensitively, because that is the
 * only field guaranteed to be the same in both places.
 */
export function classLabelFor(
  className: string | undefined,
  classes: Labelled[] | undefined,
  options: { full?: boolean } = {},
): string {
  const wanted = (className ?? '').trim();
  if (!wanted) return '';

  const found = (classes ?? []).find(
    (cls) => canonicalOf(cls).toLowerCase() === wanted.toLowerCase(),
  );
  if (!found) return wanted;

  return options.full ? classFullLabel(found) : classLabel(found);
}

/**
 * Is this alias usable, and if not, why not?
 *
 * Returns an empty string when it is fine, and a sentence a head teacher can
 * act on when it is not. The rules are few on purpose: this is a nickname, and
 * the only genuinely dangerous ones are the ones that could be mistaken for a
 * DIFFERENT year group.
 */
export function aliasProblem(
  alias: string,
  cls: Labelled,
  others: Labelled[],
): string {
  const value = alias.trim();
  if (!value) return '';

  if (value.length > 24) return 'Keep it to 24 characters or fewer.';

  const clash = others.find(
    (other) =>
      canonicalOf(other) !== canonicalOf(cls) &&
      (canonicalOf(other).toLowerCase() === value.toLowerCase() ||
        aliasOf(other).toLowerCase() === value.toLowerCase()),
  );
  if (clash) {
    return `${canonicalOf(clash)} is already called that. Two classes with the same name is how a register ends up in the wrong room.`;
  }

  return '';
}
