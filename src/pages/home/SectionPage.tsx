import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ChevronRight, LayoutGrid, List } from 'lucide-react';
import { cn } from '@/lib/cn';
import { IconArt } from '@/components/ui/IconArt';
import { PageHeader } from '@/components/layout/PageHeader';
import { useAuth } from '@/context/AuthContext';
import { PORTAL_ROOT, resolveTo, sectionBySlug } from '@/lib/tiles';

/**
 * A section's own page (Sales, Stock, Finance, Team, Company): only that
 * section's screens, each opening its own page. The menu keeps one row for the
 * section and its two most used screens, so it stays short.
 */

type View = 'grid' | 'list';
const VIEW_KEY = 'afterbi.sectionView';

function savedView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

export default function SectionPage() {
  const { user } = useAuth();
  const { section: slug = '' } = useParams();
  const [view, setView] = useState<View>(savedView);
  if (!user) return null;
  const section = sectionBySlug(user.role, slug);
  if (!section) return <Navigate to={PORTAL_ROOT[user.role]} replace />;

  const pick = (v: View) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* private mode: the choice lasts this visit */
    }
  };

  const toggle = (
    <span className="inline-flex rounded-xl bg-white/15 p-1" role="group" aria-label="Show as">
      {(
        [
          ['grid', LayoutGrid, 'Grid'],
          ['list', List, 'List'],
        ] as const
      ).map(([v, Icon, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => pick(v)}
          aria-pressed={view === v}
          aria-label={label}
          title={label}
          className={cn('flex h-8 w-8 items-center justify-center rounded-lg transition-colors', view === v ? 'bg-white text-[#0f1f36]' : 'text-white/80 hover:text-white')}
        >
          <Icon size={16} aria-hidden />
        </button>
      ))}
    </span>
  );

  return (
    <div>
      <PageHeader title={section.group} description={`Everything under ${section.group}. Each opens its own page.`} actions={toggle} />
      {view === 'grid' ? (
        <nav aria-label={`${section.group} menu`} className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {section.all.map((a) => (
            <Link
              key={a.id}
              to={resolveTo(a, user.role)}
              title={a.description}
              className="group surface-card flex min-h-[8.5rem] flex-col items-center justify-center gap-3 rounded-[22px] border border-hairline p-4 text-center shadow-card transition hover:border-[var(--ground-a)]"
            >
              <IconArt icon={a.icon} id={a.id} size={54} />
              <span className="text-label font-semibold leading-snug text-primary">{a.label}</span>
            </Link>
          ))}
        </nav>
      ) : (
        <nav aria-label={`${section.group} menu`} className="surface-card overflow-hidden rounded-[22px] border border-hairline shadow-card">
          {section.all.map((a, i) => (
            <Link
              key={a.id}
              to={resolveTo(a, user.role)}
              title={a.description}
              className={cn('group flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-[var(--surface-sunken)]', i > 0 && 'border-t border-hairline')}
            >
              <IconArt icon={a.icon} id={a.id} size={40} />
              <span className="min-w-0 flex-1 truncate text-body font-semibold text-primary">{a.label}</span>
              <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
