/**
 * The interface colour picker: Charcoal, Grey and Blue, and the school's choice
 * when there is one. See `src/lib/accent.ts`.
 */

import { useT } from '@/lib/i18n';
import { Building2, Check } from 'lucide-react';
import { cn } from '@/lib/cn';
import { cleanChoice, contrastRatio, DEFAULT_ACCENT, paletteFor, PRESET_ORDER, PRESETS, type AccentChoice } from '@/lib/accent';
import { usePersonalAccent } from '@/hooks/useAccent';
import { useSchoolBrand } from '@/context/BrandContext';

const DOT = 'relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-110 focus-visible:outline-none';

function tick(on: string) {
  // Black on the pale ones (yellow), white on the rest.
  return contrastRatio(on, '#ffffff') >= 2.2 ? '#ffffff' : '#1a1a1a';
}

function Ring({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'pointer-events-none absolute -inset-[3px] rounded-full border-2 transition-opacity',
        on ? 'border-[var(--text-primary)] opacity-100' : 'opacity-0',
      )}
    />
  );
}

export function ColourPicker({
  value,
  onChange,
  inherit,
  label = 'Colour',
  className,
}: {
  /** The current choice; `null` means "inherit". */
  value: AccentChoice | null;
  onChange: (next: AccentChoice | null) => void;
  /** Offer "use the school's colour" as the first dot. */
  inherit?: { label: string; colour: AccentChoice };
  label?: string | null;
  className?: string;
}) {
  const t = useT();
  const selected = value ?? (inherit ? null : DEFAULT_ACCENT);

  return (
    <div className={cn('flex items-center justify-between gap-4', className)}>
      {label && <span className="text-[13.5px] font-semibold text-secondary">{t(label)}</span>}
      <div role="radiogroup" aria-label={t('Interface colour')} className="flex items-center gap-2.5">
        {inherit && (
          <button
            type="button"
            role="radio"
            aria-checked={selected === null}
            aria-label={t(inherit.label)}
            title={inherit.label}
            onClick={() => onChange(null)}
            className={DOT}
            style={{ background: paletteFor(inherit.colour).swatch }}
          >
            <Ring on={selected === null} />
            {selected === null ? (
              <Check size={15} strokeWidth={3} color={tick(paletteFor(inherit.colour).swatch)} />
            ) : (
              <Building2 size={14} color={tick(paletteFor(inherit.colour).swatch)} />
            )}
          </button>
        )}

        {PRESET_ORDER.map((id) => {
          const on = selected === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={PRESETS[id].name}
              title={PRESETS[id].name}
              onClick={() => onChange(id)}
              className={DOT}
              style={{ background: PRESETS[id].swatch }}
            >
              <Ring on={on} />
              {on && <Check size={15} strokeWidth={3} color={tick(PRESETS[id].swatch)} />}
            </button>
          );
        })}

      </div>
    </div>
  );
}

/**
 * The menu's picker: this person's own colour.
 *
 * The school's colour is offered as the first dot when the school has set
 * one, so going back to it is one tap and not a hunt for which of the four it
 * was.
 */
export function PersonalColourPicker({ className }: { className?: string }) {
  const t = useT();
  const [choice, setChoice] = usePersonalAccent();
  const school = useSchoolBrand();
  const schoolColour = cleanChoice(school.interfaceColour);

  return (
    <ColourPicker
      className={className}
      value={choice}
      inherit={schoolColour ? { label: t('Your school’s colour'), colour: schoolColour } : undefined}
      onChange={setChoice}
    />
  );
}
