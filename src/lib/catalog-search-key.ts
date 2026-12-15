// Fold both sides once, including half-width kana and full-width Latin letters.
export function catalogSearchKey(value: string | undefined): string {
  return (value ?? "").trim().normalize("NFKC").toLowerCase()
    .replace(/[\u30A1-\u30F6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

// Separate Japanese words from identifiers, Akyo suffixes and version numbers.
// Don't split a kana word internally: うし is not a synonym for ぼうし.
export function japaneseTerms(value: string, includeNameParts = false): string[] {
  const terms: string[] = value.match(/[\p{Script=Han}々\u3041-\u3096\u30A1-\u30F6ー]+/gu) ?? [];
  // いちごまめAkyo and まめもちAkyo share the base motif's spelling.
  // Real beans aren't variants of 空 or 枝.
  for (const term of terms.slice()) {
    // Start a reading at a kana-to-kanji boundary (チーズ牛丼, お祭り).
    // Never split within kana or a kanji cluster (ぼうし, 山羊).
    if (includeNameParts) {
      for (const boundary of term.matchAll(/[\u3041-\u3096\u30A1-\u30F6ー](?=\p{Script=Han})/gu)) {
        const suffix = term.slice(boundary.index + 1);
        // A lone final kanji often changes reading (うな重). の separates nouns.
        if (suffix.startsWith("式") || (suffix.length === 1 && !/[のノ]/.test(boundary[0]))) continue;
        terms.push(suffix);
      }
    }
    const folded = catalogSearchKey(term);
    if (folded === "そらまめ" || folded === "えだまめ") continue;
    const stem = term.replace(/^(まめ|マメ)|(まめ|マメ)$/g, "");
    if (stem && stem !== term) terms.push(stem);
    if (term.includes("着ぐるみ") && !term.endsWith("着ぐるみ")) terms.push("着ぐるみ");
    // A maker prefix (e.g. キツネツキ式足長狐) isn't part of the motif.
    const motif = term.match(/式(.+)$/u)?.[1];
    if (motif) terms.push(motif);
  }
  return terms;
}
