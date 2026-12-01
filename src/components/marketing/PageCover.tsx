/**
 * The top of an inner public page, in the Contoric style: white, a small pill
 * naming the page, the headline, one line, and an education artwork on a mist
 * tile with a turning shape behind it. No logo in the background: the badge is
 * the brand, not a texture.
 */

import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { container } from './tokens';
import { Art, type ArtName } from './art';
import { EduArt } from './contoric';

export interface Crumb {
  label: string;
  to?: string;
}

export function PageCover({
  title,
  heading,
  lead,
  trail,
  children,
  className,
  art = 'school-campus',
  shape = 'bloom',
  ground = '#eef2fb',
}: {
  title: string;
  heading?: ReactNode;
  lead?: ReactNode;
  trail: Crumb[];
  children?: ReactNode;
  className?: string;
  tight?: boolean;
  /** The education artwork on the right (a file in /public/art). */
  art?: string;
  /** The turning shape behind it. */
  shape?: ArtName;
  ground?: string;
}) {
  const pill = trail[trail.length - 1]?.label;
  return (
    <section className={cn('bg-white', className)}>
      <div className={cn(container, 'grid items-center gap-10 pb-14 pt-10 sm:pt-14 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14 lg:pb-20')}>
        <div className="text-center lg:text-left">
          {pill && (
            <p className="inline-flex items-center gap-2 rounded-full bg-[#f3f4f6] px-3.5 py-1.5 text-[13px] font-semibold text-[#161618]/75">
              <span className="h-2 w-2 rounded-full bg-brand-600" aria-hidden />
              {pill}
            </p>
          )}
          <h1 className="site-heavy mt-6 text-[2.6rem] text-[#161618] sm:text-[3.8rem]">{heading ?? title}</h1>
          {lead && <div className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-[#161618]/65 lg:mx-0">{lead}</div>}
          {children && <div className="mt-8">{children}</div>}
        </div>
        <div aria-hidden className="relative mx-auto hidden aspect-square w-full max-w-[26rem] overflow-hidden rounded-[2.5rem] sm:block" style={{ background: ground }}>
          <Art name={shape} className="absolute -right-10 -top-10 h-40 w-40 opacity-90" />
          <Art name="dots" className="absolute bottom-6 left-6 h-16 w-16" shift={2} />
          <EduArt name={art} className="absolute inset-[14%] h-[72%] w-[72%]" />
        </div>
      </div>
    </section>
  );
}
