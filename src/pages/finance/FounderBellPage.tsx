/**
 * For FounderBell: the files FounderBell takes exactly as they are.
 *
 * One place, one month, one button per file. Each file carries the headers
 * FounderBell reads and the month in its name, so on the FounderBell side
 * there is nothing to choose: pick the file and import.
 *
 * Analytics and Reports download different files (with shares, ranks and
 * dates) and FounderBell refuses them, so the FounderBell files live only here.
 */
import { useState, type ReactNode } from 'react';
import { Download, FileSpreadsheet, Package, Receipt } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { MonthSelect, monthLabel } from '@/components/MonthSelect';
import { Button, Hint, useToast } from '@/components/ui';
import { IconArt } from '@/components/ui/IconArt';
import { downloadCsv } from '@/lib/download';
import { founderMonthlySales, founderProducts, founderReceivables } from '@/lib/founderbell';
import { todayISO } from '@/lib/format';

type FileKind = 'sales' | 'books' | 'products';

/** The month just closed: the one sent to FounderBell. */
function lastMonth(): string {
  const y = Number(todayISO().slice(0, 4));
  const m = Number(todayISO().slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

export default function FounderBellPage() {
  const toast = useToast();
  const [month, setMonth] = useState(lastMonth);
  const [busy, setBusy] = useState<FileKind | null>(null);
  const [year, mm] = month.split('-').map(Number);
  const tag = `${year}-${String(mm).padStart(2, '0')}`;

  const save = async (kind: FileKind, run: () => Promise<void>) => {
    setBusy(kind);
    try {
      await run();
    } catch (err) {
      toast.error('Not downloaded', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const sales = () =>
    save('sales', async () => {
      const out = await founderMonthlySales(year, mm);
      if (out.rows.length <= 1) return void toast.warning(`No sales in ${monthLabel(month)}`, 'No fulfilled orders were found for that month.');
      const outcome = await downloadCsv(`afterbi-sales-${tag}-founderbell.csv`, out.rows);
      if (outcome.status === 'unsupported') return void toast.warning('Not saved', outcome.reason);
      toast.success(
        `${out.rows.length - 1} lines from ${out.orders} orders`,
        out.noDepot ? `${out.noDepot} orders had no depot on record and were left out.` : 'In FounderBell: Operations, Sold from AfterBI, Import sales.',
      );
    });

  const books = () =>
    save('books', async () => {
      const out = await founderReceivables(year, mm);
      if (out.rows.length <= 1) return void toast.warning(`Nothing in ${monthLabel(month)}`, 'No invoices were issued and no payments received.');
      const outcome = await downloadCsv(`afterbi-receivables-${tag}-founderbell.csv`, out.rows);
      if (outcome.status === 'unsupported') return void toast.warning('Not saved', outcome.reason);
      const where = 'In FounderBell: Books, Receivables, Import from AfterBI.';
      if (!out.costed) toast.warning(`${out.invoices} invoices and ${out.payments} payments`, `Cost of sales is left out: only an admin can read the costings. ${where}`);
      else if (out.uncosted.length) toast.warning(`${out.invoices} invoices and ${out.payments} payments`, `No costing yet for ${out.uncosted.slice(0, 3).join(', ')}${out.uncosted.length > 3 ? ` and ${out.uncosted.length - 3} more` : ''}. ${where}`);
      else toast.success(`${out.invoices} invoices and ${out.payments} payments`, where);
    });

  const products = () =>
    save('products', async () => {
      const rows = await founderProducts();
      const outcome = await downloadCsv('afterbi-products-founderbell.csv', rows);
      if (outcome.status === 'unsupported') return void toast.warning('Not saved', outcome.reason);
      toast.success(`${rows.length - 1} products`, 'In FounderBell: Operations, Products, Import.');
    });

  return (
    <div>
      <PageHeader title="For FounderBell" description="Download here, upload in FounderBell. The files are made the way FounderBell reads them, so nothing needs choosing there." />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <MonthSelect value={month} onChange={setMonth} back={36} label="Month" />
        <Hint label="About the month">The month just closed is picked for you. Its name goes into the file, and FounderBell reads it from there.</Hint>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <FileCard
          id="founder-sales"
          icon={FileSpreadsheet}
          title="Monthly sales"
          info="What each depot sold that month by SKU code, less returns, valued net of credit notes. Takes the sold stock off each warehouse in FounderBell."
          where="Operations, Sold from AfterBI"
        >
          <Button icon={<Download size={15} />} loading={busy === 'sales'} disabled={Boolean(busy)} onClick={() => void sales()}>
            Download
          </Button>
        </FileCard>
        <FileCard
          id="founder-books"
          icon={Receipt}
          title="Invoices and payments"
          info="Every invoice issued and every payment or credit received that month, with cost of sales. Download as an admin so the cost is included."
          where="Books, Receivables"
        >
          <Button icon={<Download size={15} />} loading={busy === 'books'} disabled={Boolean(busy)} onClick={() => void books()}>
            Download
          </Button>
        </FileCard>
        <FileCard
          id="founder-products"
          icon={Package}
          title="Products"
          info="Every product with its SKU code and unit, so both apps know the same list. Send it when products change."
          where="Operations, Products"
        >
          <Button variant="outline" icon={<Download size={15} />} loading={busy === 'products'} disabled={Boolean(busy)} onClick={() => void products()}>
            Download
          </Button>
        </FileCard>
      </div>
    </div>
  );
}

function FileCard({ id, icon, title, info, where, children }: { id: string; icon: typeof Download; title: string; info: string; where: string; children: ReactNode }) {
  return (
    <section className="surface-card flex flex-col gap-4 rounded-2xl border border-hairline p-5 shadow-card">
      <div className="flex items-center gap-3">
        <IconArt icon={icon} id={id} size={44} />
        <h2 className="min-w-0 flex-1 text-body font-semibold text-primary">{title}</h2>
      </div>
      <p className="text-label text-muted">
        Upload in FounderBell: <span className="font-semibold text-secondary">{where}</span>
      </p>
      {/* The button and its (i) on one row. */}
      <div className="mt-auto flex items-center gap-2">
        {children}
        <Hint label={`About ${title}`}>{info}</Hint>
      </div>
    </section>
  );
}
