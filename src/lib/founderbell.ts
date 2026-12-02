/**
 * Files for FounderBell, Contoric's back office.
 *
 * FounderBell keeps the stock ledger and the accounts for the group. Each
 * month it imports three things from AfterBI, and these builders write them in
 * exactly the columns FounderBell reads, so a file goes from one app into the
 * other without anybody renaming a header:
 *
 *   Products       SKU code, Product name, Unit
 *   Monthly sales  Warehouse, SKU code, Product, Quantity, Value (NGN)
 *   Stock count    SKU code, Product, Unit, Good qty, Damaged qty
 *   Receivables    one row per invoice and per payment, for the books
 *
 * The SKU code is the key that joins the two apps. A product with no SKU set
 * uses its count code, and failing that its id, so every row still has one;
 * filling in the SKU on the product is the clean fix.
 *
 * The warehouse is written by name. FounderBell matches it to a branch by the
 * branch's name or code, so the two must agree.
 */

import type { CsvCell } from './download';
import { fulfilmentDepots, listFulfilledBetween, listProducts, listReturnMovements, listWarehouses, receivablesBetween } from './db';
import { effectiveLines } from './pricing';
import { latestUnitCosts, listCostSheets } from './costing';
import { stockFactor } from './packs';
import type { Invoice, Product } from '@/types';
import type { VarianceLine } from './variance';

export const FOUNDERBELL_PRODUCT_HEAD = ['SKU code', 'Product name', 'Unit'];
export const FOUNDERBELL_SALES_HEAD = ['Warehouse', 'SKU code', 'Product', 'Quantity', 'Value (NGN)'];
export const FOUNDERBELL_COUNT_HEAD = ['SKU code', 'Product', 'Unit', 'Good qty', 'Damaged qty'];
export const FOUNDERBELL_RECEIVABLES_HEAD = ['Kind', 'AfterBI id', 'Number', 'Date', 'Due date', 'Customer id', 'Customer', 'Invoice id', 'Invoice', 'Amount (NGN)', 'Method', 'Reference', 'Status', 'Cost (NGN)'];

/** The code FounderBell knows this product by. */
export function founderSku(product: Pick<Product, 'id' | 'sku' | 'countCode'> | undefined, fallback = ''): string {
  return product?.sku?.trim() || product?.countCode?.trim() || product?.id || fallback;
}

/** "Per carton" → "Carton", the way FounderBell names a unit. */
export function founderUnit(unit?: string | null): string {
  const word = (unit ?? '').replace(/^\s*per\s+/i, '').trim();
  if (!word) return 'Carton';
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/** At most three decimals, which is what FounderBell keeps. */
function qty(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function money(n: number): number {
  return Math.round(n * 100) / 100;
}

/* ------------------------------------------------------------- products */

export async function founderProducts(): Promise<CsvCell[][]> {
  const products = await listProducts(true);
  const rows = products
    .filter((p) => !p.service)
    .map((p) => [founderSku(p), p.name, founderUnit(p.unit)]);
  return [FOUNDERBELL_PRODUCT_HEAD, ...rows];
}

/* --------------------------------------------------------- monthly sales */

/** Midnight in Lagos (UTC+1, no daylight saving) on the 1st of a month. */
function lagosMonthStart(year: number, month: number): Date {
  return new Date(Date.UTC(year, month - 1, 1, -1));
}

export interface FounderSales {
  rows: CsvCell[][];
  orders: number;
  /** Fulfilled orders whose depot could not be found. Left out of the file. */
  noDepot: number;
}

/**
 * One line per warehouse and SKU for the month: the quantity that left the
 * depot on fulfilled orders, less returns received back into it that month,
 * and the value net of credit notes. Services are left out: they are never
 * stocked.
 */
export async function founderMonthlySales(year: number, month: number): Promise<FounderSales> {
  const from = lagosMonthStart(year, month);
  const to = month === 12 ? lagosMonthStart(year + 1, 1) : lagosMonthStart(year, month + 1);

  const [orders, products, warehouses, returns] = await Promise.all([
    listFulfilledBetween(from, to),
    listProducts(),
    listWarehouses(),
    listReturnMovements(),
  ]);
  const depots = await fulfilmentDepots(orders.map((o) => o.id));
  const productById = new Map(products.map((p) => [p.id, p]));
  const depotName = new Map(warehouses.map((w) => [w.id, w.name]));

  const lines = new Map<string, { warehouse: string; sku: string; name: string; qty: number; value: number }>();
  const add = (warehouseId: string, productId: string, name: string, q: number, v: number) => {
    const product = productById.get(productId);
    if (product?.service) return;
    const warehouse = depotName.get(warehouseId) ?? warehouseId;
    const sku = founderSku(product, productId);
    const key = `${warehouse}\u0000${sku}`;
    const line = lines.get(key) ?? { warehouse, sku, name: product?.name ?? name, qty: 0, value: 0 };
    line.qty += q;
    line.value += v;
    lines.set(key, line);
  };

  let noDepot = 0;
  for (const order of orders) {
    const warehouseId = depots.get(order.id);
    const goods = effectiveLines(order).filter((l) => !l.service);
    if (!goods.length) continue;
    if (!warehouseId) {
      noDepot += 1;
      continue;
    }
    for (const l of goods) add(warehouseId, l.productId, l.productName, Number(l.quantity) || 0, Number(l.lineTotal) || 0);
  }

  for (const m of returns) {
    if (m.direction !== 'in') continue;
    const at = new Date(m.createdAt);
    if (!(at >= from && at < to)) continue;
    add(m.warehouseId, m.productId, m.productName, -(Number(m.quantity) || 0), 0);
  }

  const body = [...lines.values()]
    .sort((a, b) => a.warehouse.localeCompare(b.warehouse) || a.sku.localeCompare(b.sku))
    .map((l) => [l.warehouse, l.sku, l.name, qty(Math.max(0, l.qty)), money(l.value)]);
  return { rows: [FOUNDERBELL_SALES_HEAD, ...body], orders: orders.length, noDepot };
}

/* ------------------------------------------------------------ count sheet */

/**
 * A closed or open count as the sheet FounderBell's stock count takes. What was
 * found goes in Good qty, in the product's own stock unit; damaged goods are
 * not separated in an AfterBI count, so that column starts at nought for the
 * counter to fill in if they want. Products nobody counted are left out, so
 * they are not reported as found empty.
 */
export function founderCountSheet(lines: VarianceLine[], products: Product[]): CsvCell[][] {
  const byId = new Map(products.map((p) => [p.id, p]));
  const body = lines
    .filter((l) => l.state !== 'notCounted' && !byId.get(l.productId)?.service)
    .map((l) => {
      const product = byId.get(l.productId);
      const factor = product ? stockFactor(product) : Math.max(1, l.piecesPerUnit || 1);
      return [founderSku(product, l.productId), product?.name ?? l.productName, founderUnit(product?.unit ?? l.unit), qty(l.countedPieces / factor), 0];
    });
  return [FOUNDERBELL_COUNT_HEAD, ...body];
}

/**
 * Invoices and payments for FounderBell's books: every invoice issued and
 * every payment or credit received in the month, with AfterBI's own ids so
 * FounderBell books each once. Voided invoices and reversed payments are
 * written too, with their status, so FounderBell can undo what it booked;
 * that includes ones from earlier months voided or reversed in this one.
 * Drafts are left out: they are not invoices yet.
 */
export async function founderReceivables(year: number, month: number): Promise<{ rows: CsvCell[][]; invoices: number; payments: number; costed: boolean; uncosted: string[] }> {
  const mm = String(month).padStart(2, '0');
  const from = `${year}-${mm}-01`;
  const to = `${year}-${mm}-${String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, '0')}`;
  const [{ invoices, payments }, products, returned] = await Promise.all([receivablesBetween(from, to), listProducts(), listReturnMovements()]);
  /*
   * Cost of sales: each invoice's goods at their latest landed cost per unit,
   * from the costings. Only an admin can read costings; for anyone else the
   * column is left empty and FounderBell books the sales without their cost.
   */
  let costs: Map<string, number> | null = null;
  try {
    costs = latestUnitCosts(await listCostSheets());
  } catch {
    costs = null;
  }
  const service = new Set(products.filter((p) => p.service).map((p) => p.id));
  const uncosted = new Set<string>();
  const costOf = (lines: Invoice['lines']) => {
    if (!costs) return '';
    let total = 0;
    for (const l of lines ?? []) {
      if (l.service || service.has(l.productId)) continue;
      const unit = costs.get(l.productId);
      if (!unit) {
        uncosted.add(l.productName);
        continue;
      }
      total += unit * (Number(l.quantity) || 0);
    }
    return money(total);
  };
  const live = invoices.filter((i) => i.status !== 'draft').sort((a, b) => a.issuedOn.localeCompare(b.issuedOn) || a.invoiceNumber.localeCompare(b.invoiceNumber));
  const names = new Map(invoices.map((i) => [i.id, i.distributorName]));
  const rows: CsvCell[][] = [FOUNDERBELL_RECEIVABLES_HEAD];
  for (const i of live) {
    rows.push(['Invoice', i.id, i.invoiceNumber, i.issuedOn, i.dueOn, i.distributorId, i.distributorName, '', '', i.total, '', '', i.status === 'void' ? 'Void' : 'Issued', costOf(i.lines)]);
  }
  const paid = [...payments].sort((a, b) => a.paidOn.localeCompare(b.paidOn));
  for (const p of paid) {
    rows.push(['Payment', p.id, p.reference && p.method === 'credit' ? p.reference : p.id.slice(0, 8).toUpperCase(), p.paidOn, '', p.distributorId, names.get(p.invoiceId) ?? '', p.invoiceId, p.invoiceNumber, p.amount, p.method, p.reference ?? '', p.reversed ? 'Reversed' : 'Posted', '']);
  }
  /* Goods returned into a depot: back into stock at cost, out of cost of sales. Their credit comes as a payment above. */
  const lagosDay = (iso: string) => new Date(Date.parse(iso) + 3_600_000).toISOString().slice(0, 10);
  for (const m of returned) {
    if (!costs || m.direction !== 'in' || service.has(m.productId)) continue;
    const day = lagosDay(m.createdAt);
    if (day < from || day > to) continue;
    const unit = costs.get(m.productId);
    if (!unit) {
      uncosted.add(m.productName);
      continue;
    }
    rows.push(['Return', m.id, m.note || m.id.slice(0, 8).toUpperCase(), day, '', '', '', '', '', 0, '', '', 'Received', money(unit * (Number(m.quantity) || 0))]);
  }
  return { rows, invoices: live.length, payments: paid.length, costed: costs !== null, uncosted: [...uncosted].sort() };
}
