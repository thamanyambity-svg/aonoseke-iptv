// Outils du guide des programmes : normalisation des noms, lecture XMLTV, association chaîne ↔ guide.

const QUALITY = /\b(hd|fhd|uhd|sd|4k|hevc|h264|1080p?|720p?|576p?|480p?|360p?|240p?)\b/g;

/** Nom de chaîne normalisé : sans accents, sans qualité entre parenthèses, lettres et chiffres seulement. */
export function normName(name) {
  return String(name ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/&/g, ' and ')
    .replace(QUALITY, ' ')
    .replace(/[^a-z0-9]+/g, '');
}

/** Clé d'une chaîne dans epg.json : pays + nom (deux chaînes de même nom dans des pays différents restent distinctes). */
export function epgKey(ch) {
  return `${String(ch?.country ?? '').toUpperCase()}|${ch?.name ?? ''}`;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, g) => {
    if (g[0] === '#') {
      const code = g[1].toLowerCase() === 'x' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code)
        : m;
    }
    return ENTITIES[g.toLowerCase()] ?? m;
  });
}

/** `20261221140000 +0100` → millisecondes UTC. */
export function parseXmltvTime(s) {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s*([+-])(\d{2})(\d{2}))?/.exec(s);
  if (!m) return NaN;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  const off = m[7] ? (m[7] === '-' ? -1 : 1) * (+m[8] * 60 + +m[9]) * 60000 : 0;
  return t - off;
}

/** Lit un XMLTV : { names: Map<normName, channelId>, programmes: Map<channelId, [start,stop,title][]> }. */
export function parseXmltv(xml, fromMs, toMs, wanted) {
  const names = new Map();
  for (const m of xml.matchAll(/<channel id="([^"]+)">([\s\S]*?)<\/channel>/g)) {
    const id = decodeEntities(m[1]);
    const keys = new Set([normName(id.replace(/\.[a-z]{2,3}\d?$/i, '').replace(/\./g, ' '))]);
    for (const d of m[2].matchAll(/<display-name[^>]*>([^<]*)<\/display-name>/g)) keys.add(normName(decodeEntities(d[1])));
    for (const k of keys) if (k && !names.has(k)) names.set(k, id);
  }
  const programmes = new Map();
  for (const m of xml.matchAll(/<programme\s+([^>]*)>([\s\S]*?)<\/programme>/g)) {
    const attrs = {};
    for (const a of m[1].matchAll(/([a-z-]+)="([^"]*)"/g)) attrs[a[1]] = a[2];
    if (!attrs.channel || !attrs.start || !attrs.stop) continue;
    const id = decodeEntities(attrs.channel);
    if (wanted && !wanted.has(id)) continue;
    const start = parseXmltvTime(attrs.start);
    const stop = parseXmltvTime(attrs.stop);
    if (!(stop > fromMs && start < toMs)) continue;
    const t = /<title[^>]*>([^<]*)<\/title>/.exec(m[2]);
    const title = t ? decodeEntities(t[1]).trim().slice(0, 90) : '';
    if (!title) continue;
    let list = programmes.get(id);
    if (!list) programmes.set(id, (list = []));
    list.push([Math.round(start / 1000), Math.round(stop / 1000), title]);
  }
  for (const list of programmes.values()) list.sort((a, b) => a[0] - b[0]);
  return { names, programmes };
}

/** Fichiers du guide à lire pour un pays (ex. FR → FR1). */
export function filesForCountry(country, available) {
  const cc = String(country ?? '').toUpperCase();
  const alias = cc === 'GB' ? 'UK' : cc;
  const digits = /^\d+$/;
  return available.filter((f) => f.startsWith(alias) && digits.test(f.slice(alias.length)));
}
