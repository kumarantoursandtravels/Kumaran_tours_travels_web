/**
 * Pop-up poster on the public pages. The server only adds its settings (JSON, nothing visible)
 * and the script that shows it, public/js/popup-poster.js, and only while a poster is switched on:
 * otherwise the page's HTML is exactly what it is without this feature.
 */
import type { ImageSize } from '@/content/types';
import { todayInIndia } from '@/lib/enquiry';
import { srcSet } from '@/lib/images';
import { isPosterCurrent, type PopupPoster } from '@/lib/popup-poster';
import { html, jsonScript, type SafeHtml } from './html';

/** Set by htmlPage() around the (synchronous) render, like the enquiry popup's content (enquiry.ts). */
let current: PopupPoster | null = null;

export function withPopupPoster<T>(poster: PopupPoster | null, render: () => T): T {
  const previous = current;
  current = poster;
  try {
    return render();
  } finally {
    current = previous;
  }
}

/** One image: the uploaded file, and smaller copies at quality 90 (never wider than the file). */
function posterImage(src: string, size: ImageSize | null | undefined) {
  // This site's own files (/assets/…) are used as they are: their resized copies are quality 75.
  const copies = size && !src.startsWith('/') ? srcSet(src, size.width).replace(/&q=\d+(?= )/g, '&q=90') : '';
  return { src, srcset: copies, width: size?.width ?? 0, height: size?.height ?? 0 };
}

/**
 * The settings block for a page, or null when it has no pop-up. The page may be kept in the cache
 * for an hour, so the script checks the start and end dates again at the moment of the visit.
 */
export function popupPosterData(path: string, poster: PopupPoster | null = current, today = todayInIndia()): SafeHtml | null {
  if (!isPosterCurrent(poster, today) || (poster.show_on === 'home' && path !== '/')) return null;
  const data = {
    version: poster.updated_at,
    image: posterImage(poster.image_url, poster.image_size),
    mobile: poster.mobile_image_url ? posterImage(poster.mobile_image_url, poster.mobile_image_size) : null,
    alt: poster.image_alt,
    link: poster.link_url,
    frequency: poster.frequency,
    delay: poster.delay_seconds,
    start: poster.start_date,
    end: poster.end_date,
  };
  return html`  <script type="application/json" id="popupPosterData">${jsonScript(data)}</script>
`;
}
