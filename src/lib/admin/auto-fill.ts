/**
 * Values the simplified admin forms never ask for, filled in on save (lib/admin/actions.ts).
 *
 * The public pages read the same columns as before (badges, spec pills, buttons, WhatsApp texts,
 * home tiles…), so a record created with the short form renders exactly like the existing ones and
 * no public code changes. The defaults copy the wording and markup the existing records use.
 *
 * New record: every value below is set.
 * Edit: only the fields on the form are saved, plus a value below when the stored one is still the
 * automatic one (it equals what would have been generated from the record before this edit), so
 * it follows a change of name, seats or category. A value typed in by hand earlier (custom pill
 * text, a custom button, custom SEO…) is never touched. The slug never changes on edit.
 */

type Row = Record<string, unknown>;

/** Lowercase words joined by single hyphens (a–z, 0–9), at most 80 characters. */
export function slugify(text: string, fallback = 'item'): string {
  const s = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
  return s || fallback;
}

/** `base`, else `base-2`, `base-3`… — the first one not in `taken`. */
export function uniqueSlug(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let i = 2; ; i++) {
    const suffix = `-${i}`;
    const candidate = `${base.slice(0, 80 - suffix.length).replace(/-+$/g, '')}${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
}

// ---------------------------------------------------------------------------------------------
// Category options (the values the public filters use) and the labels shown for them
// ---------------------------------------------------------------------------------------------
/** Vehicles: the type shown on the card is also the Vehicles page tab; `category` is its group. */
export const VEHICLE_TYPES: { label: string; category: string }[] = [
  { label: 'Hatchback', category: 'compact' },
  { label: 'Sedan', category: 'compact' },
  { label: 'SUV', category: 'suv' },
  { label: 'MPV', category: 'suv' },
  { label: 'Tempo & Group Bus', category: 'group' },
];
/** Packages: filter tab → the badge on the card (as on the existing packages). */
export const PACKAGE_CATEGORY_LABELS: Record<string, string> = { hills: 'Hill Station', temple: 'Temple Tour', coastal: 'Coastal' };
/** Services: filter category → the tag on the card and the enquiry form's service. */
const SERVICE_TAGS: Record<string, string> = { taxi: 'Taxi & Transfers', tours: 'Tours & Stays', group: 'Corporate & Groups' };
const SERVICE_ENQUIRY: Record<string, string> = { taxi: 'Round Trip / Outstation', tours: 'Tour Package', group: 'Tourist Bus / Tempo Traveller' };

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const first = (v: unknown) => (Array.isArray(v) && typeof v[0] === 'string' ? v[0] : '');

// ---------------------------------------------------------------------------------------------
// Derived values, per collection. Each is a function of the record (old or new) so an edit can
// tell whether the stored value is still the automatic one.
// ---------------------------------------------------------------------------------------------
type Derive = (r: Row) => unknown;

const vehicleCategory = (r: Row) => VEHICLE_TYPES.find((t) => t.label === str(r.category_label))?.category ?? r.category;

const DERIVED: Record<string, Record<string, Derive>> = {
  vehicles: {
    category: vehicleCategory,
    image_alt: (r) => str(r.name),
    specs: (r) => (typeof r.seats === 'number' ? [{ icon: 'fas fa-user', text: `${r.seats} Seats` }] : []),
    book_label: (r) => `Book ${str(r.name)}`,
    whatsapp_message: (r) => `Hi Kumaran Elite Travels, I would like to book the ${str(r.name)}. Please share availability and rates.`,
    home_seats_label: (r) => (typeof r.seats === 'number' ? `${r.seats} Seater` : null),
  },
  packages: {
    category_label: (r) => PACKAGE_CATEGORY_LABELS[str(r.category)] ?? '',
    image_alt: (r) => str(r.title),
    meta: (r) => [
      { icon: 'fas fa-tag', text: PACKAGE_CATEGORY_LABELS[str(r.category)] ?? 'Tour Package' },
      { icon: 'fas fa-car', text: 'Flexible Group Size' },
    ],
    whatsapp_message: (r) => `Hi Kumaran Elite Travels, I would like to book the ${str(r.title)}. Please share availability and pricing.`,
    enquire_message: (r) => `Enquiry for ${str(r.title)}${str(r.duration_label) ? ` (${str(r.duration_label)})` : ''}`,
  },
  services: {
    image_alt: (r) => str(r.title),
    tag_label: (r) => SERVICE_TAGS[first(r.categories)] ?? 'Our Services',
    secondary_cta: (r) => ({
      label: 'Enquire',
      enquire: { service: SERVICE_ENQUIRY[first(r.categories)] ?? 'Tour Package', message: `I would like to know more about ${str(r.title)}.` },
    }),
  },
  destinations: {
    image_alt: (r) => str(r.name),
    tagline: (r) => str(r.kicker).split('•')[0].trim(),
    secondary_cta: (r) => ({ label: 'Enquire', enquire: { service: 'Round Trip / Outstation', message: `I would like to plan a trip to ${str(r.name)}.` } }),
  },
  gallery: {},
  testimonials: {},
};

/** Set once, when the record is created (never changed by an edit). */
const ON_CREATE: Record<string, Row> = {
  vehicles: { secondary_cta: { label: 'Book Form', href: '/booking' } },
  packages: { enquire_service: 'Tour Package', chips: [], price_amount: null },
  services: { primary_cta: { label: 'Book Now', href: '/booking' }, show_on_services_page: true },
  destinations: { primary_cta: { label: 'View Packages', href: '/packages' } },
  gallery: {},
  testimonials: {},
};

/** Order columns: a new record goes last (highest + 10). */
export const ORDER_COLUMNS: Record<string, string[]> = {
  vehicles: ['sort_order', 'home_sort_order'],
  services: ['sort_order'],
  destinations: ['sort_order', 'featured_sort_order'],
  gallery: ['sort_order'],
  testimonials: ['sort_order'],
};

/**
 * Order columns where a new record goes FIRST instead (lowest - 10): a new package is listed at
 * the top of the Packages page and the Home section. The value may go below zero (the column is
 * a plain integer and every list sorts it numerically), so the other records are never
 * renumbered and keep their order.
 */
export const FIRST_ORDER_COLUMNS: Record<string, string[]> = {
  packages: ['sort_order'],
};

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const isEmpty = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0);

export interface AutoFillInput {
  /** The collection key (vehicles, packages, services, destinations, gallery, testimonials). */
  key: string;
  /** The parsed form fields (only what the form shows). */
  data: Row;
  /** The stored record (edit), or null (new record). */
  old: Row | null;
  /** New record: the highest value of each order column now in the table. */
  maxOrder?: Record<string, number>;
  /** New record: the lowest value of each FIRST_ORDER_COLUMNS column now in the table (empty table: none). */
  minOrder?: Record<string, number>;
}

/** The extra columns to save with the form's own fields. */
export function autoFill({ key, data, old, maxOrder = {}, minOrder = {} }: AutoFillInput): Row {
  const derived = DERIVED[key] ?? {};
  const next: Row = { ...(old ?? {}), ...data };
  const out: Row = {};

  if (!old) {
    Object.assign(out, structuredClone(ON_CREATE[key] ?? {}));
    for (const [col, fn] of Object.entries(derived)) if (!(col in data)) out[col] = fn(next);
    for (const col of ORDER_COLUMNS[key] ?? []) out[col] = Math.max(0, maxOrder[col] ?? 0) + 10;
    for (const col of FIRST_ORDER_COLUMNS[key] ?? []) out[col] = col in minOrder ? minOrder[col] - 10 : 10;
    return out;
  }

  for (const [col, fn] of Object.entries(derived)) {
    if (col in data) continue;
    const before = fn(old);
    const after = fn(next);
    if (same(old[col], before) && !same(old[col], after)) out[col] = after;
  }
  // Turning on the home tile of a vehicle without seats text: the tile shows the seats.
  if (key === 'vehicles' && next.show_on_home === true && isEmpty(old.home_seats_label) && !('home_seats_label' in out)) {
    const label = derived.home_seats_label(next);
    if (label) out.home_seats_label = label;
  }
  return out;
}
