#!/usr/bin/env node
// Guide des programmes : construit public/epg.json (programmes des ~30 prochaines heures)
// pour les chaînes de public/playlist.json, à partir des guides XMLTV communautaires
// d'epgshare01.online. Association par nom de chaîne, dans le même pays uniquement.
import { readFile, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { normName, parseXmltv, filesForCountry, epgKey } from './lib/epg.mjs';

const BASE = 'https://epgshare01.online/epgshare01/';
const PAST_H = 2;
const FUTURE_H = 30;
const MAX_GZ = 60 * 1024 * 1024;
const MAX_XML = 400 * 1024 * 1024; // taille maximale après décompression

async function get(url, binary) {
  // Garde-fou : on ne contacte que le serveur du guide (les noms de fichiers viennent de sa page d'index).
  if (!url.startsWith(BASE)) throw new Error(`URL hors ${BASE}`);
  const res = await fetch(url, { signal: AbortSignal.timeout(120000), headers: { 'user-agent': 'aonoseke-epg/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return binary ? Buffer.from(await res.arrayBuffer()) : res.text();
}

const playlist = JSON.parse(await readFile(new URL('../public/playlist.json', import.meta.url), 'utf8'));
const channels = Array.isArray(playlist) ? playlist : playlist.list;
const now = Date.now();
const from = now - PAST_H * 3600e3;
const to = now + FUTURE_H * 3600e3;

const index = await get(BASE, false);
const available = [...new Set([...index.matchAll(/epg_ripper_([A-Z0-9_]+)\.xml\.gz/g)].map((m) => m[1]))];

const byCountry = new Map();
for (const ch of channels) {
  const cc = String(ch.country ?? '').toUpperCase();
  if (!cc) continue;
  if (!byCountry.has(cc)) byCountry.set(cc, []);
  byCountry.get(cc).push(ch);
}

const out = {};
let matchedChannels = 0;
for (const [cc, list] of byCountry) {
  const files = filesForCountry(cc, available);
  const extra = cc === 'US' ? ['US_LOCALS1'] : [];
  for (const f of [...files, ...extra]) {
    if (!available.includes(f)) continue;
    let xml;
    try {
      const gz = await get(`${BASE}epg_ripper_${f}.xml.gz`, true);
      if (gz.length > MAX_GZ) continue;
      // maxOutputLength : zlib s'arrête (erreur) au-delà, sans épuiser la mémoire du runner
      xml = gunzipSync(gz, { maxOutputLength: MAX_XML }).toString('utf8');
    } catch (e) {
      console.warn(`⚠ ${f}: ${e.message}`);
      continue;
    }
    const { names } = parseXmltv(xml, from, to, new Set());
    const wanted = new Map();
    for (const ch of list) {
      const key = epgKey(ch);
      if (out[key]) continue;
      const id = names.get(normName(ch.name));
      if (id) wanted.set(id, [...(wanted.get(id) ?? []), key]);
    }
    if (!wanted.size) continue;
    const { programmes } = parseXmltv(xml, from, to, new Set(wanted.keys()));
    for (const [id, progs] of programmes) {
      for (const key of wanted.get(id) ?? []) {
        out[key] = progs;
        matchedChannels++;
      }
    }
    console.log(`${f}: ${programmes.size} chaînes avec programmes`);
  }
}

// Garde-fou : une source en panne ne doit pas effacer le guide publié.
const previous = await readFile(new URL('../public/epg.json', import.meta.url), 'utf8')
  .then((t) => Object.keys(JSON.parse(t).channels ?? {}).length)
  .catch(() => 0);
if (matchedChannels === 0 || (previous > 0 && matchedChannels < previous * 0.5)) {
  console.error(`✗ ${matchedChannels} chaînes avec guide (précédent : ${previous}) : guide existant conservé.`);
  process.exit(1);
}

const result = { generatedAt: new Date(now).toISOString(), channels: out };
await writeFile(new URL('../public/epg.json', import.meta.url), JSON.stringify(result));
console.log(`✓ ${matchedChannels} chaînes sur ${channels.length} ont un guide`);
