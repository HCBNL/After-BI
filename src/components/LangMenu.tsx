/**
 * The language, as a globe in the header bar.
 *
 * A globe rather than a flag: a flag says "this country", and the site is not
 * for one country. Tapping the globe always opens the list of languages, each
 * by its own name, with a tick on the one being read. With a footer `label`
 * the current language name sits beside the globe.
 *
 * Every item is a real anchor, so the other edition can be opened in a new
 * tab and a crawler can find it.
 */

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Globe } from "lucide-react";
import { cn } from "@/lib/cn";
import { useLang, useT } from "@/lib/i18n";
import { LANGS, LANG_NAMES, LANG_SHORT, type Lang } from "@/lib/i18n/locale";
import { switchLang } from "@/lib/i18n/boot";

export function LangMenu({
  /**
   * `glass` for the coloured hero panel, where every control is a translucent
   * white circle; `plain` for the white header and the laptop rail; `night`
   * for the marketing header, its menu sheet and the footer, which are white
   * on a dark ground. The three differ only in the button — the popover is a
   * card in all of them, because a translucent list over a photograph is
   * unreadable.
   */
  tone = "plain",
  className,
  /** Where the popover hangs. `end` keeps it on screen in a right-hand slot. */
  align = "end",
  /**
   * Whether to draw at all below `sm`.
   *
   * A prop rather than a `hidden sm:inline-flex` passed in `className`,
   * because `cn` is a plain joiner with no tailwind-merge: a `hidden` from the
   * caller and the `flex` in the base class would both land on the element,
   * and whichever Tailwind happens to emit later in the stylesheet wins. That
   * is how a control once came to show on a 320px header and push the menu
   * button off the screen. One prop, one display class, nothing to resolve.
   */
  phones = true,
  /** Show the current language name beside the globe (the footer). */
  label = false,
  /** Close the menu sheet this sits in, before the page goes. */
  onNavigate,
}: {
  tone?: "glass" | "plain" | "night";
  className?: string;
  align?: "start" | "end";
  phones?: boolean;
  label?: boolean;
  onNavigate?: () => void;
}) {
  const { lang, pathIn } = useLang();
  const t = useT();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  /* Close on a click anywhere else, and on Escape. Never armed while flipping. */
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const choose = (code: Lang) => {
    setOpen(false);
    if (code === lang) return;
    onNavigate?.();
    switchLang(code);
  };

  /*
   * The button is square in both tones now.
   *
   * It was `px-1.5` with a `gap` in the plain tone, sized by whatever it
   * happened to contain — which is what put the flag slightly left of centre
   * once the chevron beside it was gone. A fixed square with the flag centred
   * in it lines up with the bell and the photograph either side of it.
   */
  const SHELL = cn(
    "shrink-0 items-center justify-center transition-colors",
    phones ? "flex" : "hidden sm:flex",
    tone === "glass" &&
      "h-10 w-10 rounded-full bg-white/[0.12] text-white hover:bg-white/20 active:bg-white/25",
    /* The marketing header's own well, the same one the EN|FR pill sat in, so
       the flag reads as a control rather than as decoration on the artwork
       behind it. */
    tone === "night" && "h-9 w-9 rounded-lg bg-white/10 text-white hover:bg-white/20 active:bg-white/25",
    tone === "plain" &&
      "h-9 w-9 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-sunken)] hover:text-[var(--text-primary)]",
  );
  const ICON = tone === "glass" ? 19 : 18;

  return (
    <div ref={wrap} className={cn("relative shrink-0", className)}>
      <button
        type="button"
        onClick={() => setOpen((was) => !was)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t("Language")} — ${LANG_NAMES[lang]}`}
        title={`${t("Language")} — ${LANG_NAMES[lang]}`}
        className={cn(SHELL, label && "h-9 w-auto gap-2 px-2.5")}
      >
        <Globe size={ICON} strokeWidth={2} aria-hidden />
        {label && (
          <>
            <span className="text-[13px] font-semibold">{LANG_NAMES[lang]}</span>
            <ChevronDown
              size={12}
              strokeWidth={2.6}
              aria-hidden
              className={cn("transition-transform duration-150", open && "rotate-180")}
            />
          </>
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t("Language")}
          className={cn(
            "absolute z-50 min-w-[172px] overflow-hidden rounded-xl border border-hairline surface-card py-1 shadow-[var(--shadow-pop)]",
            align === "end" ? "right-0" : "left-0",
            /* The footer copy sits at the foot of the page, so it opens upward. */
            label ? "bottom-full mb-1.5" : "top-full mt-1.5",
          )}
        >
          {LANGS.map((code) => {
            const active = code === lang;
            return (
              <a
                key={code}
                role="menuitem"
                /*
                 * A real href, so the other edition can be opened in a new tab
                 * and a crawler can follow it. The click is intercepted only
                 * for a plain left click; a modified one is left to the
                 * browser, which is the part hand-rolled menus get wrong.
                 */
                href={pathIn(code)}
                hrefLang={code}
                lang={code}
                aria-current={active ? "true" : undefined}
                onClick={(event) => {
                  if (
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey ||
                    event.button !== 0
                  )
                    return;
                  event.preventDefault();
                  choose(code);
                }}
                className={cn(
                  "flex w-full items-center gap-2.5 px-3 py-2.5 text-[14px] transition-colors",
                  active
                    ? "font-bold text-primary"
                    : "font-medium text-secondary hover:bg-[var(--surface-sunken)] hover:text-primary",
                )}
              >
                <span className="min-w-0 flex-1 truncate">
                  {LANG_NAMES[code]}
                </span>
                <span className="shrink-0 rounded-md bg-[var(--surface-sunken)] px-1.5 py-0.5 text-[10.5px] font-bold tracking-[0.06em] text-muted">
                  {LANG_SHORT[code]}
                </span>
                {active && (
                  <Check
                    size={15}
                    strokeWidth={2.6}
                    aria-hidden
                    className="shrink-0 text-brand-600"
                  />
                )}
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
