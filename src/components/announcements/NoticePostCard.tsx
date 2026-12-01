/**
 * One notice, drawn as a post.
 *
 * WHY A POST AND NOT A DOCUMENT
 *
 * Everybody who opens this screen already knows how to read it, because they
 * have read ten thousand of them on WhatsApp, X and Facebook: a small round
 * mark on the left, who it is from, how long ago, the thing itself, and a
 * picture under it if there is one. Nobody has to be taught it and nobody
 * misreads who sent what — which is the single question a parent must never
 * get wrong on this screen, because the school's own notice and GetSchool's
 * notice sit on the same page.
 *
 * The same card draws both. The sender is the only difference and it is the
 * difference the card is built to show: a school's crest and a school's name,
 * or the GetSchool mark and "GetSchool", in the same place, at the same size,
 * every time.
 *
 * WHY IT FOLDS
 *
 * Because a notice board only ever grows. A school that posts twice a week
 * has fifty of these by the end of a session, and fifty open notices is a
 * screen a parent scrolls past rather than reads — which costs the school the
 * one thing the board is for. So a notice closes to its title and one line of
 * what it says, and opens when it is asked to.
 *
 * What is open to start with is not arbitrary. A notice this person has not
 * read yet, and a notice the office pinned, are the two it would be wrong to
 * hide — so those open themselves, and everything already read folds away.
 * Nothing is ever hidden without the title and the first line still visible:
 * a fold that conceals whether a thing matters is a fold that makes people
 * open all of them.
 *
 * WHY ONE PICTURE
 *
 * See `imageURL` in `src/lib/announcements.ts`. One flyer, full width, under
 * the words. A gallery would need a carousel and a lightbox, and this is read
 * on a phone on a metered connection — so the image is lazy, it is fetched at
 * the width it is drawn at, and tapping it opens the original rather than
 * pulling a second screen's worth of code onto the page.
 */

import { useT } from '@/lib/i18n';
import { useId, useState, type ReactNode } from 'react';
import { ChevronDown, ImageIcon, Pin } from 'lucide-react';
import { Prose } from '@/components/Prose';
import { Mark } from '@/components/brand/Mark';
import { imageUrl } from '@/lib/cloudinary';
import { cn } from '@/lib/cn';

/* ------------------------------------------------------------------ time */

/**
 * How long ago, in as few characters as it can honestly be said.
 *
 * It sits at the far right of a line that already carries the school's name,
 * so it has to hold its column on a 320 px phone: `2m`, `4h`, `Tue`, `14 Oct`.
 * The exact timestamp is on the `title` attribute for anybody who needs it,
 * and that is the right place for it — a parent asking "when did this come?"
 * wants "this morning", and a head teacher proving when it went out wants the
 * minute, and only the second of those should cost space.
 *
 * Under a minute reads "now" rather than "0m", because a notice posted eleven
 * seconds ago has not aged and saying it has is uncanny.
 */
export function postTime(iso: string): string {
  if (!iso) return '';
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return '';

  const seconds = Math.floor((Date.now() - then.getTime()) / 1000);
  if (seconds < 60) return 'now';

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;

  const days = Math.floor(hours / 24);
  if (days < 7) return then.toLocaleDateString('en-NG', { weekday: 'short' });

  const sameYear = then.getFullYear() === new Date().getFullYear();
  return then.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

/** The whole truth, for the tooltip and for screen readers. */
function exactTime(iso: string): string {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return '';
  return then.toLocaleString('en-NG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/* --------------------------------------------------------------- teaser */

/**
 * The first line of the body, with the markdown taken off.
 *
 * A folded notice showing `## Fees **due** Friday` has told the reader that
 * the school's software is leaking, so the marks come off rather than being
 * rendered — this is one muted line under a title, not prose, and it must not
 * grow a heading.
 */
function teaser(body: string): string {
  return body
    .split('\n')
    .map((line) =>
      line
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '')       // pictures
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')    // links, keeping the words
        .replace(/^\s*#{1,6}\s+/, '')               // a heading
        .replace(/^\s*>\s?/, '')                    // a quotation
        .replace(/^\s*[-*+]\s+/, '')                // a bullet
        .replace(/^\s*\d+\.\s+/, '')                // a numbered item
        .replace(/^\s*([-*_])\s*(\1\s*){2,}$/, '')  // a rule
        /*
          Emphasis only where it is emphasis. The earlier version stripped
          every `-` in the string, which turned "non-teaching staff" into
          "non teaching staff" and "Inter-House Sports" into two words — in
          the one line of a folded notice that a parent actually reads.
        */
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|[.,!?;:]|$)/g, '$1$2')
        .replace(/~~([^~]+)~~/g, '$1')
        .replace(/`([^`]+)`/g, '$1'),
    )
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ----------------------------------------------------------------- author */

/**
 * The mark on the left.
 *
 * A school that has uploaded its crest gets its crest. One that has not gets
 * its initials on a brand plate — never an invented shield, for the reason
 * given in `SchoolLogo.tsx`: a placeholder that looks like real content is
 * worse than an obvious gap, and initials are plainly initials.
 */
function Sender({ logoURL, name, platform }: { logoURL?: string; name: string; platform: boolean }) {
  if (platform) {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl">
        <Mark size={40} className="text-[#161618]" />
      </span>
    );
  }

  if (logoURL) {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-hairline bg-white">
        <img
          src={imageUrl(logoURL, { width: 40 })}
          alt=""
          width={40}
          height={40}
          className="h-full w-full object-contain p-0.5"
          loading="lazy"
        />
      </span>
    );
  }

  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-900 text-[14px] font-bold text-white dark:bg-brand-500 dark:text-brand-950">
      {letters || 'S'}
    </span>
  );
}

/* ------------------------------------------------------------------ card */

export interface NoticePostCardProps {
  /** Who it is from, as it should read: "Bright Future Academy", "GetSchool". */
  sender: string;
  /** The school's crest. Absent for GetSchool, which draws its own mark. */
  senderLogoURL?: string;
  /** Draws the GetSchool mark and the quieter plate behind the card. */
  platform?: boolean;
  /** One quiet line under the sender — the author, the audience, the window. */
  byline?: string;
  title: string;
  /** Markdown. Rendered by `Prose` when the card is open. */
  body: string;
  /** The one flyer. */
  imageURL?: string;
  /** ISO. Drawn short at the far right, in full on hover. */
  at: string;
  pinned?: boolean;
  /** Urgent, Event, Ended — whatever the caller wants beside the name. */
  badge?: ReactNode;
  /** The unread dot. Frozen on arrival by the screen, not recomputed here. */
  unread?: boolean;
  /** Open on first paint. The screen decides; see the note at the top. */
  defaultOpen?: boolean;
  /** Never folds — the single-notice page, where folding would hide the page. */
  alwaysOpen?: boolean;
  /** The office's row: who it went to, who has read it, edit, remove. */
  footer?: ReactNode;
}

export function NoticePostCard({
  sender,
  senderLogoURL,
  platform = false,
  byline,
  title,
  body,
  imageURL,
  at,
  pinned = false,
  badge,
  unread = false,
  defaultOpen = false,
  alwaysOpen = false,
  footer,
}: NoticePostCardProps) {
  const t = useT();
  const [open, setOpen] = useState(defaultOpen || alwaysOpen);
  const bodyId = useId();

  const summary = teaser(body);
  const hasMore = Boolean(summary) || Boolean(imageURL);
  /* Nothing behind the fold means nothing to fold: it draws open. */
  const showing = alwaysOpen || !hasMore || open;

  return (
    <article
      className={cn(
        'relative overflow-hidden rounded-[var(--radius-card)] border border-hairline transition-shadow',
        platform ? 'surface-sunken' : 'surface-card shadow-card',
      )}
    >
      {/*
        The unread rail, drawn rather than bordered.

        A left border in the brand colour loses to `.border-hairline`, which
        is a plain class in `index.css` and sets all four sides — so the rail
        is its own element. It reads as "this one is for you" at a glance down
        a column of twenty, which a dot beside the title does not, and it
        costs no horizontal space on a phone.
      */}
      {unread && (
        <span
          className="absolute inset-y-0 left-0 w-[3px] bg-brand-600 dark:bg-brand-400"
          aria-hidden
        />
      )}

      {/*
        The whole head is the switch, title included.
        A chevron alone is a 24 px target on a phone held in one hand on a
        bus. The row is the target; the chevron only says that it is one.
      */}
      <div className="flex items-start gap-3 p-4 sm:px-5">
        <Sender logoURL={senderLogoURL} name={sender} platform={platform} />

        <div className="min-w-0 flex-1">
          {/* ------------------------------------------------ line one */}
          <div className="flex items-start gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
              <span className="truncate text-[14.5px] font-bold leading-tight text-primary">{sender}</span>
              {pinned && (
                <Pin
                  size={13}
                  className="shrink-0 text-brand-700 dark:text-brand-400"
                  aria-label={t('Pinned')}
                />
              )}
              {badge}
            </div>

            <div className="flex shrink-0 items-center gap-2 pt-px">
              {unread && (
                <span
                  className="h-2 w-2 rounded-full bg-brand-600 dark:bg-brand-400"
                  aria-label={t('Not read yet')}
                />
              )}
              <time
                dateTime={at || undefined}
                title={exactTime(at)}
                className="text-[12px] font-semibold tabular-nums text-muted"
              >
                {postTime(at)}
              </time>
            </div>
          </div>

          {byline && <p className="mt-0.5 truncate text-[12px] text-muted">{byline}</p>}

          {/* ------------------------------------------------ the title */}
          {/*
            A notice with nothing under it — a title and no more — is not
            folded, because there is nothing behind the fold. A chevron that
            opens onto empty space is a chevron that teaches people the
            chevron is not worth pressing.
          */}
          {alwaysOpen || !hasMore ? (
            <h2 className="mt-2 text-[16px] font-bold leading-snug text-primary">{title}</h2>
          ) : (
            <button
              type="button"
              onClick={() => setOpen((was) => !was)}
              aria-expanded={open}
              aria-controls={bodyId}
              className="group mt-2 flex w-full items-start gap-2 text-left"
            >
              <h2
                className={cn(
                  'min-w-0 flex-1 text-[16px] font-bold leading-snug text-primary transition-colors group-hover:text-brand-700 dark:group-hover:text-brand-400',
                  !open && 'line-clamp-2',
                )}
              >
                {title}
              </h2>
              {hasMore && (
                <span
                  className={cn(
                    'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted transition-all',
                    'group-hover:bg-[var(--surface-sunken)] group-hover:text-primary',
                    open && 'rotate-180',
                  )}
                  aria-hidden
                >
                  <ChevronDown size={16} />
                </span>
              )}
            </button>
          )}

          {/* ------------------------------------- folded: one line, and the clip */}
          {!showing && (
            <div className="mt-1 flex items-center gap-2">
              {summary && (
                <p className="min-w-0 flex-1 truncate text-[13px] leading-relaxed text-muted">{summary}</p>
              )}
              {imageURL && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full surface-sunken px-2 py-0.5 text-[11px] font-semibold text-muted">
                  <ImageIcon size={11} aria-hidden />
                  {t('Photo')}
                </span>
              )}
            </div>
          )}

          {/* ----------------------------------------------- opened: all of it */}
          {showing && (
            <div id={bodyId} className="animate-fade-in">
              {body.trim() && <Prose body={body} className="mt-2" />}

              {imageURL && (
                <a
                  href={imageURL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 block overflow-hidden rounded-2xl border border-hairline surface-sunken"
                  title={t('Open the full picture')}
                >
                  <img
                    src={imageUrl(imageURL, { width: 720 })}
                    alt={`Attached to: ${title}`}
                    /*
                      `max-h` and not an aspect ratio. A flyer is usually
                      portrait and a photograph usually landscape, and forcing
                      either into 16:9 crops the half of a flyer that has the
                      date on it. The cap is what stops a tall poster from
                      becoming three screens of scrolling.
                    */
                    className="max-h-[460px] w-full object-contain"
                    loading="lazy"
                  />
                </a>
              )}

              {footer}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
