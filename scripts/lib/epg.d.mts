export type Programme = [start: number, stop: number, title: string];
export function normName(name: unknown): string;
export function decodeEntities(s: string): string;
export function parseXmltvTime(s: string): number;
export function parseXmltv(
  xml: string,
  fromMs: number,
  toMs: number,
  wanted: Set<string> | null | undefined,
): { names: Map<string, string>; programmes: Map<string, Programme[]> };
export function filesForCountry(country: string, available: string[]): string[];

export function epgKey(ch: { name?: string; country?: string }): string;
