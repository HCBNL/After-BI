/**
 * Which home screen a person has chosen — Tiles or Cards — and whether they
 * have ever opened the chooser.
 *
 * ON THE DEVICE, PER PERSON
 *
 * Stored in localStorage under the account's uid rather than on the profile
 * document. It is a preference about a phone, like the theme, and a school
 * office phone is shared: the bursar who likes Cards should not change the
 * head teacher's screen. It also costs no write and needs no security rule.
 *
 * Every change is announced on `window`, so the home screen, the chooser and
 * the profile page stay in step without another provider around the app.
 */

import { useCallback, useEffect, useState } from 'react';

export type HomeLayout = 'tiles' | 'cards';

export const HOME_LAYOUTS: { id: HomeLayout; name: string; description: string }[] = [
  { id: 'tiles', name: 'Tiles', description: 'Every shortcut up front' },
  { id: 'cards', name: 'Cards', description: 'Your numbers up front' },
];

const CHANGED = 'getschool:home-layout';
const keyFor = (uid: string) => `getschool.home.layout.${uid}`;

function announce() {
  window.dispatchEvent(new Event(CHANGED));
}

export function readHomeLayout(uid: string | undefined): HomeLayout {
  if (!uid) return 'tiles';
  try {
    return localStorage.getItem(keyFor(uid)) === 'cards' ? 'cards' : 'tiles';
  } catch {
    // Storage blocked. Tiles is the screen everybody already knows.
    return 'tiles';
  }
}

export function saveHomeLayout(uid: string, layout: HomeLayout): void {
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

