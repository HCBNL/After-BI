// Where Game mode lives.
// On game.getschool.app the game owns the whole address: /login, /create, /app ...
// Everywhere else (localhost, Vercel previews) it sits under /game, beside the school.
import { onGameHost } from '@/lib/hosts';

export const GAME_BASE = onGameHost() ? '' : '/game';

/** A game address, for example gp('/app/farm'). */
export function gp(path = '/') {
  return GAME_BASE + (path === '/' ? '' : path) || '/';
}
