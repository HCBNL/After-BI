/**
 * The bell, and what is behind it.
 *
 * WHAT IT REPLACED
 *
 * A bell that counted the school's notice board and nothing else. That was a
 * fair thing for it to do and a poor use of the only always-visible indicator
 * in the app: a notice is something to read when there is a minute, while an
 * unmarked register is something that has to happen before the first lesson,
 * and only the first of those was ever announced. A teacher's actual work sat
 * on the home screen's "To do" card, which they see once a day at most.
 *
 * So the bell now counts everything waiting for this person — see
 * `useAttention` — and the notice board is the last row in the list rather
 * than the whole of it.
 *
 * WHY A PANEL AND NOT A SCREEN
 *
 * Every row here is a link somewhere else, and that is the whole content: there
 * is nothing to read, archive or dismiss. A screen of its own would be a
 * destination you have to leave again to act on anything it told you, which is
 * one navigation more than the job needs. The panel closes as soon as anything
 * in it is pressed.
 *
 * TWO GROUNDS
 *
 * `plain` is the white app header. `glass` is the coloured hero panel on the
 * home screen and at the top of every page panel, where every control is a
 * translucent white circle. The button differs; the panel below it is a card
 * either way, because a frosted list over a photograph is unreadable.
 *
 * NOTHING IS MARKED READ HERE
 *
 * An item is in this list because the work is outstanding, and it leaves when
 * the work is done. There is deliberately no dismiss: hiding a register you
 * still have to take helps nobody. The notice board is the exception — a
 * notice IS read rather than done — and it keeps its own per-device record,
 * which is `useAnnouncements`' business and not this component's.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Bell, ChevronRight, Megaphone } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { useAttention } from '@/hooks/useAttention';
import { useAnnouncements } from '@/hooks/useAnnouncements';
import { UnreadDot } from './UnreadDot';
import type { Role } from '@/types';

export function AttentionBell({
  root,
  role,
  tone = 'plain',
  className,
}: {
  root: string;
  role: Role;
  tone?: 'plain' | 'glass';
  className?: string;
}) {
  const t = useT();
  const { items, total } = useAttention();
  /* The board, through the shared cache — the same read the menu sheet and
     the home screen's notice pop already make under one key. */
  const board = useAnnouncements(role === 'owner');
  const unread = board.unread.length;

  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  /*
   * WHY THE PANEL IS DRAWN ON THE BODY AND NOT WHERE IT IS WRITTEN
   *
   * Both of this bell's grounds are clipping, stacking containers. The home
   * hero and every page panel are `relative isolate overflow-hidden` — the
   * overflow so the decorative squares and the curved lip do not spill, the
   * isolation so the panel's own layers stay its own. A popover positioned
   * inside one of those is cut off at the panel's bottom edge, which is a
   * couple of centimetres below the bell, and `z-50` buys nothing against the
   * page's buttons because the isolation caps it inside the panel.
   *
   * Raising the z-index or dropping the overflow would fix one ground and
   * break the other. So the list is rendered into `document.body` and placed
   * from the button's own rectangle: nothing above it can clip it and nothing
   * beside it can paint over it, on any screen it appears on.
   */
  const [at, setAt] = useState<{ top: number; right: number } | null>(null);

  const place = useCallback(() => {
    const button = wrap.current?.querySelector('button');
    if (!button) return;
    const box = button.getBoundingClientRect();
    setAt({ top: box.bottom + 6, right: Math.max(12, window.innerWidth - box.right) });
  }, []);

  /* Before the browser paints, so the panel never appears in the wrong place
     first and jumps to the right one. */
  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  /* Follow the button while the page moves under it. `true` catches scrolling
     in any pane, not only the window. */
  useEffect(() => {
    if (!open) return;
    const follow = () => place();
    window.addEventListener('scroll', follow, true);
    window.addEventListener('resize', follow);
    return () => {
      window.removeEventListener('scroll', follow, true);
      window.removeEventListener('resize', follow);
    };
  }, [open, place]);

  /* The bell counts the work AND the unopened notices, because from the
     outside they are the same question: is there anything for me. */
  const count = total + unread;

  /* Close on a click anywhere else, and on Escape. */
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => {
      const target = event.target as Node;
      /* The panel is on the body now, so it is not inside `wrap` and has to be
         asked for itself — or every click in the list would close the list. */
      if (wrap.current?.contains(target) || panel.current?.contains(target)) return;
      setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const label = count
    ? t(count === 1 ? '{n} thing needs you' : '{n} things need you', { n: count })
    : t('Nothing needs you');

  const button =
    tone === 'glass'
      ? 'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.12] text-white transition-colors hover:bg-white/20 active:bg-white/25'
      : 'tap relative flex shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[var(--surface-sunken)] hover:text-primary';

  return (
    <div ref={wrap} className={cn('relative shrink-0', className)}>
      <button
        type="button"
        onClick={() => setOpen((was) => !was)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        title={label}
        className={button}
      >
        <Bell size={tone === 'glass' ? 18 : 19} aria-hidden />
        {count > 0 &&
          (tone === 'glass' ? (
            /* On the coloured panel a red badge on a red ground says nothing;
               the white dot is what reads there. See `UnreadDot`'s `tone`. */
            <UnreadDot tone="hero" ring="ring-[color:var(--hero)]" className="absolute right-1 top-1" />
          ) : (
            /*
              A count up to nine, a dot beyond it. The badge sits on a 19px
              icon inside a 44px tap target, and "12" is already at the width
              where the numeral stops being legible and starts being a smudge
              — at which point the honest signal is simply "there are several".
            */
            <span
              aria-hidden
              className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-[var(--surface-card)]"
            >
              {count > 9 ? '9+' : count}
            </span>
          ))}
      </button>

      {open &&
        at &&
        createPortal(
        <div
          ref={panel}
          role="dialog"
          aria-label={t('What needs you')}
          /*
            Placed from the button's rectangle, so it hangs from the bell
            wherever the bell is. Width-capped: the bell sits in the right-hand
            slot of every header it appears in, and a panel that hangs left is
            the only one that stays on a 360px screen.
          */
          style={{ top: at.top, right: at.right }}
          /* 55: above the sticky header and the rail (50), below the sheets,
             toasts and dialogs (60 and up) — a dropdown must never paint over
             a modal. */
          className="fixed z-[55] w-[min(21rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-hairline surface-card shadow-[var(--shadow-pop)] animate-[slide-down_0.16s_cubic-bezier(0.16,1,0.3,1)_both]"
        >
          <p className="border-b border-hairline px-4 py-2.5 text-[12px] font-bold uppercase tracking-[0.08em] text-muted">
            {t('What needs you')}
          </p>

          <div className="max-h-[min(26rem,60dvh)] overflow-y-auto scrollbar-thin">
            {items.length === 0 && unread === 0 ? (
              /*
                Said plainly rather than left blank. An empty popover reads as
                a thing that failed to load; "you are up to date" is the answer
                to the question that was asked by pressing the bell.
              */
              <p className="px-4 py-8 text-center text-[13.5px] leading-relaxed text-muted">
                {t('Nothing is waiting. You are up to date.')}
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.id}>
                      <Link
                        to={item.to}
                        onClick={() => setOpen(false)}
                        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--surface-sunken)]"
                      >
                        <span
                          className={cn(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                            /* The one thing with a deadline today is the one
                               thing drawn in the colour that means "now". */
                            item.tone === 'now'
                              ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300'
                              : 'surface-sunken text-secondary',
                          )}
                        >
                          <Icon size={17} aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14.5px] font-semibold text-primary">
                            {item.title}
                          </span>
                          {item.detail && (
                            <span className="mt-0.5 block truncate text-[12.5px] text-muted">{item.detail}</span>
                          )}
                        </span>
                        <ChevronRight size={15} aria-hidden className="shrink-0 text-muted" />
                      </Link>
                    </li>
                  );
                })}

                {/*
                  The notice board, last and always present.

                  Always, even with nothing unread, because this bell replaced
                  the one that went straight to the board and somebody who used
                  it that way must still be able to get there. It is the one
                  row that is a place rather than a job.
                */}
                <li>
                  <Link
                    to={`${root}/notices`}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--surface-sunken)]"
                  >
                    <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl surface-sunken text-secondary">
                      <Megaphone size={17} aria-hidden />
                      {unread > 0 && (
                        <UnreadDot className="absolute -right-0.5 -top-0.5" ring="ring-[var(--surface-card)]" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px] font-semibold text-primary">{t('Notices')}</span>
                      <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                        {unread
                          ? t(
                              unread === 1
                                ? '{n} notice you have not opened'
                                : '{n} notices you have not opened',
                              { n: unread },
                            )
                          : t('From the school office')}
                      </span>
                    </span>
                    <ChevronRight size={15} aria-hidden className="shrink-0 text-muted" />
                  </Link>
                </li>
              </ul>
            )}
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
}
