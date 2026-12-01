/**
 * Where to send the money.
 *
 * WHY THIS IS A SCREEN AND NOT A SENTENCE
 *
 * The fees screen tells a parent what is left to pay and then stops, which
 * leaves the one practical question unanswered: into what account. Today that
 * is settled by telephoning the school and writing ten digits on whatever is
 * to hand — and a digit misheard there is a transfer into somebody else's
 * account, which the school cannot trace and the parent cannot prove.
 *
 * So the account the office typed once in Settings is shown here, to every
 * parent, with a Copy button. Copying is the point: a number read off a screen
 * and typed into a banking app is the same transcription risk as one read down
 * a phone. The button puts the plain digits on the clipboard — no spaces, no
 * punctuation — because that is what a bank's field accepts.
 *
 * The number is DISPLAYED grouped (0123 456 789) and COPIED ungrouped. Those
 * are different jobs: the eye reads groups, the form wants digits.
 *
 * GetSchool never touches the money. This is the school's own account,
 * reproduced; nothing is charged, verified or held here.
 */

import { useState } from 'react';
import { Check, Copy, Landmark } from 'lucide-react';
import { Card, useToast } from '@/components/ui';
import { groupAccountNumber } from '@/lib/fees';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/cn';
import type { SchoolBankAccount } from '@/types';

export function PayIntoCard({ bank, className }: { bank: SchoolBankAccount; className?: string }) {
  const t = useT();
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  const plain = bank.accountNumber.replace(/\s+/g, '');

  const copy = async () => {
    try {
      /*
       * `navigator.clipboard` needs a secure context and a user gesture, and
       * is missing in a few in-app browsers a parent may well be using — a
       * link opened from WhatsApp, most of all. The fallback is the old
       * execCommand route, which works in all of them; if even that fails the
       * number is still on the screen to be read, so nothing is lost but the
       * convenience.
       */
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(plain);
      } else {
        const field = document.createElement('textarea');
        field.value = plain;
        field.setAttribute('readonly', '');
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.appendChild(field);
        field.select();
        document.execCommand('copy');
        document.body.removeChild(field);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t('Could not copy'), t('Please write the number down instead.'));
    }
  };

  return (
    <Card className={className}>
      <div className="flex items-center gap-2">
        <Landmark size={16} className="shrink-0 text-muted" aria-hidden />
        <h2 className="text-[12px] font-bold uppercase tracking-[0.08em] text-muted">{t('Where to pay')}</h2>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        {/*
          The number is the thing on this card, so it is set at the size of the
          balance it answers, and in tabular figures — proportional digits make
          a ten-digit run impossible to read in groups.
        */}
        <p className="text-[26px] font-extrabold leading-none tracking-[0.01em] tabular text-primary">
          {groupAccountNumber(bank.accountNumber)}
        </p>
        <button
          type="button"
          onClick={() => void copy()}
          className={cn(
            'tap inline-flex items-center gap-1.5 rounded-lg border border-hairline px-3 py-1.5 text-[13px] font-semibold transition-colors',
            copied
              ? 'border-transparent bg-status-good/10 text-status-good'
              : 'text-secondary hover:bg-[var(--surface-sunken)] hover:text-primary',
          )}
          aria-label={t('Copy the account number')}
        >
          {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          {copied ? t('Copied') : t('Copy')}
        </button>
      </div>

      <dl className="mt-3 space-y-1 text-[13.5px]">
        <div className="flex justify-between gap-3">
          <dt className="shrink-0 text-muted">{t('Account name')}</dt>
          <dd className="min-w-0 text-right font-semibold text-primary">{bank.accountName}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="shrink-0 text-muted">{t('Bank')}</dt>
          <dd className="min-w-0 text-right font-semibold text-primary">{bank.bankName}</dd>
        </div>
      </dl>

      {bank.instructions?.trim() && (
        <p className="mt-3 border-t border-hairline pt-3 text-[13px] leading-relaxed text-secondary">
          {bank.instructions}
        </p>
      )}

      {/*
        Said plainly, because a parent about to transfer money is entitled to
        know who is receiving it and who is not.
      */}
      <p className="mt-3 text-[12px] leading-relaxed text-muted">
        {t('This is the school’s own account. Payment is not made through GetSchool, and it shows here once the office records it.')}
      </p>
    </Card>
  );
}
