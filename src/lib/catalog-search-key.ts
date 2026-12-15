// Fold both sides once, including half-width kana and full-width Latin letters.
export function catalogSearchKey(value: string | undefined): string {
  return (value ?? "").trim().normalize("NFKC").toLowerCase()
    .replace(/[\u30A1-\u30F6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

// Separate Japanese words from identifiers, Akyo suffixes and version numbers.
// Don't split a kana word internally: うし is not a synonym for ぼうし.
export function japaneseTerms(value: string, isName = false): string[] {
  // In HH式ロボット the ASCII maker is not part of the Japanese motif.
  const source = isName ? value.replace(/([a-z0-9_])式(?=[\p{Script=Han}\u3041-\u3096\u30A1-\u30F6])/giu, "$1") : value;
  const terms: string[] = source.match(/[\p{Script=Han}々\u3041-\u3096\u30A1-\u30F6ー]+/gu) ?? [];
  // いちごまめAkyo and まめもちAkyo share the base motif's spelling.
  // Real beans aren't variants of 空 or 枝.
  for (const term of terms.slice()) {
    const folded = catalogSearchKey(term);
    if (folded === "そらまめ" || folded === "えだまめ") continue;
    const stem = term.replace(/^(まめ|マメ)|(まめ|マメ)$/g, "");
    if (stem && stem !== term) terms.push(stem);
    if (term !== "着ぐるみ" && term.includes("着ぐるみ")) terms.push("着ぐるみ");
    // A maker prefix (e.g. キツネツキ式足長狐) isn't part of the motif.
    const motif = term.match(/式(.+)$/u)?.[1];
    if (motif) terms.push(motif);
  }
  return terms;
}
