// Construit public/films.json à partir de data/films.curated.json et des métadonnées d'Internet Archive.
// Aucune vidéo n'est copiée : le catalogue pointe vers le fichier hébergé par archive.org.
// Usage : node scripts/build-films.mjs
import { readFile, writeFile } from 'node:fs/promises';

const curated = JSON.parse(await readFile(new URL('../data/films.curated.json', import.meta.url), 'utf8'));
// Encode chaque segment du chemin (les « / » des sous-dossiers doivent rester des « / »).
const encodePath = (p) => p.split('/').map(encodeURIComponent).join('/');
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
  files.sort((a, b) => rank(b) - rank(a) || Number(a.size) - Number(b.size));
  const best = files[0];
  if (!best) { console.error(`✗ ${c.id}: aucun mp4`); continue; }
  films.push({
    id: c.id, title: c.title, year: c.year, director: c.director, genre: c.genre,
    synopsis: c.synopsis, licence: c.licence, credit: c.credit,
    runtimeMin: best.length ? Math.round(Number(best.length) / 60) : undefined,
    videoUrl: `https://archive.org/download/${encodeURIComponent(c.id)}/${encodePath(best.name)}`,
    poster: `https://archive.org/services/img/${encodeURIComponent(c.id)}`,
    pageUrl: `https://archive.org/details/${encodeURIComponent(c.id)}`,
  });
  console.log(`✓ ${c.title} — ${best.name} (${best.format}, ${best.length ? Math.round(best.length / 60) + ' min' : '?'})`);
}
await writeFile(new URL('../public/films.json', import.meta.url), JSON.stringify({ updatedAt: new Date().toISOString().slice(0, 10), films }, null, 2) + '\n');
console.log(`\n${films.length}/${curated.length} films écrits dans public/films.json`);
