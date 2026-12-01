/**
 * The home screen's red panel, for every other page.
 *
 * Every school screen now opens with it — through `PageHeader`, which draws
 * one of these whenever the page sits inside the school shell — so moving from
 * home into any screen no longer means moving from a designed page to a plain
 * one. The same surface as the home panel: `--hero`, the cubes, the curve.
 *
 * WHAT IT DOES TO THE SHELL
 *
 * While it is on screen it tells the shell (through `PageHeading`) to hide the
 * white header, as the shell already does on home, so the red runs from the
 * top of the glass. That is set in a layout effect, before the first paint, so
 * the white header never flashes. It also tints the browser's own bar
 * (`useBrowserChrome`) and, on a laptop, runs edge to edge of the content
 * column (`.gs-panel` in index.css).
 *
 * Because the white header is gone, the panel carries what it held: a back
 * button and the title on a phone; the title, notices, the theme switch and
 * the photograph on a laptop, where the rail already does the navigating.
 *
 * A page's own buttons (`actions`) sit on the panel too, redrawn for red by
 * `.gs-on-panel` in index.css: the main one solid white, the rest glass.
 */

import { useLayoutEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useBrowserChrome } from '@/hooks/useBrowserChrome';
import { Squares } from '@/components/home/HomeArt';
import { NoticesButton } from '@/components/home/HomeHero';
import { GuideButton } from '@/components/guide/PageGuide';
import { HOME_FOR_ROLE } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { usePageHeading } from './PageHeading';

export function PagePanel({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: string;
  /** One line under the title. */
  description?: string;
  /** The page's own buttons, drawn for the red panel. */
  actions?: ReactNode;
  /** Anything else that belongs on the panel, under the title. */
  children?: ReactNode;
  className?: string;
}) {
  const t = useT();
  const { setPanel } = usePageHeading();
  const { user } = useAuth();
  const navigate = useNavigate();
  /* Back to where you came from; opened from a link with nowhere to go back to, home. */
  const goBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(user ? HOME_FOR_ROLE[user.role] : '/', { replace: true });
  };

  useLayoutEffect(() => {
    setPanel(true);
    return () => setPanel(false);
  }, [setPanel]);
  useBrowserChrome();

  return (
    <section
      className={cn(
        'gs-hero gs-panel relative isolate overflow-hidden pb-10 text-white lg:pb-16',
        /* Landscape phones: less colour above the thing being read. */
        'phone-landscape:pb-6',
        className,
      )}
    >
      <Squares className="pointer-events-none absolute -right-14 -top-8 -z-10 h-64 w-64 text-white/[0.06] lg:h-[24rem] lg:w-[24rem]" />

      {/* The phone's status bar sits here, on the panel's own colour. */}
      <div aria-hidden className="app-top-inset" />

      <div className="mx-auto max-w-[1440px] px-4 pr-[calc(1rem+var(--safe-right))] pt-3 sm:px-5 sm:pr-[calc(1.25rem+var(--safe-right))] sm:pt-4 lg:pt-7">
        {/* Phone: back, the title in the middle, the (i) on the right. */}
        <div className="relative flex h-11 items-center justify-center lg:hidden">
          <button
            type="button"
            onClick={goBack}
            aria-label={t('Go back')}
            className="absolute -left-1 flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.12] text-white transition-colors hover:bg-white/20 active:bg-white/25"
          >
            <ArrowLeft size={20} aria-hidden />
          </button>
          <h1 className="max-w-[68%] truncate text-title font-bold">{title}</h1>
          <GuideButton title={title} description={description} className="absolute -right-1" />
        </div>

        {/*
          Laptop: back and the title on the left, the page's own buttons, the
          bell and the (i) on the right, in one row. Language and light or
          dark live in the floating flower (QuickDial), the person in the menu.
        */}
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-x-6">
          <div className="hidden min-w-0 items-center gap-2.5 lg:flex">
            <button
              type="button"
              onClick={goBack}
              aria-label={t('Go back')}
              title={t('Go back')}
              className="mr-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.12] text-white ring-1 ring-inset ring-white/15 transition-colors hover:bg-white/20 active:bg-white/25"
            >
              <ArrowLeft size={20} aria-hidden />
            </button>
            <h1 className="truncate text-display font-extrabold leading-tight tracking-[-0.03em]">{title}</h1>
          </div>
          <div className="gs-on-panel mt-1 flex flex-wrap items-center justify-center gap-2 lg:col-start-2 lg:row-start-1 lg:mt-0 lg:justify-end">
            {actions}
            <span className="hidden items-center gap-2 lg:flex">
              {user && <NoticesButton role={user.role} />}
              <GuideButton title={title} description={description} />
            </span>
          </div>
        </div>

        {children && <div className="mt-4 lg:mt-6">{children}</div>}
      </div>

      {/* The curve: the page rising over the panel. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-7 rounded-t-[28px] surface-page shadow-[0_-14px_30px_-16px_rgba(0,0,0,0.5)] phone-landscape:h-5 phone-landscape:rounded-t-[20px] lg:h-9 lg:rounded-t-[36px]"
      />
    </section>
  );
}
