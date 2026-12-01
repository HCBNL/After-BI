/**
 * Small shared pieces of the Contoric public site.
 *
 * `EduArt` draws one of the education artworks shipped in /public/art (the
 * Contoric Design Artworks, Secondary, Education and Business sets). They are
 * plain files, so the browser caches them and the page loads nothing heavy.
 */

import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export const INK = 'text-[#161618]';
export const SOFT = 'text-[#161618]/65';

export function EduArt({ name, className, eager }: { name: string; className?: string; eager?: boolean }) {
  return (
    <img
      src={`/art/${name}.svg`}
      alt=""
      aria-hidden
      width={400}
      height={400}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      className={cn('pointer-events-none select-none object-contain', className)}
    />
  );
}

/** The small pill above a headline. */
export function Eyebrow({ children, className, onDark }: { children: ReactNode; className?: string; onDark?: boolean }) {
  return (
    <p
      className={cn(
        'inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-semibold',
        onDark ? 'bg-white/10 text-white/80' : 'bg-[#f3f4f6] text-[#161618]/75',
        className,
      )}
    >
      <span className="h-2 w-2 rounded-full bg-brand-600" aria-hidden />
      {children}
    </p>
  );
}
