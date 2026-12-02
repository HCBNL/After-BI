/**
 * Reports: the spreadsheet somebody asked for.
 *
 * WHY THIS SCREEN IS DELIBERATELY BORING
 *
 * Because it is an export, not an analysis. Every attempt to make a reporting
 * screen do the analysis ends the same way: it answers the four questions
 * somebody thought of, and the finance manager exports to Excel anyway to
 * answer the fifth. So this picks a range, picks a dataset, and produces a
 * clean CSV: and the charts live on the screens where the numbers are acted
 * on, not here.
 *
 * CSV rather than XLSX on purpose: it opens in Excel, in Sheets and in
 * anything, needs no library in the bundle, and cannot carry a formula that
 * silently breaks in a different locale.
 */

import { useState } from 'react';
import { Download } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Field, Hint, Input, Select, useToast } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { listInvoices, listOrders, listSales, listStock } from '@/lib/db';
import { partnerScope } from '@/lib/roles';
import { todayISO } from '@/lib/format';
import { orderNet } from '@/lib/pricing';
import { downloadCsv } from '@/lib/download';
import { founderMonthlySales, founderReceivables } from '@/lib/founderbell';

type Dataset = 'sales' | 'orders' | 'invoices' | 'stock' | 'founderbell' | 'founderbooks';

const LABEL: Record<Dataset, string> = {
  sales: 'Sell-out',
  orders: 'Orders',
  invoices: 'Invoices',
  stock: 'Stock on hand',
  founderbell: 'Monthly sales for FounderBell',
  founderbooks: 'Invoices and payments for FounderBell',
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * A CSV cell that cannot break the file or the spreadsheet that opens it.
 *
 * Two hazards, both real. A value containing a comma, a quote or a newline
 * breaks the row unless it is quoted and its quotes doubled. And a value
 * starting with `=`, `+`, `-` or `@` is executed as a formula by Excel on
 * open: which is how an exported "customer name" becomes a CSV injection. The
 * leading apostrophe defuses it.
 */
function cell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  return [
    headers.map(cell).join(','),
    ...rows.map((row) => headers.map((header) => cell(row[header])).join(',')),
  ].join('\n');
}

export default function ReportsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const scope = partnerScope(user);

  const [dataset, setDataset] = useState<Dataset>('sales');
  const [from, setFrom] = useState(`${todayISO().slice(0, 7)}-01`);
  const [to, setTo] = useState(todayISO());
  const [busy, setBusy] = useState(false);
  /* Last month by default: the sales file is sent once a month has closed. */
  const thisYear = Number(todayISO().slice(0, 4));
  const thisMonth = Number(todayISO().slice(5, 7));
  const [year, setYear] = useState(thisMonth === 1 ? thisYear - 1 : thisYear);
  const [month, setMonth] = useState(thisMonth === 1 ? 12 : thisMonth - 1);
  /* Five years back and the current one, worked out from today: never a fixed list. */
  const years = Array.from({ length: 6 }, (_, i) => thisYear - i);

  const downloadFounderBell = async () => {
    setBusy(true);
    try {
      const out = await founderMonthlySales(year, month);
      if (out.rows.length <= 1) {
        toast.warning('No sales in that month', 'No fulfilled orders were found for it.');
        return;
      }
      const name = `afterbi-sales-${year}-${String(month).padStart(2, '0')}-founderbell.csv`;
      const outcome = await downloadCsv(name, out.rows);
      if (outcome.status === 'unsupported') {
        toast.warning('Not saved', outcome.reason);
        return;
      }
      toast.success(
        `${out.rows.length - 1} lines from ${out.orders} orders`,
        out.noDepot ? `${out.noDepot} orders had no depot on record and were left out.` : 'Import this file under Income from AfterBI in FounderBell.',
      );
    } catch (err) {
      toast.error('Export failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const downloadFounderBooks = async () => {
    setBusy(true);
    try {
      const out = await founderReceivables(year, month);
      if (out.rows.length <= 1) {
        toast.warning('Nothing in that month', 'No invoices were issued and no payments received.');
        return;
      }
      const name = `afterbi-receivables-${year}-${String(month).padStart(2, '0')}-founderbell.csv`;
      const outcome = await downloadCsv(name, out.rows);
      if (outcome.status === 'unsupported') {
        toast.warning('Not saved', outcome.reason);
        return;
      }
      if (!out.costed) toast.warning(`${out.invoices} invoices and ${out.payments} payments`, 'Cost of sales is left out: only an admin can read the costings. Import the file under Receivables in FounderBell.');
      else if (out.uncosted.length) toast.warning(`${out.invoices} invoices and ${out.payments} payments`, `No costing yet for ${out.uncosted.slice(0, 3).join(', ')}${out.uncosted.length > 3 ? ` and ${out.uncosted.length - 3} more` : ''}: their cost of sales is left out. Add a costing under Inventory, then download again.`);
      else toast.success(`${out.invoices} invoices and ${out.payments} payments`, 'With cost of sales. Import this file under Receivables in FounderBell.');
    } catch (err) {
      toast.error('Export failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const build = async (): Promise<Record<string, unknown>[]> => {
    switch (dataset) {
      case 'sales': {
        const rows = await listSales({ distributorId: scope, from, to, max: 5000 });
        return rows.map((s) => ({
          Date: s.saleDate,
          Product: s.productName,
          Distributor: s.distributorName,
          Outlet: s.outlet ?? '',
          Quantity: s.quantity,
          'Unit price': s.unitPrice,
          Total: s.total,
          'Keyed by': s.capturedByName,
        }));
      }
      case 'orders': {
        const rows = await listOrders({ distributorId: scope, max: 2000 });
        return rows
          .filter((o) => o.createdAt >= from && o.createdAt <= `${to}T23:59:59`)
          .map((o) => ({
            Order: o.orderNumber,
            Distributor: o.distributorName,
            Status: o.status,
            Lines: o.lines.length,
            'Order value': o.total,
            'Credit notes': o.creditTotal ?? 0,
            'Net value': orderNet(o),
            'Credit note numbers': (o.credits ?? []).map((c) => c.creditNumber).join(' '),
            'Raised by': o.createdByName,
            Raised: o.createdAt,
            Fulfilled: o.fulfilledAt ?? '',
          }));
      }
      case 'invoices': {
        const rows = await listInvoices({ distributorId: scope, max: 2000 });
        return rows
          .filter((i) => i.issuedOn >= from && i.issuedOn <= to)
          .map((i) => ({
            Invoice: i.invoiceNumber,
            Order: i.orderNumber ?? '',
            Distributor: i.distributorName,
            Issued: i.issuedOn,
            Due: i.dueOn,
            Total: i.total,
            Paid: i.amountPaid ?? 0,
            Owing: i.total - (i.amountPaid ?? 0),
            Status: i.status,
          }));
      }
      case 'founderbell':
      case 'founderbooks':
        return [];
      case 'stock': {
        const rows = await listStock();
        return rows.map((s) => ({
          Product: s.productName,
          Unit: s.unit,
          Depot: s.warehouseId,
          Quantity: s.quantity,
          Threshold: s.threshold,
          'Last moved': s.updatedAt ?? '',
        }));
      }
    }
  };

  const download = async () => {
    if (dataset === 'founderbell') return downloadFounderBell();
    if (dataset === 'founderbooks') return downloadFounderBooks();
    setBusy(true);
    try {
      const rows = await build();
      if (!rows.length) {
        toast.warning('Nothing in that range', 'Try a wider date range or a different dataset.');
        return;
      }

      const blob = new Blob([`﻿${toCsv(rows)}`], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `afterbi-${dataset}-${from}-to-${to}.csv`;
      link.click();
      URL.revokeObjectURL(url);

      toast.success(`${rows.length} rows exported`);
    } catch (err) {
      toast.error('Export failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Sales, stock and debtors, as a spreadsheet, for whoever asked for it in Excel."
      />

      <div className="rounded-2xl border border-hairline surface-card p-5 shadow-card sm:p-7">
        <div className="grid gap-4 lg:grid-cols-3">
        <Field label="What to export" required>
          <Select value={dataset} onChange={(e) => setDataset(e.target.value as Dataset)}>
            {(Object.keys(LABEL) as Dataset[]).filter((key) => (key !== 'founderbell' && key !== 'founderbooks') || !scope).map((key) => (
              <option key={key} value={key}>
                {LABEL[key]}
              </option>
            ))}
          </Select>
        </Field>

        {(dataset === 'founderbell' || dataset === 'founderbooks') && (
          <>
            <Field label="Month" required>
              <Select value={String(month)} onChange={(e) => setMonth(Number(e.target.value))}>
                {MONTHS.map((m, i) => (
                  <option key={m} value={String(i + 1)}>
                    {m}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Year" required>
              <Select value={String(year)} onChange={(e) => setYear(Number(e.target.value))}>
                {years.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        )}

        {dataset !== 'stock' && dataset !== 'founderbell' && dataset !== 'founderbooks' && (
          <>
            <Field label="From" required>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field label="To" required>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </>
        )}
        </div>

        {dataset === 'founderbell' && (
          <p className="mt-3 flex items-center gap-1.5 text-label text-secondary">
            One line per depot and SKU code: what left on fulfilled orders that month, less returns received, valued net of credit notes.
            <Hint label="About the FounderBell file">
              The columns are Warehouse, SKU code, Product, Quantity and Value (NGN), exactly what FounderBell reads. Depot names must
              match the branch names or codes in FounderBell, and SKU codes must match FounderBell's products.
            </Hint>
          </p>
        )}

        {dataset === 'founderbooks' && (
          <p className="mt-3 flex items-center gap-1.5 text-label text-secondary">
            Every invoice issued and every payment or credit received that month, for FounderBell's books.
            <Hint label="About the receivables file">
              Each row carries AfterBI's own id, so FounderBell books it once however often the file is imported. Invoices voided and
              payments reversed that month are written with their status, so FounderBell undoes them too. Each invoice carries the cost of its
              goods at the latest landed cost in Costing, so FounderBell books cost of sales with the sale. Download it as an admin.
            </Hint>
          </p>
        )}

        {dataset === 'stock' && (
          <p className="mt-3 flex items-center gap-1.5 text-label text-muted">
            Stock on hand is as of right now.
            <Hint label="About the stock export">
              It is a snapshot, so it has no date range. For stock movement over a period, export the ledger
              from the Movements screen.
            </Hint>
          </p>
        )}

        <div className="mt-5 flex items-center gap-2">
          <Button icon={<Download size={15} />} loading={busy} onClick={() => void download()}>
            Download CSV
          </Button>
          <Hint label="About the file">
            The file opens in Excel, Google Sheets or LibreOffice. Naira figures are plain numbers
            with no currency symbol, so they can be summed without cleaning.
          </Hint>
        </div>

      </div>
    </div>
  );
}
