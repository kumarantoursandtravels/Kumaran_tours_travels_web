import 'server-only';
import { unstable_cache } from 'next/cache';
import { probeImageSize } from './image-size';
import { POPUP_POSTER_TAG, normalizePopupPoster, type PopupPoster } from './popup-poster';
import { siteUrl } from './site';
import { publicDb } from './supabase/public';

/** The stored poster with the pixel sizes of its images. null: no row, or the table does not exist yet. */
async function loadPopupPoster(): Promise<PopupPoster | null> {
  const { data, error } = await publicDb().from('popup_poster').select('*').eq('id', 1).maybeSingle();
  // Before supabase/migrations/20261224000000_popup_poster.sql is run, there is no pop-up.
  if (error && /does not exist|schema cache/i.test(error.message)) return null;
  // Thrown, so that a passing database problem is not cached as "no poster".
  if (error) throw new Error(error.message);
  if (!data) return null;
  const poster = normalizePopupPoster(data as Record<string, unknown>);
  if (!poster.enabled) return poster;
  const [image_size, mobile_image_size] = await Promise.all([probeImageSize(poster.image_url, siteUrl()), probeImageSize(poster.mobile_image_url, siteUrl())]);
  return { ...poster, image_size, mobile_image_size };
}

const cached = unstable_cache(loadPopupPoster, ['popup-poster-v1'], { tags: [POPUP_POSTER_TAG], revalidate: 3600 });

/** The pop-up poster for the public pages. A problem here never breaks a page: it only has no pop-up. */
export async function getPopupPoster(): Promise<PopupPoster | null> {
  if ((process.env.CONTENT_SOURCE ?? 'supabase') === 'seed') return null;
  try {
    return await cached();
  } catch (err) {
    console.error('[content] popup poster:', err instanceof Error ? err.message : err);
    return null;
  }
}
