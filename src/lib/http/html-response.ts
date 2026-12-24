import 'server-only';
import type { SiteContent } from '@/content/types';
import { getPageHero, getSiteContent } from '@/lib/content';
import type { PageHeroKey } from '@/lib/page-hero';
import { getPopupPoster } from '@/lib/popup-poster-data';
import { withEnquiryContent } from '@/views/enquiry';
import { withPopupPoster } from '@/views/popup-poster';

/**
 * Renders a public page from site content and returns it as an HTML response. `heroKey`: the
 * page's banner (page_hero), loaded with the content. Without a stored one the page keeps today's.
 */
export async function htmlPage(render: (content: SiteContent) => string, status = 200, heroKey?: PageHeroKey): Promise<Response> {
  const [base, hero, poster] = await Promise.all([getSiteContent(), heroKey ? getPageHero(heroKey) : null, getPopupPoster()]);
  const content: SiteContent = heroKey && hero ? { ...base, pageHeroes: { ...base.pageHeroes, [heroKey]: hero } } : base;
  // The enquiry popup lists the fleet, packages and destinations from the same content.
  return new Response(withPopupPoster(poster, () => withEnquiryContent(content, () => render(content))), {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
