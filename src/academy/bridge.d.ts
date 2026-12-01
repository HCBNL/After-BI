/* Types for bridge.jsx, so the TypeScript side of the site can use game mode. */
import type { ComponentType } from 'react';

export interface AcademyApp {
  authUser: { uid: string; email: string | null } | null | undefined;
  profile: unknown;
  lang: 'en' | 'fr';
  setLang: (lang: 'en' | 'fr') => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export const AcademyRoot: ComponentType;
export const GameIndex: ComponentType;
export const GameShell: ComponentType;
export const GameVerify: ComponentType;
export const GameStudio: ComponentType;
export const GameHome: ComponentType;
export const GameFarm: ComponentType;
export const GameFarmPlay: ComponentType;
export const GameLeaderboard: ComponentType;
export const GameCertificates: ComponentType;
export const GamePremium: ComponentType;

export function useApp(): AcademyApp;
export function signIn(email: string, password: string): Promise<unknown>;
export function signUp(name: string, email: string, password: string): Promise<unknown>;
export function resetPassword(email: string): Promise<unknown>;
export const LOCAL: boolean;

/** A game address: '/login' on game.getschool.app, '/game/login' elsewhere. */
export function gp(path?: string): string;
export const GAME_BASE: string;
