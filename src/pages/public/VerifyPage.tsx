/**
 * GetSchool Verify: one page that checks everything GetSchool issues.
 *
 *   /verify                    the front: scan a QR square, or type a number
 *   /verify/:reference         a report card (printed reference + QR)
 *   /verify/staff/:no?u=uid    a GetSchool field staff ID card
 *   /verify/student?s=&id=     a school's student ID card
 *   /verify/demo               a sample document from the field staff demo
 *
 * `api/verify.ts` answers each one. Nobody signs in: the person checking is a
 * gateman, a head teacher or an admissions officer with a card in hand.
 *
 * WHY THE CLOCK TICKS
 *
 * Anyone can screenshot a green tick and show it again later. So a real check
 * carries a live clock, to the second, with a moving sheen across the seal. A
 * screenshot does not move and its time is stale, and the page says so in
 * plain words, so the person checking knows what to look for.
 */

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  FileText,
  FlaskConical,
  IdCard,
  Phone,
  QrCode,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  ShieldX,
  UserRound,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Squares } from '@/components/home/HomeArt';
import { Mark } from '@/components/brand/Mark';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LangToggle } from '@/components/LangToggle';
import { QrScanner } from '@/components/QrScanner';
import { SocialIcon } from '@/components/marketing/SocialIcon';
import { Button, Input } from '@/components/ui';
import { cardLink } from '@/lib/businessCard';
import { formatDate } from '@/lib/format';
import { verifyPathFrom } from '@/lib/verifyLinks';
import { SUPPORT_WHATSAPP } from '@/lib/constants';
import { cn } from '@/lib/cn';
import { useBootDone } from '@/lib/boot';
import { useT } from '@/lib/i18n';

type Kind = 'result' | 'staff' | 'student' | 'demo';

interface Answer {
  valid: boolean;
  kind?: Kind;
  demo?: boolean;
  withdrawn?: boolean;
  reason?: string;
  reference?: string;
  school?: string;
  student?: string;
  admissionNo?: string;
  className?: string;
  term?: string;
  session?: string;
  average?: number | null;
  subjects?: number | null;
  publishedAt?: string | null;
  name?: string;
  staffNo?: string;
  position?: string;
  location?: string;
  phone?: string;
  email?: string;
}

const GS_PHONE = '+234 915 957 6184';

/* The same dark ground and faint squares as the dashboard's cards. */
const HERO_GROUND =
  'radial-gradient(120% 95% at 100% 0%, rgba(216, 30, 43, 0.28), transparent 58%), linear-gradient(145deg, #1b2027 0%, #101317 55%, #080a0c 100%)';
const SQUARE_TILE = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='26' height='26'%3E%3Crect x='3' y='3' width='20' height='20' rx='5' fill='white'/%3E%3C/svg%3E")`;

export default function VerifyPage() {
  const t = useT();
  useBootDone();
  const { reference = '', no = '' } = useParams();
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const kind: Kind | null = pathname.startsWith('/verify/staff/')
    ? 'staff'
    : pathname === '/verify/student'
      ? 'student'
      : pathname === '/verify/demo'
        ? 'demo'
        : reference || params.get('id')
          ? 'result'
          : null;

  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [scanning, setScanning] = useState(false);

  const query = params.toString();
  useEffect(() => {
    if (!kind) {
      setAnswer(null);
      return;
    }
    const q = new URLSearchParams(query);
    if (kind === 'result' && reference) q.set('ref', reference);
    if (kind === 'staff') q.set('no', no);
    if (kind !== 'result') q.set('kind', kind);
    let live = true;
    setBusy(true);
    fetch(`/api/verify?${q.toString()}`)
      .then((r) => r.json() as Promise<Answer>)
      .catch((): Answer => ({ valid: false, reason: 'Could not reach GetSchool. Check the connection and try again.' }))
      .then((body) => {
        if (!live) return;
        setAnswer({ ...body, kind: body.kind ?? kind });
        setCheckedAt(new Date());
      })
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [kind, reference, no, query]);

  const onScan = useCallback(
    (text: string) => {
      setScanning(false);
      const path = verifyPathFrom(text);
      if (path) navigate(path);
      else setAnswer({ valid: false, reason: 'That QR code is not a GetSchool code. Only scan the square printed on a GetSchool card.' });
    },
    [navigate],
  );

  return (
    <>
      <Seo
        title={t('GetSchool Verify')}
        description={t('Check that a GetSchool report card, staff ID card or student ID card is genuine.')}
        path="/verify"
        icon="/icon.svg"
        noindex
      />
      {scanning && <QrScanner onResult={onScan} onClose={() => setScanning(false)} />}

      <div className="min-h-[100dvh] surface-page">
        <header
          className="flex items-center justify-between px-5 pb-3 sm:px-8"
          style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1rem)' }}
        >
          <Link to="/" aria-label={t('GetSchool home')} className="flex items-center gap-2">
            <Mark size={28} />
            <span className="font-display text-[1.05rem] font-extrabold tracking-[-0.025em] text-primary">
              {t('GetSchool')}<span className="text-brand-600">.</span>
              <span className="ml-1.5 font-semibold tracking-normal text-muted">{t('Verify')}</span>
            </span>
          </Link>
          <LangToggle compact />
          <ThemeToggle compact />
        </header>

        <main className="mx-auto max-w-xl px-5 pb-20 sm:px-8">
          {kind ? (
            busy || !answer ? (
              <Checking />
            ) : (
              <Verdict answer={answer} checkedAt={checkedAt} onAgain={() => navigate('/verify')} onScan={() => setScanning(true)} />
            )
          ) : (
            <Front onScan={() => setScanning(true)} problem={answer?.reason} />
          )}

          <Link
            to="/"
            className="mt-10 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-secondary transition-colors hover:text-primary"
          >
            <ArrowLeft size={15} />
            {t('GetSchool home')}
          </Link>
        </main>
      </div>
    </>
  );
}

/* ----------------------------------------------------------- the front */

function Front({ onScan, problem }: { onScan: () => void; problem?: string }) {
  const t = useT();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'result' | 'staff'>('result');
  const [typed, setTyped] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const clean = typed.trim().replace(/^ref\s*/i, '');
    if (!clean) return;
    if (mode === 'staff') navigate(`/verify/staff/${encodeURIComponent(clean.toUpperCase())}`);
    else navigate(`/verify/${encodeURIComponent(clean)}`);
  };

  return (
    <>
      <div
        className="relative isolate mt-4 overflow-hidden rounded-3xl px-6 pb-7 pt-8 text-[#161618] shadow-card"
        style={{ backgroundImage: HERO_GROUND }}
      >
        {/* A field of small squares, fading out to the left, and the mark's four squares as scenery. */}
        <div
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.07]"
          style={{
            backgroundImage: SQUARE_TILE,
            backgroundSize: '26px 26px',
            maskImage: 'linear-gradient(115deg, transparent 15%, #000 75%)',
            WebkitMaskImage: 'linear-gradient(115deg, transparent 15%, #000 75%)',
          }}
        />
        <Squares className="pointer-events-none absolute -bottom-14 -right-12 -z-10 h-52 w-52 -rotate-12 text-[#161618]/[0.07]" />
        <span className="relative inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-black/[0.04]">
          <ShieldCheck size={24} aria-hidden />
        </span>
        <h1 className="relative mt-4 font-display text-[2rem] font-extrabold leading-[1.05] tracking-[-0.03em]">
          {t('Is it genuine?')}
        </h1>
        <p className="relative mt-2 max-w-sm text-[14.5px] leading-relaxed text-[#161618]/75">
          {t('Check a report card, a GetSchool staff ID or a student ID card in seconds. Scan the QR square printed on it.')}
        </p>
        <button
          type="button"
          onClick={onScan}
          className="tap relative mt-6 inline-flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#d81e2b] px-5 py-4 text-[16px] font-bold text-[#161618] shadow-[0_14px_30px_-12px_rgba(216,30,43,0.9)] transition-transform hover:brightness-110 active:scale-[0.98]"
        >
          <ScanLine size={20} aria-hidden /> {t('Scan a QR code')}
        </button>
        <div className="relative mt-5 grid grid-cols-3 gap-2 text-center text-[11.5px] font-semibold text-[#161618]/70">
          {[
            [FileText, 'Report cards'],
            [UserRound, 'Staff IDs'],
            [IdCard, 'Student IDs'],
          ].map(([Icon, label]) => {
            const I = Icon as typeof FileText;
            return (
              <span key={label as string} className="flex flex-col items-center gap-1 rounded-xl bg-black/[0.04] py-2.5">
                <I size={16} aria-hidden /> {label as string}
              </span>
            );
          })}
        </div>
      </div>

      {problem && <p className="mt-4 rounded-xl bg-[#d81e2b]/10 px-4 py-3 text-[13.5px] font-semibold text-[#b4141f] dark:text-[#ff6b75]">{problem}</p>}

      <form onSubmit={submit} className="mt-6 rounded-3xl border border-hairline p-5">
        <p className="text-[13px] font-bold uppercase tracking-[0.08em] text-muted">{t('Or type it')}</p>
        <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface-sunken)] p-1">
          {(
            [
              ['result', 'Report card'],
              ['staff', 'Staff ID'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMode(value)}
              className={cn(
                'rounded-lg py-2 text-[13.5px] font-semibold transition-colors',
                mode === value ? 'bg-[var(--surface-raised,white)] text-primary shadow-sm' : 'text-muted',
              )}
            >
              {t(label)}
            </button>
          ))}
        </div>
        <Input
          className="mt-3"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          aria-label={mode === 'staff' ? t('Staff number') : t('Report card reference')}
          placeholder={mode === 'staff' ? 'GS-123456' : '2025-2026-T1_STU-000123'}
        />
        <p className="mt-1.5 text-[12px] text-muted">
          {mode === 'staff'
            ? t('The staff number is on the front of the GetSchool staff ID card.')
            : t('The reference is printed at the foot of the report card, after “Ref”.')}
        </p>
        <Button type="submit" full size="lg" className="mt-4 !bg-[#d81e2b] hover:!brightness-110">
          {t('Check')}
        </Button>
      </form>
    </>
  );
}

/* --------------------------------------------------------- the answer */

function Checking() {
  const t = useT();
  return (
    <div className="mt-16 flex flex-col items-center text-center">
      <span className="relative inline-flex h-24 w-24 items-center justify-center">
        <span className="verify-seal-ring absolute inset-0 rounded-full border-4 border-dashed border-brand-600/40" />
        <QrCode size={34} className="text-brand-600" aria-hidden />
      </span>
      <p className="mt-5 text-[15px] font-semibold text-primary">{t('Checking with GetSchool…')}</p>
    </div>
  );
}

function useClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

const TITLES: Record<Kind, [string, string]> = {
  result: ['Genuine report card', 'Published by the school on GetSchool. Compare these details with the paper.'],
  staff: ['Verified GetSchool staff', 'This person works for GetSchool Technology Ltd. Compare the name with the card.'],
  student: ['Enrolled pupil', 'This pupil is currently on the school’s roll on GetSchool.'],
  demo: ['Sample document', ''],
};

function Verdict({
  answer,
  checkedAt,
  onAgain,
  onScan,
}: {
  answer: Answer;
  checkedAt: Date | null;
  onAgain: () => void;
  onScan: () => void;
}) {
  const t = useT();
  const now = useClock();
  const kind = answer.kind ?? 'result';
  const tone: 'good' | 'bad' | 'demo' = answer.demo ? 'demo' : answer.valid ? 'good' : 'bad';
  const [title, lead] =
    tone === 'good'
      ? TITLES[kind]
      : tone === 'demo'
        ? [TITLES.demo[0], answer.reason ?? '']
        : [answer.withdrawn ? 'No longer valid' : 'Could not verify', answer.reason ?? 'Nothing matches what was checked.'];

  const colours = {
    good: { ring: 'border-[#16a34a]', fill: 'bg-[#16a34a]', soft: 'bg-[#16a34a]/10 text-[#15803d] dark:text-[#4ade80]', Icon: BadgeCheck },
    bad: { ring: 'border-[#d81e2b]', fill: 'bg-[#d81e2b]', soft: 'bg-[#d81e2b]/10 text-[#b4141f] dark:text-[#ff6b75]', Icon: ShieldX },
    demo: { ring: 'border-[#d6a012]', fill: 'bg-[#d6a012]', soft: 'bg-[#d6a012]/12 text-[#a16207] dark:text-[#facc15]', Icon: FlaskConical },
  }[tone];

  const rows = detailRows(answer);
  const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const day = now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div className="mt-6">
      <div className="overflow-hidden rounded-3xl border border-hairline">
        {/* the seal */}
        <div className="relative flex flex-col items-center px-6 pb-6 pt-8 text-center">
          <span className="verify-pop relative inline-flex h-28 w-28 items-center justify-center">
            <span className={cn('verify-seal-ring absolute inset-0 rounded-full border-[3px] border-dashed opacity-60', colours.ring)} />
            <span className={cn('relative inline-flex h-20 w-20 items-center justify-center overflow-hidden rounded-full text-[#161618]', colours.fill)}>
              <span className="verify-sheen absolute inset-0" />
              <colours.Icon size={40} aria-hidden />
            </span>
          </span>
          <h1 className="mt-4 font-display text-[1.7rem] font-extrabold leading-tight tracking-[-0.02em] text-primary">{title}</h1>
          {lead && <p className="mt-1.5 max-w-sm text-[14px] leading-relaxed text-secondary">{lead}</p>}
        </div>

        {/* the live strip: what a screenshot cannot fake */}
        <div className={cn('flex items-center justify-between gap-3 px-5 py-2.5 text-[12.5px] font-semibold', colours.soft)}>
          <span className="inline-flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className={cn('absolute inline-flex h-full w-full animate-ping rounded-full opacity-60', colours.fill)} />
              <span className={cn('relative inline-flex h-2.5 w-2.5 rounded-full', colours.fill)} />
            </span>
            {t('Live check')}
          </span>
          <span className="tabular-nums">
            {day} · {time}
          </span>
        </div>

        {rows.length > 0 && (
          <dl className="px-5">
            {rows.map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-4 border-b border-hairline py-3 last:border-b-0">
                <dt className="shrink-0 text-[12.5px] text-muted">{label}</dt>
                <dd className="min-w-0 break-words text-right text-[14px] font-semibold text-primary">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <p className="mt-3 text-center text-[12px] leading-relaxed text-muted">
        {t('A real check shows the time now, ticking each second')}
        {checkedAt ? `, and was made at ${checkedAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}{t('. A screenshot does not move.')}
      </p>

      {kind === 'staff' && <StaffActions answer={answer} />}
      {tone === 'bad' && (kind === 'staff' || kind === 'student') && (
        <ActionLink href={`tel:${GS_PHONE.replace(/\s/g, '')}`} icon={<Phone size={17} aria-hidden />}>
          {t('Call GetSchool: {phone}', { phone: GS_PHONE })}
        </ActionLink>
      )}

      <div className="mt-6 grid grid-cols-2 gap-2">
        <Button variant="outline" icon={<ScanLine size={16} />} onClick={onScan}>
          {t('Scan another')}
        </Button>
        <Button variant="ghost" icon={<RotateCcw size={16} />} onClick={onAgain}>
          {t('Type a number')}
        </Button>
      </div>
    </div>
  );
}

function detailRows(a: Answer): [string, string][] {
  const out: [string, string | undefined | null][] = [];
  if (a.kind === 'staff') {
    out.push(['Name', a.name], ['Position', a.position], ['Based in', a.location], ['Staff number', a.staffNo]);
    if (a.valid) out.push(['Company', 'GetSchool Technology Ltd (RC 9844441)']);
  } else if (a.kind === 'student') {
    out.push(['School', a.school], ['Pupil', a.student], ['Admission no.', a.admissionNo], ['Class', a.className]);
  } else if (a.kind === 'result' && a.valid) {
    out.push(
      ['School', a.school],
      ['Pupil', a.student],
      ['Admission no.', a.admissionNo],
      ['Class', a.className],
      ['Term', [a.term, a.session].filter(Boolean).join(', ')],
      ['Average', typeof a.average === 'number' ? `${a.average.toFixed(1)}%` : ''],
      ['Subjects', typeof a.subjects === 'number' ? String(a.subjects) : ''],
      ['Published', a.publishedAt ? formatDate(a.publishedAt) : ''],
      ['Reference', a.reference],
    );
  }
  return out.filter((row): row is [string, string] => Boolean(row[1] && String(row[1]).trim()));
}

function StaffActions({ answer }: { answer: Answer }) {
  const t = useT();
  if (!answer.valid) return null;
  const contact = cardLink({
    name: answer.name ?? '',
    position: answer.position ?? '',
    location: answer.location ?? '',
    phone: answer.phone ?? '',
    email: answer.email ?? '',
    staffNo: answer.staffNo ?? '',
  });
  const message = `Hello GetSchool, I want to confirm ${answer.name} (${answer.staffNo}) who visited our school.`;
  return (
    <div className="mt-5 space-y-2">
      <ActionLink href={contact} icon={<UserRound size={17} aria-hidden />}>
        {t('Save')} {answer.name?.split(' ')[0] || 'their'}{t('’s contact')}
      </ActionLink>
      <div className="grid grid-cols-2 gap-2">
        <ActionLink href={`tel:${GS_PHONE.replace(/\s/g, '')}`} icon={<Phone size={17} aria-hidden />}>
          {t('Call GetSchool')}
        </ActionLink>
        <ActionLink
          href={`https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(message)}`}
          icon={<SocialIcon name="whatsapp" size={17} />}
          green
        >
          {t('WhatsApp us')}
        </ActionLink>
      </div>
    </div>
  );
}

function ActionLink({ href, icon, children, green }: { href: string; icon: ReactNode; children: ReactNode; green?: boolean }) {
  return (
    <a
      href={href}
      target={href.startsWith('http') ? '_blank' : undefined}
      rel="noreferrer"
      className={cn(
        'tap mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-4 text-[14.5px] font-bold',
        green ? 'bg-[#25D366] text-[#161618] hover:brightness-95' : 'border border-hairline text-primary hover:bg-[var(--surface-sunken)]',
      )}
    >
      {icon}
      {children}
    </a>
  );
}
