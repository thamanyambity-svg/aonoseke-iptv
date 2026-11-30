/**
 * Relais TMDB côté serveur : la clé reste dans la variable d'environnement Vercel `TMDB_API_KEY`
 * (sans préfixe VITE_, donc jamais envoyée au navigateur).
 *
 * Seuls les chemins de la liste blanche sont relayés ; la réponse est mise en cache une heure par le CDN,
 * ce qui limite aussi le nombre d'appels comptés par TMDB.
 *
 * @module /api/tmdb
 */

const ALLOWED_PATHS = new Set(['trending/movie/week', 'trending/tv/week']);
const UPSTREAM = 'https://api.themoviedb.org/3/';
const TIMEOUT_MS = 8000;

export default async function handler(req, res) {
  // Données publiques, sans cookie : les appels viennent aussi de l'application Android (origine locale).
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET');
    return res.status(204).end();
  }
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const key = process.env.TMDB_API_KEY;
  if (!key) return res.status(503).json({ error: 'not_configured' });

  const path = typeof req.query?.path === 'string' ? req.query.path : '';
  if (!ALLOWED_PATHS.has(path)) return res.status(400).json({ error: 'Path not allowed' });

  try {
    // Le « Jeton d'accès en lecture » (JWT, commence par eyJ) passe en en-tête ; la « Clé d'API » v3 en paramètre.
    const isToken = key.startsWith('eyJ');
    const url = `${UPSTREAM}${path}?language=fr-FR${isToken ? '' : `&api_key=${encodeURIComponent(key)}`}`;
    const upstream = await fetch(url, {
      headers: { Accept: 'application/json', ...(isToken ? { Authorization: `Bearer ${key}` } : {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!upstream.ok) return res.status(502).json({ error: 'upstream', status: upstream.status });
    const data = await upstream.json();
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json(data);
  } catch {
    return res.status(502).json({ error: 'upstream_unreachable' });
  }
}
