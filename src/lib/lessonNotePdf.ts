/**
 * A lesson note as a PDF, watermarked GetSchool.
 *
 * WHY THIS CAME BACK
 *
 * It was taken out on the argument that a lesson note is written, sent up,
 * read and approved entirely on screen, so a file was a copy of something
 * nobody had agreed to yet. That argument was right about the workflow and
 * wrong about the building. A Nigerian school keeps a lesson note file: the
 * head teacher's cupboard, the proprietor's inspection folder, the ministry
 * visit. The approval lives here; the paper still has to exist, and a teacher
 * who cannot produce one photographs the screen page by page, which is how a
 * signed note ends up as six blurry images in a WhatsApp group.
 *
 * THE WATERMARK
 *
 * Tiled across the whole body of every page, not a single word in the middle.
 * A note that leaves this building is the school's document and GetSchool's
 * work, and both facts should survive a photocopy. It is set light enough to
 * read a full page of body text through and dark enough to be plainly there,
 * and it is drawn FIRST so every line of the note sits on top of it rather
 * than under it.
 *
 * THE SAME DOCUMENT AS THE SCREEN
 *
 * It renders from `parseNote`, which is exactly what `LessonNoteView` renders
 * from. There is no second markdown path and no second set of section names,
 * so a heading that appears on screen appears on paper, and one that does not
 * cannot appear here.
 *
 * Times throughout, for the same reason the question papers use it: a serif
 * face is what a school's own paperwork looks like, and Times is one of the
 * fourteen fonts every PDF reader must have, so the file renders identically
 * on a phone, at a business centre, and on a laptop with nothing installed.
 */

import { jsPDF } from 'jspdf';
import { saveFile, type SaveOutcome } from './download';
import { parseNote, type NoteBlock } from './noteMarkdown';
import type { SchoolSettings } from '@/types';
import { pdfFooterMark, pdfWatermark } from './pdfMark';

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 16;
const CONTENT_W = PAGE_W - MARGIN * 2;
const FOOTER_Y = PAGE_H - 11;
/** Where the body must stop, so nothing ever sits on the footer line. */
const BODY_BOTTOM = PAGE_H - 20;

const INK: [number, number, number] = [17, 17, 17];
const BODY: [number, number, number] = [45, 45, 45];
const MUTED: [number, number, number] = [110, 110, 110];
const RULE: [number, number, number] = [188, 188, 188];
const BRAND: [number, number, number] = [176, 18, 32];

export interface LessonNotePdfInput {
  /** The letterhead facts, the same object the screen view is given. */
  header: {
    schoolName: string;
    section: string;
    subjectName: string;
    termName: string;
    topic: string;
    subTopic?: string;
    duration: string;
    periods: string;
    teacherName: string;
    date?: string;
  };
  /** The class note, in the markdown the model and the editor both use. */
  body: string;
  school: SchoolSettings;
  logoDataUrl?: string;
}

/* ------------------------------------------------------------- letterhead */

function letterhead(
  doc: jsPDF,
  input: LessonNotePdfInput,
  title: string,
): number {
  const { header, school, logoDataUrl } = input;
  let y = MARGIN;

  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, MARGIN, y - 2, 15, 15, undefined, 'FAST');
    } catch {
      /* a bad image costs the crest, never the note */
    }
  }

  const headX = logoDataUrl ? MARGIN + 19 : MARGIN;
  const headW = PAGE_W - MARGIN - headX;

  doc.setFont('times', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...INK);
  const name = (school.name || header.schoolName).toUpperCase();
  if (doc.getTextWidth(name) > headW) doc.setFontSize(14 * (headW / doc.getTextWidth(name)));
  doc.text(name, headX, y + 4);

  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  const address = [school.address, school.city, school.state && `${school.state} State`]
    .filter(Boolean)
    .join(', ');
  if (address) doc.text(doc.splitTextToSize(address, headW)[0] ?? '', headX, y + 9);

  y += logoDataUrl ? 19 : 15;

  doc.setDrawColor(...INK);
  doc.setLineWidth(0.6);
  doc.line(MARGIN, y, PAGE_W - MARGIN, y);
  y += 7;

  doc.setFont('times', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(...BRAND);
  doc.text(title, PAGE_W / 2, y, { align: 'center' });
  y += 7;

  /* ------------------------------------------------------------ the topic */

  doc.setFont('times', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...INK);
  const topic = doc.splitTextToSize(header.topic || 'Untitled', CONTENT_W) as string[];
  topic.forEach((line) => {
    doc.text(line, MARGIN, y);
    y += 6.5;
  });

  if (header.subTopic) {
    doc.setFont('times', 'italic');
    doc.setFontSize(11);
    doc.setTextColor(...MUTED);
    doc.text(doc.splitTextToSize(header.subTopic, CONTENT_W)[0] ?? '', MARGIN, y);
    y += 6;
  }

  y += 1;

  /* -------------------------------------------------------- the facts row */

  const facts: [string, string][] = [
    ['Section', header.section],
    ['Subject', header.subjectName],
    ['Term', header.termName],
    ['Duration', header.duration],
    ['Periods', header.periods],
    ['Teacher', header.teacherName],
  ];

  const columns = 3;
  const cellW = CONTENT_W / columns;

  facts.forEach(([label, value], index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = MARGIN + column * cellW;
    const top = y + row * 10;

    doc.setFont('times', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(label.toUpperCase(), x, top);

    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...INK);
    doc.text(doc.splitTextToSize(value || '-', cellW - 4)[0] ?? '-', x, top + 4.5);
  });

  y += Math.ceil(facts.length / columns) * 10 + 2;

  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.3);
  doc.line(MARGIN, y, PAGE_W - MARGIN, y);

  return y + 7;
}

/* ------------------------------------------------------------------- body */

/** Strip the `**` markers. Bold inside a run is not worth a second font pass. */
function plain(text: string): string {
  return text.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Lay the parsed blocks out, breaking pages where they will not fit.
 *
 * `room` is the only page-break rule in the file and it is deliberately
 * pessimistic: it asks for the space a block needs BEFORE drawing any of it,
 * so a heading can never be orphaned at the foot of a page away from the
 * paragraph it names, and a table row can never be split down the middle.
 */
function renderBlocks(doc: jsPDF, blocks: NoteBlock[], startY: number): number {
  let y = startY;

  const nextPage = () => {
    doc.addPage();
    pdfWatermark(doc);
    y = MARGIN;
  };

  const room = (needed: number) => {
    if (y + needed > BODY_BOTTOM) nextPage();
  };

  blocks.forEach((block) => {
    if (block.kind === 'heading') {
      if (block.level === 3) {
        room(14);
        doc.setFont('times', 'bold');
        doc.setFontSize(11.5);
        doc.setTextColor(...INK);
        y += 3;
        doc.text(plain(block.text), MARGIN, y);
        y += 5.5;
        return;
      }

      room(18);
      y += 4;
      doc.setFont('times', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...BRAND);
      doc.text(plain(block.text).toUpperCase(), MARGIN, y);
      y += 2;
      doc.setDrawColor(...RULE);
      doc.setLineWidth(0.25);
      doc.line(MARGIN, y, PAGE_W - MARGIN, y);
      y += 5;
      return;
    }

    if (block.kind === 'paragraph') {
      doc.setFont('times', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(...BODY);
      const lines = doc.splitTextToSize(plain(block.text), CONTENT_W) as string[];
      lines.forEach((line) => {
        room(6);
        doc.text(line, MARGIN, y);
        y += 5;
      });
      y += 2;
      return;
    }

    if (block.kind === 'list') {
      doc.setFontSize(10.5);
      block.items.forEach((item, index) => {
        const bullet = block.ordered ? `${index + 1}.` : '•';
        const indent = block.ordered ? 8 : 5;
        const lines = doc.splitTextToSize(plain(item), CONTENT_W - indent) as string[];
        room(lines.length * 5 + 2);

        doc.setFont('times', block.ordered ? 'bold' : 'normal');
        doc.setTextColor(...INK);
        doc.text(bullet, MARGIN + 1, y);

        doc.setFont('times', 'normal');
        doc.setTextColor(...BODY);
        lines.forEach((line) => {
          doc.text(line, MARGIN + indent, y);
          y += 5;
        });
        y += 1;
      });
      y += 2;
      return;
    }

    /* ------------------------------------------------------------- table */

    const columns = Math.max(block.head.length, 1);
    /*
     * The step column is narrow and the two activity columns share the rest.
     * Equal thirds put "Step III" on a line of its own and wasted a quarter of
     * the width of every presentation table in the school.
     */
    const widths =
      columns === 3
        ? [CONTENT_W * 0.16, CONTENT_W * 0.42, CONTENT_W * 0.42]
        : Array.from({ length: columns }, () => CONTENT_W / columns);

    const drawRow = (cells: string[], head: boolean) => {
      doc.setFont('times', head ? 'bold' : 'normal');
      doc.setFontSize(head ? 9 : 9.5);

      const wrapped = widths.map(
        (width, index) => doc.splitTextToSize(plain(cells[index] ?? ''), width - 4) as string[],
      );
      const height = Math.max(...wrapped.map((lines) => lines.length)) * 4.4 + 4;

      if (y + height > BODY_BOTTOM) {
        nextPage();
        // The header repeats on the new page, or the second half of a table is
        // three unlabelled columns.
        if (!head) drawRow(block.head, true);
        doc.setFont('times', 'normal');
        doc.setFontSize(9.5);
      }

      let x = MARGIN;
      widths.forEach((width, index) => {
        doc.setDrawColor(...RULE);
        doc.setLineWidth(0.2);
        if (head) {
          doc.setFillColor(242, 242, 242);
          doc.rect(x, y, width, height, 'FD');
        } else {
          doc.rect(x, y, width, height, 'S');
        }

        doc.setTextColor(...(head || index === 0 ? INK : BODY));
        doc.setFont('times', head || index === 0 ? 'bold' : 'normal');
        wrapped[index].forEach((line, lineIndex) => {
          doc.text(line, x + 2, y + 4.6 + lineIndex * 4.4);
        });
        x += width;
      });

      y += height;
    };

    room(24);
    drawRow(block.head, true);
    block.rows.forEach((row) => drawRow(row, false));
    y += 4;
  });

  return y;
}

/* ------------------------------------------------------------- signatures */

function signatures(doc: jsPDF, teacherName: string, y: number): void {
  let top = y + 12;
  if (top > BODY_BOTTOM - 22) {
    doc.addPage();
    pdfWatermark(doc);
    top = MARGIN + 8;
  }

  const half = CONTENT_W / 2 - 6;
  ([
    ['Teacher', teacherName],
    ['Head teacher / HOD', ''],
  ] as [string, string][]).forEach(([role, name], index) => {
    const x = MARGIN + index * (half + 12);
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.3);
    doc.line(x, top + 8, x + half, top + 8);

    doc.setFont('times', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(role.toUpperCase(), x, top + 12);

    if (name) {
      doc.setFont('times', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(...INK);
      doc.text(name, x, top + 16.5);
    }

    doc.setFont('times', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text('Date', x + half - 12, top + 12);
  });
}

/* ------------------------------------------------------------------ build */

export function buildLessonNotePdf(input: LessonNotePdfInput): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setFont('times', 'normal');

  pdfWatermark(doc);
  let y = letterhead(doc, input, 'LESSON NOTE');
  y = renderBlocks(doc, parseNote(input.body), y);
  signatures(doc, input.header.teacherName, y);

  /*
   * THE PLAN IS DELIBERATELY NOT IN HERE.
   *
   * It was, on its own page after the note, and it made a two page document
   * into a three page one whose third page is five lines and two signature
   * rules. A school printing thirteen weeks for forty teachers pays for that
   * page in reams, and it carries nothing the note's own Objectives section
   * does not already carry word for word, because the plan is lifted out of
   * that section rather than written beside it.
   *
   * The plan is a screen, not a document. It exists so the person approving
   * can hold the objectives beside the note, and both of them are on screen
   * when that happens.
   */

  /* ------------------------------------------------------------- footers */

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont('times', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(
      `${input.school.name || input.header.schoolName} · ${input.header.subjectName} · ${input.header.section}`,
      MARGIN,
      FOOTER_Y,
    );
    doc.text(`Page ${page} of ${pages}`, PAGE_W - MARGIN, FOOTER_Y, { align: 'right' });
    pdfFooterMark(doc, FOOTER_Y, 'Prepared with GetSchool');
  }

  return doc;
}

export function lessonNotePdfFilename(header: { subjectName: string; topic: string }): string {
  const bit = (text: string) => text.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
  return `${bit(header.subjectName) || 'lesson'}-${bit(header.topic) || 'note'}-lesson-note.pdf`;
}

export async function saveLessonNotePdf(
  input: Omit<LessonNotePdfInput, 'logoDataUrl'>,
): Promise<SaveOutcome> {
  let logoDataUrl: string | undefined;
  if (input.school.logoURL) {
    const { toDataUrl } = await import('./cloudinary');
    logoDataUrl = (await toDataUrl(input.school.logoURL)) ?? undefined;
  }

  const doc = buildLessonNotePdf({ ...input, logoDataUrl });
  return saveFile(lessonNotePdfFilename(input.header), doc.output('blob'));
}
