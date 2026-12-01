/**
 * The little bit of markdown a lesson note actually uses.
 *
 * A markdown library would be a few hundred kilobytes shipped to every teacher
 * in order to render eight headings, two lists and one table. This parses
 * exactly what `api/lesson-note.ts` instructs the model to produce and nothing
 * else — and because the parser and the prompt were written together, there is
 * no long tail of syntax to support.
 *
 * Anything unrecognised falls through as a paragraph. That matters more than
 * completeness: a teacher who types freely into the editor must never watch
 * their own words disappear because they were not valid markdown.
 *
 * Kept free of every import so it can be run on its own — `npm run check:note`
 * exercises it against a realistic note, and the table parsing in particular is
 * the sort of thing that breaks quietly and is only noticed on a printed page.
 */

export type NoteBlock =
  /**
   * `level` is 2 for a section of the note and 3 for a sub-heading inside one.
   *
   * It exists because Lesson Content is now written as two to four sub-sections
   * — "Meaning of Energy", "Forms of Energy" — and rendering those at the same
   * weight as EVALUATION is what made a note look like a wall of shouting
   * headings with no shape to it. One is a section of the document; the other
   * is a paragraph's title inside a section, and the eye needs to be told
   * which.
   *
   * Levels 1 and 4 are folded into 2 and 3, because the distinction the page
   * can actually draw is section against sub-section, and a teacher who typed
   * four hashes meant "smaller", not "level four".
   */
  | { kind: 'heading'; level: 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] };

function splitRow(line: string): string[] {
  return line
    .replace(/^\s*\|/, '')
    .replace(/\|\s*$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

export function parseNote(markdown: string): NoteBlock[] {
  // A note saved by an older build may have no plan at all. An empty document
  // is a document with no blocks, not a crash inside a PDF build.
  const lines = (markdown ?? '').replace(/\r\n/g, '\n').split('\n');
  const blocks: NoteBlock[] = [];

  let paragraph: string[] = [];

  const flush = () => {
    if (paragraph.length) {
      blocks.push({ kind: 'paragraph', text: paragraph.join(' ').trim() });
      paragraph = [];
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();

    if (!trimmed) {
      flush();
      continue;
    }

    // ## Heading — one to four hashes, in case a teacher varies it.
    const heading = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      flush();
      blocks.push({
        kind: 'heading',
        level: heading[1].length >= 3 ? 3 : 2,
        text: heading[2].replace(/\*\*/g, '').replace(/:\s*$/, '').trim(),
      });
      continue;
    }

    /*
     * A LINE THAT IS NOTHING BUT BOLD TEXT IS A SUB-HEADING.
     *
     * Models emit `**Forms of Energy**` on its own line about as often as they
     * emit `### Forms of Energy`, and no amount of instruction gets that to
     * zero. Rendered as a paragraph it is a bold sentence floating with no
     * space above it, which is exactly the "broken lines" a teacher sees and
     * blames on the app.
     *
     * The guard is that it must be the WHOLE line and must not end in a full
     * stop or a question mark: `**Note:** bring a leaf` is a sentence with an
     * emphasised opening and stays a paragraph, and so does a bolded sentence.
     */
    const loneBold = trimmed.match(/^\*\*([^*]{2,80})\*\*:?$/);
    if (loneBold && !/[.?!]$/.test(loneBold[1].trim())) {
      flush();
      blocks.push({ kind: 'heading', level: 3, text: loneBold[1].replace(/:\s*$/, '').trim() });
      continue;
    }

    // A table is a header row, a divider of dashes, then rows. Checking the
    // divider is what stops a stray sentence containing a pipe from swallowing
    // the rest of the note.
    if (trimmed.startsWith('|') && /^\|[\s:|-]+\|$/.test(lines[i + 1]?.trim() ?? '')) {
      flush();
      const head = splitRow(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(splitRow(lines[i].trim()));
        i += 1;
      }
      i -= 1;
      blocks.push({ kind: 'table', head, rows });
      continue;
    }

    const bullet = trimmed.match(/^[-*•]\s+(.*)$/);
    const numbered = trimmed.match(/^\d+[.)]\s+(.*)$/);
    if (bullet || numbered) {
      flush();
      const ordered = Boolean(numbered);
      const items: string[] = [(bullet ?? numbered)![1].trim()];

      while (i + 1 < lines.length) {
        const next = lines[i + 1].trim();
        const nextItem = ordered ? next.match(/^\d+[.)]\s+(.*)$/) : next.match(/^[-*•]\s+(.*)$/);
        if (!nextItem) break;
        items.push(nextItem[1].trim());
        i += 1;
      }

      blocks.push({ kind: 'list', ordered, items });
      continue;
    }

    paragraph.push(trimmed);
  }

  flush();
  return blocks;
}

/**
 * One section of a note, lifted out with its markdown intact.
 *
 * Runs on the raw text rather than on parsed blocks because the caller wants
 * something it can put straight back into an editor, and re-serialising blocks
 * would quietly re-write the teacher's own formatting on the way through.
 *
 * The section ends at the next heading of the SAME level or higher, so a
 * `### Forms of Energy` inside Lesson Content does not terminate it.
 */
export function sectionOf(markdown: string, name: RegExp): string {
  const lines = (markdown ?? '').replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let depth = 0;

  for (const line of lines) {
    const heading = line.trim().match(/^(#{1,4})\s+(.*)$/);

    if (depth) {
      // A heading at the same level or shallower closes the section.
      if (heading && heading[1].length <= depth) break;
      out.push(line);
      continue;
    }

    if (heading && name.test(heading[2].replace(/\*\*/g, '').replace(/:\s*$/, '').trim())) {
      depth = heading[1].length;
      out.push(line);
    }
  }

  return out.join('\n').trim();
}

/**
 * The objectives out of a class note, as a lesson plan.
 *
 * THIS IS WHY THE PLAN COSTS NOTHING TO PRODUCE.
 *
 * The office wants two documents and checks that they agree, and the check
 * that matters is that the plan's objectives are the note's objectives. Asking
 * the model for the plan separately spends a second credit to produce a list
 * that then has to be reconciled with the one already at the top of the note,
 * and every small disagreement between them lands on a head teacher's desk.
 *
 * So the plan is not generated beside the note. It is lifted out of it, which
 * makes the two identical by construction. The teacher can still edit the plan
 * afterwards, and a note that arrived by paste or photograph, with no
 * `## Objectives` section of its own, falls back to asking the model.
 */
export function objectivesOf(markdown: string): string {
  /*
   * THE HEADING MATCH USED TO BE EXACT, AND THAT IS WHY THE PLAN TAB WAS EMPTY.
   *
   * It accepted three spellings and nothing else: "Objectives", "Behavioural
   * objectives", "Lesson objectives". Every other heading a real note actually
   * carries missed — "Learning Objectives", "Instructional Objectives" and
   * "Performance Objectives" are the standard terms on a Nigerian lesson plan,
   * and the American "Behavioral" has no `u`. A numbered heading, "2.
   * Objectives", missed as well.
   *
   * When it missed, nothing failed loudly. The note saved, the objectives sat
   * in it in plain sight, and the plan tab said "No objectives yet" — which
   * reads as the app having lost them.
   *
   * Any heading CONTAINING the word now matches. A false positive costs a
   * teacher one edit; a false negative costs them the feature and their trust
   * in it.
   */
  const byHeading = sectionOf(markdown, /objectives?\b/i);
  if (byHeading) return byHeading;

  /*
   * A note with no heading at all still usually has the objectives, because
   * every lesson note in the country opens the list the same way: "At the end
   * of the lesson, pupils should be able to:". Take that line and the list
   * under it.
   *
   * This is the case for a note that arrived by paste or photograph, where the
   * structure is whatever the teacher's own template had.
   */
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((line) =>
    /(should|will)\s+be\s+able\s+to\s*:?\s*$/i.test(line.trim()),
  );
  if (start === -1) return '';

  const out = [lines[start].trim()];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    // A heading ends the list; so does a second blank line after it started.
    if (/^#{1,4}\s/.test(line.trim())) break;
    if (!line.trim() && out.length > 1) {
      // Allow one blank line between the lead-in and the list itself.
      if (out.length > 2) break;
      continue;
    }
    // Only numbered or bulleted items belong to it.
    if (line.trim() && !/^\s*(\d+[.)]|[-*•])\s+/.test(line)) {
      if (out.length > 1) break;
      continue;
    }
    if (line.trim()) out.push(line.trim());
  }

  return out.length > 1 ? out.join('\n') : '';
}

/** `**bold**` split into runs, so emphasis inside a sentence survives. */
export function inlineRuns(text: string): { text: string; bold: boolean }[] {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((part) =>
      part.startsWith('**') && part.endsWith('**')
        ? { text: part.slice(2, -2), bold: true }
        : { text: part, bold: false },
    );
}
