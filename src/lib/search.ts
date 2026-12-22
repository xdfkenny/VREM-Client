/** Tiny search normalization shared by event, station and command filters. */
export function normalizeSearchText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function matchesSearch(parts: Array<string | number | undefined | null>, query: string): boolean {
  const tokens = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = normalizeSearchText(parts.filter((p) => p !== undefined && p !== null).join(" "));
  return tokens.every((token) => haystack.includes(token));
}
