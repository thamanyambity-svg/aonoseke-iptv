import { describe, it, expect } from 'vitest';
import { normName, parseXmltv, parseXmltvTime, filesForCountry, decodeEntities, epgKey } from '../../../scripts/lib/epg.mjs';

describe('guide : association des noms', () => {
  it('normalise accents, qualité et ponctuation', () => {
    expect(normName('Ushuaïa TV (1080p)')).toBe('ushuaiatv');
    expect(normName('BFM Paris [Not 24/7]')).toBe('bfmparis');
    expect(normName('TV5MONDE HD')).toBe('tv5monde');
    expect(normName('Tom & Jerry')).toBe(normName('Tom and Jerry'));
  });
  it('choisit les fichiers du pays (GB → UK)', () => {
    const files = ['FR1', 'UK1', 'US2', 'IN1', 'IN2', 'US_LOCALS1'];
    expect(filesForCountry('GB', files)).toEqual(['UK1']);
    expect(filesForCountry('in', files)).toEqual(['IN1', 'IN2']);
    expect(filesForCountry('DE', files)).toEqual([]);
  });
  it('décode les entités et les heures XMLTV avec fuseau', () => {
    expect(decodeEntities('L&apos;info &amp; sport &#233;')).toBe("L'info & sport é");
    expect(parseXmltvTime('20261221050000 +0100')).toBe(Date.UTC(2026, 11, 21, 4, 0, 0));
  });

  it('laisse intactes les entités hors Unicode (sans lever d’erreur)', () => {
    expect(decodeEntities('a&#x110000;b')).toBe('a&#x110000;b');
    expect(decodeEntities('a&#xD800;b')).toBe('a&#xD800;b');
    expect(decodeEntities('a&#99999999999;b')).toBe('a&#99999999999;b');
  });

  it('distingue deux chaînes de même nom dans des pays différents', () => {
    expect(epgKey({ name: 'Euronews', country: 'pl' })).toBe('PL|Euronews');
    expect(epgKey({ name: 'Euronews', country: 'FR' })).not.toBe(epgKey({ name: 'Euronews', country: 'PL' }));
  });
});

describe('guide : lecture XMLTV', () => {
  const xml = `<tv>
  <channel id="France.2..fr"><display-name lang="fr">France 2</display-name></channel>
  <programme channel="France.2..fr" start="20261221050000 +0000" stop="20261221060000 +0000"><title lang="fr">Télématin</title></programme>
  <programme start="20261221060000 +0000" stop="20261221070000 +0000" channel="France.2..fr"><title>Info &amp; météo</title></programme>
  <programme channel="Autre.fr" start="20261221050000 +0000" stop="20261221060000 +0000"><title>Hors liste</title></programme>
</tv>`;
  const from = Date.UTC(2026, 11, 21, 0);
  const to = Date.UTC(2026, 11, 22, 0);
  it('lit les noms et les programmes quel que soit l’ordre des attributs', () => {
    const { names, programmes } = parseXmltv(xml, from, to, new Set(['France.2..fr']));
    expect(names.get('france2')).toBe('France.2..fr');
    expect(programmes.get('France.2..fr')?.map((p: readonly [number, number, string]) => p[2])).toEqual(['Télématin', 'Info & météo']);
    expect(programmes.has('Autre.fr')).toBe(false);
  });
  it('écarte les programmes hors de la fenêtre', () => {
    const { programmes } = parseXmltv(xml, Date.UTC(2026, 11, 21, 6, 30), to, null);
    expect(programmes.get('France.2..fr')?.length).toBe(1);
  });
});
