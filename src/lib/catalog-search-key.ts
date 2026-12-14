// Fold both sides once, including half-width kana and full-width Latin letters.
export function catalogSearchKey(value: string | undefined): string {
  return (value ?? "").trim().normalize("NFKC").toLowerCase()
    .replace(/[\u30A1-\u30F6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

// Separate Japanese words from identifiers, Akyo suffixes and version numbers.
// Don't split a kana word internally: うし is not a synonym for ぼうし.
export function japaneseTerms(value: string): string[] {
  const terms: string[] = value.match(/[\p{Script=Han}々\u3041-\u3096\u30A1-\u30F6ー]+/gu) ?? [];
  // いちごまめAkyo and まめもちAkyo share the base motif's spelling.
  for (const term of terms.slice()) {
    const stem = term.replace(/^まめ|まめ$/g, "");
    if (stem && stem !== term) terms.push(stem);
    if (term !== "着ぐるみ" && term.includes("着ぐるみ")) terms.push("着ぐるみ");
  }
  return terms;
}
