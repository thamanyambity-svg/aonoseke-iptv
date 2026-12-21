/**
 * Guide des programmes (EPG) : quoi à l'antenne maintenant et ensuite, par chaîne.
 *
 * Les données viennent de `public/epg.json`, reconstruit deux fois par jour par un workflow à partir des guides
 * communautaires (association par nom de chaîne, dans le même pays ; clé = `PAYS|nom`, voir {@link epgKey}). Seule une partie des chaînes a un guide :
 * sans guide, l'interface n'affiche simplement rien.
 *
 * @module epg
 */
import { useEffect, useSyncExternalStore } from 'react';
import { appConfig } from '../config.ts';
import { isNativeApp } from './nativeAuth.ts';

/** [début, fin, titre] : secondes Unix. */
export type Programme = readonly [start: number, stop: number, title: string];

export interface EpgData {
  generatedAt: string;
  channels: Readonly<Record<string, readonly Programme[]>>;
}

const isProgramme = (p: unknown): p is Programme =>
  Array.isArray(p) && p.length === 3 && typeof p[0] === 'number' && typeof p[1] === 'number'
  && typeof p[2] === 'string' && p[2].length > 0 && (p[1]) > (p[0]);

/** Valide le fichier : une entrée mal formée est ignorée, jamais une erreur. */
export function parseEpg(raw: unknown): EpgData | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { generatedAt?: unknown; channels?: unknown };
  if (typeof r.generatedAt !== 'string' || !r.channels || typeof r.channels !== 'object') return null;
  const channels: Record<string, Programme[]> = {};
  for (const [name, list] of Object.entries(r.channels as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    const progs = list.filter(isProgramme).sort((a, b) => a[0] - b[0]);
    if (progs.length) channels[name] = progs;
  }
  return { generatedAt: r.generatedAt, channels };
}

/** Clé d'une chaîne dans epg.json : pays + nom (même nom dans deux pays = deux entrées). */
export const epgKey = (ch: { name: string; country?: string | undefined }): string =>
  `${(ch.country ?? '').toUpperCase()}|${ch.name}`;

export interface NowNext {
  current: Programme | null;
  next: Programme | null;
  /** Avancement du programme en cours, de 0 à 1. */
  progress: number;
}

/** Programme en cours et suivant à l'instant `nowSec`. */
export function nowAndNext(list: readonly Programme[] | undefined, nowSec: number): NowNext {
  const none: NowNext = { current: null, next: null, progress: 0 };
  if (!list?.length) return none;
  const i = list.findIndex((p) => p[0] <= nowSec && nowSec < p[1]);
  if (i >= 0) {
    const cur = list[i] as Programme;
    return { current: cur, next: list[i + 1] ?? null, progress: (nowSec - cur[0]) / (cur[1] - cur[0]) };
  }
  // Entre deux programmes (trou dans le guide) : on annonce seulement le prochain.
  const upcoming = list.find((p) => p[0] > nowSec) ?? null;
  return { ...none, next: upcoming };
}

/** Les `count` prochains programmes (le programme en cours compris). */
export function upcomingProgrammes(list: readonly Programme[] | undefined, nowSec: number, count: number): Programme[] {
  return (list ?? []).filter((p) => p[1] > nowSec).slice(0, count);
}

export const minutesLeft = (p: Programme, nowSec: number): number => Math.max(0, Math.ceil((p[1] - nowSec) / 60));

export function formatClock(sec: number): string {
  const d = new Date(sec * 1000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Durée restante en français : « 12 min » ou « 1 h 05 ». */
export function formatRemaining(min: number): string {
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}

// ── Magasin partagé (un seul chargement pour toute l'interface) ──────────────────────────────────

const REFRESH_MS = 20 * 60 * 1000;
let data: EpgData | null = null;
let version = 0;
let started = false;
const listeners = new Set<() => void>();

function epgUrl(): string {
  return isNativeApp() ? `${appConfig.publicSiteUrl.replace(/\/$/, '')}/epg.json` : '/epg.json';
}

async function load(): Promise<void> {
  try {
    const res = await fetch(epgUrl(), { cache: 'no-cache' });
    if (!res.ok) return;
    const parsed = parseEpg((await res.json()) as unknown);
    if (!parsed) return;
    data = parsed;
    version++;
    listeners.forEach((l) => l());
  } catch {
    /* hors ligne ou fichier absent : pas de guide, rien d'autre à faire */
  }
}

/** Démarre le chargement (une seule fois) et le rafraîchissement périodique. */
export function startEpg(): void {
  if (started) return;
  started = true;
  void load();
  setInterval(() => { void load(); }, REFRESH_MS);
}

const subscribe = (cb: () => void): (() => void) => {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
};

/** Données du guide (null tant qu'elles ne sont pas chargées). */
export function useEpgData(): EpgData | null {
  useSyncExternalStore(subscribe, () => version);
  useEffect(() => { startEpg(); }, []);
  return data;
}

// Horloge partagée : un seul minuteur pour toutes les cartes, qui avance à chaque minute pleine.
let tick = Math.floor(Date.now() / 60000);
let clockTimer: ReturnType<typeof setInterval> | null = null;
const clockListeners = new Set<() => void>();

function subscribeClock(cb: () => void): () => void {
  clockListeners.add(cb);
  clockTimer ??= setInterval(() => {
    tick = Math.floor(Date.now() / 60000);
    clockListeners.forEach((l) => l());
  }, 30000);
  return () => {
    clockListeners.delete(cb);
    if (clockListeners.size === 0 && clockTimer) { clearInterval(clockTimer); clockTimer = null; }
  };
}

/** Heure courante en secondes, à la minute près, remise à jour chaque minute (partagée par tout l'écran). */
export function useNowSec(): number {
  return useSyncExternalStore(subscribeClock, () => tick) * 60;
}

/** Maintenant et ensuite pour une chaîne, remis à jour chaque minute. */
export function useNowNext(channelName: string | undefined): NowNext {
  const epg = useEpgData();
  const nowSec = useNowSec();
  if (!channelName || !epg) return { current: null, next: null, progress: 0 };
  return nowAndNext(epg.channels[channelName], nowSec);
}

/** Les prochains programmes d'une chaîne (pour la liste détaillée). */
export function useUpcoming(channelName: string | undefined, count: number): Programme[] {
  const epg = useEpgData();
  const nowSec = useNowSec();
  if (!channelName || !epg) return [];
  return upcomingProgrammes(epg.channels[channelName], nowSec, count);
}
