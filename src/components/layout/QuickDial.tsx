/**
 * The floating flower, bottom right of every portal screen: the Contoric
 * quick settings. Tap it and the choices rise above it, nearest the thumb
 * last: full screen (laptops), home screen layout, light or dark, language.
 *
 * These used to be a row of four round buttons in every coloured header.
 * Moving them here leaves the header with the page's own name and its own
 * buttons, and puts the same settings in the same place on every screen.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Globe, Maximize, Minimize, Moon, PanelsTopLeft, Plus, Sun } from 'lucide-react';
import { useFullscreen } from '@/lib/fullscreen';
import { cn } from '@/lib/cn';
import { LANGS, LANG_NAMES, LANG_SHORT, switchLang, useLang, useT } from '@/lib/i18n';
import { setStoredTheme } from '@/lib/theme';
import { useShell } from './ShellContext';

function useDark(): boolean {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark');
  useEffect(() => {
    const root = document.documentElement;
    const watch = new MutationObserver(() => setDark(root.dataset.theme === 'dark'));
    watch.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    return () => watch.disconnect();
  }, []);
  return dark;
}

export function QuickDial({ homeChooser = true }: { homeChooser?: boolean }) {
  const t = useT();
  const { lang: current } = useLang();
  const [open, setOpen] = useState(false);
  const [langs, setLangs] = useState(false);
  const dark = useDark();
  const shell = useShell();
  const full = useFullscreen();
  /* A phone is already full screen, so the option shows on wider screens only. */
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 768px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    if (!open) {
      setLangs(false);
      return;
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);

  const items: { id: string; label: string; icon: ReactNode; on?: boolean; act: () => void; keepOpen?: boolean }[] = [
    ...(wide && full.supported
      ? [
          {
            id: 'full',
            label: full.on ? t('Leave full screen') : t('Full screen'),
            icon: full.on ? <Minimize size={19} aria-hidden /> : <Maximize size={19} aria-hidden />,
            on: full.on,
            act: full.toggle,
          },
        ]
      : []),
    ...(homeChooser && shell.openHomeChooser
      ? [{ id: 'home', label: t('Home screen'), icon: <PanelsTopLeft size={19} aria-hidden />, act: shell.openHomeChooser }]
      : []),
    {
      id: 'theme',
      label: dark ? t('Light mode') : t('Dark mode'),
      icon: dark ? <Sun size={19} aria-hidden /> : <Moon size={19} aria-hidden />,
      act: () => setStoredTheme(dark ? 'light' : 'dark'),
      keepOpen: true,
    },
    {
      id: 'lang',
      label: LANG_NAMES[current],
      icon: <Globe size={19} aria-hidden />,
      on: langs,
      act: () => setLangs((v) => !v),
      keepOpen: true,
    },
  ];

  return (
    <>
      {open && <div aria-hidden onClick={() => setOpen(false)} className="fixed inset-0 z-[44] bg-black/25 backdrop-blur-[2px] animate-fade-in" />}

      <div className="fixed bottom-[calc(var(--bottom-bar-h,4.5rem)+var(--safe-bottom,0px)+1rem)] right-4 z-[45] flex flex-col items-end gap-3 lg:bottom-7 lg:right-7">
        {open && (
          <ul role="menu" aria-label={t('Quick settings')} className="flex flex-col items-end gap-2.5">
            {items.map((item, i) => (
              <li key={item.id} className="dial-item flex items-center gap-2.5" style={{ animationDelay: `${(items.length - 1 - i) * 40}ms` }}>
                {item.id === 'lang' && langs && (
                  <span className="flex items-center gap-1 rounded-full border border-hairline surface-card p-1 shadow-pop" translate="no">
                    {LANGS.map((code) => {
                      const on = code === current;
                      return (
                        <button
                          key={code}
                          type="button"
                          role="menuitemradio"
                          aria-checked={on}
                          aria-label={LANG_NAMES[code]}
                          title={LANG_NAMES[code]}
                          onClick={() => {
                            setOpen(false);
                            if (!on) switchLang(code);
                          }}
                          className={cn(
                            'flex h-10 min-w-10 items-center justify-center rounded-full px-3 text-[12.5px] font-bold transition-colors',
                            on ? 'bg-brand-50 ring-2 ring-inset ring-brand-500 dark:bg-brand-500/15' : 'hover:bg-[var(--surface-sunken)]',
                          )}
                        >
                          {LANG_SHORT[code]}
                        </button>
                      );
                    })}
                  </span>
                )}
                <span className="rounded-full surface-card px-3 py-1.5 text-label font-semibold text-primary shadow-card">{item.label}</span>
                <button
                  type="button"
                  role="menuitem"
                  aria-label={item.label}
                  onClick={() => {
                    item.act();
                    if (!item.keepOpen) setOpen(false);
                  }}
                  className={cn(
                    'flex h-12 w-12 items-center justify-center rounded-full shadow-pop transition-[transform,background-color] duration-150 hover:scale-105 active:scale-95',
                    item.on ? 'bg-brand-600 text-white dark:bg-brand-500' : 'surface-card text-primary ring-1 ring-[var(--border-hairline)]',
                  )}
                >
                  {item.icon}
                </button>
              </li>
            ))}
          </ul>
        )}

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label={open ? t('Close quick settings') : t('Quick settings')}
          title={t('Quick settings')}
          className="group relative flex h-[62px] w-[62px] items-center justify-center rounded-full transition-transform duration-200 hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/40"
        >
          {/* The scalloped flower, its colour drifting through the palette. */}
          <svg viewBox="0 0 100 100" aria-hidden className={cn('dial-petals absolute inset-0 h-full w-full drop-shadow-[0_8px_16px_rgba(0,0,0,0.28)] transition-transform duration-300 ease-out', open && 'rotate-45')}>
            <circle cx="50" cy="50" r="36" />
            {Array.from({ length: 8 }, (_, i) => {
              const a = (i / 8) * Math.PI * 2;
              return <circle key={i} cx={50 + 33 * Math.cos(a)} cy={50 + 33 * Math.sin(a)} r="15" />;
            })}
          </svg>
          <Plus size={26} strokeWidth={2.6} aria-hidden className={cn('relative text-white transition-transform duration-300 ease-out', open && 'rotate-45')} />
        </button>
      </div>
    </>
  );
}
