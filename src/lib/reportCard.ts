/**
 * Report card PDF.
 *
 * Produces the standard Nigerian terminal report sheet: cognitive table with
 * the CA breakdown, class comparison columns, the grading key, affective and
 * psychomotor domains, attendance, and both remarks with signature lines.
 *
 * Everything is drawn as vectors and text — no bitmap assets — so the file
 * stays under ~40 KB and prints crisply at A4.
 */

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { RatingScore, SchoolSettings, TermResult, Student } from '@/types';
import { SCHOOL } from './constants';
import {
  AFFECTIVE_TRAITS,
  ASSESSMENT_COLUMNS,
  PSYCHOMOTOR_SKILLS,
  bandIn,
  gradingPolicy,
  gradeGroupOf,
  ordinal,
  scaleForClass,
  showsOverallPosition,
} from './grading';
import { formatDate } from './format';
import { saveFile, type SaveOutcome } from './download';

/** An RGB triple, in the shape jsPDF's colour setters take. */
type RGB = [number, number, number];

/*
 * The palette no longer varies by school — see the note below. `applyPalette`
 * and the brand/gold globals it fed are gone with the coloured header band
 * they existed to tint.
 */

/**
 * THE PALETTE: BLACK, WHITE, AND FOUR GREYS. NOTHING ELSE.
 *
 * This sheet used to be printed in each school's own brand colours — a green
 * header band, gold rules, coloured grade letters. Three reasons it is not any
 * more.
 *
 * A report card is a formal record, and formal records are black on white.
 * Every certificate, transcript and testimonial a Nigerian family already
 * keeps looks like this, and a school's report ought to sit in that drawer
 * without looking like a brochure.
 *
 * It also has to survive the printer it will actually meet. These sheets are
 * run off in bulk on a mono laser, or photocopied at a business centre by a
 * parent who needs a second copy for an admission file. A green band becomes a
 * grey smear and a gold rule disappears; a black rule stays a black rule.
 *
 * And colour was carrying meaning it should not. Grade letters in red and
 * green turn a report card into a traffic light, and the child reading it over
 * their parent's shoulder sees the red before they read the sentence written
 * to encourage them.
 *
 * The school's own identity is carried by its logo and its name at the top,
 * which is where identity belongs.
 */
/*
 * A SINGLE ACCENT, AND A GOLD RULE. NOTHING ELSE.
 *
 * The sheet was pure black and white, which printed honestly but read as a
 * form rather than as something a family frames. The fix is not to reintroduce
 * the colour that was taken out — a green header band and red grade letters
 * turned the card into a traffic light and smeared on a mono laser.
 *
 * One deep ink-blue for the headings and one thin gold rule under the
 * masthead, which is the palette every certificate, testimonial and honours
 * diploma already uses. Both survive a photocopy: the blue falls to a dark
 * grey that still reads as a heading, and the gold to a faint line that simply
 * disappears without taking any information with it. No mark, no grade and no
 * remark is carried by colour, so the sheet loses nothing in mono.
 */
const NAVY: RGB = [22, 42, 74];
const GOLD: RGB = [176, 141, 63];
const NAVY_WASH: RGB = [241, 244, 249];

const INK: RGB = [17, 17, 17];
const SOFT_INK: RGB = [68, 68, 68];
const MUTED: RGB = [122, 122, 122];
const HAIRLINE: RGB = [196, 196, 196];
const RULE: RGB = [34, 34, 34];
const WASH: RGB = [242, 242, 242];
const PAPER: RGB = [255, 255, 255];

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 14;
const CONTENT_W = PAGE_W - MARGIN * 2;

/**
 * Where the verification square points.
 *
 * The production origin, not `window.location.origin`. A report card generated
 * from a preview deployment or from `localhost` would otherwise carry a QR
 * pointing at a host that will not exist next week, printed onto a sheet a
 * family keeps for years.
 */
const VERIFY_BASE = 'https://getschool.app/verify';

/**
 * The two columns the middle of the sheet is built on.
 *
 * Subject marks on the left, the two rating domains on the right. Stacking all
 * three full-width is what pushed a senior-secondary card onto a second sheet
 * the first time these tables were on here; side by side, a fourteen-subject
 * card and a fourteen-row domain column finish at roughly the same height.
 */
const MAIN_W = 128;
const COL_GAP = 4;
const SIDE_W = CONTENT_W - MAIN_W - COL_GAP;

/** The baseline the footer sits on, and the floor everything above must clear. */
const FOOTER_Y = 272;

/* ------------------------------------------------------------- primitives */

function rule(doc: jsPDF, y: number, weight = 0.5, colour: RGB = RULE, x1 = MARGIN, x2 = PAGE_W - MARGIN) {
  doc.setDrawColor(...colour);
  doc.setLineWidth(weight);
  doc.line(x1, y, x2, y);
}

/** A small uppercase field label — the grey word above a value. */
function caption(doc: jsPDF, text: string, x: number, y: number, align: 'left' | 'center' = 'left') {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.6);
  doc.setTextColor(...MUTED);
  doc.text(text.toUpperCase(), x, y, { align, charSpace: 0.4 });
}

function box(doc: jsPDF, x: number, y: number, w: number, h: number, fill?: RGB) {
  doc.setDrawColor(...HAIRLINE);
  doc.setLineWidth(0.3);
  if (fill) {
    doc.setFillColor(...fill);
    doc.rect(x, y, w, h, 'FD');
  } else {
    doc.rect(x, y, w, h, 'S');
  }
}

/**
 * The watermark: the school's own initials, very pale, behind everything.
 *
 * Drawn FIRST so every table, rule and number prints over it. jsPDF has no
 * alpha on core text, so the paleness is a colour choice rather than opacity —
 * 246/247/250 against white paper, which is about the lightest mark a laser
 * will still lay down and is invisible at arm's length until you tilt the page.
 *
 * It is the school's mark, not GetSchool's. A supplier's name ghosted across a
 * child's results is an advertisement on somebody's family record; the
 * school's own is the thing that makes a photocopy identifiable as theirs.
 *
 * Deliberately not a security feature. It deters idle reuse of a blank sheet
 * and nothing more — the QR square is what actually proves a card is genuine.
 */
function drawWatermark(doc: jsPDF, logoDataUrl?: string) {
  /*
   * DRAWN LAST, WITH REAL TRANSPARENCY.
   *
   * The first attempt drew it first, behind everything, in a very pale grey.
   * That does not work on this sheet: the marks table paints its own white and
   * off-white row fills, and the domain tables and info block paint theirs, so
   * the watermark was covered by every element it was meant to sit behind and
   * showed only in the gaps. A near-white colour was also below the toner
   * threshold and printed as nothing at all.
   *
   * jsPDF supports a graphics state with alpha, so it is drawn over the
   * finished page instead. Because it is alpha rather than a light colour, it
   * survives printing.
   *
   * Costing nothing: the crest is already embedded for the masthead, and jsPDF
   * stores an image once and references it by handle — measured at 190 bytes
   * for the second placement, whatever the source image weighs.
   */
  doc.saveGraphicsState();

  const crest = usableCrest(doc, logoDataUrl);

  if (crest) {
    /*
     * The school's own crest, very faint, across the middle.
     *
     * 4% rather than the 6% the text uses: a crest is solid shapes where the
     * lettering is strokes, so the same opacity reads about twice as heavy and
     * starts competing with the marks it sits under.
     */
    doc.setGState(new (doc as unknown as GStateCtor).GState({ opacity: 0.04 }));
    const size = 110;
    doc.addImage(
      logoDataUrl!,
      crest.fileType,
      (PAGE_W - size) / 2,
      (PAGE_H - size) / 2,
      size,
      size,
      undefined,
      'FAST',
    );
  } else {
    /*
     * No crest, or one that would print badly — so say what the sheet is.
     *
     * "ORIGINAL COPY" is the line a Nigerian school already stamps on the
     * copy it issues, as against the photocopies a family makes afterwards. It
     * is the honest thing to write in the space: it tells a reader what they
     * are holding, and unlike a school's name it does not pretend to be a
     * security feature. The QR square is what actually proves a card genuine.
     */
    doc.setGState(new (doc as unknown as GStateCtor).GState({ opacity: 0.06 }));
    doc.setFont('times', 'bold');
    doc.setFontSize(58);
    doc.setTextColor(...NAVY);
    doc.text('ORIGINAL COPY', PAGE_W / 2, PAGE_H / 2 + 10, { align: 'center', angle: 32 });
  }

  doc.restoreGraphicsState();
}

type GStateCtor = { GState: new (o: { opacity: number }) => unknown };

/**
 * Is this crest good enough to enlarge to 110mm?
 *
 * A logo that looks crisp at 22mm in the masthead is being stretched five
 * times here, and three things make that go wrong in ways a school would blame
 * on us:
 *
 *   - **Too few pixels.** Below about 400px the watermark is visibly soft, and
 *     a blurred crest across a child's results looks like a fault rather than
 *     a flourish. 110mm at a modest 150dpi is ~650px; 400 is the point where
 *     it stops being obviously wrong.
 *   - **No transparency.** A JPEG has no alpha at all, and a PNG exported from
 *     a design tool often has a white box behind the crest. Either prints as a
 *     pale grey rectangle across the middle of the sheet, which reads as a
 *     printer fault.
 *   - **Not square.** A wide banner logo stretched to a square is distorted,
 *     and fitted to width it becomes a stripe rather than a watermark.
 *
 * Failing any of these falls back to the lettering, which cannot go wrong.
 */
function usableCrest(doc: jsPDF, logoDataUrl?: string): { fileType: string } | null {
  if (!logoDataUrl) return null;
  try {
    const props = doc.getImageProperties(logoDataUrl) as {
      width: number;
      height: number;
      fileType: string;
    };

    if (props.fileType !== 'PNG') return null;
    if (Math.min(props.width, props.height) < 400) return null;

    const ratio = props.width / props.height;
    if (ratio < 0.7 || ratio > 1.4) return null;

    return { fileType: props.fileType };
  } catch {
    // Unreadable image: the lettering is always safe.
    return null;
  }
}

/* ----------------------------------------------------------------- header */

/**
 * The masthead: crest, school name, and the one line that says what this is.
 *
 * Serif for the school's name and for "Report Card", sans for everything else
 * on the sheet. That is the convention every certificate follows, and the
 * contrast is what makes a plain black-and-white page read as deliberate
 * rather than unstyled.
 *
 * The name is measured and stepped down until it fits rather than wrapped:
 * "Ifunanya Memorial College" and "Government Secondary School,
 * Owerri" are both real and both long, and a masthead that wraps to two lines
 * pushes every block below it down the page.
 */
function drawHeader(
  doc: jsPDF,
  school: SchoolSettings,
  result: TermResult,
  student: Student | null,
  logoDataUrl?: string,
): number {
  const top = MARGIN;
  const boxW = 22;

  /*
   * Crest left, photograph right, school in the middle.
   *
   * Both boxes are drawn whether or not there is an image for them. An empty
   * ruled box is how every school's paper sheet arrives — the office glues the
   * photograph in — so the sheet is usable on day one, before a single pupil
   * has a picture on file.
   */
  box(doc, MARGIN, top, boxW, boxW);
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', MARGIN + 1.5, top + 1.5, boxW - 3, boxW - 3, undefined, 'FAST');
    } catch {
      // A crest that will not decode costs a crest, never the report card.
    }
  }

  const photoX = PAGE_W - MARGIN - boxW;
  box(doc, photoX, top, boxW, boxW);
  if (student?.photoURL) {
    try {
      doc.addImage(student.photoURL, 'JPEG', photoX + 1.5, top + 1.5, boxW - 3, boxW - 3, undefined, 'FAST');
    } catch {
      /* same */
    }
  } else {
    /*
     * A drawn silhouette, not the word "PHOTOGRAPH".
     *
     * The photograph is the parent's to supply — they upload it from the family
     * portal, and `firestore.rules` lets them write `photoURL` and nothing else
     * on the student record. So the office is never chasing pictures, and this
     * box is empty for perfectly ordinary reasons.
     *
     * A silhouette reads as "no photograph yet" in every language and at any
     * size; the word reads as a label somebody forgot to replace. Head and
     * shoulders, in the same grey as the rest of the furniture.
     */
    const cx = photoX + boxW / 2;
    const cy = top + boxW / 2;
    doc.setFillColor(223, 223, 223);
    doc.circle(cx, cy - 2.6, 3.4, 'F');
    // Shoulders: a wide, shallow rounded rectangle clipped by the box edge.
    doc.roundedRect(cx - 6.2, cy + 1.9, 12.4, 9, 4.4, 4.4, 'F');
    doc.setFillColor(255, 255, 255);
    doc.rect(photoX + 1, top + boxW - 3.2, boxW - 2, 3.2, 'F');
  }

  const textLeft = MARGIN + boxW + 4;
  const textW = CONTENT_W - (boxW + 4) * 2;
  const centre = textLeft + textW / 2;

  /*
   * THE MASTHEAD, SET AS A MASTHEAD RATHER THAN AS FOUR STACKED CAPTIONS.
   *
   * What was wrong with the first version:
   *
   *   - The gold rule was drawn at a FIXED height while the lines above it
   *     flowed, so on a school with a long address it cut through the motto.
   *     Everything below the name now flows in sequence; the rule cannot land
   *     on top of anything.
   *   - The address was the same small grey as the email. It is the line that
   *     says where the school actually is — on a certificate a family keeps for
   *     twenty years it should be legible without squinting, so it is now dark
   *     and semi-bold, one step under the name.
   *   - The motto was 6.8pt italic jammed against the rule and prefixed with an
   *     ellipsis, which read as a fragment of a sentence rather than a motto.
   *     It now sits below the rule with air around it, letter-spaced, which is
   *     how a motto is set on every school crest.
   *
   * The whole block is budgeted against the 22mm crest boxes either side, so a
   * school with a two-line name, a long address, two phone numbers and a motto
   * still finishes level with them.
   */
  let size = 18;
  doc.setFont('times', 'bold');
  while (size > 11 && doc.getStringUnitWidth(school.name.toUpperCase()) * size * 0.3528 > textW) {
    size -= 0.5;
  }
  doc.setFontSize(size);
  doc.setTextColor(...NAVY);
  const nameLines = doc.splitTextToSize(school.name.toUpperCase(), textW).slice(0, 2) as string[];
  nameLines.forEach((line, i) =>
    doc.text(line, centre, top + 5.6 + i * (size * 0.38), { align: 'center' }),
  );

  let cy = top + 5.6 + (nameLines.length - 1) * (size * 0.38);

  // The address, promoted: dark and semi-bold, one step under the name.
  if (school.address) {
    cy += 4.4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...INK);
    doc.text(school.address, centre, cy, { align: 'center', maxWidth: textW });
  }

  // How to reach them, quieter, because it dates faster than the address.
  const contact = [school.email, ...(school.phone ?? [])].filter(Boolean).join('   ·   ');
  if (contact) {
    cy += 3.4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...MUTED);
    doc.text(contact, centre, cy, { align: 'center', maxWidth: textW });
  }

  /*
   * The gold rule — the only ornament on the sheet, and the thing that makes
   * the difference between a form and a certificate. Narrow, centred, and with
   * air on both sides so it separates the motto from the contact details
   * rather than crowding either.
   */
  cy += 3.2;
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.5);
  doc.line(centre - 16, cy, centre + 16, cy);

  if (school.motto) {
    cy += 3.6;
    doc.setFont('times', 'italic');
    doc.setFontSize(7.4);
    doc.setTextColor(...SOFT_INK);
    doc.text(school.motto, centre, cy, { align: 'center', maxWidth: textW, charSpace: 0.25 });
  }

  const bandY = top + boxW + 2.5;
  doc.setFillColor(...NAVY);
  doc.rect(MARGIN, bandY, CONTENT_W, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...PAPER);
  doc.text(
    `${(student?.section ?? 'GENERAL').toString().toUpperCase()}  |  ${result.className.toUpperCase()}  ·  ${result.termName.toUpperCase()}  ·  REPORT SHEET`,
    PAGE_W / 2,
    bandY + 4.1,
    { align: 'center', charSpace: 0.6 },
  );

  return bandY + 6 + 3;
}

/* ------------------------------------------------------- information block */

/** One `Label: value` line, label left and value right, as the sample does. */
function ledgerRow(doc: jsPDF, label: string, value: string, x: number, y: number, width: number) {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.setTextColor(...SOFT_INK);
  doc.text(`${label}:`, x, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...INK);
  // Shrink rather than clip — Nigerian three-part names are the norm, and a
  // truncated name on a report card reads as a fault.
  let size = 6.8;
  const room = width - 22;
  while (size > 4.8 && doc.getStringUnitWidth(value) * size * 0.3528 > room) size -= 0.2;
  doc.setFontSize(size);
  doc.text(value, x + width, y, { align: 'right' });
}

/** Whole years between a date of birth and today, or a dash. */
function ageOf(dob?: string): string {
  if (!dob) return '-';
  const born = new Date(dob);
  if (Number.isNaN(born.getTime())) return '-';
  const now = new Date();
  let age = now.getFullYear() - born.getFullYear();
  const m = now.getMonth() - born.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < born.getDate())) age -= 1;
  return age > 0 && age < 120 ? String(age) : '-';
}

/**
 * Who the child is, how they did, and where the class landed — three ledgers
 * across the page, exactly as the printed sheet these schools already issue.
 *
 * Splitting it three ways rather than running one long list is what lets all
 * fourteen facts sit in 26mm of height. The alternative was a second page.
 */
function drawInfoBlock(
  doc: jsPDF,
  school: SchoolSettings,
  result: TermResult,
  student: Student | null,
  y: number,
  showPosition: boolean,
  showClassFigures: boolean,
): number {
  const colW = (CONTENT_W - 8) / 3;
  const rowH = 4.3;
  const scale = scaleForClass(school, result);
  const overall = bandIn(scale, result.average);

  const left: [string, string][] = [
    ['Student Name', result.studentName],
    ['Class', result.className],
    ['Gender', student?.gender ?? '-'],
    ['Age', ageOf(student?.dateOfBirth)],
    ['Session', result.sessionName],
    ['Term', result.termName],
  ];

  const middle: [string, string][] = [
    ['Best Subject', result.bestSubject || '-'],
    ['Least Subject', result.leastSubject || '-'],
    ...(showPosition
      ? ([['Position', `${ordinal(result.position)} of ${result.classSize}`]] as [string, string][])
      : ([['Number in Class', String(result.classSize)]] as [string, string][])),
    ['Grade', overall.grade],
    ['Days Present', `${result.attendance.present} of ${result.attendance.daysOpen}`],
    ['Admission No.', result.admissionNo],
  ];

  const obtainable = result.subjectCount * 100;
  const right: [string, string][] = [
    ['Total Score Obtainable', String(obtainable)],
    ['Total Score Obtained', String(result.totalScore)],
    ["Student's Average Score", `${result.average.toFixed(2)}%`],
    ...(showClassFigures
      ? ([
          ['Class Highest Score', Math.round((result.classHighest / 100) * obtainable).toString()],
          ['Class Average Score', ((result.classAverage / 100) * obtainable).toFixed(1)],
          ['Class Lowest Score', Math.round((result.classLowest / 100) * obtainable).toString()],
        ] as [string, string][])
      : ([
          ['Subjects Offered', String(result.subjectCount)],
          ['Grading Scale', overall.grade.length > 1 ? 'A1 – F9' : 'A – F'],
          ['Date Issued', formatDate(new Date())],
        ] as [string, string][])),
  ];

  const height = Math.max(left.length, middle.length, right.length) * rowH + 3;
  box(doc, MARGIN, y, CONTENT_W, height, NAVY_WASH);

  [left, middle, right].forEach((col, ci) => {
    const x = MARGIN + 3 + ci * (colW + 2);
    col.forEach((row, ri) => ledgerRow(doc, row[0], row[1], x, y + 4.4 + ri * rowH, colW - 4));
  });

  return y + height;
}

/* ------------------------------------------------------------- KPI strip */

/**
 * Four figures about this child, and deliberately nothing about anybody else.
 *
 * The class highest and the class average used to sit here. They are gone on
 * purpose. A parent reading "your child 68, class highest 94" reads the 94
 * first, and a child reading it over their shoulder learns their place in a
 * ranking before they learn what they are good at. Position is kept, because a
 * Nigerian school report is expected to carry it and a family will ask for it —
 * but one comparison is enough, and it belongs among the facts above rather
 * than blown up here.
 *
 * Outlined cells rather than a filled band: this has to photocopy.
 */

/* ------------------------------------------------------------- the domains */

/**
 * Psychomotor skills and affective traits, as a 5-to-1 tick grid.
 *
 * Back on the sheet, and back for a reason: a Nigerian report card is expected
 * to say something about the child beyond their marks, and a parent whose
 * report sheet has always carried "Punctuality" and "Neatness" notices when it
 * stops. They were removed while the sheet was being made to fit one page;
 * the two-column layout has the room.
 *
 * A tick grid rather than words, because five columns of numbers is how every
 * printed sheet does it and because it costs 4mm per row instead of 12.
 * Anything the teacher has not rated is simply left blank — an unrated trait
 * is not a zero, and printing one would be inventing an assessment.
 */
function drawDomain(
  doc: jsPDF,
  heading: string,
  traits: readonly string[],
  scores: Record<string, RatingScore>,
  x: number,
  y: number,
  width: number,
): number {
  const headH = 5;
  const rowH = 4.6;
  const colW = 5.2;
  const labelW = width - colW * 5;

  // Heading band
  doc.setFillColor(...NAVY);
  doc.rect(x, y, width, headH, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.8);
  doc.setTextColor(...PAPER);
  doc.text(heading.toUpperCase(), x + 2, y + 3.4, { charSpace: 0.4 });

  // Rating column numbers
  let ry = y + headH;
  doc.setFillColor(...WASH);
  doc.rect(x, ry, width, rowH, 'F');
  doc.setDrawColor(...HAIRLINE);
  doc.setLineWidth(0.2);
  doc.rect(x, ry, width, rowH, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.6);
  doc.setTextColor(...SOFT_INK);
  for (let i = 0; i < 5; i += 1) {
    doc.text(String(5 - i), x + labelW + colW * i + colW / 2, ry + 3.1, { align: 'center' });
  }
  ry += rowH;

  traits.forEach((trait, i) => {
    if (i % 2 === 1) {
      doc.setFillColor(250, 250, 250);
      doc.rect(x, ry, width, rowH, 'F');
    }
    doc.setDrawColor(...HAIRLINE);
    doc.setLineWidth(0.2);
    doc.rect(x, ry, width, rowH, 'S');

    /*
     * Shrink to fit rather than clip. "Relationship with others" is a real
     * trait on every Nigerian report sheet and it was printing as
     * "Relationship with", which reads as a fault rather than a long word.
     */
    doc.setFont('helvetica', 'normal');
    let size = 6;
    while (size > 4.4 && doc.getStringUnitWidth(trait) * size * 0.3528 > labelW - 3) size -= 0.2;
    doc.setFontSize(size);
    doc.setTextColor(...INK);
    doc.text(trait, x + 2, ry + 3.1);

    // Column rules, so the ticks read against a grid rather than floating.
    for (let c = 0; c < 5; c += 1) {
      const cx = x + labelW + colW * c;
      doc.line(cx, ry, cx, ry + rowH);
    }

    const score = scores[trait];
    if (score) {
      /*
       * The tick is DRAWN, not typed.
       *
       * jsPDF's built-in fonts are WinAnsi — they have no U+2713, and the
       * character silently fell back to an apostrophe, so every rating on
       * every sheet printed as a stray comma. Two short lines cost nothing,
       * always render, and do not depend on an embedded font.
       */
      const cx = x + labelW + colW * (5 - score) + colW / 2;
      doc.setDrawColor(...INK);
      doc.setLineWidth(0.45);
      doc.line(cx - 1.1, ry + 2.3, cx - 0.3, ry + 3.2);
      doc.line(cx - 0.3, ry + 3.2, cx + 1.2, ry + 1.3);
    }
    ry += rowH;
  });

  return ry;
}

/* ----------------------------------------------------------- marks table */

/**
 * The subjects, full width.
 *
 * `rowHeight` is passed in rather than decided here — see `buildReportCard`,
 * which measures the page first and hands this the height that makes a
 * five-subject Nursery card and a fifteen-subject SSS card both fill the sheet.
 *
 * The class comparison columns (highest, average, lowest) are gone with the
 * KPI figures above, for the same reason and to buy the width that makes the
 * remaining columns legible at 7pt instead of 6.
 */
function drawMarksTable(
  doc: jsPDF,
  result: TermResult,
  y: number,
  rowHeight: number,
  width: number,
  showClassFigures: boolean,
): number {
  /*
   * The class columns — position, highest, average, lowest — follow the same
   * switch as the figures above. A school that ranks prints them; a school that
   * has stopped gets the width back, which makes subject names and remarks
   * legible instead of cramped. Both are the same table, drawn to fit whatever
   * columns survive.
   */
  const head: string[] = [
    'S/N',
    'Subject',
    ...ASSESSMENT_COLUMNS.map((c) => `${c.label}\n(${c.max})`),
    'Total\n(100)',
    'Grade',
    ...(showClassFigures ? ['Pos.', 'Class\nHigh', 'Class\nAvg', 'Class\nLow'] : []),
    'Remark',
  ];

  const rows = result.subjects.map((line, index) => [
    String(index + 1),
    line.subjectName,
    line.ca1 ?? '-',
    line.ca2 ?? '-',
    line.assignment ?? '-',
    line.exam ?? '-',
    line.total,
    line.grade,
    ...(showClassFigures
      ? [ordinal(line.position), line.highest, line.classAverage.toFixed(1), line.lowest]
      : []),
    line.remark,
  ]);

  /*
   * Widths are computed, not written out.
   *
   * The last time these were a hand-written list they were cut for the full
   * sheet, went stale when the domain column took 50mm back, and split every
   * card across three pages. Deriving them from the width actually available
   * means that cannot happen again whichever columns are switched on.
   */
  const nCols = head.length;
  const assessW = 7.6;
  const fixed =
    6 + ASSESSMENT_COLUMNS.length * assessW + 8 + 8 + (showClassFigures ? 7 + 8 + 8 + 8 : 0);
  const flexible = width - fixed;
  const subjectW = showClassFigures ? flexible * 0.56 : flexible * 0.5;
  const remarkW = flexible - subjectW;

  const columnStyles: Record<number, Record<string, unknown>> = {
    0: { cellWidth: 6, halign: 'center', textColor: MUTED },
    1: { cellWidth: subjectW, fontStyle: 'bold', halign: 'left' },
  };
  ASSESSMENT_COLUMNS.forEach((_, i) => {
    columnStyles[2 + i] = { cellWidth: assessW, halign: 'center' };
  });
  const afterAssess = 2 + ASSESSMENT_COLUMNS.length;
  columnStyles[afterAssess] = { cellWidth: 8, halign: 'center', fontStyle: 'bold' };
  columnStyles[afterAssess + 1] = { cellWidth: 8, halign: 'center', fontStyle: 'bold' };
  if (showClassFigures) {
    columnStyles[afterAssess + 2] = { cellWidth: 7, halign: 'center', textColor: SOFT_INK };
    columnStyles[afterAssess + 3] = { cellWidth: 8, halign: 'center', textColor: SOFT_INK };
    columnStyles[afterAssess + 4] = { cellWidth: 8, halign: 'center', textColor: SOFT_INK };
    columnStyles[afterAssess + 5] = { cellWidth: 8, halign: 'center', textColor: SOFT_INK };
  }
  /*
   * The remark reads centred, not ragged-left.
   *
   * Every other cell on the row is centred, so a left-aligned last column left
   * a ragged edge running down the sheet — and the words are short enough
   * ("Credit", "Excellent") that centring them costs nothing and lines the
   * column up with the grades beside it.
   */
  columnStyles[nCols - 1] = { cellWidth: remarkW, halign: 'center', textColor: SOFT_INK, fontSize: 5.4 };

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN },
    tableWidth: width,
    head: [head],
    body: rows as unknown as string[][],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: showClassFigures ? 5.8 : 6.6,
      textColor: INK,
      lineColor: HAIRLINE,
      lineWidth: 0.2,
      cellPadding: { top: 0.9, bottom: 0.9, left: 0.9, right: 0.9 },
      valign: 'middle',
      minCellHeight: rowHeight,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: NAVY,
      textColor: PAPER,
      fontSize: 4.9,
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
      lineColor: INK,
      lineWidth: 0.2,
      minCellHeight: 8,
      cellPadding: { top: 1.2, bottom: 1.2, left: 0.5, right: 0.5 },
    },
    alternateRowStyles: { fillColor: [250, 250, 250] },
    columnStyles,
  });

  return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}

/**
 * What a 5 and a 1 mean, under the two domain tables.
 *
 * Without it the tick grid is a column of marks only the staff room can read,
 * and a parent guesses — usually that 1 is best, because it looks like a
 * position.
 */
function drawRatingKey(doc: jsPDF, x: number, y: number, width: number): number {
  doc.setFillColor(...WASH);
  doc.setDrawColor(...HAIRLINE);
  doc.setLineWidth(0.2);
  doc.rect(x, y, width, 11, 'FD');

  caption(doc, 'Keys to ratings', x + 2, y + 3.4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5);
  doc.setTextColor(...SOFT_INK);
  doc.text('5 Excellent   4 Very good   3 Good', x + 2, y + 6.8);
  doc.text('2 Fair   1 Needs work', x + 2, y + 9.6);

  return y + 11;
}

/* ------------------------------------------------- grading units / points */

/**
 * How many of each grade the child earned — the sample sheet's
 * "Grading units/points" row.
 *
 * Worth its 10mm. It answers in one glance the question a parent actually asks
 * after reading fourteen rows of marks: how many A's, and how many failures?
 * A child with three A's and eleven C's and a child with fourteen B's can have
 * the same average, and this is the line that tells them apart.
 */
function drawGradeSpread(
  doc: jsPDF,
  school: SchoolSettings,
  result: TermResult,
  x: number,
  y: number,
  width: number,
): number {
  const scale = scaleForClass(school, result);
  /*
   * Counted from each subject's TOTAL against the scale in force, not by
   * matching the letter stored at compile time.
   *
   * Those two disagree whenever a school changes its grading scale after a
   * term has been compiled — the stored letters are from the old ladder and
   * every count comes back zero, which is exactly how this printed on the
   * first render. Reading the marks is also simply the truer answer: the total
   * is the fact, and the letter is a rendering of it.
   */
  const counts = scale.map(
    (band) => result.subjects.filter((line) => bandIn(scale, line.total).grade === band.grade).length,
  );

  const headH = 5;
  const cellH = 5;
  doc.setFillColor(...NAVY);
  doc.rect(x, y, width, headH, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.8);
  doc.setTextColor(...PAPER);
  doc.text('GRADING UNITS / POINTS', x + 2, y + 3.4, { charSpace: 0.4 });

  const colW = width / scale.length;
  scale.forEach((band, i) => {
    const cx = x + colW * i;
    doc.setDrawColor(...HAIRLINE);
    doc.setLineWidth(0.2);
    doc.setFillColor(...WASH);
    doc.rect(cx, y + headH, colW, cellH, 'FD');
    doc.rect(cx, y + headH + cellH, colW, cellH, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.setTextColor(...SOFT_INK);
    doc.text(band.grade, cx + colW / 2, y + headH + 3.4, { align: 'center' });

    doc.setFontSize(7);
    const tone: RGB = counts[i] ? INK : MUTED;
    doc.setTextColor(...tone);
    doc.text(String(counts[i]), cx + colW / 2, y + headH + cellH + 3.5, { align: 'center' });
  });

  return y + headH + cellH * 2;
}

/* ------------------------------------------------------------- attendance */

/**
 * Attendance as a bar, because a bar is read in one glance and "58/62" is not.
 *
 * The figure is printed too — a parent challenging an attendance record needs
 * the number, not an impression of it. The bar is filled black against a grey
 * track: no red for poor attendance, for the same reason grade letters are not
 * coloured. 96% and 61% are different lengths, and length is enough.
 */
function drawAttendance(doc: jsPDF, result: TermResult, x: number, y: number, width: number): number {
  const { present, daysOpen } = result.attendance;
  const pct = daysOpen > 0 ? Math.max(0, Math.min(1, present / daysOpen)) : 0;

  caption(doc, 'Attendance', x, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...INK);
  doc.text(`${present} of ${daysOpen} days`, x, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...SOFT_INK);
  doc.text(`${Math.round(pct * 100)}%`, x + width, y + 6, { align: 'right' });

  const barY = y + 8.4;
  const barH = 2.6;

  doc.setFillColor(...WASH);
  doc.setDrawColor(...HAIRLINE);
  doc.setLineWidth(0.25);
  doc.roundedRect(x, barY, width, barH, 1.1, 1.1, 'FD');

  if (pct > 0) {
    doc.setFillColor(...INK);
    // Never narrower than the corner radius, or the rounded rect inverts and
    // draws a bow-tie instead of a sliver.
    doc.roundedRect(x, barY, Math.max(width * pct, 2.4), barH, 1.1, 1.1, 'F');
  }

  return barY + barH;
}

/* ---------------------------------------------------------- grading scale */

function drawGradingScale(
  doc: jsPDF,
  school: SchoolSettings,
  result: TermResult,
  x: number,
  y: number,
  width: number,
  height: number,
): number {
  /*
   * The same test `ReportCardView` uses, so the printed sheet and the screen
   * never show different scales for the same child. Nursery and Primary run a
   * five-point scale; JSS 1 upward runs the nine-point WAEC one.
   */
  /*
   * The school's own scale, not a guess from the class name.
   *
   * This used to test `className` against a regular expression, which meant a
   * primary school that names its classes "Basic 4" got the nine-point WAEC
   * scale on every report card it printed. The school now says which scale it
   * uses, per section, in Settings.
   */
  const scale = scaleForClass(school, result);

  box(doc, x, y, width, height);
  doc.setFillColor(...NAVY);
  doc.rect(x, y, width, 6.4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...PAPER);
  doc.text('GRADING SCALE', x + width / 2, y + 4.3, { align: 'center', charSpace: 0.5 });

  const rowH = (height - 6.4) / scale.length;
  scale.forEach((band, i) => {
    const rowY = y + 6.4 + i * rowH;
    if (i % 2 === 1) {
      doc.setFillColor(250, 250, 250);
      doc.rect(x + 0.3, rowY, width - 0.6, rowH, 'F');
    }
    const mid = rowY + rowH / 2 + 1.3;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...INK);
    doc.text(band.grade, x + 4, mid);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...SOFT_INK);
    doc.text(`${band.min}–${band.max}`, x + width * 0.36, mid);
    doc.setTextColor(...MUTED);
    doc.setFontSize(6.4);
    doc.text(band.remark, x + width * 0.68, mid);
  });

  return y + height;
}

/* ------------------------------------------------------------- comments */

/**
 * How much of a remark this sheet will print.
 *
 * The boxes used to be tall enough for a paragraph and were being filled with
 * two lines, which left a hole under every one of them. They are now sized to
 * the text — and the text is capped, so a school that types an essay into the
 * free-text box cannot push the signature line off the page.
 *
 * 210 characters is about three lines at this width, and comfortably above the
 * longest entry in the comment bank (134). Anything longer is cut at the last
 * whole word rather than mid-syllable.
 */
const REMARK_MAX = 210;

export function fitRemark(text: string, max = REMARK_MAX): string {
  const clean = (text ?? '').trim().replace(/\s+/g, ' ');
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > max * 0.6 ? lastSpace : max).replace(/[,;:.]$/, '')}…`;
}

/**
 * One remark: a ruled heading, the sentence, and a signature line.
 *
 * Height is passed in so both blocks match, and so `buildReportCard` can give
 * them the slack left over by a short subject table instead of leaving a gap.
 */
function drawComment(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  height: number,
  heading: string,
  text: string,
  signatory: string,
  stamp?: { school: SchoolSettings },
): number {
  box(doc, x, y, width, height);

  doc.setFillColor(...WASH);
  doc.rect(x + 0.3, y + 0.3, width - 0.6, 5.6, 'F');
  caption(doc, heading, x + 3, y + 4);

  /*
   * Clipped to the lines the box can actually hold.
   *
   * `fitRemark` caps the characters, but character count is not line count at
   * a variable width — a remark of exactly 210 characters wraps to three lines
   * here and four in a narrower box, and the fourth printed straight through
   * the signature rule. Measure the wrap, keep what fits, and mark the cut.
   */
  const LINE = 3.4;
  const textTop = y + 9.6;
  const sigY = y + height - 5.6;
  const maxLines = Math.max(1, Math.floor((sigY - textTop - 1.5) / LINE));

  /*
   * Set the font BEFORE measuring. `splitTextToSize` wraps against whatever
   * size is currently active, and the last thing set was the 5.8pt caption
   * above — so the lines were measured small and drawn at 8.4pt, and every
   * remark ran past the right-hand border of its own box.
   */
  doc.setFont('times', 'italic');
  doc.setFontSize(8.4);
  const lines = doc.splitTextToSize(fitRemark(text) || '—', width - 8) as string[];
  const shown = lines.slice(0, maxLines);
  if (lines.length > maxLines && shown.length) {
    shown[shown.length - 1] = `${shown[shown.length - 1].replace(/[\s,;:.]+$/, '')}…`;
  }

  doc.setTextColor(...INK);
  doc.text(shown, x + 4, textTop, { lineHeightFactor: 1.32 });
  /*
   * THE STAMP REPLACED THE SIGNATURE LINE.
   *
   * A ruled line with "Signature & date" under it is a line somebody has to
   * write over, on a document that is printed in a stack of forty. The office
   * stamps these; it does not counter-sign each one. So where a school has
   * turned the stamp on, the stamp goes here — and where it has not, the block
   * simply ends after the remark rather than printing furniture nobody uses.
   *
   * The role still prints either way. A remark with no attribution reads as
   * nobody's opinion.
   */
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...SOFT_INK);
  doc.text(signatory, x + 4, y + height - 3.4);

  if (stamp) {
    drawStamp(doc, stamp.school, x + width - 12, y + height - 12, 9.5);
  }

  return y + height;
}

/* ---------------------------------------------------------------- stamp */

/**
 * The school's own stamp, drawn rather than signed.
 *
 * These sheets are signed by hand and stamped by the office, so a printed
 * signature line was always a line somebody wrote over. A stamp is the thing
 * that actually confers authority here, and drawing it means every card
 * carries it whether or not the office remembers the rubber one.
 *
 * Built from the school's own name, sized to fit: a long name steps down and
 * wraps to a second line inside the ring rather than spilling out of it. The
 * double ring and the small caps are the shape of every official stamp a
 * Nigerian parent has ever seen, which is the point — it has to read as a
 * stamp at a glance, not as a logo.
 */
function drawStamp(doc: jsPDF, school: SchoolSettings, cx: number, cy: number, r: number) {
  doc.setDrawColor(...SOFT_INK);
  doc.setLineWidth(0.7);
  doc.circle(cx, cy, r, 'S');
  doc.setLineWidth(0.3);
  doc.circle(cx, cy, r - 1.4, 'S');

  const inner = (r - 1.4) * 2 - 3;
  const name = (school.shortName || school.name || '').toUpperCase();

  let size = 6.4;
  doc.setFont('helvetica', 'bold');
  while (size > 4 && doc.getStringUnitWidth(name) * size * 0.3528 > inner) size -= 0.2;

  doc.setFontSize(size);
  doc.setTextColor(...SOFT_INK);
  const lines = doc.splitTextToSize(name, inner).slice(0, 2) as string[];
  lines.forEach((line, i) => {
    doc.text(line, cx, cy - 1 + i * (size * 0.38), { align: 'center' });
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(4.2);
  doc.text('OFFICIAL', cx, cy + (lines.length > 1 ? 3.9 : 2.6), { align: 'center', charSpace: 0.5 });
}

/* --------------------------------------------------------------- footer */

/**
 * The foot of the sheet: verification square, reference, and who made it.
 *
 * "Next term begins" has been removed. It was the only line on a permanent
 * record that expires — a date that is wrong by the time the card is filed,
 * and that belongs in the term letter that goes out with it.
 *
 * GetSchool is named once, small, in grey, at the very bottom. Not a watermark
 * across the marks: a watermark says the software mattered more than the child,
 * and it is the first thing a proprietor asks to have removed.
 */
function drawFooter(doc: jsPDF, school: SchoolSettings, reference: string, qrDataUrl?: string) {
  const y = FOOTER_Y;
  rule(doc, y, 0.8, NAVY);
  rule(doc, y + 1.1, 0.3, GOLD);

  const qrSize = 15;
  const qrX = PAGE_W - MARGIN - qrSize;

  if (qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', qrX, y + 2.5, qrSize, qrSize);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.8);
    doc.setTextColor(...MUTED);
    doc.text('Scan to verify', qrX + qrSize / 2, y + qrSize + 5.4, { align: 'center' });
  }

  const textW = qrDataUrl ? qrX - MARGIN - 5 : CONTENT_W;

  /*
   * THREE SHORT LINES, NOT A PARAGRAPH.
   *
   * The disclaimer used to wrap to three lines of its own and sat directly
   * under two more, so the foot of the sheet was a grey block a parent read as
   * clutter and skipped. Everything it said is still here — it just says it in
   * about half the words, one idea per line, so the eye can take the
   * reference without reading the sentence.
   */
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...INK);
  doc.text(`Ref ${reference}`, MARGIN, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.6);
  doc.setTextColor(...MUTED);
  doc.text(
    doc.splitTextToSize(
      `Computer-generated by ${school.name}. Not valid without the school stamp.`,
      textW,
    )[0] ?? '',
    MARGIN,
    y + 8.6,
  );
  doc.text(`Verify at ${VERIFY_BASE}`, MARGIN, y + 11.8);

  /*
   * Left column, under the verify line — not right-aligned.
   *
   * Right-aligned it ran straight into the QR square, because the square is
   * pinned to the same right margin. The left block already has its width
   * measured against the QR, so this sits safely inside it.
   */
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.6);
  doc.setTextColor(170, 178, 174);
  doc.text('Generated by GetSchool \u00b7 getschool.app', MARGIN, y + 15);
}

export interface ReportCardInput {
  result: TermResult;
  student: Student | null;
  reference?: string;

  /**
   * The verification QR, already rendered as a data URL.
   *
   * Same reasoning as `logoDataUrl` below: building the PDF is synchronous
   * from first line to last, so anything that needs an await has to be in hand
   * before it starts. `withQr()` does that for the callers that build a sheet,
   * and a QR that fails to render costs a QR, never a report card.
   */
  qrDataUrl?: string;

  /**
   * The school's logo, already fetched as a data URL.
   *
   * jsPDF cannot fetch, so the bytes have to be in hand before the document is
   * built. `withLogo()` below does that for the callers that build a PDF, and
   * this stays optional so a caller in a script or a test need not.
   */
  logoDataUrl?: string;
  /**
   * The school whose name, crest colours and contact details go on the sheet.
   *
   * Pass the live settings — `useSchoolBrand()` in a component. It falls back
   * to the bundled defaults only so a caller in a script or a test does not
   * have to construct one.
   */
  school?: SchoolSettings;

}

export function buildReportCard({
  result,
  student,
  reference,
  school = SCHOOL,
  logoDataUrl,
  qrDataUrl,
}: ReportCardInput): jsPDF {
  const doc = new jsPDF({
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  doc.setProperties({
    title: `${result.studentName} · ${result.termName} ${result.sessionName} Report`,
    subject: 'Terminal report sheet',
    author: school.name,
    creator: `${school.name} Portal`,
  });

  /*
   * ONE PAGE, FILLED, WHETHER THE CHILD SITS FIVE SUBJECTS OR FIFTEEN.
   *
   * The blocks above and below the marks table are a fixed height. The table
   * is not: five subjects and fifteen differ by about 70mm, which is a quarter
   * of the sheet. Drawing everything at its natural size left a Nursery card
   * with a crater above the footer and risked pushing an SSS card onto a
   * second page.
   *
   * So the page is measured before it is drawn. Work out what the fixed blocks
   * cost, see what is left for the table, and spend any surplus in two places:
   * taller rows in the marks table (up to a limit — a row is a line of text,
   * not a paragraph), then taller comment boxes. Whatever still remains is
   * shared out as breathing room between blocks rather than pooled into one
   * hole at the bottom.
   *
   * The floors are what guarantee the single page: at 5.6mm rows and 22mm
   * comment boxes, twenty subjects still fit.
   */
  const headerEnd = drawHeader(doc, school, result, student, logoDataUrl);
  const showPosition = showsOverallPosition(school, result);
  const half = gradingPolicy(school)[gradeGroupOf(result)];
  const showClassFigures = half.showClassFigures ?? false;
  const showStamp = half.showStamp ?? false;

  const STUDENT_H = 29;
  const KPI_H = 21;
  const ATTENDANCE_H = 12;
  const subjectCount = Math.max(result.subjects.length, 1);

  // Everything that is not the marks table or slack.
  const fixed = STUDENT_H + KPI_H + ATTENDANCE_H;
  const budget = FOOTER_Y - 5 - headerEnd - fixed;

  // Row height first. 8mm reads as a comfortable table; below 5.6 it stops
  // being legible, and above 11 a five-row table looks like a spreadsheet
  // somebody stretched.
  const MIN_COMMENT = 26;
  const MAX_COMMENT = 34;
  const TABLE_HEAD = 8;

  /*
   * Reserve the comment boxes FIRST, then give the table what is left.
   *
   * Getting this backwards is what pushed the footer off the page: the row
   * height was clamped to a comfortable 8mm before checking whether 8mm times
   * fourteen subjects would actually fit, so a full senior-secondary card
   * overran the remarks, the attendance bar and the disclaimer, all of which
   * printed on top of one another. Caught by rendering a fourteen-subject card
   * and looking at the bottom of it.
   *
   * The remarks are the part a parent reads, so they get their floor first and
   * the table absorbs the pressure. 11mm rows on a five-subject card, 6.6mm on
   * a fourteen — both still legible, and both still one page.
   */
  /*
   * The domain column is a fixed 14 rows plus two headings — about 76mm. The
   * marks table has to leave that much beside it or the comments below would
   * start above the bottom of the domains and print through them.
   */
  /*
   * Measured, not guessed.
   *
   * This was a hard-coded 76mm, and the column actually needs about 100 — two
   * headings, two rows of column numbers, fourteen traits and the key. The
   * nine-millimetre shortfall did not show on a fourteen-subject card, where
   * the marks table is taller anyway, but on a five-subject Nursery card the
   * comments started above the bottom of the domains and the rating key
   * printed straight through "Attitude to work" and the teacher's comment.
   *
   * Derived from the same constants the tables draw themselves with, so adding
   * a trait moves this on its own.
   */
  const DOMAIN_ROW_H = 4.6;
  const DOMAIN_HEAD_H = 5;
  const KEYS_H = 11;
  const DOMAIN_H =
    2 * (DOMAIN_HEAD_H + DOMAIN_ROW_H) +
    (PSYCHOMOTOR_SKILLS.length + AFFECTIVE_TRAITS.length) * DOMAIN_ROW_H +
    2.5 +
    KEYS_H +
    3;
  const roomForRows = budget - MIN_COMMENT * 2 - 4 - TABLE_HEAD;
  const rowHeight = Math.max(5.2, Math.min(9, roomForRows / subjectCount));
  const tableH = TABLE_HEAD + rowHeight * subjectCount;

  // Then the comment boxes take what the table did not.
  // Whichever column is taller decides where the comments begin.
  const afterTable = budget - Math.max(tableH, DOMAIN_H);
  const commentH = Math.max(MIN_COMMENT, Math.min(MAX_COMMENT, (afterTable - 4) / 2));

  // Anything still spare becomes even spacing between the four blocks, so the
  // page breathes instead of ending in a gap.
  const slack = Math.max(0, afterTable - commentH * 2 - 4);
  const gap = Math.min(7, 3 + slack / 4);

  let y = headerEnd;

  /*
   * Student details on the left, figures on the right — the sample sheet's
   * arrangement, and it buys back the whole vertical band the old full-width
   * KPI strip took. That band is what pays for the two domain tables below.
   */
  y = drawInfoBlock(doc, school, result, student, y, showPosition, showClassFigures) + 3;

  const domainTop2 = y;
  y = drawMarksTable(doc, result, y, rowHeight, MAIN_W, showClassFigures) + 3;

  /*
   * The two domain tables, in the column beside the marks.
   *
   * Psychomotor above affective because it is the shorter of the two, so a
   * short subject list leaves its ragged edge at the bottom of the column
   * rather than between the tables.
   */
  const sideX = MARGIN + MAIN_W + COL_GAP;
  const afterSkills = drawDomain(
    doc, 'Psychomotor domain', PSYCHOMOTOR_SKILLS, result.psychomotor, sideX, domainTop2, SIDE_W,
  );
  const afterAffective = drawDomain(
    doc, 'Affective domain', AFFECTIVE_TRAITS, result.affective, sideX, afterSkills + 2.5, SIDE_W,
  );

  // Continue from the lower of the two columns.
  /*
   * The keys-to-ratings legend, under the two domain tables — what a 5 and a 1
   * actually mean. Without it the tick grid is a column of marks nobody outside
   * the staff room can read.
   */
  drawRatingKey(doc, sideX, afterAffective + 2.5, SIDE_W);

  y = Math.max(y, domainTop2 + DOMAIN_H) + gap;

  /*
   * Grading scale on the left, the child's two remarks on the right — the
   * arrangement every printed report sheet in the country uses, because the
   * scale is reference material and the remarks are the part that is actually
   * about this child.
   */
  const scaleW = 58;
  const commentW = CONTENT_W - scaleW - 5;
  const commentX = MARGIN + scaleW + 5;

  drawGradingScale(doc, school, result, MARGIN, y, scaleW, commentH * 2 + 4);

  const stamp = showStamp ? { school } : undefined;

  let commentY = drawComment(
    doc, commentX, y, commentW, commentH,
    "Class teacher's comment", result.teacherRemark, 'Class Teacher',
  );
  commentY = drawComment(
    doc, commentX, commentY + 4, commentW, commentH,
    "Principal/Head teacher's comment", result.principalRemark,
    school.principalName || 'Head Teacher',
    stamp,
  );

  /*
   * Attendance and the parent's line share the last band, ANCHORED to the
   * footer rather than flowed after the comments.
   *
   * Flowing it meant every millimetre of rounding error above it accumulated
   * downward, and on a fourteen-subject card the bar printed straight through
   * the footer rule and the disclaimer. Anchoring makes the collision
   * arithmetically impossible: the band always sits 15mm above the rule, and
   * any surplus shows as white space above it, which is what surplus should
   * look like.
   *
   * The parent signature is on the sheet because these go home to be signed
   * and returned, and a card with nowhere to sign comes back with a biro
   * scrawl across the marks.
   */
  y = Math.max(commentY + gap, FOOTER_Y - 21);
  /*
   * The last band carries three things across the page: how many of each grade
   * the child earned, how many days they were present, and where a parent
   * signs. All three are one line tall, which is the only reason they fit.
   */
  const spreadW = 62;
  drawGradeSpread(doc, school, result, MARGIN, y - 1, spreadW);

  const attendanceW = 46;
  drawAttendance(doc, result, MARGIN + spreadW + 6, y, attendanceW);

  const sigX = MARGIN + spreadW + attendanceW + 12;
  const sigW = PAGE_W - MARGIN - sigX;
  rule(doc, y + 9.7, 0.3, SOFT_INK, sigX, sigX + sigW);
  caption(doc, "Parent's / guardian's signature", sigX, y + 13.4);

  drawFooter(doc, school, reference ?? result.id.toUpperCase(), qrDataUrl);

  // Last, at 6% opacity, so it tints the whole sheet rather than hiding under
  // the first table that paints a background.
  drawWatermark(doc, logoDataUrl);

  return doc;
}

export function reportCardFilename(result: TermResult): string {
  const name = result.studentName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
  const term = result.termName.replace(/\s+/g, '-');
  return `${name}-${term}-${result.sessionName.replace('/', '-')}.pdf`;
}

/**
 * Fetch the school's logo once, so the document can be built synchronously.
 *
 * Separate from `buildReportCard` on purpose: building a PDF is synchronous
 * from the first line to the last, and making it async to fetch one image
 * would push `await` into every caller for something that is allowed to fail.
 * A logo that will not load costs a logo, never a report card.
 */
async function withLogo(input: ReportCardInput): Promise<ReportCardInput> {
  const url = (input.school ?? SCHOOL).logoURL;
  if (!url || input.logoDataUrl) return input;

  const { toDataUrl } = await import('./cloudinary');
  const logoDataUrl = await toDataUrl(url);
  return logoDataUrl ? { ...input, logoDataUrl } : input;
}

/**
 * Render the verification square.
 *
 * `qrcode` is imported dynamically and nowhere else, so it lands in its own
 * chunk and the ~50 KB is paid by the administrator generating report cards
 * rather than by every parent opening the portal on a 3G phone.
 *
 * Error correction level M: enough redundancy to survive a photocopy and a
 * school stamp clipping a corner, without the module count that makes the
 * square unreadable at 16mm.
 */
async function withQr(input: ReportCardInput): Promise<ReportCardInput> {
  if (input.qrDataUrl) return input;

  const reference = input.reference ?? input.result.id.toUpperCase();
  /*
   * The school id and the exact result id ride along, so the verify page can
   * read the one document directly. The printed reference is upper-cased for
   * legibility and names no school; the square does not have to guess.
   */
  let schoolId = '';
  try {
    schoolId = (await import('./tenant')).requireSchool();
  } catch {
    /* outside a school (a script, a test): the reference alone still works */
  }
  const query = schoolId
    ? `?s=${encodeURIComponent(schoolId)}&id=${encodeURIComponent(input.result.id)}`
    : '';
  const url = `${VERIFY_BASE}/${encodeURIComponent(reference)}${query}`;

  try {
    const QRCode = (await import('qrcode')).default;
    const qrDataUrl = await QRCode.toDataURL(url, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 256,
      color: { dark: '#0f1f1a', light: '#ffffff' },
    });
    return { ...input, qrDataUrl };
  } catch {
    // A sheet without a square is a sheet; a sheet that would not build is not.
    return input;
  }
}

/** Both awaits, in one place, so no caller can remember one and forget the other. */
async function prepare(input: ReportCardInput): Promise<ReportCardInput> {
  return withQr(await withLogo(input));
}

export async function downloadReportCard(input: ReportCardInput): Promise<SaveOutcome> {
  const doc = buildReportCard(await prepare(input));
  const blob = doc.output('blob');
  return saveFile(reportCardFilename(input.result), blob);
}

export async function openReportCard(input: ReportCardInput): Promise<void> {
  const doc = buildReportCard(await prepare(input));
  const url = doc.output('bloburl');
  window.open(url, '_blank', 'noopener,noreferrer');
}
