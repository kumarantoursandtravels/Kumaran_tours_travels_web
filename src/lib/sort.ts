/** Comparator for CMS lists ordered by a numeric sort column. */
export function byOrder<K extends string>(key: K) {
  return (a: { [P in K]?: number | null }, b: { [P in K]?: number | null }) => (a[key] ?? 0) - (b[key] ?? 0);
}

/**
 * Packages (Packages page, Home section): the admin's order first, then the newest first, so a
 * package added today comes before older ones with the same order value.
 */
export function packageOrder(a: { sort_order?: number | null; created_at?: string | null }, b: { sort_order?: number | null; created_at?: string | null }): number {
  const time = (x: { created_at?: string | null }) => (x.created_at ? Date.parse(x.created_at) || 0 : 0);
  return (a.sort_order ?? 0) - (b.sort_order ?? 0) || time(b) - time(a);
}
