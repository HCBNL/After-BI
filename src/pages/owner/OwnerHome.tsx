/**
 * The platform's own home screen.
 *
 * THE SAME VIEW AS EVERY OTHER ROLE
 *
 * It had its own shape: three numbers you could swipe and a grid of tiles,
 * while every school's home had grown the panel, the greeting and photograph
 * on the brand colour, the choice between Tiles and Cards, and on a laptop
 * the wide panel with the rail beside it. The owner is the same person moving
 * between the two halves, so there is no reason for this half to look like a
 * different product. It now lays out the same pieces as `PortalHome`, fed with
 * the platform's own numbers.
 */

import { useT } from '@/lib/i18n';
import { useMemo } from 'react';
import { Building2, CheckCircle2, Sparkles, Wallet } from 'lucide-react';
import type { Kpi } from '@/components/home/HomeKpis';
import { HomeHero } from '@/components/home/HomeHero';
import { DeskHero, DeskShortcuts } from '@/components/home/HomeDesk';
import { KpiBannerGrid, KpiBanners } from '@/components/home/HomeSlides';
import { OwnerAttention } from '@/components/home/OwnerAttention';
import { QuickList } from '@/components/home/QuickList';
import { EmptyState } from '@/components/ui';
import { useShell } from '@/components/layout/ShellContext';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { useHomeLayout } from '@/hooks/useHomeLayout';
import { listSchools } from '@/lib/db';
import { naira } from '@/lib/format';
import { useBootDone } from '@/lib/boot';

export default function OwnerHome() {
  const t = useT();
  const { user } = useAuth();
  const [layout] = useHomeLayout(user?.id);
  const { openMenu } = useShell();
  /*
   * One read, and it is the one the schools screen makes anyway.
   *
   * `listSchools` is the whole tenant collection — a handful of small
   * documents — and Firestore's local cache serves it to the schools screen a
   * moment later without going back to the network. Counting them here is
   * cheaper than three aggregation queries and gives the same four figures.
   */
  /*
   * Just the schools now.
   *
   * This used to fetch `site/home` alongside them, for the three photographs
   * that went behind the numbers. The cards are drawn rather than dressed (see
   * `BannerCard` in `components/home/HomeSlides.tsx`), so that second read has
   * gone with them: one fewer document on the way into this screen, and one
   * fewer thing that can be slow.
   */
  const { data, error, reload } = useAsync(
    async () => ({ schools: await listSchools() }),
    [],
    { handleError: true },
  );
  // The splash in index.html lifts once the schools have arrived (or failed).
  useBootDone(Boolean(data || error));


  const kpis = useMemo<Kpi[]>(() => {
    if (!data) return [];
    const { schools: rows } = data;
    const active = rows.filter((s) => s.status === 'active');
    const suspended = rows.filter((s) => s.status === 'suspended').length;
    /*
     * Only `active` schools count towards revenue. A trial pays nothing by
     * definition, and counting a past-due school's fee as income is how a
     * dashboard starts lying to the person reading it.
     */
    const revenue = active.reduce((sum, s) => sum + (s.subscriptionFee ?? 0), 0);
    const credits = rows.reduce((sum, s) => sum + (s.aiCredits ?? 0), 0);

    return [
      {
        key: 'schools',
        label: t('Schools'),
        value: String(rows.length),
        caption: rows.length
          ? `${active.length} paying${suspended ? `, ${suspended} locked out` : ''}.`
          : 'Nobody is on the platform yet.',
        icon: <Building2 size={18} />,
        action: { label: t('+ New school'), to: '/portal/owner/schools?new=1' },
        secondary: { label: t('See all'), to: '/portal/owner/schools' },
      },
      {
        key: 'revenue',
        label: t('Every month'),
        value: naira(revenue),
        caption: active.length
          ? `From ${active.length} paying school${active.length === 1 ? '' : 's'}. Trials and unpaid are not counted.`
          : 'Nothing is being billed yet.',
        icon: <Wallet size={18} />,
        tone: 'good',
        secondary: { label: t('Open the schools'), to: '/portal/owner/schools' },
      },
      {
        key: 'credits',
        label: t('GetSchool AI credits out'),
        value: String(credits),
        caption: t('Left across every school this period.'),
        icon: <Sparkles size={18} />,
        secondary: { label: t('Top a school up'), to: '/portal/owner/schools' },
      },
    ];
  }, [data]);

  if (!user) return null;

  const cards = layout === 'cards';
  const failed = Boolean(error);

  return (
    /*
     * The same pieces as a school's home, laid out the same two ways. See the
     * note in `PortalHome` on the phone column and the laptop grid.
     */
    <div className="min-h-home flex flex-col gap-5 lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
      {/* The phone's panel. */}
      <HomeHero user={user} layout={layout} kpis={kpis} kpiPlaceholders={3} kpiFailed={failed} onKpiRetry={reload} />

      {/* The laptop's panel: the same curve and cubes, with more room. */}
      <DeskHero
        className="hidden lg:col-span-12 lg:-mb-6 lg:block"
        user={user}
        layout={layout}
        kpis={kpis}
        kpiPlaceholders={3}
        kpiFailed={failed}
        onKpiRetry={reload}
      />

      {/* Laptop, under the curve: whichever of the two the panel is not showing. */}
      <div className="hidden lg:col-span-12 lg:block">
        {cards ? (
          <DeskShortcuts role="owner" />
        ) : (
          <KpiBannerGrid items={kpis} placeholders={3} failed={failed} onRetry={reload} />
        )}
      </div>

      {/* Phone, Cards: the numbers are on the panel, so the shortcuts come down here. */}
      {cards && <QuickList role="owner" onMore={() => openMenu()} className="lg:hidden" />}

      {/*
        The short list of schools that need a decision today.
        
        It fills the gap the `mt-auto` on the summary row leaves in the middle
        of this column, and it is the only thing on the screen that is a list
        of things to do rather than a count of things that are. Built entirely
        from the school list already fetched above — see `OwnerAttention`.
      */}
      {data && data.schools.length > 0 && (
        <OwnerAttention schools={data.schools} className="lg:col-span-12" />
      )}

      {/*
        Only on an empty platform, and it is the one thing that matters there:
        a console with no schools in it has exactly one useful button.
      */}
      {data && data.schools.length === 0 && (
        <div className="lg:col-span-12">
          <EmptyState
            icon={<CheckCircle2 size={22} />}
            title={t('No schools yet')}
            description={t('Create the first one. You pick which sections it runs and only those are created, so a nursery does not get SSS 3.')}
          />
        </div>
      )}

      {/* Phone, Tiles: the numbers as the row that sits on the bottom bar. */}
      {!cards && (
        <KpiBanners className="mt-auto lg:hidden" items={kpis} placeholders={3} failed={failed} onRetry={reload} />
      )}
    </div>
  );
}
