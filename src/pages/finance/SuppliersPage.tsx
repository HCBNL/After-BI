/**
 * Suppliers: who we buy from. The mirror of Distributors, on the finance side.
 *
 * A list with each supplier's logo, contact, what they supply, what we owe
 * them and when it falls due. Tapping one opens their profile: logo, trading
 * and registered names, CAC and TIN, website, contacts, bank details, payment
 * terms, what is owed, and their recent bills, with Edit, Statement and
 * Record a bill one tap away. Everything is editable later; nothing is
 * deleted (an old supplier is set Inactive and drops off new bills).
 */

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, ExternalLink, FileText, Globe, Mail, MapPin, Pencil, Phone, Plus, Truck } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { CardStrip } from '@/components/ui/CardStrip';
import {
  Avatar,
  Badge,
  Button,
  DataTable,
  Drawer,
  Field,
  Input,
  Modal,
  SearchInput,
  Select,
  StatTile,
  Textarea,
  useToast,
  type Column,
} from '@/components/ui';
import { ImagePicker } from '@/components/ImagePicker';
import { StateSelect } from '@/components/StateSelect';
import { useAsync } from '@/hooks/useAsync';
import { listBills, listSuppliers, saveSupplier } from '@/lib/db';
import { formatDate, naira, nairaShort, todayISO } from '@/lib/format';
import { imageUrl } from '@/lib/cloudinary';
import type { Bill, Supplier } from '@/types';

const owedOn = (b: Bill) => (b.status === 'void' ? 0 : Math.max(0, b.total - (b.amountPaid ?? 0)));
const late = (b: Bill) => owedOn(b) > 0 && b.dueOn < todayISO();

/** "acme.com.ng" from "https://www.acme.com.ng/about". */
const siteLabel = (url: string) => url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/.*$/, '');

interface Position {
  owed: number;
  overdue: number;
  bills: Bill[];
  nextDue?: string;
}

export default function SuppliersPage() {
  const toast = useToast();
  const [tick, setTick] = useState(0);
  const reload = () => setTick((n) => n + 1);
  const suppliers = useAsync(() => listSuppliers(), [tick]);
  const bills = useAsync(() => listBills(), [tick]);
  const [search, setSearch] = useState('');
  const [show, setShow] = useState<'active' | 'inactive' | 'all'>('active');
  const [viewing, setViewing] = useState<Supplier | null>(null);
  const [editing, setEditing] = useState<Partial<Supplier> | null>(null);

  /* What we owe each supplier, worked out from their bills (never stored). */
  const positions = useMemo(() => {
    const map = new Map<string, Position>();
    for (const b of bills.data ?? []) {
      if (b.status === 'void') continue;
      const p = map.get(b.supplierId) ?? { owed: 0, overdue: 0, bills: [] };
      p.bills.push(b);
      const o = owedOn(b);
      p.owed += o;
      if (late(b)) p.overdue += o;
      if (o > 0 && (!p.nextDue || b.dueOn < p.nextDue)) p.nextDue = b.dueOn;
      map.set(b.supplierId, p);
    }
    return map;
  }, [bills.data]);

  const all = suppliers.data ?? [];
  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return all.filter((s) => {
      const status = s.status ?? 'active';
      if (show !== 'all' && status !== show) return false;
      if (!needle) return true;
      return [s.name, s.registeredName, s.contactName, s.supplies, s.location, s.cacNumber, s.phone, s.email]
        .some((v) => (v ?? '').toLowerCase().includes(needle));
    });
  }, [all, search, show]);

  const owed = [...positions.values()].reduce((t, p) => t + p.owed, 0);
  const overdue = [...positions.values()].reduce((t, p) => t + p.overdue, 0);
  const active = all.filter((s) => (s.status ?? 'active') === 'active').length;

  const columns: Column<Supplier>[] = [
    {
      key: 'name',
      header: 'Supplier',
      sortValue: (s) => s.name,
      cell: (s) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={s.name} src={s.logoUrl ? imageUrl(s.logoUrl, { width: 96 }) : undefined} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-body font-semibold text-primary">{s.name}</p>
            <p className="truncate text-caption text-muted">
              {[s.contactName, s.location].filter(Boolean).join(' · ') || s.phone || 'No contact yet'}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'supplies',
      header: 'Supplies',
      hideOnMobile: true,
      sortValue: (s) => s.supplies ?? '',
      cell: (s) => <span className="text-label text-secondary">{s.supplies || '·'}</span>,
    },
    {
      key: 'cac',
      header: 'CAC',
      hideOnMobile: true,
      cell: (s) => <span className="notranslate text-label text-secondary">{s.cacNumber || '·'}</span>,
    },
    {
      key: 'owed',
      header: 'We owe',
      align: 'right',
      sortValue: (s) => positions.get(s.id)?.owed ?? 0,
      cell: (s) => {
        const p = positions.get(s.id);
        if (bills.loading && !bills.data) return <span className="skeleton inline-block h-4 w-16 rounded" />;
        if (!p?.owed) return <span className="text-caption text-muted">Nothing owed</span>;
        return (
          <div>
            <p className="tabular text-label font-bold text-primary">{naira(p.owed)}</p>
            {p.overdue > 0 && <p className="tabular text-caption font-semibold text-status-critical">{naira(p.overdue)} overdue</p>}
          </div>
        );
      },
    },
    {
      key: 'terms',
      header: 'Terms',
      align: 'right',
      hideOnMobile: true,
      sortValue: (s) => s.termsDays,
      cell: (s) => <span className="tabular text-label text-secondary">{s.termsDays} days</span>,
    },
    {
      key: 'status',
      header: 'Status',
      hideOnMobile: true,
      sortValue: (s) => s.status ?? 'active',
      cell: (s) => <Badge tone={(s.status ?? 'active') === 'active' ? 'good' : 'neutral'}>{(s.status ?? 'active') === 'active' ? 'Active' : 'Inactive'}</Badge>,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Suppliers"
        description="Who we buy from: their details, CAC and bank, payment terms and what we owe each one."
        actions={
          <Button size="sm" icon={<Plus size={16} />} onClick={() => setEditing({ termsDays: 30, status: 'active' })}>
            New supplier
          </Button>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={search} onChange={setSearch} placeholder="Name, contact, CAC or what they supply…" className="max-w-sm flex-1" />
          <Select value={show} onChange={(e) => setShow(e.target.value as typeof show)} aria-label="Which suppliers" className="w-auto">
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="all">All suppliers</option>
          </Select>
        </div>
      </PageHeader>

      <CardStrip className="mb-5">
        <StatTile label="Suppliers" value={String(active)} icon={<Truck size={16} />} hint="Active" />
        <StatTile label="We owe" value={nairaShort(owed)} icon={<FileText size={16} />} hint="All open bills" />
        <StatTile label="Overdue" value={nairaShort(overdue)} tone={overdue ? 'critical' : undefined} hint="Past their due date" />
      </CardStrip>

      <DataTable
        rows={rows}
        columns={columns}
        getRowId={(s) => s.id}
        onRowClick={(s) => setViewing(s)}
        loading={suppliers.loading && !suppliers.data}
        emptyIcon={<Building2 size={22} />}
        emptyTitle={search ? 'Nothing matches that' : 'No suppliers yet'}
        emptyDescription={search ? 'Try another name.' : 'Add the companies you buy from.'}
      />

      {viewing && (
        <SupplierProfile
          supplier={all.find((s) => s.id === viewing.id) ?? viewing}
          position={positions.get(viewing.id)}
          onClose={() => setViewing(null)}
          onEdit={(s) => setEditing(s)}
        />
      )}

      {editing && (
        <SupplierForm
          value={editing}
          onClose={() => setEditing(null)}
          onDone={(name) => {
            setEditing(null);
            reload();
            toast.success(`${name} saved`);
          }}
        />
      )}
    </div>
  );
}

/* the profile */

function SupplierProfile({
  supplier: s,
  position,
  onClose,
  onEdit,
}: {
  supplier: Supplier;
  position?: Position;
  onClose: () => void;
  onEdit: (s: Supplier) => void;
}) {
  const navigate = useNavigate();
  const recent = (position?.bills ?? []).slice(0, 5);
  const inactive = (s.status ?? 'active') === 'inactive';

  const contact: { icon: typeof Phone; text: string; href?: string }[] = [
    ...(s.phone ? [{ icon: Phone, text: s.phone, href: `tel:${s.phone.replace(/\s+/g, '')}` }] : []),
    ...(s.email ? [{ icon: Mail, text: s.email, href: `mailto:${s.email}` }] : []),
    ...(s.website ? [{ icon: Globe, text: siteLabel(s.website), href: s.website }] : []),
    ...(s.address || s.location ? [{ icon: MapPin, text: [s.address, s.location].filter(Boolean).join(', ') }] : []),
  ];

  const facts: [string, string | undefined][] = [
    ['Registered name', s.registeredName],
    ['CAC number', s.cacNumber],
    ['TIN', s.tin],
    ['Supplies', s.supplies],
    ['Contact person', s.contactName],
    ['Payment terms', `${s.termsDays} days after the bill date`],
  ];
  const bank: [string, string | undefined][] = [
    ['Bank', s.bankName],
    ['Account number', s.accountNumber],
    ['Account name', s.accountName],
  ];

  return (
    <Drawer open onClose={onClose} title="Supplier" width="max-w-lg">
      <div className="space-y-5">
        <div className="flex items-center gap-4">
          <Avatar name={s.name} src={s.logoUrl ? imageUrl(s.logoUrl, { width: 160 }) : undefined} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-title font-bold text-primary">{s.name}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge tone={inactive ? 'neutral' : 'good'}>{inactive ? 'Inactive' : 'Active'}</Badge>
              {s.cacNumber && <Badge tone="brand">{s.cacNumber}</Badge>}
            </div>
          </div>
        </div>

        {contact.length > 0 && (
          <ul className="space-y-2">
            {contact.map((c) => (
              <li key={c.text} className="flex items-center gap-3 text-label">
                <c.icon size={15} className="shrink-0 text-muted" aria-hidden />
                {c.href ? (
                  <a
                    href={c.href}
                    target={c.icon === Globe ? '_blank' : undefined}
                    rel="noreferrer"
                    className="inline-flex min-w-0 items-center gap-1 truncate font-semibold text-[var(--theme,#003ffa)] hover:underline"
                  >
                    {c.text}
                    {c.icon === Globe && <ExternalLink size={12} aria-hidden />}
                  </a>
                ) : (
                  <span className="min-w-0 text-secondary">{c.text}</span>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-hairline p-4">
            <p className="text-caption text-muted">We owe</p>
            <p className="tabular mt-1 text-title font-bold text-primary">{naira(position?.owed ?? 0)}</p>
            {position?.nextDue && <p className="mt-1 text-caption text-muted">Next due {formatDate(position.nextDue)}</p>}
          </div>
          <div className="rounded-2xl border border-hairline p-4">
            <p className="text-caption text-muted">Overdue</p>
            <p className={`tabular mt-1 text-title font-bold ${position?.overdue ? 'text-status-critical' : 'text-primary'}`}>{naira(position?.overdue ?? 0)}</p>
            <p className="mt-1 text-caption text-muted">{position?.bills.length ?? 0} bills in all</p>
          </div>
        </div>

        <Section title="Business details" rows={facts} />
        <Section title="Bank details" rows={bank} empty="Add their bank to pay them without asking again." />

        <div>
          <p className="text-label font-bold text-primary">Recent bills</p>
          {recent.length ? (
            <ul className="mt-2 divide-y divide-[var(--border-hairline)] rounded-2xl border border-hairline">
              {recent.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="min-w-0">
                    <span className="notranslate block truncate text-label font-semibold text-primary">{b.billNumber}</span>
                    <span className="block text-caption text-muted">
                      {formatDate(b.issuedOn)} · due {formatDate(b.dueOn)}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="tabular block text-label font-bold text-primary">{naira(b.total)}</span>
                    <span className={`block text-caption ${late(b) ? 'font-semibold text-status-critical' : 'text-muted'}`}>
                      {owedOn(b) === 0 ? 'Paid' : late(b) ? 'Overdue' : `${naira(owedOn(b))} owed`}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 rounded-2xl border border-dashed border-hairline px-4 py-5 text-center text-label text-muted">No bills from them yet.</p>
          )}
        </div>

        {s.note && (
          <div>
            <p className="text-label font-bold text-primary">Note</p>
            <p className="mt-1 whitespace-pre-line text-label text-secondary">{s.note}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-t border-hairline pt-4">
          <Button icon={<Pencil size={15} />} onClick={() => onEdit(s)}>
            Edit details
          </Button>
          <Button variant="outline" icon={<FileText size={15} />} onClick={() => navigate(`../payables?view=statement&supplier=${s.id}`)}>
            Statement
          </Button>
          {!inactive && (
            <Button variant="ghost" icon={<Plus size={15} />} onClick={() => navigate(`../payables?record=${s.id}`)}>
              Record a bill
            </Button>
          )}
        </div>
      </div>
    </Drawer>
  );
}

function Section({ title, rows, empty }: { title: string; rows: [string, string | undefined][]; empty?: string }) {
  const filled = rows.filter(([, v]) => v);
  return (
    <div>
      <p className="text-label font-bold text-primary">{title}</p>
      {filled.length ? (
        <dl className="mt-2 rounded-2xl border border-hairline px-4">
          {filled.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-4 border-b border-hairline py-3 last:border-0">
              <dt className="text-label text-muted">{k}</dt>
              <dd className="notranslate text-right text-label font-semibold text-primary">{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 rounded-2xl border border-dashed border-hairline px-4 py-5 text-center text-label text-muted">{empty ?? 'Nothing added yet.'}</p>
      )}
    </div>
  );
}

/* add or edit */

export function SupplierForm({
  value,
  onClose,
  onDone,
}: {
  value: Partial<Supplier>;
  onClose: () => void;
  onDone: (name: string, id: string) => void;
}) {
  const toast = useToast();
  const [s, setS] = useState<Partial<Supplier>>(value);
  const [busy, setBusy] = useState(false);
  useEffect(() => setS(value), [value.id]);
  const set = <K extends keyof Supplier>(key: K, v: Supplier[K]) => setS((cur) => ({ ...cur, [key]: v }));
  const text = (key: keyof Supplier) => ({
    value: String(s[key] ?? ''),
    onChange: (e: { target: { value: string } }) => set(key, e.target.value as never),
  });

  const save = async () => {
    if (!s.name?.trim()) {
      toast.warning('A supplier needs a name');
      return;
    }
    setBusy(true);
    try {
      const id = await saveSupplier({ ...(s as Supplier), name: s.name, termsDays: Number(s.termsDays ?? 0) });
      onDone(s.name.trim(), id);
    } catch (err) {
      toast.error('Not saved', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={s.id ? s.name || 'Supplier' : 'New supplier'}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={busy} disabled={!s.name?.trim()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
          <ImagePicker kind="logo" value={s.logoUrl ?? ''} onChange={(url) => set('logoUrl', url)} label="Logo" shape="circle" size={88} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Trading name" required>
              <Input {...text('name')} autoFocus={!s.id} placeholder="As on their invoices" />
            </Field>
            <Field label="Contact person">
              <Input {...text('contactName')} placeholder="Who we deal with" />
            </Field>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Registered business name" hint="If different from the trading name">
            <Input {...text('registeredName')} placeholder="As on the CAC certificate" />
          </Field>
          <Field label="CAC number" hint="RC or BN number">
            <Input value={s.cacNumber ?? ''} onChange={(e) => set('cacNumber', e.target.value.toUpperCase())} placeholder="RC 1234567 or BN 1234567" />
          </Field>
          <Field label="TIN" hint="Tax identification number">
            <Input {...text('tin')} inputMode="numeric" placeholder="12345678-0001" />
          </Field>
          <Field label="What they supply">
            <Input {...text('supplies')} placeholder="Noodles, haulage, packaging…" />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone">
            <Input {...text('phone')} inputMode="tel" />
          </Field>
          <Field label="Email">
            <Input {...text('email')} type="email" />
          </Field>
          <Field label="Website">
            <Input {...text('website')} inputMode="url" placeholder="supplier.com.ng" />
          </Field>
          <Field label="State">
            <StateSelect value={s.location ?? ''} onChange={(next) => set('location', next)} />
          </Field>
        </div>

        <Field label="Address">
          <Textarea rows={2} {...text('address')} placeholder="Plot 4, Industrial Estate, Ikeja" />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Payment terms" hint="Days after the bill date">
            <Input type="number" min={0} value={s.termsDays ?? 30} onChange={(e) => set('termsDays', Number(e.target.value))} />
          </Field>
          <Field label="Status">
            <Select value={s.status ?? 'active'} onChange={(e) => set('status', e.target.value as Supplier['status'])}>
              <option value="active">Active (buying from them)</option>
              <option value="inactive">Inactive (kept for history)</option>
            </Select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Their bank">
            <Input {...text('bankName')} />
          </Field>
          <Field label="Account number">
            <Input {...text('accountNumber')} inputMode="numeric" maxLength={10} />
          </Field>
          <Field label="Account name">
            <Input {...text('accountName')} />
          </Field>
        </div>

        <Field label="Note">
          <Textarea rows={2} {...text('note')} placeholder="Delivery days, minimum order, anything to remember" />
        </Field>
      </div>
    </Modal>
  );
}
