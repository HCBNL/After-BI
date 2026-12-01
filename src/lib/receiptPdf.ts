/**
 * A fee receipt, as a PDF — the same file for the bursar to print or send
 * and for the family to download from their own portal.
 *
 * A6, portrait: 105 × 148 mm. It was A5, which is the size of a receipt
 * booklet page and was the right instinct for the wrong document — an A5 sheet
 * carrying eleven short lines is mostly white paper, and a school printing one
 * for every payment of every term is buying that white paper by the ream. A6
 * is the size a receipt actually is: four to an A4 sheet, fits a pupil's
 * exercise book, and still holds every line below at a size a parent can read.
 *
 * WHAT MAKES IT LOOK LIKE A RECEIPT RATHER THAN A PRINTOUT
 *
 * One type scale and one set of gaps, both declared at the top of this file
 * and used for everything. The old version set a size and a colour at each
 * call site — nine different font sizes, five greys, and vertical steps
 * ranging from 5 to 8mm chosen a line at a time — which is precisely what
 * makes a document read as "generated". Here there are five sizes, two inks,
 * and three gaps; nothing below picks a number of its own.
 *
 * Times throughout, like every other paper this app prints, because every PDF
 * reader has it. jsPDF's Times has no naira sign and no typographic minus, so
 * amounts read "N125,000" — which is how Nigerian print shops set them too.
 *
 * The amount is written in figures AND in words, the way every Nigerian
 * receipt is: a figure can be altered with a pen, a sentence cannot. The
 * standing at the bottom — fees, paid to date, balance — is stated "as at" the
 * day it was printed, because it changes with every later payment and a
 * receipt must not pretend otherwise. A reversed payment prints with REVERSED
 * across it and the reason, so a family holding an old copy can see why.
 */

import { jsPDF } from 'jspdf';
import { saveFile, type SaveOutcome } from './download';
import { CHANNEL_LABEL, money, nairaInWords, type FeeStanding } from './fees';
import type { Payment, SchoolSettings } from '@/types';

/* ------------------------------------------------------------ the measures */

/** A6 portrait. */
const W = 105;
const H = 148;
/** One margin, all four sides. Everything aligns to it or to W - it. */
const M = 8;
/** The column the values start in, so every label/value pair lines up. */
const LABEL_W = 26;
const CONTENT = W - M * 2;

/*
 * Five sizes and no more. Each one has a job, and a line that does not fit a
 * job here does not get a size of its own — it gets the nearest one.
 */
const SIZE = {
  /** The school's name on the letterhead. */
  school: 11,
  /** Section headings: OFFICIAL RECEIPT, the standing's "as at" line. */
  heading: 9,
  /** Everything a person reads as content: values, the standing's rows. */
  body: 8,
  /** Field labels, the address, the footer. */
  small: 6.4,
  /** The amount, which is the one thing on the page read from across a room. */
  amount: 16,
} as const;

/*
 * Three gaps. `row` steps one label/value pair, `section` separates blocks,
 * `rule` is the air around a horizontal line. Using these rather than a number
 * per call site is most of what keeps the rhythm even down the page.
 */
const GAP = { row: 4.8, section: 5.2, rule: 3.4 } as const;

const INK: [number, number, number] = [17, 17, 17];
const MUTED: [number, number, number] = [110, 110, 110];
const RULE: [number, number, number] = [205, 205, 205];
const WASH: [number, number, number] = [244, 244, 246];

const DATE = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'long', year: 'numeric' });
const day = (iso: string) => DATE.format(new Date(`${iso.slice(0, 10)}T12:00:00`));
/** Times has neither an em dash nor curly quotes. */
const ascii = (s: string) => s.replace(/[—–]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
const naira = (v: number) => money(v).replace('₦', 'N').replace('−', '-');

export interface ReceiptInput {
  payment: Payment;
  school: SchoolSettings;
  className: string;
  /** The account as it stands now, for the "as at" line. */
  standing?: FeeStanding;
  logo?: string;
  /** The principal's signature, as a data URL. Set in Settings → School. */
  signature?: string;
}

export function buildReceiptPdf({ payment, school, className, standing, logo, signature }: ReceiptInput): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a6', compress: true });

  /** Set the pen once; every block below says what it is drawing, not how. */
  const style = (size: number, bold: boolean | 'italic', muted = false) => {
    doc.setFont('times', bold === 'italic' ? 'italic' : bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...(muted ? MUTED : INK));
  };

  let y = M;

  /* ---------------------------------------------------------- letterhead */
  /*
   * The crest, the name, and the two lines that make the paper official: the
   * address and a telephone number. A school that has not filled those in on
   * Settings gets a letterhead without them rather than an empty box where
   * they should be — which is what the old version printed.
   */
  const logoSize = 12;
  if (logo) {
    try {
      doc.addImage(logo, M, y, logoSize, logoSize, undefined, 'FAST');
    } catch {
      /* a bad image costs the crest, never the receipt */
    }
  }
  const headX = logo ? M + logoSize + 3 : M;
  const headW = W - M - headX;

  style(SIZE.school, true);
  const name = ascii((school.name || 'School').toUpperCase());
  /* Shrink to fit rather than wrap: two lines of school name would push the
     whole receipt down, and the name is the one line that must stay on one. */
  if (doc.getTextWidth(name) > headW) doc.setFontSize(SIZE.school * (headW / doc.getTextWidth(name)));
  doc.text(name, headX, y + 4.4);

  style(SIZE.small, false, true);
  let headY = y + 8.4;
  const address = ascii([school.address, school.city, school.state && `${school.state} State`].filter(Boolean).join(', '));
  if (address) {
    for (const line of (doc.splitTextToSize(address, headW) as string[]).slice(0, 2)) {
      doc.text(line, headX, headY);
      headY += 3;
    }
  }
  const contact = [(school.phone ?? []).filter(Boolean).join(' · '), school.email].filter((s) => s && s.trim()).join('  ·  ');
  if (contact) {
    doc.text(ascii(contact), headX, headY);
    headY += 3;
  }

  y = Math.max(y + logoSize, headY) + GAP.rule;
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.4);
  doc.line(M, y, W - M, y);
  y += GAP.rule + 2;

  /* --------------------------------------------------------------- title */
  style(SIZE.heading, true);
  doc.text('OFFICIAL RECEIPT', M, y);
  doc.text(payment.reference, W - M, y, { align: 'right' });
  y += GAP.row - 0.6;
  style(SIZE.small, false, true);
  doc.text(`Date paid: ${day(payment.paidAt)}`, W - M, y, { align: 'right' });
  y += GAP.section;

  /* ---------------------------------------------------------------- rows */
  const row = (label: string, value: string, maxLines = 1) => {
    style(SIZE.small, false, true);
    doc.text(ascii(label), M, y);
    style(SIZE.body, true);
    const lines = (doc.splitTextToSize(ascii(value), CONTENT - LABEL_W) as string[]).slice(0, maxLines);
    doc.text(lines, M + LABEL_W, y);
    y += GAP.row * lines.length;
  };
  row('Pupil', payment.studentName);
  if (payment.admissionNo) row('Admission no.', payment.admissionNo);
  row('Class', className);
  row('For', `School fees - ${payment.termName}`);
  row('Paid by', CHANNEL_LABEL[payment.channel]);
  /*
   * The note is the one field a person types freely, so it is the one that
   * can be any length — and on a page this size a four-line note walks the
   * whole receipt down into the footer. Two lines is enough for the sentence
   * a bursar actually writes ("part payment, balance before mid-term"), and
   * the full text is on the payment record either way.
   */
  if (payment.note) row('Note', payment.note, 2);

  /* --------------------------------------------------------------- amount */
  y += GAP.rule - 1;
  const amountH = 19;
  doc.setFillColor(...WASH);
  doc.roundedRect(M, y, CONTENT, amountH, 1.6, 1.6, 'F');
  style(SIZE.small, false, true);
  doc.text('AMOUNT RECEIVED', M + 3.5, y + 5);
  style(SIZE.amount, true);
  doc.text(naira(payment.amount), M + 3.5, y + 12.4);
  style(SIZE.small, 'italic', true);
  doc.text((doc.splitTextToSize(nairaInWords(payment.amount), CONTENT - 7) as string[])[0] ?? '', M + 3.5, y + 16.6);
  y += amountH + GAP.section;

  /* ------------------------------------------------------------- standing */
  if (standing && standing.status !== 'no-fees') {
    style(SIZE.small, true, true);
    doc.text(ascii(`${payment.termName.toUpperCase()} FEES, AS AT ${DATE.format(new Date()).toUpperCase()}`), M, y);
    y += GAP.row - 0.6;
    const line = (label: string, value: string, strong = false) => {
      style(SIZE.body, strong, !strong);
      doc.text(ascii(label), M, y);
      doc.text(value, W - M, y, { align: 'right' });
      y += GAP.row - 0.4;
    };
    line('Fees for the term', naira(standing.total));
    if (standing.discount) line('Discount', `- ${naira(standing.discount)}`);
    line('Paid to date', naira(standing.paid));
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.2);
    doc.line(M, y - 3, W - M, y - 3);
    line(standing.balance < 0 ? 'Paid ahead' : 'Balance', naira(Math.abs(standing.balance)), true);
    y += GAP.rule;
  }

  /* ------------------------------------------------- signature, then date */
  /*
   * A receipt nobody has signed is a slip of paper. This is the block that
   * makes it a document: the principal's signature if the school has uploaded
   * one (Settings → School), the name under it, and the date beside it.
   *
   * It is pinned to the foot rather than following the content, so every
   * receipt a school prints has it in the same place — a bursar signing a
   * stack of them should not have to hunt for the line on each one. The
   * signature image sits ON the rule, which is where a real one goes.
   */
  /*
   * CLAMPED AT BOTH ENDS, WHICH IT WAS NOT.
   *
   * It used to be `max(content, footTop) + 10`, which pins the block to the
   * foot on a short receipt and is right — but has no ceiling, so a receipt
   * with a two-line note and a discount row pushed the block down THROUGH the
   * footer line and printed the signature label on top of the reference
   * number. Found by rendering one; invisible in the source.
   *
   * The floor keeps every receipt's signature in the same place regardless of
   * how little is above it. The ceiling keeps it clear of the footer at
   * H - 5, leaving 4mm between the last label and that line. Between them the
   * block sits where the content leaves it.
   */
  const signW = 38;
  const FLOOR = H - M - 20;
  const CEILING = H - M - 7;
  const ruleY = Math.min(Math.max(y + 8, FLOOR + 10), CEILING);

  if (signature) {
    try {
      doc.addImage(signature, M + 1, ruleY - 9.5, signW - 4, 9, undefined, 'FAST');
    } catch {
      /* an unreadable signature leaves the line to be signed by hand */
    }
  }
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.3);
  doc.line(M, ruleY, M + signW, ruleY);
  doc.line(W - M - signW, ruleY, W - M, ruleY);

  style(SIZE.small, true);
  const signer = ascii(school.principalName?.trim() || payment.recordedByName || 'For the school');
  doc.text((doc.splitTextToSize(signer, signW) as string[])[0] ?? '', M, ruleY + 3.4);
  doc.text(day(payment.paidAt), W - M - signW, ruleY + 3.4);

  style(SIZE.small, false, true);
  doc.text(signature ? 'Signature' : 'Signature / stamp', M, ruleY + 6.4);
  doc.text('Date', W - M - signW, ruleY + 6.4);

  /* --------------------------------------------------------------- footer */
  style(5.6, false, true);
  doc.text(
    ascii(`${payment.reference} · Received by ${payment.recordedByName} · ${DATE.format(new Date(payment.createdAt))} · GetSchool`),
    W / 2,
    H - 5,
    { align: 'center' },
  );

  /* ------------------------------------------------------------- reversed */
  if (payment.status === 'reversed') {
    doc.saveGraphicsState();
    doc.setGState(doc.GState({ opacity: 0.18 }));
    style(40, true);
    doc.setTextColor(190, 20, 20);
    doc.text('REVERSED', W / 2, H / 2, { align: 'center', angle: 32 });
    doc.restoreGraphicsState();
    doc.setFont('times', 'italic');
    doc.setFontSize(SIZE.small);
    doc.setTextColor(160, 20, 20);
    doc.text(
      doc.splitTextToSize(
        ascii(`Reversed by ${payment.reversedByName ?? 'the office'}: ${payment.reversalReason ?? ''}`),
        CONTENT,
      ) as string[],
      M,
      H - 10,
    );
  }
  return doc;
}

export async function saveReceiptPdf(input: Omit<ReceiptInput, 'logo' | 'signature'>): Promise<SaveOutcome> {
  /*
   * The crest and the signature, fetched together.
   *
   * Both are Cloudinary URLs and both are optional; either failing costs that
   * one image and never the receipt. They are awaited in parallel because a
   * parent on a slow connection tapping "Receipt" waits for the slower of the
   * two rather than for both in turn.
   */
  const pull = async (url?: string): Promise<string | undefined> => {
    if (!url) return undefined;
    try {
      const { toDataUrl } = await import('./cloudinary');
      return (await toDataUrl(url)) ?? undefined;
    } catch {
      return undefined;
    }
  };
  const [logo, signature] = await Promise.all([
    pull(input.school.logoURL),
    pull(input.school.principalSignatureURL),
  ]);

  const doc = buildReceiptPdf({ ...input, logo, signature });
  const name = input.payment.studentName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
  return saveFile(`${input.payment.reference}-${name}.pdf`, doc.output('blob'));
}
