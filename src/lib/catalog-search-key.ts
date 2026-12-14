// Fold both sides once, including half-width kana and full-width Latin letters.
export function catalogSearchKey(value: string | undefined): string {
  return (value ?? "").trim().normalize("NFKC").toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

// Separate Japanese words from identifiers, Akyo suffixes and version numbers.
// Don't split a kana word internally: うし is not a synonym for ぼうし.
export function japaneseTerms(value: string): string[] {
  const terms: string[] = value.match(/[\p{Script=Han}々ぁ-ゖァ-ヶー]+/gu) ?? [];
  // いちごまめAkyo and まめもちAkyo share the base motif's spelling.
  for (const term of terms.slice()) {
    const stem = term.replace(/^まめ|まめ$/g, "");
    if (stem && stem !== term) terms.push(stem);
  }
  return terms;
}
