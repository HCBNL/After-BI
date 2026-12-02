/**
 * Smart LPO: turns an order as people actually send it (a WhatsApp message, a
 * text, a note photographed and read) into priced lines against the
 * company's own products.
 *
 * Standalone on purpose. Nothing here touches orders, stock or invoices; an
 * LPO is only kept if somebody presses Save.
 *
 * How a message is read:
 *   1. Chat furniture is dropped: "[02/12/2026, 09:15] Ada:" prefixes,
 *      greetings, thanks, sign offs.
 *   2. Each line is split again on commas, semicolons, " and " and "&" when
 *      more than one piece carries a quantity, so "10 ctn Indomie, 5 Golden
 *      Penny" is two lines.
 *   3. In each piece the quantity is found ("10 ctns", "x10", "10x", "qty 10",
 *      "ten", "a carton of"), with sizes such as 70g, 1L or 500ml left as part
 *      of the name, not read as a quantity.
 *   4. What is left is matched against every product: word by word, forgiving
 *      spelling slips and plurals, with the SKU, count code and barcode
 *      counting for most. The best match is taken; the next best are offered
 *      so a wrong one is one tap to correct.
 *   5. The price is the chosen tier's price, and quantities given in pieces
 *      are turned into cartons when the product says how many a carton holds.
 */

import type { PriceTier, Product } from '@/types';
import { piecesOf } from './packs';

export type Confidence = 'sure' | 'check' | 'none';

export interface LpoLine {
  key: string;
  /** The text this line came from, shown under it so a match can be checked. */
  source: string;
  productId: string | null;
  name: string;
  unit: string;
  qty: number;
  price: number;
  confidence: Confidence;
  /** Next best products, best first. */
  alternatives: string[];
  /** A short word on anything the reader did, such as turning pieces into cartons. */
  note?: string;
}

/* ------------------------------------------------------------ text helpers */

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100, dozen: 12, half: 0.5,
};

/** Words that name a pack, not a product. */
const PACK_WORDS: Record<string, 'carton' | 'piece' | 'other'> = {
  ctn: 'carton', ctns: 'carton', carton: 'carton', cartons: 'carton', cartoon: 'carton', cartoons: 'carton', cs: 'carton', case: 'carton', cases: 'carton',
  box: 'carton', boxes: 'carton', bx: 'carton',
  pc: 'piece', pcs: 'piece', piece: 'piece', pieces: 'piece', unit: 'piece', units: 'piece', each: 'piece', ea: 'piece', sachet: 'piece', sachets: 'piece',
  bottle: 'piece', bottles: 'piece', tin: 'piece', tins: 'piece', can: 'piece', cans: 'piece',
  pack: 'other', packs: 'other', pk: 'other', pkt: 'other', pkts: 'other', packet: 'other', packets: 'other', bag: 'other', bags: 'other',
  crate: 'other', crates: 'other', bundle: 'other', bundles: 'other', roll: 'other', rolls: 'other', dozen: 'other', doz: 'other',
};

/** Words that carry no meaning for matching. */
const FILLER = new Set([
  'pls', 'please', 'plz', 'kindly', 'send', 'need', 'i', 'we', 'want', 'give', 'me', 'us', 'of', 'the', 'for', 'and', 'with', 'qty', 'quantity',
  'x', 'nos', 'no', 'order', 'orders', 'supply', 'deliver', 'add', 'also', 'sir', 'ma', 'madam', 'bro', 'boss', 'oga', 'my', 'our', 'to', 'it', 'them',
  'you', 'can', 'is', 'are', 'be', 'by', 'on', 'in', 'at', 'from', 'this', 'that', 'these', 'those', 'today', 'tomorrow', 'asap', 'urgent', 'urgently',
]);

/** Lines that are conversation, not an item. */
const CHATTER = /^(hi|hello|hey|good\s+(morning|afternoon|evening|day)|morning|evening|thanks?|thank\s+you|thx|ok(ay)?|regards|god\s+bless|pls\s+confirm|please\s+confirm|waiting|noted|cheers|bye)\b/i;

/** A size inside a name: 70g, 1.5L, 500ml, 2kg, 33cl, 12x, 4oz. */
const SIZE = /^\d+(?:[.,]\d+)?(?:g|gm|gms|kg|kgs|ml|l|ltr|ltrs|litre|litres|cl|oz|mg|cm|mm|m|w|v|mah|inch|in)$/i;

export function normalise(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function singular(w: string): string {
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 3 && w.endsWith('es') && /(ches|shes|xes|ses|zes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

function words(s: string): string[] {
  return normalise(s)
    .split(' ')
    .map((w) => w.replace(/^\.+|\.+$/g, ''))
    .filter(Boolean);
}

/** How alike two words are, 0 to 1, forgiving one or two slips in longer words. */
function wordLike(a: string, b: string): number {
  if (a === b) return 1;
  const sa = singular(a);
  const sb = singular(b);
  if (sa === sb) return 0.97;
  if (sa.length >= 4 && sb.length >= 4 && (sa.startsWith(sb) || sb.startsWith(sa))) return 0.85;
  const longest = Math.max(sa.length, sb.length);
  if (longest < 4) return 0;
  const d = distance(sa, sb);
  const allowed = longest >= 8 ? 2 : 1;
  return d <= allowed ? 1 - d / (longest + 2) : 0;
}

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length];
}

/* ------------------------------------------------------------ the catalogue */

interface Indexed {
  product: Product;
  words: string[];
  codes: string[];
}

export function indexProducts(products: Product[]): Indexed[] {
  return products
    .filter((p) => p.status !== 'inactive')
    .map((p) => ({
      product: p,
      words: [...new Set(words(`${p.name} ${p.brand ?? ''} ${p.packSize ?? ''}`).filter((w) => !FILLER.has(w)))],
      codes: [p.sku, p.countCode, p.barcode].filter((c): c is string => Boolean(c && c.trim())).map((c) => normalise(c).replace(/\s/g, '')),
    }));
}

/**
 * How well some words name a product, 0 to 1. Every word of the product that
 * the text carries counts; words of the text the product lacks count against
 * it a little, so "Indomie chicken" prefers Indomie Chicken over Indomie Onion.
 */
function score(text: string[], item: Indexed): number {
  const joined = text.join('');
  if (item.codes.some((c) => c.length >= 3 && (text.includes(c) || joined === c))) return 1;
  if (!item.words.length || !text.length) return 0;
  let hit = 0;
  for (const w of item.words) {
    let best = 0;
    for (const t of text) best = Math.max(best, wordLike(w, t));
    hit += best;
  }
  let used = 0;
  for (const t of text) {
    let best = 0;
    for (const w of item.words) best = Math.max(best, wordLike(w, t));
    used += best;
  }
  const recall = hit / item.words.length;
  const precision = used / text.length;
  if (recall === 0) return 0;
  return (2 * recall * precision) / (recall + precision);
}

export function rankProducts(text: string, index: Indexed[]): { product: Product; score: number }[] {
  const t = words(text).filter((w) => !FILLER.has(w) && !PACK_WORDS[w]);
  return index
    .map((item) => ({ product: item.product, score: score(t, item) }))
    .filter((r) => r.score > 0.2)
    .sort((a, b) => b.score - a.score);
}

/* ------------------------------------------------------------ reading a message */

/** Drops WhatsApp's "[02/12/2026, 09:15] Ada:" and "02/12/2026, 09:15 - Ada:" prefixes. */
function stripChat(line: string): string {
  return line
    .replace(/^\s*\[[^\]]{4,40}\]\s*[^:]{1,40}:\s*/, '')
    .replace(/^\s*\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},?\s+\d{1,2}:\d{2}(?:\s*[ap]m)?\s*[-–]\s*[^:]{1,40}:\s*/i, '')
    .replace(/^\s*(?:[-*•·]|\d{1,2}[.)])\s+/, '')
    .trim();
}

/** Is there a quantity anywhere in this piece? */
function hasQuantity(s: string): boolean {
  return words(s).some((w, i, all) => (/^\d+(?:\.\d+)?x?$/.test(w) && !SIZE.test(`${w}${all[i + 1] ?? ''}`)) || /^x\d+/.test(w) || (NUMBER_WORDS[w] !== undefined && w !== 'a' && w !== 'an'));
}

/** One line of a message into the pieces that are each one item. */
function pieces(line: string): string[] {
  const parts = line.split(/\s*(?:[,;]|\s&\s|\sand\s|\s\+\s)\s*/i).filter((p) => p.trim());
  if (parts.length > 1 && parts.filter(hasQuantity).length >= 2) return parts;
  return [line];
}

interface Read {
  qty: number | null;
  pack: 'carton' | 'piece' | 'other' | null;
  rest: string;
}

/** The quantity and pack word in a piece, and the words left for matching. */
export function readPiece(piece: string): Read {
  const raw = normalise(piece)
    .replace(/(\d)\s*(ctns?|cartons?|pcs|pieces?|packs?|pkts?|bags?|crates?|boxe?s?|units?|dozens?|doz)\b/g, '$1 $2')
    .replace(/\bx\s*(\d)/g, 'x$1')
    .replace(/(\d)\s*x\b/g, '$1x');
  const ws = raw.split(' ').filter(Boolean);
  let qty: number | null = null;
  let pack: Read['pack'] = null;
  let qtyAt: number | null = null;
  const keep: string[] = [];
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    const next = ws[i + 1] ?? '';
    if (SIZE.test(w) || SIZE.test(`${w}${next}`)) {
      if (SIZE.test(`${w}${next}`) && !SIZE.test(w)) {
        keep.push(`${w}${next}`);
        i++;
      } else keep.push(w);
      continue;
    }
    if (qty === null) {
      const m = /^x?(\d+(?:\.\d+)?)x?$/.exec(w);
      if (m) {
        qty = Number(m[1]);
        qtyAt = i;
        if (next === 'dozen' || next === 'doz') {
          qty *= 12;
          pack = 'piece';
          i++;
        }
        continue;
      }
      if (NUMBER_WORDS[w] !== undefined && (w !== 'a' && w !== 'an' ? true : Boolean(PACK_WORDS[next]))) {
        qty = NUMBER_WORDS[w];
        qtyAt = i;
        if (w !== 'dozen' && (next === 'dozen' || next === 'doz')) {
          qty *= 12;
          pack = 'piece';
          i++;
        } else if (w === 'dozen') pack = 'piece';
        continue;
      }
    }
    if (PACK_WORDS[w]) {
      const kind = PACK_WORDS[w];
      /* A carton word always names the pack. A piece or pack word only does
         right beside the quantity; elsewhere it is part of the name
         ("Peak milk sachet"), and is kept for matching. */
      const besideQty = qtyAt !== null && (i === qtyAt + 1 || i === qtyAt - 1);
      if (kind === 'carton') {
        pack = 'carton';
        continue;
      }
      if (besideQty && !pack) {
        pack = kind;
        continue;
      }
      if (besideQty) continue;
      keep.push(w);
      continue;
    }
    keep.push(w);
  }
  return { qty, pack, rest: keep.join(' ') };
}

function lineKey(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function priceOf(product: Product | undefined, tier: PriceTier): number {
  return product?.pricing?.[tier] ?? product?.pricing?.OT ?? 0;
}

/** The words a correction is remembered by: what was written, less the quantity and pack. */
export function aliasKey(source: string): string {
  return readPiece(source).rest;
}

/**
 * Reads a whole message into LPO lines. `learned` holds corrections made on
 * this device ("coke 50cl" was Coca Cola 50cl), checked before any guessing,
 * so the reader gets better at this company's own shorthand.
 */
export function readOrder(text: string, products: Product[], tier: PriceTier, learned: Record<string, string> = {}): LpoLine[] {
  const index = indexProducts(products);
  const byId = new Map(products.map((p) => [p.id, p]));
  const out: LpoLine[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = stripChat(rawLine);
    if (!line || line.length < 2) continue;
    for (const piece of pieces(line)) {
      const clean = piece.trim();
      if (!clean) continue;
      const read = readPiece(clean);
      if (!read.rest || !/[a-z]/.test(read.rest)) continue;
      const known = learned[read.rest] ? byId.get(learned[read.rest]) : undefined;
      const ranked = known ? [{ product: known, score: 1 }, ...rankProducts(read.rest, index).filter((r) => r.product.id !== known.id)] : rankProducts(read.rest, index);
      const best = ranked[0];
      const isChatter = CHATTER.test(clean) && (!best || best.score < 0.6);
      if (isChatter) continue;
      /* A piece with no quantity and no convincing product is conversation. */
      if (read.qty === null && (!best || best.score < 0.55)) continue;

      const sure = best && best.score >= 0.72 && (!ranked[1] || best.score - ranked[1].score >= 0.08);
      const confidence: Confidence = !best || best.score < 0.4 ? 'none' : sure ? 'sure' : 'check';
      const product = confidence === 'none' ? undefined : best?.product;
      let qty = read.qty ?? 1;
      let note: string | undefined = read.qty === null ? 'No quantity written; set to 1.' : undefined;
      if (product && read.pack === 'piece' && /carton/i.test(product.unit)) {
        const per = piecesOf(product);
        if (per > 1) {
          note = `${qty} pieces written: ${Math.round((qty / per) * 1000) / 1000} cartons of ${per}.`;
          qty = Math.round((qty / per) * 1000) / 1000;
        }
      }
      out.push({
        key: lineKey(),
        source: clean,
        productId: product?.id ?? null,
        name: product?.name ?? titleCase(read.rest),
        unit: product ? unitWord(product.unit) : read.pack === 'piece' ? 'Piece' : 'Carton',
        qty,
        price: priceOf(product, tier),
        confidence,
        alternatives: ranked.slice(product ? 1 : 0, product ? 4 : 3).map((r) => r.product.id),
        ...(note ? { note } : {}),
      });
    }
  }
  return out;
}

export function unitWord(unit: string): string {
  const w = unit.replace(/^\s*per\s+/i, '').trim();
  return w ? w.charAt(0).toUpperCase() + w.slice(1) : 'Carton';
}

function titleCase(s: string): string {
  return s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

export function blankLine(): LpoLine {
  return { key: lineKey(), source: '', productId: null, name: '', unit: 'Carton', qty: 1, price: 0, confidence: 'sure', alternatives: [] };
}

/** Re-points a line at another product, at the tier's price. */
export function pickProduct(line: LpoLine, product: Product, tier: PriceTier): LpoLine {
  return { ...line, productId: product.id, name: product.name, unit: unitWord(product.unit), price: priceOf(product, tier), confidence: 'sure', note: undefined };
}

export function lpoNumber(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `LPO-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}`;
}
