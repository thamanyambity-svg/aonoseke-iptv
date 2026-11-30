import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import handler from '../../../api/tmdb.js';

interface Out { code: number; body: unknown; headers: Record<string, string> }

async function call(query: Record<string, string>, method = 'GET'): Promise<Out> {
  const out: Out = { code: 0, body: undefined, headers: {} };
  const res = {
    setHeader: (k: string, v: string) => { out.headers[k] = v; },
    status(c: number) { out.code = c; return res; },
    json(b: unknown) { out.body = b; return res; },
    end() { return res; },
  };
  await handler({ method, query }, res);
  return out;
}

describe('/api/tmdb', () => {
  beforeEach(() => { vi.stubEnv('TMDB_API_KEY', 'cle-serveur'); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it('503 si la clé serveur n’est pas définie (le client se rabat sur ses affiches de secours)', async () => {
    vi.stubEnv('TMDB_API_KEY', '');
    expect((await call({ path: 'trending/movie/week' })).code).toBe(503);
  });

  it('refuse tout chemin hors liste blanche, sans appeler TMDB', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    for (const path of ['account', 'search/movie', '../3/account', 'trending/movie/week/../../account', '__proto__', 'constructor', 'toString', '']) {
      expect((await call({ path })).code).toBe(400);
    }
    expect(f).not.toHaveBeenCalled();
  });

  it('refuse les méthodes autres que GET', async () => {
    expect((await call({ path: 'trending/movie/week' }, 'POST')).code).toBe(405);
  });

  it('relaie une clé v3 en paramètre et met la réponse en cache', async () => {
    const f = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ results: [1] }) }));
    vi.stubGlobal('fetch', f);
    const out = await call({ path: 'trending/tv/week' });
    expect(out.code).toBe(200);
    expect(out.body).toEqual({ results: [1] });
    expect(out.headers['Cache-Control']).toContain('s-maxage=3600');
    const [url, init] = f.mock.calls[0] as unknown as [string, { headers: Record<string, string> }];
    expect(url).toBe('https://api.themoviedb.org/3/trending/tv/week?language=fr-FR&api_key=cle-serveur');
    expect(init.headers.Authorization).toBeUndefined();
  });

  it('relaie un jeton d’accès (JWT) en en-tête, jamais dans l’adresse', async () => {
    vi.stubEnv('TMDB_API_KEY', 'eyJhbGciOi.jeton.signature');
    const f = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ results: [] }) }));
    vi.stubGlobal('fetch', f);
    await call({ path: 'trending/movie/week' });
    const [url, init] = f.mock.calls[0] as unknown as [string, { headers: Record<string, string> }];
    expect(url).not.toContain('eyJ');
    expect(init.headers.Authorization).toBe('Bearer eyJhbGciOi.jeton.signature');
  });

  it('502 sans divulguer la clé si TMDB échoue', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 500 })));
    const a = await call({ path: 'trending/movie/week' });
    expect(a.code).toBe(502);
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('cle-serveur injoignable'))));
    const b = await call({ path: 'trending/movie/week' });
    expect(b.code).toBe(502);
    expect(JSON.stringify(b.body)).not.toContain('cle-serveur');
  });
});
