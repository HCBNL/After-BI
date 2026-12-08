/**
 * Explanations, folded away until somebody wants them.
 *
 * THE PROBLEM THIS SOLVES
 *
 * This app explains itself well, which turned into its own fault. Nearly every
 * card carried a paragraph under the heading and a note under the last field,
 * and a screen that is three-quarters prose is a screen a bursar scrolls past.
 * Worse, the paragraphs are different lengths, so two cards side by side never
 * line up and the page looks unfinished.
 *
 * The explanations are good and worth keeping: they answer real questions
 * ("does changing this affect my other child?"). They just should not be shouted
 * at somebody who already knows. So: a small (i) beside the thing it describes,
 * and the text appears when asked for.
 *
 * WHY A DISCLOSURE AND NOT A TOOLTIP
 *
 * Tooltips need hover, and half of this app's users are on a phone where hover
 * does not exist. A tooltip is also invisible to a screen reader unless it is
 * built with some care, and it vanishes the moment the pointer drifts: which is
 * unusable for anything longer than three words.
 *
 * This is a button that opens a panel. It works on a touchscreen, it can be read
 * at leisure, it can be copied, and `aria-expanded` plus `aria-controls` make it
 * a first-class control rather than decoration.
 *
 * WHY THE TEXT IS NOT RENDERED WHEN CLOSED
 *
 * Keeping it mounted and hidden with CSS would preserve the card's height, which
 * is exactly what we do not want: the whole point is that a closed card is the
 * same compact size as every other closed card. It unmounts.
 *
 * WHY THE PANEL IS FIXED TO THE VIEWPORT RATHER THAN THE BUTTON
 *
 * It used to be `absolute` beside the (i), which is fine in the middle of a
 * form and wrong everywhere else. A Hint at the end of a page header sits
 * within a couple of hundred pixels of the right edge, so a panel opening
 * rightward from it ran off the screen and all anybody saw was a sliver of
 * text with no way to scroll to the rest. The `align="right"` prop was the
 * patch for that, which only works if whoever adds the next Hint remembers to
 * think about it, and it cannot help at all when an ancestor clips overflow,
 * as the page header's banner does.
 *
 * Measuring and fixing to the viewport removes the judgement call: the panel
 * opens under the button, is pulled back inside whichever edge it would have
 * crossed, and flips above the button when there is more room up there. It
 * cannot be clipped by an ancestor because it is not inside one. `align` is
 * still accepted so no call site breaks, but it is only a starting preference
 * now, not a promise.
 *
 * WHY IT IS PORTALLED TO THE PAGE BODY
 *
 * `fixed` is only fixed to the window when no ancestor has a transform, a
 * filter or `contain`. A dialog that slides in has a transform, so inside an
 * Edit dialog the panel was fixed to the dialog instead: placed in the wrong
 * spot and cut off by the dialog's edge. Rendering it into `document.body`
 * takes it out of every ancestor, so the measurement is always true.
 */

/*
 * December 2026: every (i) opens the same centred card as the page's own (i):
 * the petal badge turning slowly, "About ...", the note and OK. One pattern
 * everywhere, and it can never be clipped or run off the screen. Escape and
 * taps on the card are stopped here, so a Hint inside a dialog closes only
 * itself.
 */

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Info, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { IconArt } from './IconArt';

export function Hint({
  children,
  label = 'Why this matters',
  className,
}: {
  children: ReactNode;
  /** What the button announces and the card's heading. Name the subject. */
  label?: string;
  className?: string;
  /** Kept so no call site breaks; the card is always centred now. */
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ok = useRef<HTMLButtonElement>(null);
  const heading = label.trim() || 'About this';

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
    };
    window.addEventListener('keydown', onKey, true);
    ok.current?.focus();
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

  return (
    <span className={cn('inline-flex', className)}>
      <span
        /* A span, not a button: a note stays readable inside a disabled (read only) form. */
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        onClick={(e) => {
          /* Inside a <label>, a tap must not also flip the switch or tick the box. */
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        title={label}
        className={cn(
          'inline-flex h-[18px] w-[18px] shrink-0 cursor-pointer items-center justify-center rounded-full',
          'text-muted transition-colors hover:bg-[var(--surface-sunken)] hover:text-brand-700',
          'focus:outline-none focus:ring-2 focus:ring-brand-500/40',
          open && 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300',
        )}
      >
        <Info size={13} />
      </span>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[96] flex items-center justify-center bg-black/60 p-5 backdrop-blur-sm animate-fade-in"
            role="presentation"
            onPointerDown={stop}
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
          >
            <div
              id={id}
              role="dialog"
              aria-modal="true"
              aria-label={heading}
              onClick={stop}
              className="relative w-full max-w-[420px] rounded-[32px] surface-card px-7 pb-7 pt-12 text-center shadow-pop animate-scale-in"
            >
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full border border-hairline text-primary transition-colors hover:bg-[var(--surface-sunken)]"
              >
                <X size={20} aria-hidden />
              </button>
              <div className="flex justify-center">
                <IconArt icon={Info} id="about" tone="purple" size={68} halo={0.3} spin />
              </div>
              <h2 className="mt-5 font-display text-title font-extrabold tracking-[-0.02em] text-primary">{heading}</h2>
              <div className="mt-3 text-body leading-relaxed text-secondary">{children}</div>
              <button
                ref={ok}
                type="button"
                onClick={() => setOpen(false)}
                className="mt-7 h-12 w-full rounded-full bg-brand-700 text-body font-semibold text-white shadow-sm transition-colors hover:bg-brand-800 dark:bg-brand-500 dark:text-brand-950 dark:hover:bg-brand-400"
              >
                OK
              </button>
            </div>
          </div>,
          document.body,
        )}
    </span>
  );
}
