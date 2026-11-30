import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchPlaylistJson, playlistSources, REMOTE_PLAYLIST_TIMEOUT_MS } from '../playlistSource';

const SITE = 'https://exemple.vercel.app';

describe('playlistSources', () => {
  it('web : la playlist du site, seule', () => {
    expect(playlistSources('/playlist.json', false, SITE)).toEqual(['/playlist.json']);
  });
  it('Android : la playlist publiée d’abord, puis celle de l’APK', () => {
    expect(playlistSources('/playlist.json', true, SITE)).toEqual([`${SITE}/playlist.json`, '/playlist.json']);
    expect(playlistSources('/playlist.json', true, `${SITE}/`)[0]).toBe(`${SITE}/playlist.json`);
  });
  it('une adresse absolue configurée est respectée', () => {
    expect(playlistSources('https://cdn.test/p.json', true, SITE)).toEqual(['https://cdn.test/p.json']);
  });
});

describe('fetchPlaylistJson', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  const ok = (body: unknown) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) });

  it('prend la première source qui répond', async () => {
    const f = vi.fn(() => ok([1]));
    vi.stubGlobal('fetch', f);
    expect(await fetchPlaylistJson(['a', 'b'], new AbortController().signal)).toEqual([1]);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('se rabat sur la playlist embarquée si la publiée échoue (HTTP ou réseau)', async () => {
    const f = vi.fn((u: string) => (u === 'remote' ? Promise.resolve({ ok: false, status: 500, statusText: 'KO' }) : ok(['local'])));
    vi.stubGlobal('fetch', f);
    expect(await fetchPlaylistJson(['remote', 'local'], new AbortController().signal)).toEqual(['local']);

    const g = vi.fn((u: string) => (u === 'remote' ? Promise.reject(new Error('hors ligne')) : ok(['local'])));
    vi.stubGlobal('fetch', g);
    expect(await fetchPlaylistJson(['remote', 'local'], new AbortController().signal)).toEqual(['local']);
  });

  it('abandonne la playlist publiée après le délai et utilise celle de l’APK', async () => {
    vi.useFakeTimers();
    const f = vi.fn((u: string, init?: { signal?: AbortSignal }) =>
      u === 'remote'
        ? new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('annulé'))))
        : ok(['local']));
    vi.stubGlobal('fetch', f);
    const p = fetchPlaylistJson(['remote', 'local'], new AbortController().signal);
    await vi.advanceTimersByTimeAsync(REMOTE_PLAYLIST_TIMEOUT_MS + 10);
    expect(await p).toEqual(['local']);
  });

  it('une annulation demandée par l’appelant n’est pas masquée par le repli', async () => {
    const ctl = new AbortController();
    const f = vi.fn(() => { ctl.abort(); return Promise.reject(new DOMException('abort', 'AbortError')); });
    vi.stubGlobal('fetch', f);
    await expect(fetchPlaylistJson(['remote', 'local'], ctl.signal)).rejects.toThrow();
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('échoue avec la dernière erreur si toutes les sources échouent', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('panne'))));
    await expect(fetchPlaylistJson(['a', 'b'], new AbortController().signal)).rejects.toThrow('panne');
  });
});
