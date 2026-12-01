/**
 * The in-app language switch: English | Français.
 *
 * `LangMenu` is the tight version for a crowded row — one flag, the OTHER
 * language's, in a 36px well. It is what the marketing header, the portal
 * header and the hero panel all carry; it replaced an EN|FR pill that said
 * the same thing in twice the width and made the public site and the app look
 * like two products. This is the portal's wide version, and it answers a
 * different complaint: a
 * head teacher inside the app could not find the language anywhere, because
 * the only switch lived on the public site she had already left behind.
 *
 * So it goes everywhere the theme toggle goes, and it is built to the same
 * shape on purpose — same border, same sunken well, same pressed state. The
 * two controls are the same kind of thing (how the app is presented to me,
 * not what it contains), they sit next to each other in the menu sheet, and
 * a reader who has used one should not have to work out the other.
 *
 * No flags: a flag names a country, and a language is not one. Each option
 * is the language's own name, with the two letter code on narrow screens.
 *
 * Switching is a real navigation, not a re-render — see `switchLang`. The
 * French edition is served under `/fr`, so the page is reloaded at the same
 * path in the other language and the choice is remembered on the device.
 */

import { cn } from "@/lib/cn";
import { useLang, useT } from "@/lib/i18n";
import { LANGS, LANG_NAMES, LANG_SHORT, type Lang } from "@/lib/i18n/locale";
import { switchLang } from "@/lib/i18n/boot";
import { Globe } from "lucide-react";

/* ------------------------------------------------------------ the control */

export function LangToggle({
  compact,
  full,
  label,
  className,
  onNavigate,
}: {
  /**
   * A single square button carrying the flag of the language you would get
   * by pressing it — for a header row that has no width to spare.
   *
   * Only honest because there are exactly two languages. A third would make
   * "the other one" meaningless and this would have to become a menu.
   */
  compact?: boolean;
  /** Fill the width and keep the language names. The menu sheet and settings. */
  full?: boolean;
  /**
   * Draw a small caption above the control.
   *
   * Used where this sits inside a card headed "Appearance", which language
   * is not. Without the caption the control reads as another theme setting
   * and a reader scanning for the language skips straight past it.
   */
  label?: boolean;
  className?: string;
  /** Close the sheet this sits in before the page goes. */
  onNavigate?: () => void;
}) {
  const { lang, pathIn } = useLang();
  const t = useT();

  if (compact) {
    const other = (LANGS.find((code) => code !== lang) ?? lang) as Lang;
    return (
      <a
        href={pathIn(other)}
        hrefLang={other}
        lang={other}
        aria-label={`Switch to ${LANG_NAMES[other]}`}
        title={LANG_NAMES[other]}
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
          onNavigate?.();
          switchLang(other);
        }}
        className={cn(
          "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-[11.5px] font-extrabold tracking-[0.04em] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-sunken)] hover:text-[var(--text-primary)]",
          className,
        )}
      >
        <Globe size={16} aria-hidden />
        {LANG_SHORT[other]}
      </a>
    );
  }

  const control = (
    <div
      className={cn(
        "items-center gap-0.5 rounded-xl border border-hairline surface-sunken p-1",
        full ? "flex w-full" : "inline-flex",
        label ? undefined : className,
      )}
      role="group"
      aria-label={t("Language")}
    >
      {LANGS.map((code) => {
        const active = code === lang;
        return (
          <a
            key={code}
            href={pathIn(code)}
            hrefLang={code}
            lang={code}
            aria-current={active ? "true" : undefined}
            title={LANG_NAMES[code]}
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
              if (active) return;
              onNavigate?.();
              switchLang(code);
            }}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[12.5px] font-semibold transition-all",
              full && "flex-1",
              active
                ? "surface-card text-primary shadow-sm"
                : "text-muted hover:text-primary",
            )}
          >
            {/*
              The name where there is room, the two-letter code where there
              is not — never the flag on its own. A flag alone is a guess for
              anyone who does not read flags, and "EN" is the one abbreviation
              that is the same word in both languages.
            */}
            <span className={full ? undefined : "hidden sm:inline"}>
              {LANG_NAMES[code]}
            </span>
            {!full && <span className="sm:hidden">{LANG_SHORT[code]}</span>}
          </a>
        );
      })}
    </div>
  );

  if (!label) return control;

  return (
    <div className={className}>
      <p className="mb-1.5 text-[11.5px] font-bold uppercase tracking-[0.1em] text-muted">
        {t("Language")}
      </p>
      {control}
    </div>
  );
}
