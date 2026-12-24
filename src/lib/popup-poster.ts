/**
 * Pop-up poster: one poster shown over the website, edited in the admin (/admin/popup-poster) and
 * stored in the one-row popup_poster table. Shared by the public pages, the admin API (server-side
 * validation) and the admin editor (the same rules in the browser). Pure functions: no I/O.
 */
import type { ImageSize } from '@/content/types';

export const SHOW_ON = ['home', 'all'] as const;
export const FREQUENCIES = ['every_visit', 'once_per_session', 'once_per_day'] as const;
export const DEFAULT_ALT = 'Special offer from Kumaran Elite Travels';
export const DEFAULT_DELAY = 2;
export const MAX_DELAY = 30;
export const MAX_LINK = 1000;
/** Below this width the admin warns that the poster may look unclear. */
export const MIN_CLEAR_WIDTH = 800;

/** Cache tag of the stored poster: a save renews every public page that read it. */
export const POPUP_POSTER_TAG = 'popup-poster';

/** What the admin edits. */
export interface PopupPosterInput {
  enabled: boolean;
  image_url: string | null;
  mobile_image_url: string | null;
  link_url: string | null;
  show_on: (typeof SHOW_ON)[number];
  frequency: (typeof FREQUENCIES)[number];
  delay_seconds: number;
  /** YYYY-MM-DD, days in India; the end date is included. */
  start_date: string | null;
  end_date: string | null;
}

export interface PopupPoster extends PopupPosterInput {
  image_alt: string;
  updated_at: string;
  /** Natural pixel sizes, read when the row is loaded for the website (null: could not be read). */
  image_size?: ImageSize | null;
  mobile_image_size?: ImageSize | null;
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => (list as readonly unknown[]).includes(v);

/** A real calendar day written YYYY-MM-DD. */
export function isDay(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** A page of this site ("/packages") or a full web address, which includes WhatsApp links (https://wa.me/…). */
export function isPosterLink(v: string): boolean {
  if (/[\s"'<>\\]/.test(v)) return false;
  if (v.startsWith('/')) return !v.startsWith('//');
  if (!/^https?:\/\//i.test(v)) return false;
  try {
    const u = new URL(v);
    return u.hostname.includes('.') && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** An uploaded image (https) or an image of this site ("/assets/…"). */
const isImageUrl = (v: string) => v.length <= 2000 && !/[\s"'<>\\]/.test(v) && (/^https?:\/\/[^/]+\/./i.test(v) || /^\/(?!\/)./.test(v));

/** The stored row (or nothing) → PopupPoster. Missing or broken values become the defaults. */
export function normalizePopupPoster(row: Record<string, unknown> | null | undefined): PopupPoster {
  const r = row ?? {};
  const day = (v: unknown) => (typeof v === 'string' && isDay(v) ? v : null);
  const link = text(r.link_url);
  const delay = r.delay_seconds;
  return {
    enabled: r.enabled === true,
    image_url: text(r.image_url),
    mobile_image_url: text(r.mobile_image_url),
    image_alt: text(r.image_alt) ?? DEFAULT_ALT,
    link_url: link && isPosterLink(link) ? link : null,
    show_on: oneOf(SHOW_ON, r.show_on) ? r.show_on : 'home',
    frequency: oneOf(FREQUENCIES, r.frequency) ? r.frequency : 'once_per_session',
    delay_seconds: typeof delay === 'number' && Number.isInteger(delay) && delay >= 0 && delay <= MAX_DELAY ? delay : DEFAULT_DELAY,
    start_date: day(r.start_date),
    end_date: day(r.end_date),
    updated_at: text(r.updated_at) ?? '',
  };
}

export type PopupPosterErrors = Partial<Record<keyof PopupPosterInput, string>>;

/** Validates the admin editor's JSON, on the server and in the browser before saving. */
export function parsePopupPosterInput(input: unknown): { data: PopupPosterInput; errors: PopupPosterErrors } {
  const i = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const errors: PopupPosterErrors = {};

  if (typeof i.enabled !== 'boolean') errors.enabled = 'Choose whether the pop-up is shown.';
  const enabled = i.enabled === true;

  const image_url = text(i.image_url);
  if (enabled && !image_url) errors.image_url = 'Please upload a poster image, or switch the pop-up off.';
  else if (image_url && !isImageUrl(image_url)) errors.image_url = 'This image cannot be used. Please upload it again.';
  const mobile_image_url = text(i.mobile_image_url);
  if (mobile_image_url && !isImageUrl(mobile_image_url)) errors.mobile_image_url = 'This image cannot be used. Please upload it again.';

  if (!oneOf(SHOW_ON, i.show_on)) errors.show_on = 'Choose where to show the pop-up.';
  if (!oneOf(FREQUENCIES, i.frequency)) errors.frequency = 'Choose how often to show the pop-up.';

  const link_url = text(i.link_url);
  if (link_url && (link_url.length > MAX_LINK || !isPosterLink(link_url)))
    errors.link_url = 'Enter a page of this website starting with / (such as /packages), or a full address starting with https://.';

  const day = (key: 'start_date' | 'end_date'): string | null => {
    const v = text(i[key]);
    if (v && !isDay(v)) errors[key] = 'Enter a valid date.';
    return v;
  };
  const start_date = day('start_date');
  const end_date = day('end_date');
  if (start_date && end_date && !errors.start_date && !errors.end_date && end_date < start_date) errors.end_date = 'The end date cannot be before the start date.';

  // Optional: left empty means the default.
  const empty = i.delay_seconds === undefined || i.delay_seconds === null || i.delay_seconds === '';
  const delay = empty ? DEFAULT_DELAY : typeof i.delay_seconds === 'string' ? Number(i.delay_seconds.trim() || NaN) : i.delay_seconds;
  const delayOk = typeof delay === 'number' && Number.isInteger(delay) && delay >= 0 && delay <= MAX_DELAY;
  if (!delayOk) errors.delay_seconds = `Enter a whole number of seconds, 0 to ${MAX_DELAY}.`;

  return {
    data: {
      enabled,
      image_url,
      mobile_image_url,
      link_url,
      show_on: oneOf(SHOW_ON, i.show_on) ? i.show_on : 'home',
      frequency: oneOf(FREQUENCIES, i.frequency) ? i.frequency : 'once_per_session',
      delay_seconds: delayOk ? (delay as number) : DEFAULT_DELAY,
      start_date,
      end_date,
    },
    errors,
  };
}

/** Whether a page includes the poster: on, with an image, not over yet. `today`: YYYY-MM-DD in India. */
export function isPosterCurrent(p: PopupPoster | null, today: string): p is PopupPoster & { image_url: string } {
  return Boolean(p && p.enabled && p.image_url && !(p.end_date && today > p.end_date));
}
