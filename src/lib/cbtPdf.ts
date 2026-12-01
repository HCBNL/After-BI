/**
 * The two pieces of paper CBT runs on.
 *
 *   PIN slips     one list for the invigilator (admission number, name, PIN),
 *                 then the same rows as cut-out slips, one per pupil.
 *   Score sheet   admission number, name, score — in exactly the order the
 *                 score-entry grid lists the class, so the teacher types
 *                 straight down a column. See `src/lib/rosterOrder.ts`.
 *
 * Times, like every other paper this app prints: one of the fourteen fonts
 * every PDF reader has, so the business-centre printer draws what the office
 * saw on screen.
 */

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { saveFile, type SaveOutcome } from './download';
import type { ExamSitting, SchoolSettings, SittingPin } from '@/types';
import { pdfFooterMark } from './pdfMark';

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 16;
const INK: [number, number, number] = [17, 17, 17];
const MUTED: [number, number, number] = [110, 110, 110];

const DAY = new Intl.DateTimeFormat('en-NG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const TIME = new Intl.DateTimeFormat('en-NG', { hour: 'numeric', minute: '2-digit', hour12: true });

export function sittingWindow(sitting: Pick<ExamSitting, 'opensAt' | 'closesAt'>): string {
  const opens = new Date(sitting.opensAt);
  const closes = new Date(sitting.closesAt);
  const sameDay = opens.toDateString() === closes.toDateString();
  return sameDay
    ? `${DAY.format(opens)}, ${TIME.format(opens)} – ${TIME.format(closes)}`
    : `${DAY.format(opens)} ${TIME.format(opens)} – ${DAY.format(closes)} ${TIME.format(closes)}`;
}

async function logoFor(school: SchoolSettings): Promise<string | undefined> {
  if (!school.logoURL) return undefined;
  try {
    const { toDataUrl } = await import('./cloudinary');
    return (await toDataUrl(school.logoURL)) ?? undefined;
  } catch {
    return undefined;
  }
}

/** School name and address across the top. Returns the y it finished at. */
function letterhead(doc: jsPDF, school: SchoolSettings, logo?: string): number {
  let y = MARGIN;
  if (logo) {
    try {
      doc.addImage(logo, MARGIN, y - 2, 14, 14, undefined, 'FAST');
    } catch {
      /* a bad image costs the crest, never the sheet */
    }
  }
  const x = logo ? MARGIN + 18 : MARGIN;
  const w = PAGE_W - MARGIN - x;
  doc.setFont('times', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...INK);
  const name = (school.name || 'School').toUpperCase();
  if (doc.getTextWidth(name) > w) doc.setFontSize(14 * (w / doc.getTextWidth(name)));
  doc.text(name, x, y + 4);

  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  const address = [school.address, school.city, school.state && `${school.state} State`].filter(Boolean).join(', ');
  if (address) doc.text(doc.splitTextToSize(address, w)[0] ?? '', x, y + 9);

  y += logo ? 17 : 13;
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.5);
  doc.line(MARGIN, y, PAGE_W - MARGIN, y);
  return y + 7;
}

/**
 * The footer, and the one line that says where this came from.
 *
 * `mark` is off for the PIN slips. They are cut into strips and handed to
 * children one at a time, so a strip is a few centimetres of paper with a
 * name and a code on it; anything else printed there is in the way. The
 * score sheet is a full page that circulates among staff and gets
 * photocopied, which is exactly the document the address belongs on.
 */
function footer(doc: jsPDF, left: string, mark = true) {
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont('times', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(left, MARGIN, PAGE_H - 9);
    doc.text(`Page ${page} of ${pages}`, PAGE_W - MARGIN, PAGE_H - 9, { align: 'right' });
    if (mark) pdfFooterMark(doc, PAGE_H - 9, 'Set on GetSchool · getschool.app');
  }
}

const bit = (text: string) => text.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');

/* ------------------------------------------------------------- PIN slips */

export interface SlipInput {
  sitting: ExamSitting;
  pins: SittingPin[];
  school: SchoolSettings;
  /** The address pupils type or the lab computers open. */
  url: string;
  /** Printed as it is shown on the class list, e.g. an alias. */
  classLabel: string;
  logo?: string;
}

export function buildSlipsPdf({ sitting, pins, school, url, classLabel, logo }: SlipInput): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setFont('times', 'normal');

  /* The invigilator's list. */
  let y = letterhead(doc, school, logo);
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...INK);
  doc.text('CBT SIGN-IN LIST — KEEP THIS COPY', PAGE_W / 2, y, { align: 'center' });
  y += 6;
  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  doc.text(`${sitting.subjectName} · ${classLabel} · ${sitting.termName}`, PAGE_W / 2, y, { align: 'center' });
  y += 5;
  doc.setTextColor(...MUTED);
  doc.text(`${sittingWindow(sitting)} · ${sitting.durationMinutes} minutes each · ${url}`, PAGE_W / 2, y, {
    align: 'center',
  });
  y += 5;

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN, bottom: 16 },
    head: [['S/N', 'Admission No.', 'Name', 'PIN']],
    body: pins.map((p, i) => [String(i + 1), p.admissionNo, p.studentName, p.pin]),
    styles: { font: 'times', fontSize: 10.5, textColor: INK, cellPadding: 1.8, lineColor: [200, 200, 200], lineWidth: 0.2 },
    headStyles: { fillColor: [235, 235, 235], textColor: INK, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 12, halign: 'right' },
      1: { cellWidth: 38 },
      3: { cellWidth: 22, halign: 'center', fontStyle: 'bold', font: 'courier' },
    },
    theme: 'grid',
  });

  /* The slips: two across, six down, dashed to cut. */
  const COLS = 2;
  const ROWS = 6;
  const slipW = (PAGE_W - MARGIN * 2) / COLS;
  const slipH = (PAGE_H - MARGIN * 2) / ROWS;

  pins.forEach((p, i) => {
    const onPage = i % (COLS * ROWS);
    if (onPage === 0) doc.addPage();
    const col = onPage % COLS;
    const row = Math.floor(onPage / COLS);
    const x = MARGIN + col * slipW;
    const top = MARGIN + row * slipH;

    doc.setLineDashPattern([1.2, 1.2], 0);
    doc.setDrawColor(160, 160, 160);
    doc.setLineWidth(0.2);
    doc.rect(x, top, slipW, slipH);
    doc.setLineDashPattern([], 0);

    const pad = 4;
    const inner = slipW - pad * 2;
    doc.setFont('times', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text(doc.splitTextToSize((school.shortName || school.name || '').toUpperCase(), inner)[0] ?? '', x + pad, top + 6);

    doc.setFont('times', 'normal');
    doc.setFontSize(8.5);
    doc.text(doc.splitTextToSize(`${sitting.subjectName} · ${classLabel} · ${sittingWindow(sitting)}`, inner)[0] ?? '', x + pad, top + 10.5);

    doc.setFont('times', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(...INK);
    doc.text(doc.splitTextToSize(p.studentName, inner)[0] ?? '', x + pad, top + 17);

    doc.setFont('times', 'normal');
    doc.setFontSize(9.5);
    doc.text(`Admission No.  ${p.admissionNo}`, x + pad, top + 22.5);

    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text('PIN', x + pad, top + 30);
    doc.setFont('courier', 'bold');
    doc.setFontSize(20);
    doc.setTextColor(...INK);
    doc.text(p.pin.split('').join(' '), x + pad + 9, top + 31);

    /* The address on a line of its own, shrunk to fit rather than cut: a
       truncated address is one a pupil cannot type. */
    doc.setFont('times', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text('Keep your PIN to yourself. Sign in at:', x + pad, top + slipH - 8.5);
    doc.setFont('courier', 'normal');
    let size = 8.5;
    doc.setFontSize(size);
    while (doc.getTextWidth(url) > inner && size > 5.5) {
      size -= 0.25;
      doc.setFontSize(size);
    }
    doc.setTextColor(...INK);
    doc.text(url, x + pad, top + slipH - 4.5);
  });

  footer(doc, `${school.name} · ${sitting.subjectName} · ${classLabel} · CBT PINs · CONFIDENTIAL`, false);
  return doc;
}

export async function saveSlipsPdf(input: Omit<SlipInput, 'logo'>): Promise<SaveOutcome> {
  const doc = buildSlipsPdf({ ...input, logo: await logoFor(input.school) });
  return saveFile(`${bit(input.sitting.subjectName)}-${bit(input.classLabel)}-cbt-pins.pdf`, doc.output('blob'));
}

/* ----------------------------------------------------------- score sheet */

export interface SheetRow {
  admissionNo: string;
  name: string;
  /** Printed as is: "34", "34*", "ABS". */
  score: string;
}

export interface SheetInput {
  sitting: ExamSitting;
  school: SchoolSettings;
  classLabel: string;
  rows: SheetRow[];
  /** What the Score column is out of, as printed in its heading. */
  outOf: number;
  /** A line saying the scores were rescaled, when they were. */
  scaleNote?: string;
  /** Pupils who sat but are no longer on this class's roll — listed after, apart. */
  extra?: SheetRow[];
  anyPending: boolean;
  logo?: string;
}

export function buildScoreSheetPdf(input: SheetInput): jsPDF {
  const { sitting, school, classLabel, rows, outOf, scaleNote, extra = [], anyPending, logo } = input;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setFont('times', 'normal');

  let y = letterhead(doc, school, logo);
  doc.setFont('times', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...INK);
  doc.text('CBT SCORE SHEET', PAGE_W / 2, y, { align: 'center' });
  y += 6;
  doc.setFontSize(11);
  doc.text(`${sitting.subjectName.toUpperCase()} · ${classLabel.toUpperCase()}`, PAGE_W / 2, y, { align: 'center' });
  y += 5.5;
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  doc.text(`${sitting.termName} · ${sittingWindow(sitting)}${sitting.topic ? ` · ${sitting.topic}` : ''}`, PAGE_W / 2, y, {
    align: 'center',
    maxWidth: PAGE_W - MARGIN * 2,
  });
  y += 5;
  if (scaleNote) {
    doc.text(scaleNote, PAGE_W / 2, y, { align: 'center' });
    y += 5;
  }

  const table = (startY: number, body: SheetRow[], offset = 0) =>
    autoTable(doc, {
      startY,
      margin: { left: MARGIN, right: MARGIN, bottom: 22 },
      head: [['S/N', 'Admission No.', 'Name', `Score (/${outOf})`]],
      body: body.map((r, i) => [String(offset + i + 1), r.admissionNo, r.name, r.score]),
      styles: { font: 'times', fontSize: 11, textColor: INK, cellPadding: 2, lineColor: [190, 190, 190], lineWidth: 0.2 },
      headStyles: { fillColor: [235, 235, 235], textColor: INK, fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 12, halign: 'right' },
        1: { cellWidth: 40 },
        3: { cellWidth: 28, halign: 'center', fontStyle: 'bold' },
      },
      theme: 'grid',
    });

  table(y + 1, rows);
  // jspdf-autotable leaves where it finished on the document.
  let after = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;

  if (extra.length) {
    after += 8;
    doc.setFont('times', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...INK);
    doc.text('Sat this paper but no longer on this class’s roll', MARGIN, after);
    table(after + 2, extra);
    after = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? after;
  }

  if (after > PAGE_H - 50) {
    doc.addPage();
    after = MARGIN;
  }
  after += 7;
  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  const notes = [
    `Listed in the same order as the ${classLabel} score entry sheet — type straight down the column.`,
    'ABS — did not sign in to this sitting.',
    anyPending ? '* — theory answered but not yet marked; the figure is objectives plus any theory already marked.' : '',
  ].filter(Boolean);
  for (const note of notes) {
    doc.text(note, MARGIN, after);
    after += 4.5;
  }

  after += 8;
  doc.setTextColor(...INK);
  doc.setFontSize(10);
  doc.text('Teacher: ______________________________', MARGIN, after);
  doc.text('Date: ________________', PAGE_W - MARGIN, after, { align: 'right' });

  footer(doc, `${school.name} · ${sitting.subjectName} · ${classLabel} · CBT score sheet`);
  return doc;
}

export async function saveScoreSheetPdf(input: Omit<SheetInput, 'logo'>): Promise<SaveOutcome> {
  const doc = buildScoreSheetPdf({ ...input, logo: await logoFor(input.school) });
  return saveFile(`${bit(input.sitting.subjectName)}-${bit(input.classLabel)}-cbt-scores.pdf`, doc.output('blob'));
}
