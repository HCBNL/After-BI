/**
 * The Smart LPO as an A4 PDF: the company at the top, who it is for, the
 * lines, the total. Amounts are written "NGN" because the PDF's built in
 * fonts have no naira sign.
 */
import type { jsPDF as JsPdf } from 'jspdf';
import { saveFile, type SaveOutcome } from './download';
import { TIER_LABEL, type OrgSettings, type PriceTier } from '@/types';

export interface LpoForPdf {
  number: string;
  date: string;
  customer: string;
  phone: string;
  tier: PriceTier;
  note: string;
  lines: { name: string; unit: string; qty: number; price: number }[];
}

const money = (v: number) => `NGN ${v.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const qtyText = (v: number) => v.toLocaleString('en-NG', { maximumFractionDigits: 3 });

async function logoData(url?: string): Promise<{ data: string; w: number; h: number } | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const data = await new Promise<string>((ok, no) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = () => no(r.error);
      r.readAsDataURL(blob);
    });
    const size = await new Promise<{ w: number; h: number }>((ok, no) => {
      const img = new Image();
      img.onload = () => ok({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = no;
      img.src = data;
    });
    return { data, ...size };
  } catch {
    return null;
  }
}

export async function lpoPdf(lpo: LpoForPdf, org: OrgSettings | null): Promise<SaveOutcome> {
  const { jsPDF } = await import('jspdf');
  const doc: JsPdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  const W = 210;
  const M = 16;
  const ink: [number, number, number] = [18, 24, 38];
  const muted: [number, number, number] = [96, 104, 120];
  const brand: [number, number, number] = [0, 63, 250];

  /* the company */
  let y = 18;
  const logo = await logoData(org?.logoUrl);
  if (logo) {
    const h = 14;
    const w = Math.min(40, (logo.w / logo.h) * h);
    const fmt = logo.data.startsWith('data:image/png') ? 'PNG' : 'JPEG';
    try {
      doc.addImage(logo.data, fmt, M, y - 4, w, h);
    } catch {
      /* a logo the PDF cannot draw is left out */
    }
  }
  doc.setTextColor(...ink);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(org?.name ?? 'Company', W - M, y, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...muted);
  const contact = [org?.address, [org?.phone, org?.email].filter(Boolean).join('   ')].filter(Boolean) as string[];
  contact.forEach((line, i) => doc.text(doc.splitTextToSize(line, 110), W - M, y + 6 + i * 4.5, { align: 'right' }));

  /* the title */
  y = 44;
  doc.setDrawColor(...brand);
  doc.setLineWidth(0.8);
  doc.line(M, y, W - M, y);
  y += 11;
  doc.setTextColor(...brand);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('Local Purchase Order', M, y);

  /* who and when */
  y += 10;
  doc.setFontSize(9);
  const field = (label: string, value: string, x: number, yy: number) => {
    doc.setTextColor(...muted);
    doc.setFont('helvetica', 'normal');
    doc.text(label.toUpperCase(), x, yy);
    doc.setTextColor(...ink);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text(value || ' ', x, yy + 5);
    doc.setFontSize(9);
  };
  field('Customer', lpo.customer || 'Not stated', M, y);
  field('LPO number', lpo.number, 112, y);
  field('Phone', lpo.phone || ' ', M, y + 13);
  field('Date', lpo.date, 112, y + 13);
  field('Price list', TIER_LABEL[lpo.tier], 160, y + 13);

  /* the lines */
  y += 30;
  const cols = { n: M, item: M + 9, qty: 106, unit: 111, price: 156, amount: W - M };
  const head = () => {
    doc.setFillColor(242, 245, 252);
    doc.rect(M, y - 5, W - 2 * M, 8, 'F');
    doc.setTextColor(...muted);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('#', cols.n, y);
    doc.text('ITEM', cols.item, y);
    doc.text('QTY', cols.qty, y, { align: 'right' });
    doc.text('UNIT', cols.unit, y);
    doc.text('UNIT PRICE', cols.price, y, { align: 'right' });
    doc.text('AMOUNT', cols.amount, y, { align: 'right' });
    y += 8;
  };
  head();
  doc.setFontSize(9.5);
  let total = 0;
  lpo.lines.forEach((l, i) => {
    const name = doc.splitTextToSize(l.name || 'Item', cols.qty - cols.item - 12) as string[];
    const h = Math.max(1, name.length) * 4.6 + 2.4;
    if (y + h > 262) {
      doc.addPage();
      y = 22;
      head();
      doc.setFontSize(9.5);
    }
    const amount = l.qty * l.price;
    total += amount;
    doc.setTextColor(...ink);
    doc.setFont('helvetica', 'normal');
    doc.text(String(i + 1), cols.n, y);
    doc.text(name, cols.item, y);
    doc.text(qtyText(l.qty), cols.qty, y, { align: 'right' });
    doc.text(l.unit, cols.unit, y);
    doc.text(money(l.price), cols.price, y, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(money(amount), cols.amount, y, { align: 'right' });
    y += h;
    doc.setDrawColor(230, 233, 240);
    doc.setLineWidth(0.2);
    doc.line(M, y - 3.4, W - M, y - 3.4);
  });

  /* the total */
  if (y > 250) {
    doc.addPage();
    y = 24;
  }
  y += 4;
  doc.setFillColor(...brand);
  doc.roundedRect(118, y - 6, W - M - 118, 12, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Total', 123, y + 1.6);
  doc.text(money(total), W - M - 4, y + 1.6, { align: 'right' });

  if (lpo.note.trim()) {
    y += 16;
    doc.setTextColor(...muted);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('NOTE', M, y);
    doc.setTextColor(...ink);
    doc.text(doc.splitTextToSize(lpo.note.trim(), W - 2 * M), M, y + 5);
  }

  /* the foot of every page */
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(...muted);
    doc.setFont('helvetica', 'normal');
    doc.text(`${lpo.number}   Page ${p} of ${pages}`, M, 287);
    doc.text('Prepared with AfterBI', W - M, 287, { align: 'right' });
  }

  return saveFile(`${lpo.number}.pdf`, doc.output('blob'));
}
