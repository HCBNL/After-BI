/**
 * Which home screen a person has chosen, Cards (the default) or Tiles, stored on the
 * device per account (a shared depot phone should not change everybody's
 * screen), and whether the chooser has ever been opened.
 */
import { useCallback, useEffect, useState } from 'react';

export type HomeLayout = 'tiles' | 'cards';

export const HOME_LAYOUTS: { id: HomeLayout; name: string; description: string }[] = [
  { id: 'cards', name: 'Cards', description: 'Your numbers up front' },
  { id: 'tiles', name: 'Tiles', description: 'Every shortcut up front' },
];

const CHANGED = 'afterbi:home-layout';
const keyFor = (uid: string) => `afterbi.home.layout.${uid}`;

function announce() {
  window.dispatchEvent(new Event(CHANGED));
}

function readHomeLayout(uid: string | undefined): HomeLayout {
  if (!uid) return 'cards';
  try {
    return localStorage.getItem(keyFor(uid)) === 'tiles' ? 'tiles' : 'cards';
  } catch {
    return 'cards';
  }
}

function saveHomeLayout(uid: string, layout: HomeLayout): void {
  try {
    localStorage.setItem(keyFor(uid), layout);
  } catch {
    /* Private mode. The choice still holds for this visit. */
  }
  announce();
}

export function useHomeLayout(uid: string | undefined): [HomeLayout, (next: HomeLayout) => void] {
  const [layout, setLayout] = useState<HomeLayout>(() => readHomeLayout(uid));

  useEffect(() => {
    const sync = () => setLayout(readHomeLayout(uid));
    sync();
    window.addEventListener(CHANGED, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CHANGED, sync);
      window.removeEventListener('storage', sync);
    };
  }, [uid]);

  const choose = useCallback(
    (next: HomeLayout) => {
      if (uid) saveHomeLayout(uid, next);
      setLayout(next);
    },
    [uid],
  );

  return [layout, choose];
}
