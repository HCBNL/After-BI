/**
 * The GetSchool mark on an exported document.
 *
 * WHY THIS IS ONE MODULE AND NOT A COPY IN EVERY BUILDER
 *
 * There were two watermarks, written separately, and they had drifted: the
 * lesson note tiled 19pt words across the whole page behind a 58pt diagonal,
 * the question paper drew one 72pt word, and neither knew what the other
 * looked like. A school printing a note and a test paper got two different
 * documents from one product. One function, called by both, is the only way
 * that stays true.
 *
 * WHAT CHANGED, AND WHY IT IS QUIETER NOW
 *
 * The old mark filled the page. On a photocopy it read as damage, it sat
 * under the pupils' writing space, and on a document a school had paid for
 * it looked like a trial stamp. The document belongs to the school: their
 * letterhead, their subject, their exam, their pupils' answers. The mark
 * exists so a sheet separated from its file can still be traced back, which
 * needs it to be *present*, not *loud*.
 *
 * So: three small diagonals, pale enough to write over and dark enough to
 * survive a photocopy, placed off the centre line where the body text and the
 * signature rules are. Plus the wordmark on the footer, which is the part a
 * person actually reads.
 *
 * IT IS THE SAME ON EVERY PLAN.
 *
 * Deliberately. A watermark that thins out when a school pays turns the mark
 * into a nag, and the first thing a bursar does with a nag is ask what else
 * changes when the invoice is late. The attribution is the same for a trial
 * school and a premium one, and it is small enough on both that nobody is
 * moved to complain about it.
 */

import type { jsPDF } from 'jspdf';
import { GETSCHOOL_MARK_PNG } from './pdfLogo';

/** A4, in millimetres — the only page this product prints. */
const PAGE_W = 210;
const PAGE_H = 297;

/**
 * How dark the diagonals are.
 *
 * 0.05 is the lowest value that still survives a photocopier set to normal
 * contrast; below that the mark is only in the PDF, which defeats it. The
 * old marks ran 0.06 to 0.09 and were four times the size, which is where
 * the heaviness came from — not the opacity.
 */
const INK = 0.05;

/** Grey rather than brand red: red at 5% reads as a pink stain on cheap paper. */
const GREY: [number, number, number] = [70, 70, 70];

/**
 * Three positions, chosen around the page's furniture rather than on a grid.
 *
 * A regular tiling reads as a printing fault. Three marks, none of them
 * centred, read as a watermark — and they sit in the top-right, the middle-
 * left and the bottom-right, which on both the lesson note and the question
 * paper are the three places nothing else is drawn: the letterhead is top-
 * left, the body runs down the centre, and the signature rules sit bottom-
 * left.
 */
const SPOTS: { x: number; y: number }[] = [
  { x: PAGE_W * 0.70, y: PAGE_H * 0.21 },
  { x: PAGE_W * 0.24, y: PAGE_H * 0.52 },
  /*
   * There was a third here, bottom right, and the seal below now stands in
   * that corner. Two marks and a logo in the same quarter of the page read
   * as clutter, which is the thing this redesign exists to remove.
   */
];

/**
 * THE WATERMARK SAYS THE ADDRESS, NOT THE NAME.
 *
 * It read "GetSchool", which tells a stranger holding the sheet what the
 * product is called and nothing about where to find it — they have to guess
 * that it is a website, and guess the domain. "getschool.app" is the same
 * number of characters and is itself the instruction: a teacher in another
 * school who picks up a photocopied paper can type what they are looking at
 * straight into a phone.
 *
 * That is the whole job of this mark. The document belongs to the school;
 * this is the line that lets somebody who is not a customer become one.
 */
const MARK_TEXT = 'getschool.app';

/** The seal, bottom right, where a signature or a stamp would sit. */
const SEAL_SIZE = 17;
const SEAL_X = PAGE_W - 26 - SEAL_SIZE / 2;
const SEAL_Y = PAGE_H - 34;

/**
 * Draw the mark on the current page.
 *
 * Call it BEFORE anything else on the page: jsPDF has no concept of a
 * background, so whatever is drawn first ends up underneath, and there is no
 * going back to slide something beneath text that already exists.
 *
 * Three faint addresses across the page, and the logo once, low in the
 * bottom right like a seal on a letter. Together they are legible to anyone
 * who looks and invisible to anyone reading the document.
 */
export function pdfWatermark(doc: jsPDF): void {
  doc.saveGraphicsState();
  doc.setGState(doc.GState({ opacity: INK }));
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(21);
  doc.setTextColor(...GREY);

  for (const spot of SPOTS) {
    doc.text(MARK_TEXT, spot.x, spot.y, { align: 'center', angle: 30 });
  }

  doc.restoreGraphicsState();

  /*
   * The seal is drawn a little darker than the diagonals.
   *
   * A logo at 5% is a smudge: the shape is what carries it, and a shape
   * needs more ink than a word does to stay a shape. 11% is still well
   * under anything that competes with the school's own crest at the top of
   * the page, and it survives a photocopy, which the diagonals are there to
   * do and a logo does better.
   *
   * Wrapped in try/catch because `addImage` throws on a malformed data URL,
   * and a broken seal must never be the reason a teacher cannot export a
   * paper. The document is worth more than the mark on it.
   */
  try {
    doc.saveGraphicsState();
    doc.setGState(doc.GState({ opacity: 0.11 }));
    doc.addImage(
      GETSCHOOL_MARK_PNG,
      'PNG',
      SEAL_X - SEAL_SIZE / 2,
      SEAL_Y - SEAL_SIZE / 2,
      SEAL_SIZE,
      SEAL_SIZE,
      undefined,
      'FAST',
    );
    doc.restoreGraphicsState();

    /* The address under the seal, so the two read as one mark. */
    doc.saveGraphicsState();
    doc.setGState(doc.GState({ opacity: 0.16 }));
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...GREY);
    doc.text(MARK_TEXT, SEAL_X, SEAL_Y + SEAL_SIZE / 2 + 3.4, { align: 'center' });
    doc.restoreGraphicsState();
  } catch {
    /* No seal on this page. The diagonals and the footer still carry it. */
  }
}

/**
 * The line in the footer, which is the readable half of the attribution.
 *
 * `y` is the footer baseline the caller is already using, so the wordmark
 * sits on the same line as the page number rather than inventing a second
 * one. Centred, because both builders put the school on the left and the
 * page count on the right.
 */
export function pdfFooterMark(doc: jsPDF, y: number, label = 'GetSchool'): void {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(120, 120, 120);
  doc.text(label, PAGE_W / 2, y, { align: 'center' });
}

/**
 * NOT FOR PUPILS, across a marking scheme.
 *
 * This is the one mark that stays loud, and it is not branding: it is the
 * difference between a marking scheme and the pupils' copy at the photocopier.
 * A teacher holding two similar stacks of A4 has about one second to tell
 * them apart, so this is sized for that second and nothing else.
 */
export function pdfSchemeStamp(doc: jsPDF): void {
  doc.saveGraphicsState();
  doc.setGState(doc.GState({ opacity: 0.1 }));
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(46);
  doc.setTextColor(150, 30, 30);
  doc.text('MARKING SCHEME', PAGE_W / 2, PAGE_H / 2, { align: 'center', angle: 32 });
  doc.restoreGraphicsState();
}
