/**
 * A notice from GetSchool, as a card that asks once.
 *
 * WHAT IT REPLACES
 *
 * A strip that scrolled the notice past, marquee style, at the top of the home
 * screen. It took a line of every screen for something most days had nothing
 * to say about, it could not be read at a glance, and it could not be marked
 * as read. This asks once a session, in the middle of the screen, and then
 * gets out of the way.
 *
 * WHAT IS LEFT BEHIND
 *
 * Nothing is lost by closing it: every notice is on the notices screen, and
 * an unread one stays on the to-do list until it has been opened. Which is
 * also why there is no bell for a school's people. The owner's console keeps
 * one, because the owner is the person notices come from.
 *
 * READ, WHERE
 *
 * On the device, per person (`gs.notices.read.<uid>`). A notice is a sentence
 * from the platform, not a record, and syncing it would mean a write to the
 * database every time somebody glances at one.
 */

import { useT } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Megaphone, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Mark } from '@/components/brand/Mark';
import { SchoolLogo } from '@/components/brand/SchoolLogo';
import { imageUrl } from '@/lib/cloudinary';
import type { Announcement } from '@/lib/announcements';
import type { SchoolSettings } from '@/types';
import type { Notice } from '@/lib/notices';

const readKey = (uid: string) => `gs.notices.read.${uid}`;
const SHOWN = 'gs.notices.shown';

function readIds(uid: string): string[] {
  try {
    const raw = localStorage.getItem(readKey(uid));
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

/** The notices this person has not opened yet, newest first. */
export function unreadNotices(notices: Notice[], uid: string): Notice[] {
  if (!uid) return [];
  const read = new Set(readIds(uid));
  return notices.filter((notice) => !read.has(notice.id));
}

export function markNoticeRead(id: string, uid: string): void {
  if (!uid) return;
  try {
    const next = [...new Set([...readIds(uid), id])].slice(-50);
    localStorage.setItem(readKey(uid), JSON.stringify(next));
  } catch {
    /* private mode: it asks again next time, which is the safe way round */
  }
}

const COVER: Record<Notice['tone'], string> = {
  brand: 'from-brand-700 to-brand-500',
  warning: 'from-gold-600 to-gold-400',
  info: 'from-[#1f4f8f] to-[#3f8fd0]',
};

/**
 * What the pop is showing: the school's own notice, or GetSchool's.
 *
 * Two sources, one card. A head teacher posting "no school tomorrow" at
 * nine at night needs it in front of the parent who opens the app at seven,
 * and until now the only sign was a dot on a bell — which is exactly as
 * loud as no sign at all for anybody not already looking for one. The
 * platform's own notices have popped since the beginning; the school's,
 * which matter far more to the person reading them, did not.
 *
 * The school's comes first when both are waiting. It is from their own
 * school, about their own children, and almost always the more urgent of
 * the two.
 */
type Popped =
  | { kind: 'school'; row: Announcement }
  | { kind: 'platform'; row: Notice };

export function NoticePop({
  notices,
  board,
  school,
  onSchoolRead,
  to,
  uid,
}: {
  notices: Notice[];
  /** The school's own unread notices, newest first. See `useAnnouncements`. */
  board?: Announcement[];
  /** For the crest and the name on a school notice. */
  school?: SchoolSettings;
  /** Mark one of the school's as read, so the bell and the to-do list agree. */
  onSchoolRead?: (id: string) => void;
  to: string;
  uid: string;
}) {
  const t = useT();
  const navigate = useNavigate();
  const [notice, setNotice] = useState<Popped | null>(null);

  /*
   * WHICH ONE POPS, AND HOW OFTEN.
   *
   * The school's own first, then GetSchool's. Once per notice per session —
   * keyed by its id, not by a single flag, which is the part that was
   * wrong before: one `gs.notices.shown` meant that dismissing anything
   * silenced everything for the rest of the session, so a notice published
   * while somebody had the app open never appeared at all.
   *
   * Per notice, it behaves the way the sender expects: the first time they
   * open the app after something is published, it is in front of them. Once
   * they have seen that one they are not nagged about it again while they
   * move around the app, and a newly published notice still gets its turn.
   */
  useEffect(() => {
    if (!uid) return;

    const fresh = (board ?? [])[0];
    const next: Popped | null = fresh
      ? { kind: 'school', row: fresh }
      : (() => {
          const platform = unreadNotices(notices, uid)[0];
          return platform ? { kind: 'platform', row: platform } : null;
        })();

    if (!next) return;

    const key = `${SHOWN}.${next.kind}.${next.row.id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      /* private mode: it asks again, which is the safe way round */
    }
    setNotice(next);
  }, [notices, board, uid]);

  useEffect(() => {
    if (!notice) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNotice(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [notice]);

  if (!notice) return null;

  /*
   * Straight to the notice, not to the board.
   *
   * The pop is already showing the headline and, when there is one, the
   * flyer — so landing on a list the reader then has to find it in again is
   * a step that exists only because the link was lazy. `/notices/:id` opens
   * the one thing they just tapped, fully unfolded.
   */
  const row = notice.row;
  const isSchool = notice.kind === 'school';
  const sender = isSchool ? (school?.shortName?.trim() || school?.name || 'Your school') : 'GetSchool';

  const open = () => {
    if (isSchool) onSchoolRead?.(row.id);
    else markNoticeRead(row.id, uid);
    setNotice(null);
    navigate(`${to.replace(/\/+$/, '')}/${row.id}`);
  };

  /*
   * Portalled to <body>, like every other overlay in the product.
   *
   * It has to be. `<main>` is now permanently a size container so the red
   * panel can measure its column (see `AppShell`), and `container-type`
   * carries `contain: layout` with it — which makes that element the
   * containing block for `position: fixed` descendants. A dialog rendered
   * inside main would therefore stop covering the viewport and start
   * covering the scrolling column instead: offset by the rail, clipped at
   * the header, and scrolling with the page behind it.
   *
   * `Modal` already did this. These did not, which is why the
   * container could not simply be left on.
   */
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`A notice from ${sender}`}
      className="fixed inset-0 z-[70] flex items-end justify-center bg-night/70 p-4 backdrop-blur-sm animate-fade-in sm:items-center"
      onClick={() => setNotice(null)}
    >
      <div
        className="surface-card w-full max-w-sm overflow-hidden rounded-2xl border border-hairline shadow-pop animate-scale-in"
        onClick={(event) => event.stopPropagation()}
      >
        {/*
          The card's face.

          With a flyer, the flyer IS the face, and the whole of it is the
          link — a poster that pops up and does nothing when you press it is
          a poster people learn to dismiss. Without one, the mark on the
          notice's own colour, exactly as before.

          `object-contain` on a dark plate rather than `cover`: a school
          flyer is a portrait sheet with the date near the bottom, and
          cropping it to a letterbox cuts off the half that matters. The
          height is capped against the viewport so a tall poster still
          leaves the two buttons under it on screen.
        */}
        {row.imageURL ? (
          <div className="relative bg-night">
            <button
              type="button"
              onClick={open}
              className="block w-full"
              title={isSchool ? 'Read it' : ((row as Notice).cta || 'Read it')}
            >
              <img
                src={imageUrl(row.imageURL, { width: 640 })}
                alt={row.title}
                className="max-h-[46vh] w-full object-contain"
              />
            </button>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label={t('Close')}
              className="tap absolute right-1 top-1 flex items-center justify-center rounded-lg bg-night/40 text-white/90 backdrop-blur-sm transition-colors hover:bg-night/70 hover:text-white"
            >
              <X size={18} aria-hidden />
            </button>
          </div>
        ) : (
          <div
            className={cn(
              'relative flex h-32 items-center justify-center bg-gradient-to-br',
              /*
                A school notice wears its own school's colours, not
                GetSchool's tone scale — the whole question this card has to
                answer in one glance is who is talking.
              */
              isSchool ? 'from-brand-800 to-brand-600' : COVER[(row as Notice).tone],
            )}
          >
            {isSchool ? (
              school?.logoURL ? (
                <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-white p-1.5">
                  <SchoolLogo school={school} size={56} />
                </span>
              ) : (
                <span className="font-display text-[1.6rem] font-extrabold tracking-[-0.02em] text-white">
                  {sender}
                </span>
              )
            ) : (
              <Mark size={46} className="text-white" />
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label={t('Close')}
              className="tap absolute right-1 top-1 flex items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/15 hover:text-white"
            >
              <X size={18} aria-hidden />
            </button>
          </div>
        )}

        <div className="p-5">
          <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.1em] text-muted">
            <Megaphone size={14} aria-hidden />
            {isSchool ? `From ${sender}` : 'From GetSchool'}
          </p>
          <h2 className="mt-2 font-display text-[1.25rem] font-extrabold leading-snug tracking-[-0.02em] text-primary">
            {row.title}
          </h2>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="tap inline-flex h-11 items-center justify-center rounded-xl text-[14.5px] font-bold text-secondary ring-1 ring-inset ring-[var(--border-hairline)] transition-colors hover:text-primary"
            >
              {t('Later')}
            </button>
            <button
              type="button"
              onClick={open}
              className="tap inline-flex h-11 items-center justify-center rounded-xl bg-brand-600 text-[14.5px] font-bold text-white transition-colors hover:bg-brand-700"
            >
              {isSchool ? 'Read it' : ((row as Notice).cta || 'Read it')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * The same card, standing still: what the owner sees while writing a notice,
 * and what the console shows for the ones that are live.
 */
export function NoticeCard({ notice, className }: { notice: Notice; className?: string }) {
  const t = useT();
  return (
    <div className={cn('surface-card w-full max-w-sm overflow-hidden rounded-2xl border border-hairline', className)}>
      {/* Whatever the reader will get: the flyer if there is one, the mark if not. */}
      {notice.imageURL ? (
        <div className="bg-night">
          <img
            src={imageUrl(notice.imageURL, { width: 480 })}
            alt=""
            className="max-h-64 w-full object-contain"
            loading="lazy"
          />
        </div>
      ) : (
        <div className={cn('flex h-24 items-center justify-center bg-gradient-to-br', COVER[notice.tone])}>
          <Mark size={38} className="text-white" />
        </div>
      )}
      <div className="p-4">
        <p className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.1em] text-muted">
          <Megaphone size={13} aria-hidden />
          {t('From GetSchool')}
        </p>
        <p className="mt-1.5 font-display text-[1.05rem] font-extrabold leading-snug tracking-[-0.02em] text-primary">
          {notice.title || 'Your notice'}
        </p>
        <p className="mt-3 text-[12.5px] text-muted">{notice.cta || 'Read it'} {t('· Later')}</p>
      </div>
    </div>
  );
}
