import {
  forwardRef,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type RefObject,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { useT } from '@/lib/i18n';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Hint } from './Hint';
import { IconArt } from './IconArt';
import { Squares } from '@/components/home/HomeArt';
import { cn } from '@/lib/cn';
import { initials as makeInitials } from '@/lib/format';

/* ------------------------------------------------------------------ Button */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger' | 'gold';
type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 font-semibold rounded-xl transition-all duration-150 ' +
  'disabled:opacity-50 disabled:pointer-events-none select-none whitespace-nowrap ' +
  'active:scale-[0.98]';

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-900 text-white hover:bg-brand-800 shadow-sm dark:bg-brand-500 dark:hover:bg-brand-400 dark:text-brand-950',
  secondary:
    'bg-brand-50 text-brand-900 hover:bg-brand-100 dark:bg-brand-900/40 dark:text-brand-100 dark:hover:bg-brand-900/60',
  gold: 'bg-gold-400 text-gold-950 hover:bg-gold-300 shadow-sm',
  outline:
    'border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--surface-sunken)]',
  ghost: 'text-[var(--text-secondary)] hover:bg-[var(--surface-sunken)] hover:text-[var(--text-primary)]',
  danger: 'bg-status-critical text-white hover:opacity-90 shadow-sm',
};

const BUTTON_SIZE: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-[13px]',
  md: 'h-11 px-5 text-sm',
  lg: 'h-13 px-7 text-[15px]',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
  iconRight?: ReactNode;
  full?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon, iconRight, full, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      data-variant={variant}
      className={cn(BUTTON_BASE, BUTTON_VARIANT[variant], BUTTON_SIZE[size], full && 'w-full', className)}
      {...rest}
    >
      {loading ? <Spinner size={size === 'lg' ? 18 : 15} /> : icon}
      {children}
      {!loading && iconRight}
    </button>
  );
});

export interface LinkButtonProps {
  to: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  iconRight?: ReactNode;
  full?: boolean;
  className?: string;
  children: ReactNode;
}

export function LinkButton({
  to,
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  full,
  className,
  children,
}: LinkButtonProps) {
  return (
    <Link
      to={to}
      data-variant={variant}
      className={cn(BUTTON_BASE, BUTTON_VARIANT[variant], BUTTON_SIZE[size], full && 'w-full', className)}
    >
      {icon}
      {children}
      {iconRight}
    </Link>
  );
}

export function IconButton({
  label,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)]',
        'transition-colors hover:bg-[var(--surface-sunken)] hover:text-[var(--text-primary)]',
        'disabled:opacity-40 disabled:pointer-events-none',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/* ----------------------------------------------------------------- Spinner */

export function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={cn('animate-spin', className)}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" opacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/* -------------------------------------------------------------------- Card */

export function Card({
  className,
  children,
  padded = true,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { padded?: boolean }) {
  return (
    <div
      className={cn(
        'surface-card rounded-2xl border border-hairline shadow-card',
        padded && 'p-5 sm:p-6',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  icon,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-5 flex items-start justify-between gap-4', className)}>
      <div className="flex items-start gap-3 min-w-0">
        {icon && (
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
            {icon}
          </span>
        )}
        <div className="flex min-w-0 items-center gap-1.5">
          <h3 className="text-[15px] font-bold text-primary leading-tight">{title}</h3>
          {subtitle && <Hint label={typeof title === 'string' ? `About ${title}` : 'More about this'}>{subtitle}</Hint>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------- Badge */

type BadgeTone =
  | 'neutral' | 'brand' | 'gold' | 'good' | 'warning' | 'serious' | 'critical' | 'info';

const BADGE_TONE: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--surface-sunken)] text-[var(--text-secondary)] ring-[var(--border-hairline)]',
  brand: 'bg-brand-50 text-brand-800 ring-brand-200 dark:bg-brand-900/40 dark:text-brand-200 dark:ring-brand-800',
  gold: 'bg-gold-50 text-gold-800 ring-gold-200 dark:bg-gold-900/30 dark:text-gold-200 dark:ring-gold-800',
  good: 'bg-[#0ca30c]/10 text-[#0a7a0a] ring-[#0ca30c]/25 dark:text-[#4ec54e]',
  warning: 'bg-[#fab219]/12 text-[#8a6100] ring-[#fab219]/30 dark:text-[#fab219]',
  serious: 'bg-[#ec835a]/12 text-[#a4522c] ring-[#ec835a]/30 dark:text-[#ec835a]',
  critical: 'bg-[#d03b3b]/10 text-[#a52929] ring-[#d03b3b]/25 dark:text-[#f08080]',
  info: 'bg-[#2a78d6]/10 text-[#1c5cab] ring-[#2a78d6]/25 dark:text-[#7cb1f0]',
};

export function Badge({
  tone = 'neutral',
  children,
  className,
  icon,
  dot,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
  icon?: ReactNode;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ring-1 ring-inset',
        BADGE_TONE[tone],
        className,
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {icon}
      {children}
    </span>
  );
}

/* ------------------------------------------------------------- Form fields */

export function Label({
  children,
  htmlFor,
  required,
  hint,
}: {
  children: ReactNode;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
}) {
  return (
    <div className="mb-1.5 flex items-center gap-1.5">
      <label htmlFor={htmlFor} className="text-[13px] font-semibold text-secondary">
        {children}
        {required && <span className="ml-0.5 text-status-critical">*</span>}
      </label>
      {/* The explanation lives behind the (i): a label shows its name and nothing else. */}
      {hint && <Hint label={`About ${typeof children === 'string' ? children : 'this field'}`}>{hint}</Hint>}
    </div>
  );
}

const FIELD_BASE =
  'w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] px-3.5 text-sm ' +
  'text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-shadow ' +
  'focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/25 ' +
  'disabled:opacity-60 disabled:cursor-not-allowed';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, invalid, leading, trailing, ...rest },
  ref,
) {
  const field = (
    <input
      ref={ref}
      className={cn(
        FIELD_BASE,
        'h-11',
        leading ? 'pl-10' : '',
        trailing ? 'pr-10' : '',
        invalid && 'border-status-critical focus:border-status-critical focus:ring-status-critical/25',
        className,
      )}
      {...rest}
    />
  );

  if (!leading && !trailing) return field;

  return (
    <div className="relative">
      {leading && (
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
          {leading}
        </span>
      )}
      {field}
      {trailing && (
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">{trailing}</span>
      )}
    </div>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, rows = 4, ...rest }, ref) {
    return <textarea ref={ref} rows={rows} className={cn(FIELD_BASE, 'py-2.5 leading-relaxed', className)} {...rest} />;
  },
);

/* ------------------------------------------------------------------ Select */

/**
 * A dropdown the app draws itself.
 *
 * WHY NOT A NATIVE `<select>`
 *
 * Because the browser draws that list, not us, and on a desktop browser it
 * draws it badly: as wide as its longest option rather than as wide as the
 * control, over the top of the page rather than under the field, occasionally
 * upwards across the header, in the operating system's own font, with no
 * rounded corner, no theme and no dark mode. A subject list of eighteen items
 * on the score sheet came out as a full-height white column spilling off the
 * right of the screen. None of that is stylable — `appearance: none` reaches
 * the closed control and stops there.
 *
 * So the closed control stays what it was, and the open list is ours: a
 * listbox in a portal, anchored under the field, the same width as the field,
 * capped in height and scrolling inside itself.
 *
 * WHY A PORTAL AND FIXED POSITIONING
 *
 * Several of these sit inside cards that clip their content — the score grid's
 * toolbar, the modals, the student record. An absolutely positioned list
 * inside the card would be cut off at the card's edge, which is the bug this
 * replaces, in a new costume. Rendered to `document.body` and positioned from
 * the trigger's own rectangle, nothing can clip it; the trade is that the
 * position has to be recomputed while scrolling, which is what the listeners
 * below are for.
 *
 * IT STILL BEHAVES LIKE A `<select>`
 *
 * Same props, so every call site is untouched: `value`/`onChange` for the
 * controlled ones, `defaultValue` for the rest, `<option>` and `<optgroup>`
 * children, `disabled`, `required`, `aria-label`. `onChange` is handed an
 * object whose `target.value` is the chosen value, because that is what forty
 * call sites already read.
 *
 * A hidden input carries `name`, and that is not a detail: several forms here
 * — admitting a student, correcting a record — are read with `new FormData()`
 * off the form element, and a listbox made of buttons submits nothing at all.
 *
 * Keyboard: Enter, Space or either arrow opens it; the arrows, Home and End
 * move; typing jumps to a match; Enter chooses; Escape closes and keeps the
 * focus on the field.
 */

interface Choice {
  value: string;
  label: string;
  disabled: boolean;
  /** The `<optgroup>` this came from, drawn as a heading above it. */
  group?: string;
}

/** `<option>` children are text, numbers, or an array of both. */
function labelOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(labelOf).join('');
  if (isValidElement(node)) return labelOf((node.props as { children?: ReactNode }).children);
  return '';
}

/** Flatten `<option>` and `<optgroup>` children into one list. */
function choicesFrom(children: ReactNode): Choice[] {
  const out: Choice[] = [];

  const walk = (node: ReactNode, group?: string) => {
    if (Array.isArray(node)) {
      for (const child of node) walk(child, group);
      return;
    }
    if (!isValidElement(node)) return;

    const props = node.props as {
      value?: string | number;
      label?: string;
      disabled?: boolean;
      children?: ReactNode;
    };

    if (node.type === 'optgroup') {
      walk(props.children, props.label ?? '');
      return;
    }
    if (node.type === 'option') {
      const label = labelOf(props.children);
      out.push({
        value: props.value !== undefined ? String(props.value) : label,
        label,
        disabled: props.disabled === true,
        group,
      });
      return;
    }
    /* A fragment, or a conditional wrapper around some options. */
    walk(props.children, group);
  };

  walk(children);
  return out;
}

interface Anchor {
  left: number;
  top: number;
  /** The field's width: the list starts here and may grow past it. */
  minWidth: number;
  maxWidth: number;
  maxHeight: number;
  /** Only when there is genuinely no room underneath. */
  above: boolean;
}

/** Breathing room between the field and the list, and from the screen edge. */
const GAP = 6;
const EDGE = 8;
/** Below this, a list is too short to be worth opening downwards. */
const MIN_ROOM = 148;

function measure(trigger: HTMLElement, wanted: number): Anchor {
  const rect = trigger.getBoundingClientRect();
  const below = window.innerHeight - rect.bottom - GAP - EDGE;
  const above = rect.top - GAP - EDGE;

  /*
   * Downwards unless downwards is unusable.
   *
   * A list that flips upward the moment the field is halfway down the screen
   * feels broken — the same control opens in a different direction each time
   * you use it. So it opens down, and only turns round when there is less
   * than a few rows of room there and genuinely more above.
   */
  const flip = below < MIN_ROOM && above > below;
  const room = Math.max(flip ? above : below, 96);
  const maxHeight = Math.min(wanted, room, Math.round(window.innerHeight * 0.6));

  /*
   * AS WIDE AS THE FIELD, AND WIDER IF THE WORDS NEED IT.
   *
   * Matching the field exactly is right on a laptop and wrong on a phone. The
   * score sheet puts Class and Subject side by side, so on a 390px screen the
   * Subject field is about 175px — and a list pinned to that shows "Christian
   * Religious ...", "Physical & Health E...", "Quantitative Reaso...". Three
   * subjects a teacher cannot tell apart is worse than the native list this
   * replaced.
   *
   * So the field's width is the floor, not the ceiling. The list sizes to its
   * content and is capped at the screen, and `left` is corrected once it has
   * been measured — see the effect that reads `offsetWidth` below.
   */
  const minWidth = Math.max(rect.width, 176);
  const maxWidth = Math.max(minWidth, window.innerWidth - EDGE * 2);
  const left = Math.min(Math.max(EDGE, rect.left), Math.max(EDGE, window.innerWidth - minWidth - EDGE));

  return {
    left,
    minWidth,
    maxWidth,
    maxHeight,
    above: flip,
    top: flip ? rect.top - GAP - maxHeight : rect.bottom + GAP,
  };
}

export const Select = forwardRef<HTMLButtonElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select(
    {
      className,
      children,
      value,
      defaultValue,
      onChange,
      name,
      disabled,
      required,
      id,
      'aria-label': ariaLabel,
      ...rest
    },
    ref,
  ) {
  const t = useT();
    const choices = useMemo(() => choicesFrom(children), [children]);
    const listId = useId();

    /* Controlled when `value` is passed, exactly as the native element is. */
    const controlled = value !== undefined;
    const [own, setOwn] = useState<string>(() =>
      defaultValue !== undefined ? String(defaultValue) : (choices[0]?.value ?? ''),
    );
    const current = controlled ? String(value ?? '') : own;

    const [open, setOpen] = useState(false);
    const [anchor, setAnchor] = useState<Anchor | null>(null);
    const [active, setActive] = useState(0);

    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const listRef = useRef<HTMLDivElement | null>(null);
    const typed = useRef<{ text: string; at: number }>({ text: '', at: 0 });

    const selected = choices.find((c) => c.value === current);
    const selectable = choices.filter((c) => !c.disabled);

    const reposition = useCallback(() => {
      const node = triggerRef.current;
      if (!node) return;
      /* 40px a row, plus the group headings, plus the list's own padding. */
      const headings = new Set(choices.map((c) => c.group).filter(Boolean)).size;
      setAnchor(measure(node, choices.length * 40 + headings * 28 + 12));
    }, [choices]);

    useLayoutEffect(() => {
      if (!open) return;
      reposition();
    }, [open, reposition]);

    /* Follow the field if the page moves underneath it. */
    useEffect(() => {
      if (!open) return;
      const onMove = () => reposition();
      window.addEventListener('scroll', onMove, true);
      window.addEventListener('resize', onMove);
      return () => {
        window.removeEventListener('scroll', onMove, true);
        window.removeEventListener('resize', onMove);
      };
    }, [open, reposition]);

    /* Anywhere else closes it. `pointerdown`, so it beats the next click. */
    useEffect(() => {
      if (!open) return;
      const away = (event: PointerEvent) => {
        const target = event.target as Node;
        if (triggerRef.current?.contains(target) || listRef.current?.contains(target)) return;
        setOpen(false);
      };
      document.addEventListener('pointerdown', away, true);
      return () => document.removeEventListener('pointerdown', away, true);
    }, [open]);

    /* Keep the highlighted row in view while arrowing through a long list. */
    useEffect(() => {
      if (!open) return;
      listRef.current
        ?.querySelector<HTMLElement>(`[data-at="${active}"]`)
        ?.scrollIntoView({ block: 'nearest' });
    }, [open, active]);

    /*
     * The list has grown past the field — put it back on the screen.
     *
     * Its width is only known once it has been laid out, so the first paint
     * places it at the field's left edge and this pulls it left if that put
     * its right edge off the screen. One correction, before the browser
     * paints, so nothing is seen to move.
     */
    useLayoutEffect(() => {
      const node = listRef.current;
      if (!open || !node || !anchor) return;
      const width = node.offsetWidth;
      const max = Math.max(EDGE, window.innerWidth - width - EDGE);
      const corrected = Math.min(anchor.left, max);
      if (Math.abs(corrected - anchor.left) > 0.5) setAnchor({ ...anchor, left: corrected });
    }, [open, anchor]);

    const choose = (choice: Choice) => {
      if (choice.disabled) return;
      if (!controlled) setOwn(choice.value);
      setOpen(false);
      triggerRef.current?.focus();
      /*
       * Shaped like a change event, because that is what the call sites read.
       * They reach for `event.target.value` and nothing else.
       */
      onChange?.({
        target: { value: choice.value, name: name ?? '' },
        currentTarget: { value: choice.value, name: name ?? '' },
      } as unknown as React.ChangeEvent<HTMLSelectElement>);
    };

    const openAt = (index: number) => {
      setActive(index >= 0 ? index : Math.max(0, choices.findIndex((c) => !c.disabled)));
      setOpen(true);
    };

    const step = (delta: number) => {
      if (!selectable.length) return;
      let next = active;
      for (let i = 0; i < choices.length; i += 1) {
        next = (next + delta + choices.length) % choices.length;
        if (!choices[next].disabled) break;
      }
      setActive(next);
    };

    const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (disabled) return;

      if (!open) {
        if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)) {
          event.preventDefault();
          openAt(choices.findIndex((c) => c.value === current));
        }
        return;
      }

      switch (event.key) {
        case 'Escape':
          event.preventDefault();
          setOpen(false);
          break;
        case 'Tab':
          setOpen(false);
          break;
        case 'ArrowDown':
          event.preventDefault();
          step(1);
          break;
        case 'ArrowUp':
          event.preventDefault();
          step(-1);
          break;
        case 'Home':
          event.preventDefault();
          setActive(choices.findIndex((c) => !c.disabled));
          break;
        case 'End':
          event.preventDefault();
          setActive(choices.length - 1 - [...choices].reverse().findIndex((c) => !c.disabled));
          break;
        case 'Enter':
        case ' ':
          event.preventDefault();
          if (choices[active]) choose(choices[active]);
          break;
        default: {
          /* Type-ahead: "mat" finds Mathematics, as a real select does. */
          if (event.key.length !== 1 || event.metaKey || event.ctrlKey || event.altKey) return;
          const now = Date.now();
          typed.current = {
            text: now - typed.current.at > 700 ? event.key : typed.current.text + event.key,
            at: now,
          };
          const needle = typed.current.text.toLowerCase();
          const hit = choices.findIndex((c) => !c.disabled && c.label.toLowerCase().startsWith(needle));
          if (hit >= 0) setActive(hit);
          break;
        }
      }
    };

    let lastGroup: string | undefined;

    return (
      <div className="relative">
        {/* What a form reads. See the note at the top. */}
        {name && <input type="hidden" name={name} value={current} />}

        <button
          ref={(node) => {
            triggerRef.current = node;
            if (typeof ref === 'function') ref(node);
            else if (ref) (ref as React.MutableRefObject<HTMLButtonElement | null>).current = node;
          }}
          type="button"
          id={id}
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-required={required || undefined}
          aria-label={ariaLabel}
          disabled={disabled}
          onClick={() => (open ? setOpen(false) : openAt(choices.findIndex((c) => c.value === current)))}
          onKeyDown={onKeyDown}
          className={cn(
            FIELD_BASE,
            'flex h-11 cursor-pointer items-center justify-between gap-2 pr-3 text-left',
            open && 'border-brand-500 ring-2 ring-brand-500/25',
            className,
          )}
          {...(rest as ButtonHTMLAttributes<HTMLButtonElement>)}
        >
          <span className={cn('truncate', !selected && 'text-[var(--text-muted)]')}>
            {selected?.label || ' '}
          </span>
          <svg
            className={cn(
              'h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150',
              open && 'rotate-180',
            )}
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
          >
            <path d="m6 8 4 4 4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        {open &&
          anchor &&
          createPortal(
            <div
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label={ariaLabel}
              tabIndex={-1}
              style={{
                position: 'fixed',
                left: anchor.left,
                top: anchor.top,
                width: 'max-content',
                minWidth: anchor.minWidth,
                maxWidth: anchor.maxWidth,
                maxHeight: anchor.maxHeight,
              }}
              className={cn(
                'z-[80] overflow-y-auto overscroll-contain rounded-xl border border-hairline',
                'surface-card p-1 shadow-pop animate-fade-in',
                /* The list scrolls, the page behind it does not. */
                '[-webkit-overflow-scrolling:touch]',
              )}
            >
              {choices.length === 0 && (
                <p className="px-3 py-2 text-[13px] text-muted">{t('Nothing to choose from')}</p>
              )}

              {choices.map((choice, at) => {
                const heading = choice.group && choice.group !== lastGroup ? choice.group : null;
                lastGroup = choice.group;
                const isSelected = choice.value === current;

                return (
                  <div key={`${choice.value}-${at}`}>
                    {heading && (
                      <p className="px-3 pb-1 pt-2 text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">
                        {heading}
                      </p>
                    )}
                    <div
                      data-at={at}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={choice.disabled || undefined}
                      onPointerEnter={() => !choice.disabled && setActive(at)}
                      onClick={() => choose(choice)}
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2',
                        'text-[14px] leading-snug',
                        choice.disabled
                          ? 'cursor-not-allowed text-[var(--text-muted)] opacity-60'
                          : at === active
                            ? 'bg-brand-50 text-brand-900 dark:bg-brand-900/40 dark:text-brand-100'
                            : 'text-[var(--text-primary)]',
                        isSelected && 'font-semibold',
                      )}
                    >
                      <span className="truncate">{choice.label}</span>
                      {isSelected && (
                        <svg className="h-4 w-4 shrink-0 text-brand-700 dark:text-brand-400" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                          <path d="m5 10.5 3.5 3.5L15 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>,
            document.body,
          )}
      </div>
    );
  },
);

export function Field({
  label,
  hint,
  error,
  required,
  children,
  className,
}: {
  label?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      {label && (
        <Label required={required} hint={hint}>
          {label}
        </Label>
      )}
      {children}
      {error && <p className="mt-1.5 text-[12px] font-medium text-status-critical">{error}</p>}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <div className={cn('flex w-full items-center justify-between gap-4', disabled && 'opacity-50')}>
      <span className="flex min-w-0 items-center gap-1.5">
        <span
          className="text-sm font-semibold text-primary"
          onClick={() => !disabled && onChange(!checked)}
        >
          {label}
        </span>
        {description && <Hint label={`About ${label}`}>{description}</Hint>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed',
          checked ? 'bg-brand-600' : 'bg-[var(--border-strong)]',
        )}
      >
        <span
          className={cn(
            'absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-[22px]' : 'translate-x-0.5',
          )}
        />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ Avatar */

const AVATAR_SIZE = { xs: 'h-7 w-7 text-[10px]', sm: 'h-9 w-9 text-xs', md: 'h-11 w-11 text-sm', hero: 'h-14 w-14 text-base', desk: 'h-20 w-20 text-2xl', lg: 'h-16 w-16 text-lg', xl: 'h-24 w-24 text-2xl' };

export function Avatar({
  name,
  src,
  size = 'md',
  className,
  ring,
}: {
  name: string;
  src?: string;
  size?: keyof typeof AVATAR_SIZE;
  className?: string;
  ring?: boolean;
}) {
  const parts = name.trim().split(/\s+/);
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-100 font-bold text-brand-800 dark:bg-brand-900/60 dark:text-brand-200',
        AVATAR_SIZE[size],
        ring && 'ring-2 ring-white dark:ring-[var(--surface-card)]',
        className,
      )}
      title={name}
    >
      {src ? (
        <img src={src} alt={name} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        makeInitials(parts[0], parts[1])
      )}
    </span>
  );
}

/* --------------------------------------------------------------- Feedback */

export function Skeleton({ className }: { className?: string }) {
  // No more grey placeholders anywhere: a loading screen shows the brand
  // loader (`Loading` in brand/Loader.tsx) and nothing pretends to be content.
  void className;
  return null;
}

/**
 * Centres an empty state in the middle of its section.
 *
 * When the empty state is the last thing on the page, it grows to fill the
 * rest of the screen under it, so its petal and words sit in the middle of
 * the section under the coloured header, not at its top. Measured again
 * when the window changes. Inside a dialog, or with more below it, it keeps
 * its own size.
 */
function useCentreInSection(ref: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const main = el.closest('main');
    if (!main || el.closest('[role="dialog"]')) return;
    const isLast = () => {
      let node: HTMLElement | null = el;
      while (node && node !== main) {
        let next = node.nextElementSibling as HTMLElement | null;
        while (next) {
          const st = getComputedStyle(next);
          if (st.display !== 'none' && st.position !== 'absolute' && st.position !== 'fixed' && next.offsetHeight > 0) return false;
          next = next.nextElementSibling as HTMLElement | null;
        }
        node = node.parentElement;
      }
      return true;
    };
    let raf = 0;
    const fit = () => {
      raf = 0;
      el.style.minHeight = '';
      if (!isLast()) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const below = parseFloat(getComputedStyle(main).paddingBottom) || 0;
      const room = window.innerHeight - top - below - 24;
      if (room > el.offsetHeight) el.style.minHeight = `${Math.round(room)}px`;
    };
    const later = () => {
      if (!raf) raf = requestAnimationFrame(fit);
    };
    fit();
    const t = window.setTimeout(later, 250);
    window.addEventListener('resize', later);
    return () => {
      window.removeEventListener('resize', later);
      window.clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, [ref]);
}

/**
 * Nothing here yet: the screen's icon inside one of the owner's petals, a
 * short title, and a line. No button as a rule: the page's own add button,
 * in the coloured header, is the only one. `action` is kept for the few
 * places where the empty state IS the only way forward (setting up the
 * calendar, drafting objectives).
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useCentreInSection(ref);
  return (
    <div ref={ref} className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      {icon && (
        <IconArt id={title} size={64} className="mb-4">
          {icon}
        </IconArt>
      )}
      <h3 className="text-title font-bold text-primary">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-body leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* --------------------------------------------------------------- Progress */

export function ProgressBar({
  value,
  max = 100,
  tone = 'brand',
  className,
  showValue,
  label,
}: {
  value: number;
  max?: number;
  tone?: 'brand' | 'gold' | 'good' | 'warning' | 'critical';
  className?: string;
  showValue?: boolean;
  label?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const colors = {
    brand: 'bg-brand-600 dark:bg-brand-400',
    gold: 'bg-gold-400',
    good: 'bg-status-good',
    warning: 'bg-status-warning',
    critical: 'bg-status-critical',
  };

  return (
    <div className={className}>
      {(label || showValue) && (
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          {label && <span className="text-[12px] font-medium text-secondary">{label}</span>}
          {showValue && <span className="tabular text-[12px] font-bold text-primary">{Math.round(pct)}%</span>}
        </div>
      )}
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-sunken)]"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div className={cn('h-full rounded-full transition-[width] duration-500', colors[tone])} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- Stat tile */

export function StatTile({
  label,
  value,
  hint,
  delta,
  icon,
  tone = 'brand',
  plain,
  art = true,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  delta?: number;
  icon?: ReactNode;
  /**
   * Only `critical` still changes the colour of a filled tile.
   *
   * It used to pick one of six palettes, and that is what the wash replaced:
   * a row of unrelated hues saying four facts about one subject. The accent
   * carries the colour now (see `.gs-tiles` in index.css), and the one thing
   * worth breaking that for is a figure that means something is WRONG — an
   * overdue count, a failed payment. Everything else is information, and
   * information is not an alarm.
   *
   * On a plain tile the tone still colours the icon chip, which is what it
   * was always for there.
   */
  tone?: 'brand' | 'gold' | 'good' | 'warning' | 'critical' | 'info';
  /**
   * The white card with a coloured chip, as this used to be.
   *
   * The washed tile is the default now, because tiles are nearly always the
   * only summary above the fold and four white cards on a white page read as
   * furniture. `plain` is for the few places a tile sits AMONG other cards,
   * where a wash would make it shout over its neighbours.
   */
  plain?: boolean;
  /** The mark, large and faint, behind a washed tile. */
  art?: boolean;
  className?: string;
}) {
  const filled = !plain;

  const iconTone = {
    brand: 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300',
    gold: 'bg-gold-50 text-gold-700 dark:bg-gold-900/30 dark:text-gold-300',
    good: 'bg-[#0ca30c]/10 text-[#0a7a0a] dark:text-[#4ec54e]',
    warning: 'bg-[#fab219]/12 text-[#8a6100] dark:text-[#fab219]',
    critical: 'bg-[#d03b3b]/10 text-[#a52929] dark:text-[#f08080]',
    info: 'bg-[#2a78d6]/10 text-[#1c5cab] dark:text-[#7cb1f0]',
  };

  /*
   * The wash comes from the stylesheet, not from here.
   *
   * `--tile-bg`, `--tile-line` and `--tile-ink` are set by `.gs-tiles` on the
   * grid, which cycles four strengths of the accent by position. Doing it
   * there rather than with a prop is what stops two neighbours ending up the
   * same, and it means this component has no palette of its own to drift
   * from the one the person picked. The fallbacks are the first strength, so
   * a tile standing on its own outside a grid still looks right.
   */
  const alarm = tone === 'critical';

  return (
    <div
      className={cn(
        'relative isolate overflow-hidden rounded-2xl border shadow-card',
        filled
          ? cn(
              'gs-tile p-3.5 sm:p-4',
              alarm
                ? 'border-[#d03b3b]/25 bg-[#d03b3b]/[0.09] text-[#8a1f1f] dark:border-[#f08080]/25 dark:bg-[#d03b3b]/[0.18] dark:text-[#ffd7d7]'
                : 'border-[color:var(--tile-line)] bg-[var(--tile-bg)] text-[color:var(--tile-ink)]',
            )
          : 'surface-card border-hairline p-4 sm:p-5',
        className,
      )}
    >
      {/* Large, faint, and clipped by the tile — decoration, never content. */}
      {filled && art && (
        <Squares className="pointer-events-none absolute -right-7 -top-7 -z-10 h-28 w-28 rotate-[14deg] opacity-[0.08]" />
      )}
      <div className="flex items-start justify-between gap-3">
        <p
          className={cn(
            'font-semibold uppercase tracking-wide',
            filled ? 'text-[11px] opacity-75' : 'text-[12px] text-muted',
          )}
        >
          {label}
        </p>
        {icon && (
          <span
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
              /* On a washed tile the chip would be a second coat of the same
                 colour on the first, which reads as a smudge. The glyph
                 alone, in the tile's own ink, is enough. */
              filled ? 'bg-transparent opacity-80' : iconTone[tone],
            )}
          >
            {icon}
          </span>
        )}
      </div>
      <p
        className={cn(
          'font-extrabold leading-none',
          filled ? 'mt-1.5 text-[24px] sm:text-[27px]' : 'mt-2 text-[26px] text-primary sm:text-[30px]',
        )}
      >
        {value}
      </p>
      {(hint || delta !== undefined) && (
        <div className={cn('flex items-center gap-2', filled ? 'mt-1.5' : 'mt-2')}>
          {delta !== undefined && (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 text-[12px] font-bold tabular',
                delta >= 0 ? 'text-[#006300] dark:text-[#0ca30c]' : 'text-status-critical',
              )}
            >
              <span aria-hidden="true">{delta >= 0 ? '▲' : '▼'}</span>
              {Math.abs(delta)}%
            </span>
          )}
          {hint && <span className={cn('text-[12px]', filled ? 'opacity-70' : 'text-muted')}>{hint}</span>}
        </div>
      )}
    </div>
  );
}

