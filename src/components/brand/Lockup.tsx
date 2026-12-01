import { cn } from '@/lib/cn';
import { Mark } from './Mark';

/**
 * "GetSchool" written with the mark as its G: the G and red square, then
 * "etschool" (a small s, so every letter stays within the G's height) in Plus Jakarta Sans ExtraBold, set to the G's height and sat on
 * its baseline (a flex baseline lines the text up with the G's bottom), the way the AfterBI mark runs into its name.
 *
 * `height` is the height of the G in pixels. Colour comes from `className`
 * (text colour), so it works on white and on dark alike.
 */
export function Lockup({ height = 30, className }: { height?: number; className?: string }) {
  return (
    <span className={cn('inline-flex shrink-0 items-baseline whitespace-nowrap leading-none', className)} aria-label="GetSchool" role="img">
      <Mark size={height} />
      <span
        aria-hidden
        className="font-sans font-extrabold"
        style={{
          fontSize: height * 1.36,
          letterSpacing: '-0.045em',
          lineHeight: 1,
          marginLeft: height * 0.04,
        }}
      >
        etschool
      </span>
    </span>
  );
}
