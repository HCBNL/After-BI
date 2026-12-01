/**
 * Company info: GetSchool's bank account and details, each one a tap to copy.
 *
 * Drawn in the theme colour (`gs-hero`, the same ground as the home panel),
 * with one of the owner's Primary artworks turning in the bank card's corner
 * and a Secondary artwork beside the "pay only here" note, the way AfterBI
 * does it. The picture sent to a school is a plain black card drawn on a
 * canvas (lib/bankImage). Fixed content: nothing here is read from the
 * database.
 */

import { useT } from '@/lib/i18n';
import { useState } from 'react';
import { Building2, Check, Copy, Download, Globe, Landmark, Mail, MapPin, Phone, ShieldCheck, type LucideIcon } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/components/ui';
import { IconArt } from '@/components/ui/IconArt';
import { Art } from '@/components/marketing/art';
import { EduArt } from '@/components/marketing/contoric';
import { Mark } from '@/components/brand/Mark';
import { cn } from '@/lib/cn';
import { saveFile } from '@/lib/download';
import { bankImage } from '@/lib/bankImage';

export const COMPANY = {
  name: 'GETSCHOOL TECHNOLOGY LTD',
  rc: 'RC 9844441',
  address: '12 Market Street, Shomolu, Lagos',
  phone: '09159576184',
  email: 'info@getschool.app',
  website: 'getschool.app',
  bank: {
    accountNumber: '1310691414',
    accountName: 'GETSCHOOL TECHNOLOGY LTD',
    bankName: 'PROVIDUS BANK',
    logo: '/brand/providus-bank.png',
  },
} as const;

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* Older browsers and some in-app webviews: fall back to a hidden field. */
    const field = document.createElement('textarea');
    field.value = text;
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    const ok = document.execCommand('copy');
    field.remove();
    return ok;
  }
}

function useCopy() {
  const t = useT();
  const toast = useToast();
  const [done, setDone] = useState<string | null>(null);
  const copy = async (key: string, text: string, label: string) => {
    if (await copyText(text)) {
      setDone(key);
      toast.success(t('{label} copied', { label }));
      window.setTimeout(() => setDone((k) => (k === key ? null : k)), 1800);
    } else {
      toast.error(t('Could not copy'), t('Press and hold to copy it instead.'));
    }
  };
  return { done, copy };
}

const spaced = (n: string) => n.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3');

export default function CompanyInfo() {
  const t = useT();
  const { done, copy } = useCopy();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const b = COMPANY.bank;
  const all = [
    `Account number: ${b.accountNumber}`,
    `Account name: ${b.accountName}`,
    `Bank: ${b.bankName}`,
    `To confirm, call: ${COMPANY.phone}`,
  ].join('\n');

  const download = async () => {
    setSaving(true);
    try {
      const blob = await bankImage({
        company: COMPANY.name,
        bankName: b.bankName,
        accountNumber: b.accountNumber,
        accountName: b.accountName,
        phone: COMPANY.phone,
        logoUrl: b.logo,
      });
      await saveFile('GetSchool_account_details.png', blob);
    } catch (err) {
      toast.error(t('Could not make the image'), err instanceof Error ? err.message : t('Try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('Company info')}
        description={t('GetSchool does not accept payment into any other account, whoever asks. If someone sends different details, check here first.')}
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          {/* ------------------------------------------------ the bank card */}
          <section className="gs-hero relative isolate w-full min-w-0 overflow-hidden rounded-[26px] p-5 text-white shadow-card sm:p-6">
            <Art name="bloom" speed={0.5} className="pointer-events-none absolute -bottom-20 -right-16 -z-10 h-48 w-48 opacity-90 sm:-bottom-24 sm:-right-20 sm:h-56 sm:w-56" />

            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5 rounded-2xl bg-white py-1.5 pl-1.5 pr-3.5 text-[#0a0a0b] shadow-card">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl">
                  <img src={b.logo} alt="" className="max-h-full max-w-full object-contain" />
                </span>
                <span className="truncate text-[12.5px] font-bold uppercase tracking-wide">{b.bankName}</span>
              </div>
              <button
                type="button"
                onClick={() => void download()}
                disabled={saving}
                aria-label={t('Download as a picture')}
                title={t('Download as a picture')}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-inset ring-white/20 transition-colors hover:bg-white/25 disabled:opacity-60"
              >
                <Download size={18} aria-hidden className={cn(saving && 'animate-pulse')} />
              </button>
            </div>

            <p className="mt-7 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/70">{t('Account number')}</p>
            <button
              type="button"
              onClick={() => void copy('number', b.accountNumber, t('Account number'))}
              className="group mt-1 flex w-full min-w-0 items-center justify-between gap-3 text-left"
              aria-label={t('Copy account number {n}', { n: b.accountNumber })}
            >
              <span className="min-w-0 truncate font-display text-[2rem] font-bold leading-none tracking-[0.03em] tabular sm:text-[2.6rem]">
                {spaced(b.accountNumber)}
              </span>
              <CopyMark done={done === 'number'} />
            </button>

            <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-2.5 sm:max-w-[78%]">
              <CardLine label={t('Account name')} value={b.accountName} done={done === 'name'} onCopy={() => void copy('name', b.accountName, t('Account name'))} />
              <CardLine label={t('To confirm, call')} value={COMPANY.phone} done={done === 'confirm'} onCopy={() => void copy('confirm', COMPANY.phone, t('Phone number'))} />
            </div>

            <button
              type="button"
              onClick={() => void copy('all', all, t('Account details'))}
              className="mt-5 inline-flex h-9 items-center gap-2 rounded-full bg-white px-3.5 text-[13px] font-bold text-[#0a0a0b] transition-transform hover:-translate-y-0.5"
            >
              {done === 'all' ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
              {done === 'all' ? t('Copied') : t('Copy all')}
            </button>
          </section>

          {/* ------------------------------------------ pay only here, with art */}
          <section className="flex items-center gap-4 overflow-hidden rounded-[22px] border border-hairline surface-card px-4 py-3 shadow-card sm:px-5 lg:flex-1">
            <EduArt name="secure-payment" className="h-16 w-16 shrink-0" eager />
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[15px] font-bold text-primary">
                <ShieldCheck size={16} className="shrink-0" aria-hidden />
                {t('Pay only into this account')}
              </p>
              <p className="mt-0.5 text-[13px] text-muted">{t('GetSchool accepts no other account.')}</p>
            </div>
          </section>
        </div>

        {/* ---------------------------------------------------- the company */}
        <section className="min-w-0 self-start overflow-hidden rounded-[22px] border border-hairline surface-card shadow-card lg:h-full lg:self-stretch">
          <div className="gs-hero relative isolate overflow-hidden p-5 text-white">
            <Art name="pinwheel" speed={0.5} className="pointer-events-none absolute -right-10 -top-12 -z-10 h-36 w-36 opacity-80" />
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white">
                <Mark size={30} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[17px] font-bold">{COMPANY.name}</p>
                <p className="text-[12.5px] font-semibold text-white/75">{COMPANY.rc}</p>
              </div>
            </div>
          </div>

          <ul className="divide-y divide-[var(--border-hairline)] px-2 py-1 sm:px-3">
            <Row icon={MapPin} id="company-address" label={t('Address')} value={COMPANY.address} done={done === 'addr'} onCopy={() => void copy('addr', COMPANY.address, t('Address'))} />
            <Row icon={Phone} id="company-phone" label={t('Phone')} value={COMPANY.phone} done={done === 'phone'} onCopy={() => void copy('phone', COMPANY.phone, t('Phone number'))} />
            <Row icon={Mail} id="company-email" label={t('Email')} value={COMPANY.email} done={done === 'email'} onCopy={() => void copy('email', COMPANY.email, t('Email'))} />
            <Row icon={Globe} id="company-web" label={t('Website')} value={COMPANY.website} done={done === 'web'} onCopy={() => void copy('web', `https://${COMPANY.website}`, t('Website'))} />
            <Row icon={Building2} id="company-rc" label={t('Registration')} value={COMPANY.rc} done={done === 'rc'} onCopy={() => void copy('rc', COMPANY.rc, t('RC number'))} />
            <Row icon={Landmark} id="company-bank" label={t('Bank')} value={b.bankName} done={done === 'bank'} onCopy={() => void copy('bank', b.bankName, t('Bank'))} />
          </ul>
        </section>
      </div>
    </div>
  );
}

function CopyMark({ done }: { done: boolean }) {
  return (
    <span
      className={cn(
        'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition-all group-hover:bg-white/25',
        done && '!bg-white !text-[#161618] scale-110',
      )}
    >
      {done ? <Check size={16} aria-hidden /> : <Copy size={15} aria-hidden />}
    </span>
  );
}

function CardLine({ label, value, done, onCopy }: { label: string; value: string; done: boolean; onCopy: () => void }) {
  return (
    <button
      type="button"
      onClick={onCopy}
      className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl bg-white/[0.12] px-3.5 py-2.5 text-left ring-1 ring-inset ring-white/15 backdrop-blur-sm"
    >
      <span className="min-w-0">
        <span className="block text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/70">{label}</span>
        <span className="mt-0.5 block break-words text-[14.5px] font-semibold">{value}</span>
      </span>
      <CopyMark done={done} />
    </button>
  );
}

function Row({ icon, id, label, value, done, onCopy }: { icon: LucideIcon; id: string; label: string; value: string; done: boolean; onCopy: () => void }) {
  return (
    <li>
      <button type="button" onClick={onCopy} className="group flex w-full min-w-0 items-center gap-3 rounded-2xl px-2 py-3 text-left transition-colors hover:bg-[var(--surface-sunken)]">
        <IconArt icon={icon} id={id} variant="tint" size={40} />
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</span>
          <span className="block truncate text-[14px] font-semibold text-primary">{value}</span>
        </span>
        <span
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-sunken)] text-secondary transition-all group-hover:text-primary',
            done && '!bg-[var(--text-primary)] !text-[var(--surface-card,#fff)] scale-110',
          )}
        >
          {done ? <Check size={16} aria-hidden /> : <Copy size={15} aria-hidden />}
        </span>
      </button>
    </li>
  );
}
