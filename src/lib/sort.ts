/** Comparator for CMS lists ordered by a numeric sort column. */
export function byOrder<K extends string>(key: K) {
  return (a: { [P in K]?: number | null }, b: { [P in K]?: number | null }) => (a[key] ?? 0) - (b[key] ?? 0);
}

type Listed = { is_published: boolean; show_on_home?: boolean; sort_order?: number | null; created_at?: string | null };

/**
 * Packages: newest first (created_at descending). The admin's sort order only breaks ties, so
 * packages added together (the seed) keep their relative order. No created_at counts as oldest.
 */
export function packageOrder(a: Listed, b: Listed): number {
  const time = (x: Listed) => (x.created_at ? Date.parse(x.created_at) || 0 : 0);
  return time(b) - time(a) || (a.sort_order ?? 0) - (b.sort_order ?? 0);
}

/**
 * THE package list of the public site, used by both the Packages page ('all') and the Home
 * "Curated Travel Packages" section ('home': only those with "Show on home page"), so the two can
 * never disagree: published packages only, in packageOrder.
 */
export function listedPackages<T extends Listed>(packages: T[], where: 'all' | 'home'): T[] {
  return packages.filter((p) => p.is_published && (where === 'all' || p.show_on_home)).sort(packageOrder);
}
