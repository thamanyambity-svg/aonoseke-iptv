// Construit public/films.json à partir de data/films.curated.json et des métadonnées d'Internet Archive.
// Aucune vidéo n'est copiée : le catalogue pointe vers le fichier hébergé par archive.org.
// Usage : node scripts/build-films.mjs
import { readFile, writeFile } from 'node:fs/promises';

const curated = JSON.parse(await readFile(new URL('../data/films.curated.json', import.meta.url), 'utf8'));
// Encode chaque segment du chemin (les « / » des sous-dossiers doivent rester des « / »).
const encodePath = (p) => p.split('/').map(encodeURIComponent).join('/');
/** Affiche TMDB : le chemin vient du fichier de sélection (relevé via la recherche TMDB) ; on vérifie seulement que l'image répond. */
// Actives par défaut (plan TMDB accordé). USE_TMDB_POSTERS=0 force les vignettes d'Internet Archive.
const USE_TMDB = process.env.USE_TMDB_POSTERS !== '0';

async function tmdbPoster(c) {
  if (!USE_TMDB || !c.tmdbPoster) return null;
  const res = await fetch(`https://image.tmdb.org/t/p/w342${c.tmdbPoster}`, { method: 'HEAD' });
  if (!res.ok || !(res.headers.get('content-type') ?? '').startsWith('image/')) {
    console.error(`  ! affiche TMDB ${c.tmdbId} indisponible (HTTP ${res.status})`);
    return null;
  }
  return c.tmdbPoster;
}

const rank = (f) => {
  if (f.format === 'h.264') return 3;
  if (f.format === 'MPEG4') return 2;
  if (/\.mp4$/i.test(f.name)) return 1;
  return 0;
};

const films = [];
for (const c of curated) {
  const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(c.id)}`);
  if (!res.ok) { console.error(`✗ ${c.id}: HTTP ${res.status}`); continue; }
  const meta = await res.json();
  if (meta.is_dark || meta.metadata?.noindex) { console.error(`✗ ${c.id}: retiré par Internet Archive`); continue; }
  const files = (meta.files ?? []).filter((f) => rank(f) > 0 && !/_(thumb|sample)\b/i.test(f.name));
  // Ne garder que les fichiers de durée complète : certains items contiennent aussi des extraits (bande-annonce, épisodes).
  const maxLen = Math.max(0, ...files.map((f) => Number(f.length) || 0));
  const full = maxLen ? files.filter((f) => Number(f.length) >= maxLen * 0.9) : files;
  files.length = 0;
  files.push(...full);
  files.sort((a, b) => rank(b) - rank(a) || Number(a.size) - Number(b.size));
  // Longs films : si la meilleure version dépasse ~700 Mo, on prend la plus légère (lecture sur données mobiles).
  const long = files.filter((f) => Number(f.length) > 1800);
  const lightest = [...files].sort((a, b) => Number(a.size) - Number(b.size))[0];
  const best = files[0] && long.includes(files[0]) && Number(files[0].size) > 700e6 && lightest ? lightest : files[0];
  if (!best) { console.error(`✗ ${c.id}: aucun mp4`); continue; }
  const tmdb = await tmdbPoster(c);
  const archiveThumb = `https://archive.org/services/img/${encodeURIComponent(c.id)}`;
  films.push({
    id: c.id, title: c.title, year: c.year, director: c.director, genre: c.genre,
    synopsis: c.synopsis, licence: c.licence, credit: c.credit,
    runtimeMin: best.length ? Math.round(Number(best.length) / 60) : undefined,
    videoUrl: `https://archive.org/download/${encodeURIComponent(c.id)}/${encodePath(best.name)}`,
    poster: tmdb ? `https://image.tmdb.org/t/p/w342${tmdb}` : archiveThumb,
    posterSource: tmdb ? 'tmdb' : 'archive',
    posterFallback: archiveThumb,
    pageUrl: `https://archive.org/details/${encodeURIComponent(c.id)}`,
  });
  console.log(`✓ ${c.title} — ${best.name} (${best.format}, ${best.length ? Math.round(best.length / 60) + ' min' : '?'}) · affiche ${tmdb ? 'TMDB' : 'archive.org (repli)'}`);
}
await writeFile(new URL('../public/films.json', import.meta.url), JSON.stringify({ updatedAt: new Date().toISOString().slice(0, 10), films }, null, 2) + '\n');
console.log(`\n${films.length}/${curated.length} films écrits dans public/films.json`);
