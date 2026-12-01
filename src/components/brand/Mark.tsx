import { useT } from '@/lib/i18n';
import { cn } from '@/lib/cn';

/**
 * The GetSchool mark: the G and the red square, nothing behind them.
 *
 * The G is drawn in `currentColor`, so it takes on whatever it sits on: ink
 * on a white page, white on a dark one. The square is always the same red.
 * (The browser tab icon alone keeps the round disc: see public/icon.svg.)
 */
export const MARK_G =
  'M69.6 32.4 A26.5 26.5 0 1 0 61.6 72.5 L61.6 74.4 Q61.6 75.8 63 75.8 L73.4 75.8 Q74.8 75.8 74.8 74.4 L74.8 59.2 Q74.8 57.8 73.4 57.8 L62.29 57.8 A15.8 15.8 0 1 1 61.08 38.89 Z';
export const MARK_RED = '#ff0a22';

/* The G's own box, so the drawing fills `size` edge to edge. */
const BOX = '21.5 22.5 53.8 53.8';

export function Mark({ size = 40, className }: { size?: number; className?: string }) {
  const t = useT();
  return (
    <svg width={size} height={size} viewBox={BOX} className={cn('shrink-0', className)} role="img" aria-label={t('GetSchool')} focusable="false">
      <path d={MARK_G} fill="currentColor" />
      <rect x="61.8" y="42.5" width="13" height="12.7" rx="1.4" fill={MARK_RED} />
    </svg>
  );
}
