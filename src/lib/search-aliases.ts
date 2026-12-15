import { catalogSearchKey } from './catalog-search-key';

export const MAX_SEARCH_ALIASES_LENGTH = 256;

// Store a single CSV cell, preserving spaces inside names such as "Kuraba Garden".
export function parseSearchAliases(raw: string): { value: string } | { error: string } {
  const aliases = new Map<string, string>();
  if (raw.length > MAX_SEARCH_ALIASES_LENGTH || /[\r\n]/.test(raw)) {
    return { error: `検索用別名は改行なしで${MAX_SEARCH_ALIASES_LENGTH}文字以内にしてください。` };
  }
  for (const part of raw.split(/[,、，]/)) {
    const name = part.trim();
    if (!name) continue;
    if (/^[=+@-]/.test(name)) {
      return { error: '検索用別名の先頭には = + - @ を使えません。' };
    }
    const key = catalogSearchKey(name);
    if (!aliases.has(key)) aliases.set(key, name);
  }
  return { value: [...aliases.values()].join(',') };
}
