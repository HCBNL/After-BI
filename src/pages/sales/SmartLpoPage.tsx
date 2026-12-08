/**
 * Smart LPO: paste an order as it was sent (WhatsApp, text, email) or snap
 * a photo of it, and get priced lines matched to the company's own products,
 * ready to check, edit and export as a PDF.
 *
 * Apart from the order process on purpose: nothing here creates an order,
 * moves stock or raises an invoice. An LPO is only kept if Save is pressed.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, FileDown, Plus, Save, Sparkles, Trash2, X } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge, Button, Card, Field, IconButton, Input, Modal, SearchInput, Select, Textarea, useToast } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useOrg } from '@/context/OrgContext';
import { cn } from '@/lib/cn';
import { formatDate, naira, todayISO } from '@/lib/format';
import { aliasKey, blankLine, lpoNumber, pickProduct, priceOf, readOrder, rankProducts, indexProducts, unitWord, type LpoLine } from '@/lib/smartLpo';
import { readImage } from '@/lib/lpoReader';
import { lpoPdf } from '@/lib/lpoPdf';
import { deleteLpo, listMyLpos, saveLpo, type SavedLpo } from '@/lib/lpos';
import { PRICE_TIERS, TIER_LABEL, type PriceTier, type Product } from '@/types';

/* Corrections made on this device, so the reader learns this company's shorthand. */
const LEARN_KEY = 'afterbi.lpo.learned';
function learned(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(LEARN_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}
function learn(source: string, productId: string) {
  const key = aliasKey(source);
  if (!key) return;
  try {
    const all = learned();
    all[key] = productId;
    localStorage.setItem(LEARN_KEY, JSON.stringify(all));
  } catch {
    /* private browsing: nothing is remembered, nothing breaks */
  }
}

const CONF: Record<LpoLine['confidence'], { label: string; tone: 'good' | 'warning' | 'critical' }> = {
  sure: { label: 'Matched', tone: 'good' },
  check: { label: 'Check', tone: 'warning' },
  none: { label: 'Not in your products', tone: 'critical' },
};

export default function SmartLpoPage() {
  const { user } = useAuth();
  const { products, settings } = useOrg();
  const toast = useToast();

  const [text, setText] = useState('');
  const [tier, setTier] = useState<PriceTier>('OT');
  const [lines, setLines] = useState<LpoLine[]>([]);
  const [customer, setCustomer] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [number, setNumber] = useState(() => lpoNumber());
  const [savedId, setSavedId] = useState<string | null>(null);
  const [reading, setReading] = useState<number | null>(null);
  const [busy, setBusy] = useState<'pdf' | 'save' | null>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedLpo[]>([]);
  const photo = useRef<HTMLInputElement>(null);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const total = lines.reduce((s, l) => s + l.qty * l.price, 0);
  const toCheck = lines.filter((l) => l.confidence !== 'sure').length;

  const uid = user?.id;
  useEffect(() => {
    if (!uid) return;
    listMyLpos(uid).then(setSaved).catch(() => setSaved([]));
  }, [uid]);

  const read = (from = text) => {
    if (!from.trim()) {
      toast.warning('Nothing to read', 'Paste the order message first, or snap a photo of it.');
      return;
    }
    const found = readOrder(from, products, tier, learned());
    if (!found.length) {
      toast.warning('No items found', 'Check the message has a product and a quantity on each line.');
      return;
    }
    setLines(found);
    const unsure = found.filter((l) => l.confidence !== 'sure').length;
    toast.success(`${found.length} ${found.length === 1 ? 'item' : 'items'} read`, unsure ? `${unsure} to check before you export.` : 'Every item matched a product.');
  };

  const fromPhoto = async (file?: File) => {
    if (!file) return;
    setReading(0);
    try {
      const got = await readImage(file, (p) => setReading(p));
      if (!got.trim()) throw new Error('No writing was found in that photo.');
      setText(got.trim());
      read(got);
    } catch (err) {
      toast.error('Could not read the photo', err instanceof Error ? err.message : 'Try a sharper, brighter photo.');
    } finally {
      setReading(null);
      if (photo.current) photo.current.value = '';
    }
  };

  /* A new price list re-prices every matched line. */
  const changeTier = (t: PriceTier) => {
    setTier(t);
    setLines((ls) => ls.map((l) => (l.productId ? { ...l, price: priceOf(byId.get(l.productId), t) } : l)));
  };

  const update = (key: string, patch: Partial<LpoLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const remove = (key: string) => setLines((ls) => ls.filter((l) => l.key !== key));

  const choose = (key: string, p: Product) => {
    setLines((ls) =>
      ls.map((l) => {
        if (l.key !== key) return l;
        if (l.source) learn(l.source, p.id);
        return pickProduct(l, p, tier);
      }),
    );
    setPicking(null);
  };

  const fresh = () => {
    setText('');
    setLines([]);
    setCustomer('');
    setPhone('');
    setNote('');
    setNumber(lpoNumber());
    setSavedId(null);
  };

  const exportPdf = async () => {
    if (!lines.length) return;
    setBusy('pdf');
    try {
      const outcome = await lpoPdf({ number, date: formatDate(todayISO()), customer, phone, tier, note, lines }, settings);
      if (outcome.status === 'unsupported') toast.warning('Not saved', outcome.reason);
    } catch (err) {
      toast.error('Export failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (!user || !lines.length) return;
    setBusy('save');
    try {
      const id = await saveLpo({
        id: savedId ?? undefined,
        number,
        customer: customer.trim(),
        phone: phone.trim(),
        tier,
        note: note.trim(),
        lines: lines.map((l) => ({ productId: l.productId, name: l.name, unit: l.unit, qty: l.qty, price: l.price })),
        total,
        by: user.id,
        byName: `${user.firstName} ${user.lastName}`.trim(),
      });
      setSavedId(id);
      setSaved(await listMyLpos(user.id));
      toast.success(`${number} saved`);
    } catch (err) {
      toast.error('Not saved', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const open = (x: SavedLpo) => {
    setSavedId(x.id);
    setNumber(x.number);
    setCustomer(x.customer);
    setPhone(x.phone);
    setNote(x.note);
    setTier(x.tier);
    setText('');
    setLines(x.lines.map((l) => ({ ...blankLine(), ...l })));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const drop = async (x: SavedLpo) => {
    try {
      await deleteLpo(x.id);
      setSaved((s) => s.filter((y) => y.id !== x.id));
      if (savedId === x.id) setSavedId(null);
    } catch (err) {
      toast.error('Not removed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div>
      <PageHeader
        title="Smart LPO"
        description="Paste an order or snap a photo. Items are matched and priced, ready to check. Nothing is kept unless you save."
      />

      {/*
        * Two cards of one height, on one rhythm: every gap inside is 20px
        * (space-y-5), every control 44px high, and each card ends on a footer
        * row divided by a hairline, so the two bottoms line up on a laptop.
        */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* the message */}
        <Card className="flex flex-col">
          <h2 className="text-lead font-bold tracking-[-0.01em] text-primary">The order, as it was sent</h2>
          <Textarea
            aria-label="The order, as it was sent"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={9}
            className="mt-4 min-h-[220px] flex-1 resize-none"
            placeholder={'Good morning sir\nPls send 10 ctns Indomie chicken, 5 ctn Golden Penny spaghetti\n2 bags sugar'}
          />

          <div className="mt-5 grid grid-cols-[minmax(0,1fr)_auto_auto] items-end gap-2">
            <Field label="Price list">
              <Select value={tier} onChange={(e) => changeTier(e.target.value as PriceTier)}>
                {PRICE_TIERS.map((t) => (
                  <option key={t} value={t}>
                    {TIER_LABEL[t]}
                  </option>
                ))}
              </Select>
            </Field>
            <Button icon={<Sparkles size={16} />} onClick={() => read()} disabled={reading !== null}>
              Read order
            </Button>
            <IconButton label="Snap or upload a photo" className="h-11 w-11 rounded-full border border-hairline" onClick={() => photo.current?.click()} disabled={reading !== null}>
              <Camera size={18} />
            </IconButton>
            <input ref={photo} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void fromPhoto(e.target.files?.[0])} />
          </div>

          <p className="mt-5 border-t border-hairline pt-4 text-label text-muted">
            {reading !== null
              ? `Reading the photo… ${Math.round(reading * 100)}%`
              : 'Photos are read on this device. Clear screenshots and printed orders read best; handwriting may need a few fixes.'}
          </p>
        </Card>

        {/* the LPO */}
        <Card className="flex flex-col">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lead font-bold tracking-[-0.01em] text-primary">The LPO</h2>
            <p className="truncate text-label text-secondary">
              <span className="notranslate font-semibold text-primary">{number}</span> · {TIER_LABEL[tier]}
              {savedId && <span> · saved</span>}
            </p>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Customer">
              <Input value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Who the order is from" />
            </Field>
            <Field label="Phone">
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="Optional" />
            </Field>
          </div>

          <div className="mt-5 flex-1 space-y-3">
            {!lines.length && (
              <div className="flex min-h-[148px] flex-col items-center justify-center rounded-2xl border border-dashed border-hairline px-4 py-6 text-center">
                <p className="font-semibold text-primary">No items yet</p>
                <p className="mt-1 text-label text-secondary">Paste the order and press Read order, or add an item by hand.</p>
              </div>
            )}
            {lines.map((l, i) => {
              const c = CONF[l.confidence];
              const p = l.productId ? byId.get(l.productId) : undefined;
              return (
                <div key={l.key} className={cn('rounded-2xl border p-3 sm:p-4', l.confidence === 'sure' ? 'border-hairline' : l.confidence === 'check' ? 'border-amber-300' : 'border-red-300')}>
                  <div className="flex items-start gap-3">
                    <span className="mt-1 w-5 shrink-0 text-right text-label text-secondary">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <button type="button" onClick={() => setPicking(l.key)} className="block w-full text-left">
                        <span className="line-clamp-2 font-semibold text-primary">{l.name || 'Choose a product'}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-label text-secondary">
                          {l.source && <Badge tone={c.tone}>{c.label}</Badge>}
                          <span>{p?.sku ? `${p.sku} · ` : ''}Tap to change</span>
                        </span>
                      </button>
                      {l.source && <p className="mt-1 truncate text-label italic text-secondary">“{l.source}”</p>}
                      {l.note && <p className="mt-1 text-label text-secondary">{l.note}</p>}
                    </div>
                    <IconButton label="Remove item" onClick={() => remove(l.key)}>
                      <Trash2 size={16} />
                    </IconButton>
                  </div>
                  <div className="mt-3 grid grid-cols-[repeat(3,minmax(0,1fr))] gap-2 sm:pl-8">
                    <Field label={`Qty (${l.unit})`}>
                      <Input inputMode="decimal" value={String(l.qty)} onChange={(e) => update(l.key, { qty: Math.max(0, Number(e.target.value.replace(/,/g, '')) || 0) })} />
                    </Field>
                    <Field label="Unit price">
                      <Input inputMode="decimal" value={String(l.price)} onChange={(e) => update(l.key, { price: Math.max(0, Number(e.target.value.replace(/,/g, '')) || 0) })} />
                    </Field>
                    <Field label="Amount">
                      <p className="flex h-11 items-center font-semibold text-primary">{naira(l.qty * l.price)}</p>
                    </Field>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-between gap-3">
            <Button variant="outline" size="sm" icon={<Plus size={15} />} onClick={() => setLines((ls) => [...ls, blankLine()])}>
              Add item
            </Button>
            <p className="flex items-baseline gap-2">
              <span className="text-label text-secondary">Total</span>
              <span className="tabular text-title font-bold text-primary">{naira(total)}</span>
            </p>
          </div>

          <Field label="Note" className="mt-5">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Delivery, payment terms, anything to add" />
          </Field>

          {toCheck > 0 && (
            <p className="mt-4 text-label text-secondary">
              {toCheck} {toCheck === 1 ? 'item needs' : 'items need'} a look: tap the name to pick the right product. The next order uses your pick.
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-hairline pt-4">
            <Button icon={<FileDown size={16} />} loading={busy === 'pdf'} disabled={!lines.length} onClick={() => void exportPdf()}>
              Export PDF
            </Button>
            <Button variant="outline" icon={<Save size={16} />} loading={busy === 'save'} disabled={!lines.length} onClick={() => void save()}>
              {savedId ? 'Save changes' : 'Save'}
            </Button>
            <Button variant="ghost" icon={<X size={16} />} onClick={fresh} className="ml-auto">
              Start again
            </Button>
          </div>
        </Card>
      </div>

      {saved.length > 0 && (
        <Card className="mt-5">
          <h2 className="text-title font-semibold text-primary">Saved LPOs</h2>
          <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
            {saved.map((x) => (
              <li key={x.id} className="flex items-center gap-3 py-3">
                <button type="button" onClick={() => open(x)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate font-semibold text-primary">
                    {x.customer || 'No customer'} <span className="notranslate font-normal text-secondary">· {x.number}</span>
                  </span>
                  <span className="text-label text-secondary">
                    {x.lines.length} items · {naira(x.total)} · {formatDate(x.savedAt)}
                  </span>
                </button>
                {savedId === x.id && <Check size={16} className="text-[var(--theme,#003ffa)]" aria-label="Open now" />}
                <IconButton label="Delete" onClick={() => void drop(x)}>
                  <Trash2 size={16} />
                </IconButton>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <ProductPicker
        open={picking !== null}
        line={lines.find((l) => l.key === picking)}
        products={products}
        onClose={() => setPicking(null)}
        onPick={(p) => picking && choose(picking, p)}
      />
    </div>
  );
}

function ProductPicker({ open, line, products, onClose, onPick }: { open: boolean; line?: LpoLine; products: Product[]; onClose: () => void; onPick: (p: Product) => void }) {
  const [q, setQ] = useState('');
  useEffect(() => {
    if (open) setQ('');
  }, [open]);
  const index = useMemo(() => indexProducts(products), [products]);
  const shown = useMemo(() => {
    const active = products.filter((p) => p.status !== 'inactive');
    if (q.trim()) return rankProducts(q, index).map((r) => r.product).slice(0, 40);
    const first = (line?.alternatives ?? []).map((id) => active.find((p) => p.id === id)).filter((p): p is Product => Boolean(p));
    const rest = active.filter((p) => !first.includes(p)).sort((a, b) => a.name.localeCompare(b.name));
    return [...first, ...rest].slice(0, 60);
  }, [q, index, products, line]);
  return (
    <Modal open={open} onClose={onClose} title="Pick the product" description={line?.source ? `“${line.source}”` : undefined}>
      <SearchInput value={q} onChange={setQ} placeholder="Search name, SKU or code" />
      <ul className="mt-3 max-h-[55vh] divide-y divide-[var(--border-hairline)] overflow-y-auto">
        {shown.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onPick(p)} className="flex w-full items-center justify-between gap-3 py-3 text-left">
              <span className="min-w-0">
                <span className="block truncate font-semibold text-primary">{p.name}</span>
                <span className="text-label text-secondary">
                  {p.sku ? `${p.sku} · ` : ''}
                  {unitWord(p.unit)}
                </span>
              </span>
              {line?.productId === p.id && <Check size={16} />}
            </button>
          </li>
        ))}
        {!shown.length && <li className="py-6 text-center text-label text-secondary">No product matches that search.</li>}
      </ul>
    </Modal>
  );
}
