/**
 * School fees on paper.
 *
 *   Statement      one pupil, one term: the fee items, any discount, every
 *                  payment with its receipt number, and the balance. What the
 *                  office prints and hands to a parent, and what the parent can
 *                  download from their own portal.
 *   Class accounts every pupil in a class, in register order, with totals.
 *   Day book       the payments received between two dates, with totals by
 *                  channel, for the proprietor or the accountant.
 *
 * Times and plain ASCII, like every other paper this app prints: jsPDF's Times
 * has no naira sign and no typographic minus, so amounts read "N125,000".
 */

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { saveFile, type SaveOutcome } from './download';
import { CHANNEL_LABEL, groupAccountNumber, hasBankDetails, money, STATUS_LABEL, type FeeStanding } from './fees';
import type { FeeSchedule, FeeRecord, Payment, SchoolSettings } from '@/types';

const PAGE_W = 210;
const PAGE_H = 297;
const M = 16;
const INK: [number, number, number] = [17, 17, 17];
const MUTED: [number, number, number] = [110, 110, 110];
const TABLE = {
  styles: { font: 'times', fontSize: 10, textColor: INK, cellPadding: 1.8, lineColor: [200, 200, 200] as [number, number, number], lineWidth: 0.2 },
  headStyles: { fillColor: [235, 235, 235] as [number, number, number], textColor: INK, fontStyle: 'bold' as const },
  footStyles: { fillColor: [245, 245, 245] as [number, number, number], textColor: INK, fontStyle: 'bold' as const },
  theme: 'grid' as const,
};

const DATE = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'long', year: 'numeric' });
const day = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? DATE.format(new Date(`${iso.slice(0, 10)}T12:00:00`)) : iso);
/** ₦ and − are not in Times. */
const n = (v: number) => money(v).replace('₦', 'N').replace('−', '-');
const ascii = (s: string) => s.replace(/[—–]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"');

function letterhead(doc: jsPDF, school: SchoolSettings, title: string, logo?: string): number {
  let y = M;
  if (logo) {
    try {
      doc.addImage(logo, M, y - 2, 14, 14, undefined, 'FAST');
    } catch {
      /* a bad image costs the crest, never the page */
    }
  }
  const x = logo ? M + 18 : M;

  /*
   * TWO COLUMNS, BECAUSE THE RIGHT-HAND HALF WAS EMPTY.
   *
   * Everything used to be set flush left: crest, name, address, phone — all
   * inside the left two-thirds, with the top-right quarter of every sheet the
   * school sends out left blank. On a letterhead that reads as unfinished
   * rather than as restraint, and it is the half of the page a reader's eye
   * goes to for "how do I reach these people".
   *
   * So the identity stays on the left (crest, name, the postal address) and
   * the ways to reach the school go on the right, set right-aligned against
   * the margin: telephone, e-mail, website. Each line is drawn only if the
   * school has filled it in, and the rule below is the full width either way,
   * so a school with nothing but a name still gets a clean letterhead rather
   * than a gap where something was supposed to be.
   */
  const contact = [
    (school.phone ?? []).filter(Boolean).join(', '),
    school.email,
    school.website,
  ].filter((line): line is string => Boolean(line && line.trim()));

  /* The name may run under the contact block, so it is measured against the
     width that is actually free rather than the whole page. */
  const contactW = contact.length ? 62 : 0;
  const w = PAGE_W - M - x - (contactW ? contactW + 6 : 0);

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
  let leftY = y + 9;
  if (address) {
    for (const line of (doc.splitTextToSize(ascii(address), w) as string[]).slice(0, 2)) {
      doc.text(line, x, leftY);
      leftY += 4;
    }
  }
  let rightY = y + 9;
  for (const line of contact) {
    doc.text(ascii(line), PAGE_W - M, rightY, { align: 'right' });
    rightY += 4;
  }
  y = Math.max(y + 17, leftY + 1, rightY + 1);
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.5);
  doc.line(M, y, PAGE_W - M, y);
  y += 8;
  doc.setFont('times', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...INK);
  doc.text(title, PAGE_W / 2, y, { align: 'center' });
  return y + 7;
}

function footer(doc: jsPDF, left: string) {
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont('times', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(ascii(left), M, PAGE_H - 9);
    doc.text(`Page ${page} of ${pages}`, PAGE_W - M, PAGE_H - 9, { align: 'right' });
  }
}

const lastY = (doc: jsPDF) => (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? M;

/** Any stored image as a data URL. A failure costs the image, never the page. */
async function image(url?: string): Promise<string | undefined> {
  if (!url) return undefined;
  try {
    const { toDataUrl } = await import('./cloudinary');
    return (await toDataUrl(url)) ?? undefined;
  } catch {
    return undefined;
  }
}

async function crest(school: SchoolSettings): Promise<string | undefined> {
  return image(school.logoURL);
}

const slug = (s: string) => s.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
const printed = () => `Printed ${DATE.format(new Date())} from GetSchool`;

/* ---------------------------------------------------------------- statement */

export interface StatementInput {
  school: SchoolSettings;
  pupil: { name: string; admissionNo?: string };
  className: string;
  termName: string;
  schedule: FeeSchedule | null;
  account: FeeRecord | null;
  standing: FeeStanding;
  payments: Payment[];
  logo?: string;
  /** The principal's signature, as a data URL. Set in Settings -> School. */
  signature?: string;
}

export function buildStatementPdf(input: StatementInput): jsPDF {
  const { school, pupil, className, termName, schedule, account, standing, payments, logo, signature } = input;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  let y = letterhead(doc, school, 'SCHOOL FEES STATEMENT', logo);

  const row = (label: string, value: string) => {
    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...MUTED);
    doc.text(label, M, y);
    doc.setFont('times', 'bold');
    doc.setTextColor(...INK);
    doc.text(ascii(value), M + 36, y);
    y += 6;
  };
  row('Pupil', pupil.name);
  if (pupil.admissionNo) row('Admission no.', pupil.admissionNo);
  row('Class', className);
  row('Term', termName);
  row('Date', DATE.format(new Date()));
  y += 2;

  const items = schedule?.items ?? [];
  const body: string[][] = items.map((item) => [ascii(item.label), n(item.amount)]);
  if (standing.discount > 0) {
    body.push([`Less discount${account?.discountNote ? ` (${ascii(account.discountNote)})` : ''}`, `- ${n(standing.discount)}`]);
  }
  autoTable(doc, {
    ...TABLE,
    startY: y,
    margin: { left: M, right: M, bottom: 18 },
    head: [['Fees for the term', 'Amount']],
    body: body.length ? body : [['No fees have been set for this class this term', '']],
    foot: [['Total payable', n(standing.payable)]],
    columnStyles: { 1: { halign: 'right', cellWidth: 45 } },
  });
  y = lastY(doc) + 7;

  autoTable(doc, {
    ...TABLE,
    startY: y,
    margin: { left: M, right: M, bottom: 18 },
    head: [['Date paid', 'Receipt', 'Paid by', 'Amount']],
    body: payments.length
      ? payments.map((p) => [
          day(p.paidAt),
          p.status === 'reversed' ? `${p.reference} (reversed)` : p.reference,
          CHANNEL_LABEL[p.channel],
          p.status === 'reversed' ? `(${n(p.amount)})` : n(p.amount),
        ])
      : [['No payment recorded yet', '', '', '']],
    foot: [['', '', 'Total paid', n(standing.paid)]],
    columnStyles: { 3: { halign: 'right', cellWidth: 45 } },
  });
  y = lastY(doc) + 9;

  /* The answer, set large, because it is the line a parent reads first. */
  doc.setFillColor(245, 245, 245);
  doc.roundedRect(M, y, PAGE_W - M * 2, 18, 2, 2, 'F');
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  doc.text(standing.balance < 0 ? 'Paid ahead' : 'Balance to pay', M + 4, y + 7);
  doc.setFont('times', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...INK);
  doc.text(n(Math.abs(standing.balance)), M + 4, y + 14.5);
  doc.setFontSize(10.5);
  doc.text(STATUS_LABEL[standing.status], PAGE_W - M - 4, y + 7, { align: 'right' });
  if (schedule?.dueDate && standing.balance > 0) {
    doc.setFont('times', 'normal');
    doc.text(`${standing.overdue ? 'Was due' : 'Due'} ${day(schedule.dueDate)}`, PAGE_W - M - 4, y + 14.5, { align: 'right' });
  }
  y += 30;

  /* ------------------------------------------------------ where to pay it */
  /*
   * The account, printed under the balance and nowhere else on this sheet.
   *
   * This is the question the statement raises and never answered: a parent
   * reads "Balance to pay N17,000" and then has to telephone the school to
   * find out where to send it. The number they are read down the phone is the
   * one thing on this whole transaction that must be transcribed by hand, and
   * it is ten digits long.
   *
   * Drawn only when all three fields are set — see `hasBankDetails` — so a
   * school that takes cash gets no empty box, and only while something is
   * still owed, because a parent who has paid in full does not need telling
   * where to pay. The number is grouped 0123 456 789 for reading aloud.
   */
  if (hasBankDetails(school.bank) && standing.balance > 0) {
    const bank = school.bank;
    const boxH = bank.instructions?.trim() ? 27 : 22;
    doc.setDrawColor(...MUTED);
    doc.setLineWidth(0.2);
    doc.roundedRect(M, y, PAGE_W - M * 2, boxH, 2, 2, 'S');
    doc.setFont('times', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text('WHERE TO PAY', M + 4, y + 6);

    doc.setFont('times', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...INK);
    doc.text(ascii(groupAccountNumber(bank.accountNumber)), M + 4, y + 13.5);
    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.text(ascii(`${bank.accountName}  ·  ${bank.bankName}`), M + 4, y + 19);
    if (bank.instructions?.trim()) {
      doc.setFont('times', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(...MUTED);
      doc.text(
        (doc.splitTextToSize(ascii(bank.instructions), PAGE_W - M * 2 - 8) as string[])[0] ?? '',
        M + 4,
        y + 24,
      );
    }
    y += boxH + 10;
  }

  /* ------------------------------------------------------- who issued it */
  /*
   * Two ruled lines rather than a row of underscores.
   *
   * The old version printed "Bursar: ______ Signature / stamp: ______" as a
   * single string, so the two blanks were whatever width that many underscores
   * happened to be and the whole line sat left of centre. These are drawn,
   * so they are the same width on every statement, and the principal's
   * signature is dropped onto the right-hand one when the school has uploaded
   * it in Settings.
   */
  const signW = 62;
  if (signature) {
    try {
      doc.addImage(signature, PAGE_W - M - signW + 2, y - 11, signW - 6, 10, undefined, 'FAST');
    } catch {
      /* an unreadable signature leaves the line to be signed by hand */
    }
  }
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.3);
  doc.line(M, y, M + signW, y);
  doc.line(PAGE_W - M - signW, y, PAGE_W - M, y);
  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text('Bursar', M, y + 4.5);
  doc.text(ascii(school.principalName?.trim() || 'Signature / stamp'), PAGE_W - M - signW, y + 4.5);

  footer(doc, `${pupil.name} - ${termName} fees statement. ${printed()}`);
  return doc;
}

export async function saveStatementPdf(input: Omit<StatementInput, 'logo' | 'signature'>): Promise<SaveOutcome> {
  /* The crest and the signature together: a parent on a slow connection waits
     for the slower of the two rather than for both in turn. */
  const [logo, signature] = await Promise.all([crest(input.school), image(input.school.principalSignatureURL)]);
  const doc = buildStatementPdf({ ...input, logo, signature });
  return saveFile(`Fees-${slug(input.pupil.name)}-${slug(input.termName)}.pdf`, doc.output('blob'));
}

/* ----------------------------------------------------------- class accounts */

export interface ClassFeesLine {
  admissionNo: string;
  name: string;
  standing: FeeStanding;
}

export interface ClassFeesInput {
  school: SchoolSettings;
  /** As printed: the class's nickname if it has one. Never stored. */
  classTitle: string;
  termName: string;
  lines: ClassFeesLine[];
  logo?: string;
}

export function buildClassFeesPdf({ school, classTitle, termName, lines, logo }: ClassFeesInput): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  let y = letterhead(doc, school, 'SCHOOL FEES: CLASS ACCOUNTS', logo);
  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(...INK);
  doc.text(ascii(`${classTitle} - ${termName} - as at ${DATE.format(new Date())}`), PAGE_W / 2, y, { align: 'center' });
  y += 5;

  const sum = (pick: (s: FeeStanding) => number) => lines.reduce((t, l) => t + pick(l.standing), 0);
  autoTable(doc, {
    ...TABLE,
    startY: y,
    margin: { left: M, right: M, bottom: 18 },
    styles: { ...TABLE.styles, fontSize: 9 },
    head: [['S/N', 'Adm. No.', 'Name', 'Payable', 'Paid', 'Balance', 'Status']],
    body: lines.map((l, i) => [
      String(i + 1),
      l.admissionNo,
      ascii(l.name),
      n(l.standing.payable),
      n(l.standing.paid),
      l.standing.balance > 0 ? n(l.standing.balance) : l.standing.status === 'no-fees' ? '-' : 'Cleared',
      l.standing.overdue ? 'Overdue' : STATUS_LABEL[l.standing.status],
    ]),
    foot: [['', '', `${lines.length} pupils`, n(sum((s) => s.payable)), n(sum((s) => s.paid)), n(sum((s) => Math.max(0, s.balance))), '']],
    columnStyles: {
      0: { cellWidth: 10, halign: 'right' },
      1: { cellWidth: 24 },
      3: { halign: 'right', cellWidth: 24 },
      4: { halign: 'right', cellWidth: 24 },
      5: { halign: 'right', cellWidth: 24 },
      6: { cellWidth: 20 },
    },
  });
  footer(doc, `${classTitle} - ${termName} class accounts. ${printed()}`);
  return doc;
}

export async function saveClassFeesPdf(input: Omit<ClassFeesInput, 'logo'>): Promise<SaveOutcome> {
  const doc = buildClassFeesPdf({ ...input, logo: await crest(input.school) });
  return saveFile(`Fees-${slug(input.classTitle)}-${slug(input.termName)}.pdf`, doc.output('blob'));
}

/* ------------------------------------------------------------------ day book */

export interface DayBookInput {
  school: SchoolSettings;
  from: string;
  to: string;
  payments: (Payment & { classLabel?: string })[];
  logo?: string;
}

export function buildDayBookPdf({ school, from, to, payments, logo }: DayBookInput): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  let y = letterhead(doc, school, 'SCHOOL FEES RECEIVED', logo);
  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(...INK);
  doc.text(from === to ? day(from) : `${day(from)} to ${day(to)}`, PAGE_W / 2, y, { align: 'center' });
  y += 5;

  const good = payments.filter((p) => p.status === 'recorded');
  const total = good.reduce((t, p) => t + p.amount, 0);
  autoTable(doc, {
    ...TABLE,
    startY: y,
    margin: { left: M, right: M, bottom: 18 },
    styles: { ...TABLE.styles, fontSize: 9 },
    head: [['Receipt', 'Date', 'Pupil', 'Class', 'Paid by', 'Amount']],
    body: payments.map((p) => [
      p.status === 'reversed' ? `${p.reference} (reversed)` : p.reference,
      p.paidAt,
      ascii(p.studentName),
      ascii(p.classLabel ?? ''),
      CHANNEL_LABEL[p.channel],
      p.status === 'reversed' ? `(${n(p.amount)})` : n(p.amount),
    ]),
    foot: [['', '', `${good.length} payment${good.length === 1 ? '' : 's'}`, '', 'Total', n(total)]],
    columnStyles: { 0: { cellWidth: 30 }, 1: { cellWidth: 21 }, 5: { halign: 'right', cellWidth: 26 } },
  });
  y = lastY(doc) + 7;

  const channels = (Object.keys(CHANNEL_LABEL) as Payment['channel'][])
    .map((ch) => [CHANNEL_LABEL[ch], n(good.filter((p) => p.channel === ch).reduce((t, p) => t + p.amount, 0))]);
  autoTable(doc, {
    ...TABLE,
    startY: y,
    margin: { left: PAGE_W / 2, right: M, bottom: 18 },
    head: [['By channel', 'Amount']],
    body: channels,
    foot: [['Total received', n(total)]],
    columnStyles: { 1: { halign: 'right' } },
  });
  footer(doc, `Fees received. Reversed payments are shown in brackets and not counted. ${printed()}`);
  return doc;
}

export async function saveDayBookPdf(input: Omit<DayBookInput, 'logo'>): Promise<SaveOutcome> {
  const doc = buildDayBookPdf({ ...input, logo: await crest(input.school) });
  return saveFile(`Fees-received-${input.from}${input.from === input.to ? '' : `-to-${input.to}`}.pdf`, doc.output('blob'));
}
