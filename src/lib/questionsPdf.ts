/**
 * A test paper as two PDFs: the paper, and the marking scheme.
 *
 * They are separate files on purpose. A single document with the answers
 * marked on it is one careless tap away from being handed to a class, and the
 * teacher who needs the answers needs them at a different moment from the one
 * where they need the paper. Two buttons, two files, no way to confuse them —
 * the marking scheme is watermarked and says so on every page.
 *
 * Laid out the way a Nigerian test paper is laid out: a letterhead, the
 * instruction line, Section A objectives numbered with lettered options, then
 * Section B theory with marks in brackets and ruled space to write in.
 *
 * Times throughout, and it is the same reasoning as the lesson note: a serif
 * face is what a school's own paperwork looks like, and Times is one of the
 * fourteen fonts every PDF reader must have, so the file renders identically on
 * a phone, at a business centre and on a laptop with nothing installed.
 */

import { jsPDF } from 'jspdf';
import { saveFile, type SaveOutcome } from './download';
import type { Question, QuestionSet, SchoolSettings } from '@/types';
import { pdfFooterMark, pdfSchemeStamp, pdfWatermark } from './pdfMark';

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 18;
const CONTENT_W = PAGE_W - MARGIN * 2;
const FOOTER_Y = PAGE_H - 12;

const INK: [number, number, number] = [17, 17, 17];
const MUTED: [number, number, number] = [110, 110, 110];
const RULE: [number, number, number] = [190, 190, 190];

const LETTERS = ['A', 'B', 'C', 'D'];

export interface QuestionPdfInput {
  set: QuestionSet;
  school: SchoolSettings;
  logoDataUrl?: string;
  /** Answers, working space collapsed, watermarked. */
  scheme?: boolean;
  /** Question diagrams, already fetched, keyed by their stored URL. */
  diagrams?: Record<string, Diagram>;
}

export interface Diagram {
  data: string;
  /** Natural size in pixels, for the aspect ratio. */
  w: number;
  h: number;
}

function split(questions: Question[]) {
  return {
    objectives: questions.filter((q): q is Extract<Question, { kind: 'objective' }> => q.kind === 'objective'),
    theory: questions.filter((q): q is Extract<Question, { kind: 'theory' }> => q.kind === 'theory'),
  };
}

export function buildQuestionPdf({ set, school, logoDataUrl, scheme = false, diagrams = {} }: QuestionPdfInput): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setFont('times', 'normal');

  const { objectives, theory } = split(set.questions);
  const totalMarks = objectives.length + theory.reduce((sum, q) => sum + q.marks, 0);

  let y = MARGIN;

  /* ------------------------------------------------------------- letterhead */

  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, MARGIN, y - 2, 15, 15, undefined, 'FAST');
    } catch {
      /* a bad image costs the logo, never the paper */
    }
  }

  const headX = logoDataUrl ? MARGIN + 19 : MARGIN;
  const headW = PAGE_W - MARGIN - headX;

  doc.setFont('times', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...INK);
  const name = school.name.toUpperCase();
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

  /* ------------------------------------------------------------------ title */

  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...INK);
  const examTitle = (set.examTitle?.trim() || `${set.termName} Test`).toUpperCase();
  doc.text(examTitle, PAGE_W / 2, y, { align: 'center' });
  y += 6;
  if (scheme) {
    doc.setFontSize(10.5);
    doc.text('MARKING SCHEME', PAGE_W / 2, y, { align: 'center' });
    y += 5.5;
  }

  doc.setFontSize(11);
  doc.text(`${set.subjectName.toUpperCase()} · ${set.section.toUpperCase()}`, PAGE_W / 2, y, {
    align: 'center',
  });
  y += 5.5;

  doc.setFont('times', 'italic');
  doc.setFontSize(10.5);
  doc.setTextColor(...MUTED);
  doc.text(set.topic, PAGE_W / 2, y, { align: 'center' });
  y += 8;

  /* --------------------------------------------------------- name and marks */

  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(...INK);

  if (!scheme) {
    // The two lines every Nigerian paper opens with.
    doc.text('NAME:', MARGIN, y);
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.25);
    doc.line(MARGIN + 16, y + 0.8, MARGIN + 108, y + 0.8);

    doc.text('CLASS:', MARGIN + 114, y);
    doc.line(MARGIN + 132, y + 0.8, PAGE_W - MARGIN, y + 0.8);
    y += 9;
  }

  doc.setFont('times', 'bold');
  doc.text(`Total: ${totalMarks} marks`, MARGIN, y);
  doc.setFont('times', 'normal');
  doc.setTextColor(...MUTED);
  doc.text(
    `Time allowed: ${set.duration?.trim() || '______________'}`,
    PAGE_W - MARGIN,
    y,
    { align: 'right' },
  );
  y += 7;

  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.3);
  doc.line(MARGIN, y, PAGE_W - MARGIN, y);
  y += 7;

  /** Start a new page when the next block will not fit above the footer. */
  const room = (needed: number) => {
    if (y + needed < FOOTER_Y - 8) return;
    doc.addPage();
    y = MARGIN;
  };

  /** A question's diagram under its stem, at most 90 × 60 mm, ratio kept. */
  const drawDiagram = (url?: string | null) => {
    const pic = url ? diagrams[url] : undefined;
    if (!pic || !pic.w || !pic.h) return;
    const scale = Math.min(90 / pic.w, 60 / pic.h);
    const w = pic.w * scale;
    const h = pic.h * scale;
    room(h + 4);
    try {
      doc.addImage(pic.data, 'PNG', MARGIN + 6, y, w, h, undefined, 'FAST');
      y += h + 4;
    } catch {
      /* a broken picture costs the picture, never the paper */
    }
  };

  /* -------------------------------------------------------------- section A */

  if (objectives.length) {
    doc.setFont('times', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...INK);
    doc.text(`SECTION A: OBJECTIVES (${objectives.length} mark${objectives.length === 1 ? '' : 's'})`, MARGIN, y);
    y += 5;

    doc.setFont('times', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(...MUTED);
    doc.text(
      scheme ? 'The correct option is marked.' : 'Choose the correct option. Circle A, B, C or D.',
      MARGIN,
      y,
    );
    y += 6;

    objectives.forEach((question, index) => {
      doc.setFont('times', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(...INK);

      const stem = doc.splitTextToSize(`${index + 1}.  ${question.text}`, CONTENT_W) as string[];
      room(stem.length * 5 + 14);
      doc.text(stem, MARGIN, y);
      y += stem.length * 5 + 1;
      drawDiagram(question.imageUrl);
      room(22);
      doc.setFont('times', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(...INK);

      /*
       * Two options to a line where they are short, one where they are not.
       * A four-option question that takes four lines when it could take two is
       * a paper that runs to five pages instead of three, and a school pays for
       * every one of them at the business centre.
       */
      const longest = Math.max(...question.options.map((o) => doc.getTextWidth(o)));
      const twoUp = longest < CONTENT_W / 2 - 14;

      question.options.forEach((option, letter) => {
        const correct = scheme && letter === question.answer;
        const col = twoUp ? letter % 2 : 0;
        const row = twoUp ? Math.floor(letter / 2) : letter;
        const x = MARGIN + 6 + col * (CONTENT_W / 2);
        const lineY = y + row * 5;

        doc.setFont('times', correct ? 'bold' : 'normal');
        doc.text(`${LETTERS[letter]}.`, x, lineY);
        doc.text(doc.splitTextToSize(option, CONTENT_W / (twoUp ? 2 : 1) - 20)[0] ?? option, x + 6, lineY);

        if (correct) {
          // A rule under the right one. Unmistakable in black and white, which
          // is how this will be photocopied.
          doc.setDrawColor(...INK);
          doc.setLineWidth(0.4);
          doc.line(x, lineY + 1.2, x + 6 + doc.getTextWidth(option), lineY + 1.2);
        }
      });

      y += (twoUp ? 2 : 4) * 5 + 3;
    });

    y += 3;
  }

  /* -------------------------------------------------------------- section B */

  if (theory.length) {
    room(20);
    doc.setFont('times', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...INK);
    doc.text(
      `SECTION B: THEORY (${theory.reduce((sum, q) => sum + q.marks, 0)} marks)`,
      MARGIN,
      y,
    );
    y += 5;

    doc.setFont('times', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(...MUTED);
    doc.text(scheme ? 'What a full-mark answer contains.' : 'Answer all questions.', MARGIN, y);
    y += 6;

    theory.forEach((question, index) => {
      doc.setFont('times', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(...INK);

      const stem = doc.splitTextToSize(
        `${index + 1}.  ${question.text}   (${question.marks} marks)`,
        CONTENT_W,
      ) as string[];

      if (scheme) {
        const answer = doc.splitTextToSize(question.answer, CONTENT_W - 8) as string[];
        room(stem.length * 5 + answer.length * 5 + 8);
        doc.text(stem, MARGIN, y);
        y += stem.length * 5 + 2;
        drawDiagram(question.imageUrl);

        doc.setFont('times', 'italic');
        doc.setTextColor(...MUTED);
        doc.text(answer, MARGIN + 8, y);
        y += answer.length * 5 + 5;
      } else {
        // Ruled space to write in, sized by the marks: roughly a line per mark.
        const lines = Math.min(Math.max(question.marks, 2), 8);
        room(stem.length * 5 + lines * 7 + 6);
        doc.text(stem, MARGIN, y);
        y += stem.length * 5 + 4;
        drawDiagram(question.imageUrl);
        room(lines * 7 + 4);

        doc.setDrawColor(...RULE);
        doc.setLineWidth(0.2);
        for (let line = 0; line < lines; line += 1) {
          doc.line(MARGIN + 4, y + line * 7, PAGE_W - MARGIN, y + line * 7);
        }
        y += lines * 7 + 4;
      }
    });
  }

  /* ------------------------------------------------------ footer, watermark */

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);

    /*
     * The GetSchool mark — the same three quiet diagonals the lesson note
     * carries, from `pdfMark.ts`. It used to be one 72pt word across the
     * middle of a page pupils write their answers on.
     */
    pdfWatermark(doc);

    /*
     * NOT the same treatment. The scheme stamp is a safety label, not
     * branding: a teacher at a photocopier with two similar stacks of A4
     * has about a second to tell them apart, so this one stays loud.
     */
    if (scheme) pdfSchemeStamp(doc);

    doc.setFont('times', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(
      scheme
        ? `${school.name} · ${set.subjectName} · MARKING SCHEME · NOT FOR PUPILS`
        : `${school.name} · ${set.subjectName} · ${set.section}`,
      MARGIN,
      FOOTER_Y,
    );
    doc.text(`Page ${page} of ${pages}`, PAGE_W - MARGIN, FOOTER_Y, { align: 'right' });
    pdfFooterMark(doc, FOOTER_Y + 4, 'Set on GetSchool · getschool.app');
  }

  return doc;
}

export function questionPdfFilename(set: QuestionSet, scheme: boolean): string {
  const bit = (text: string) => text.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
  return `${bit(set.subjectName)}-${bit(set.examTitle ?? '') ? `${bit(set.examTitle ?? '')}-` : ''}${bit(set.topic) || 'test'}${scheme ? '-marking-scheme' : '-question-paper'}.pdf`;
}

export async function saveQuestionPdf(input: {
  set: QuestionSet;
  school: SchoolSettings;
  scheme?: boolean;
}): Promise<SaveOutcome> {
  let logoDataUrl: string | undefined;
  if (input.school.logoURL) {
    const { toDataUrl } = await import('./cloudinary');
    logoDataUrl = (await toDataUrl(input.school.logoURL)) ?? undefined;
  }

  /*
   * Each diagram fetched as a PNG (jsPDF reads PNG and JPEG, not the WebP
   * Cloudinary would otherwise pick) and measured, so it prints at its own
   * shape. One that will not load is simply left off.
   */
  const diagrams: Record<string, Diagram> = {};
  const urls = [...new Set(input.set.questions.map((q) => q.imageUrl).filter((u): u is string => Boolean(u)))];
  const { toDataUrl } = await import('./cloudinary');
  await Promise.all(
    urls.map(async (url) => {
      const png = url.includes('/upload/') ? url.replace('/upload/', '/upload/f_png,w_1000,c_limit/') : url;
      const data = await toDataUrl(png);
      if (!data) return;
      const size = await new Promise<{ w: number; h: number } | null>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => resolve(null);
        img.src = data;
      });
      if (size) diagrams[url] = { data, ...size };
    }),
  );

  const doc = buildQuestionPdf({ ...input, logoDataUrl, diagrams });
  return saveFile(questionPdfFilename(input.set, Boolean(input.scheme)), doc.output('blob'));
}
