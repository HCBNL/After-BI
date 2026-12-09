/**
 * A document's PDF made by the app itself, for phones.
 *
 * Why: a phone's print dialog lays the page out its own way. Android Chrome
 * enlarges text it thinks is too small to read (font boosting) and iOS
 * Safari sizes the page to the screen, so the same invoice or statement
 * that prints perfectly on a laptop comes out with columns squeezed and
 * figures wrapped. No setting fixes every phone, so phones skip the print
 * dialog: the document is laid out at exactly A4 width (186 mm between 12 mm
 * margins, as on paper), photographed at twice the size, cut into pages at
 * row boundaries (never through a line), and saved as a real PDF. Every
 * phone now gets the laptop's PDF.
 */

const PAGE_W_MM = 210;
const PAGE_H_MM = 297;
const MARGIN_MM = 12;
const FOOT_MM = 9;
/** 186 mm of content at 96 dpi: what the laptop's print layout uses. */
const CONTENT_W_PX = 703;
const PX_PER_MM = CONTENT_W_PX / (PAGE_W_MM - 2 * MARGIN_MM);
const CONTENT_H_PX = Math.floor((PAGE_H_MM - 2 * MARGIN_MM - FOOT_MM) * PX_PER_MM);
const SCALE = 2;

/** True on a phone or small tablet, where the print dialog cannot be trusted. */
export function isPhone(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const small = Math.min(window.screen?.width ?? 9999, window.screen?.height ?? 9999) < 820;
  const ua = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  return (coarse && small) || (ua && small);
}

function waitFor(win: Window, ms: number): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    if (win.document.readyState === 'complete') finish();
    else win.addEventListener('load', finish, { once: true });
    window.setTimeout(finish, ms);
  });
}

/** Where a page may end: under a table row or a block that must not split. */
function breakPoints(page: HTMLElement): number[] {
  const top = page.getBoundingClientRect().top;
  const marks = new Set<number>();
  const take = (el: Element) => marks.add(Math.round(el.getBoundingClientRect().bottom - top));
  page.querySelectorAll('tr, .totals, .bank, .sig, .balance, .goodwill, .notes, .grid, .head, li, p, h1, h2, h3, h4').forEach(take);
  Array.from(page.children).forEach(take);
  return [...marks].filter((y) => y > 0).sort((a, b) => a - b);
}

/** A small "Preparing the PDF" note while the phone works (a few seconds for a long statement). */
function busyNote(): () => void {
  const el = document.createElement('div');
  el.setAttribute('role', 'status');
  el.textContent = 'Preparing the PDF…';
  el.style.cssText =
    'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;padding:12px 20px;border-radius:999px;' +
    'background:#101418;color:#fff;font:600 14px/1.2 "Plus Jakarta Sans",system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.25)';
  document.body.appendChild(el);
  return () => el.remove();
}

export async function phonePdf(fileName: string, html: string): Promise<void> {
  const done = busyNote();
  try {
    await makePdf(fileName, html);
  } finally {
    done();
  }
}

async function makePdf(fileName: string, html: string): Promise<void> {
  const [{ toCanvas }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')]);

  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${CONTENT_W_PX}px;height:${CONTENT_H_PX}px;border:0;opacity:0;pointer-events:none`;
  document.body.appendChild(frame);
  try {
    const win = frame.contentWindow;
    const doc = frame.contentDocument;
    if (!win || !doc) throw new Error('Could not prepare the PDF on this device.');
    /* Exactly the paper layout: no body padding (the PDF adds the margins), no text boosting. */
    const paper =
      '<style>html{-webkit-text-size-adjust:100%;text-size-adjust:100%;background:#fff}' +
      `body{padding:0!important;margin:0!important;width:${CONTENT_W_PX}px!important;background:#fff}` +
      '.page{padding-bottom:0!important;display:flow-root}</style>';
    doc.open();
    doc.write(html.replace('</head>', `${paper}</head>`));
    doc.close();
    await waitFor(win, 2500);
    await (doc as Document & { fonts?: FontFaceSet }).fonts?.ready;

    const page = doc.querySelector<HTMLElement>('.page') ?? doc.body;
    const wm = doc.querySelector<HTMLElement>('.wm');
    const foot = doc.querySelector<HTMLElement>('.foot');

    /* The faint watermark and the footer are drawn on every page, as on paper. */
    const overlay = wm ? await toCanvas(wm, { pixelRatio: SCALE, width: CONTENT_W_PX, height: CONTENT_H_PX }).catch(() => null) : null;
    /* The footer's own words ("Generated with AfterBI", its number), written on each page as text. */
    const footLines = foot
      ? Array.from(foot.children)
          .map((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim())
          .filter(Boolean)
      : [];
    if (wm) wm.style.display = 'none';
    if (foot) foot.style.display = 'none';

    const marks = breakPoints(page);
    /* The whole document, down to the last border (scrollHeight alone can stop a pixel short). */
    const fullH = Math.ceil(Math.max(page.scrollHeight, page.getBoundingClientRect().height, ...marks)) + 4;
    const shot = await toCanvas(page, { pixelRatio: SCALE, width: CONTENT_W_PX, height: fullH, backgroundColor: '#ffffff' });

    /* Tables whose column heads repeat at the top of each new page, as on paper. */
    const top0 = page.getBoundingClientRect().top;
    const tables = Array.from(page.querySelectorAll<HTMLTableElement>('table')).flatMap((t) => {
      const head = t.tHead;
      if (!head) return [];
      const r = t.getBoundingClientRect();
      const h = head.getBoundingClientRect();
      return [{ top: r.top - top0, bottom: r.bottom - top0, headTop: h.top - top0, headH: h.height }];
    });
    const headAt = (y: number) => tables.find((t) => y > t.headTop + t.headH + 1 && y < t.bottom - 1);

    /* Cut into pages at the lowest row boundary that still fits. */
    const cuts: { from: number; to: number; head?: { top: number; h: number } }[] = [];
    let start = 0;
    while (start < fullH - 2) {
      const t = cuts.length ? headAt(start) : undefined;
      const room = CONTENT_H_PX - (t ? t.headH : 0);
      let end = Math.min(fullH, start + room);
      if (end < fullH) {
        const fit = marks.filter((y) => y > start + room * 0.3 && y <= end);
        if (fit.length) end = fit[fit.length - 1];
      }
      cuts.push({ from: start, to: end, head: t ? { top: t.headTop, h: t.headH } : undefined });
      start = end;
    }

    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    pdf.setProperties({ title: fileName, creator: 'AfterBI' });
    const contentWmm = PAGE_W_MM - 2 * MARGIN_MM;
    cuts.forEach(({ from, to, head }, i) => {
      if (i) pdf.addPage();
      const headPx = head ? head.h : 0;
      const slice = document.createElement('canvas');
      slice.width = shot.width;
      slice.height = Math.max(1, Math.round((to - from + headPx) * SCALE));
      const ctx = slice.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, slice.width, slice.height);
      if (head) ctx.drawImage(shot, 0, Math.round(head.top * SCALE), shot.width, Math.round(head.h * SCALE), 0, 0, shot.width, Math.round(head.h * SCALE));
      const body = Math.round((to - from) * SCALE);
      ctx.drawImage(shot, 0, Math.round(from * SCALE), shot.width, body, 0, Math.round(headPx * SCALE), slice.width, body);
      pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', MARGIN_MM, MARGIN_MM, contentWmm, (to - from + headPx) / PX_PER_MM, undefined, 'FAST');
      if (overlay) pdf.addImage(overlay.toDataURL('image/png'), 'PNG', MARGIN_MM, MARGIN_MM, contentWmm, CONTENT_H_PX / PX_PER_MM, `wm`, 'FAST');
      if (footLines.length) {
        pdf.setDrawColor(238, 240, 242);
        pdf.line(MARGIN_MM, PAGE_H_MM - MARGIN_MM - 6.5, PAGE_W_MM - MARGIN_MM, PAGE_H_MM - MARGIN_MM - 6.5);
        pdf.setTextColor(138, 144, 151);
        footLines.slice(0, 2).forEach((line, n) => {
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(6.5);
          pdf.text(line, PAGE_W_MM / 2, PAGE_H_MM - MARGIN_MM - 3.5 + n * 3, { align: 'center' });
        });
      }
      if (cuts.length > 1) {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(6.5);
        pdf.setTextColor(138, 144, 151);
        pdf.text(`Page ${i + 1} of ${cuts.length}`, PAGE_W_MM - MARGIN_MM, PAGE_H_MM - MARGIN_MM + 3, { align: 'right' });
      }
    });

    const name = `${fileName}.pdf`;
    const blob = pdf.output('blob');
    const file = new File([blob], name, { type: 'application/pdf' });
    /* The phone's own share sheet (save to Files, WhatsApp, email) where it can; otherwise a download. */
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: fileName });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    pdf.save(name);
  } finally {
    window.setTimeout(() => frame.remove(), 500);
  }
}
