/**
 * Loads all public-site content for a request.
 *
 * CONTENT_SOURCE=supabase (default) reads from the database; CONTENT_SOURCE=seed renders the
 * built-in day-one content (used before the database exists, and by the visual tests).
 * There is deliberately no silent fallback: if the database is unreachable the request fails
 * loudly instead of showing stale content.
 */
import 'server-only';
import { unstable_cache } from 'next/cache';
import type {
  AboutBanner,
  AboutPageContent,
  ContactInfo,
  ContactPageContent,
  GalleryItem,
  HeroSection,
  HomeAboutContent,
  Package,
  Place,
  SeoMeta,
  Service,
  SiteContent,
  Stat,
  Testimonial,
  Vehicle,
} from '@/content/types';
import { seedContent } from '@/content/seed-data';
import { publicDb } from './supabase/public';
import { heroImage, normalizeAnnouncement, normalizeHero } from './hero';
import { probeImageSize } from './image-size';
import { normalizeAboutBanner } from './about-banner';
import { PAGE_HERO_KEYS, fromPageHeroRow, normalizePageHero, pageHeroTag, type PageHero, type PageHeroKey } from './page-hero';
import { normalizeHomeSections } from './home-sections';
import { normalizeSiteSettings } from './site-settings';
import { normalizeGalleryCover, type GalleryCover } from './gallery-cover';
import { siteUrl } from './site';

export const CONTENT_TAG = 'site-content';

/**
 * Adds the natural pixel size of the hero images: the hero is sized from them so it is never
 * drawn larger than the image. Cached with the rest of the content.
 */
export async function withHeroSizes(hero: HeroSection): Promise<HeroSection> {
  const [image_size, image_mobile_size] = await Promise.all([
    probeImageSize(heroImage(hero), siteUrl()),
    probeImageSize(hero.image_mobile, siteUrl()),
  ]);
  return { ...hero, image_size, image_mobile_size };
}

/**
 * Resolves the About banner (defaults for documents saved before it existed) and adds the
 * natural pixel size of its images, for width/height attributes. Cached with the rest of the content.
 */
export async function withAboutBanner(about: AboutPageContent): Promise<AboutPageContent> {
  return { ...about, banner: await withBannerSizes(normalizeAboutBanner(about)) };
}

/** Adds the natural pixel size of a banner's images (About banner, page heroes), for width/height attributes. */
export async function withBannerSizes<T extends AboutBanner>(b: T): Promise<T> {
  const origin = siteUrl();
  const [image_size, image_mobile_size, ...slideSizes] = await Promise.all([
    b.mode === 'single' ? probeImageSize(b.image, origin) : null,
    b.mode === 'single' ? probeImageSize(b.image_mobile, origin) : null,
    ...b.slides.map((s) => (b.mode === 'slideshow' ? probeImageSize(s.image, origin) : null)),
  ]);
  return { ...b, image_size, image_mobile_size, slides: b.slides.map((s, i) => ({ ...s, size: slideSizes[i] ?? null })) };
}

/** Reads one page's hero row. null: no row yet, or the table does not exist yet (migration not run). */
async function loadPageHero(key: PageHeroKey): Promise<PageHero | null> {
  const { data, error } = await publicDb().from('page_hero').select('*').eq('page_key', key).maybeSingle();
  if (error) {
    // Before supabase/migrations/20261211000000_page_hero.sql is run, the page keeps its current image.
    if (!/page_hero|does not exist|schema cache/i.test(error.message)) console.error(`[content] page hero "${key}":`, error.message);
    return null;
  }
  return data ? withBannerSizes(normalizePageHero(key, fromPageHeroRow(data as Record<string, unknown>))) : null;
}

/** One cache entry per page, tagged per page: saving one page's hero refreshes only that page. */
const pageHeroCaches = Object.fromEntries(
  PAGE_HERO_KEYS.map((key) => [key, unstable_cache(() => loadPageHero(key), ['page-hero-v2', key], { tags: [pageHeroTag(key)], revalidate: 3600 })]),
) as Record<PageHeroKey, () => Promise<PageHero | null>>;

/**
 * A page's hero, or null when none is stored (the page then shows what it shows today: see
 * resolvePageHero in views/page-hero.ts). The seed content has none.
 */
export async function getPageHero(key: PageHeroKey): Promise<PageHero | null> {
  if ((process.env.CONTENT_SOURCE ?? 'supabase') === 'seed') return null;
  return pageHeroCaches[key]();
}

/**
 * Adds the natural pixel size of the gallery photos (shown uncropped on the Gallery page and in
 * the Home carousel, so the pages need their shape before they load) and of the Gallery page cover. Reads only the first bytes of
 * each file; cached with the rest of the content.
 */
export async function withGallerySizes(gallery: GalleryItem[], cover: GalleryCover): Promise<{ gallery: GalleryItem[]; galleryCover: GalleryCover }> {
  const origin = siteUrl();
  const [coverSize, ...sizes] = await Promise.all([
    probeImageSize(cover.image, origin),
    ...gallery.map((g) => probeImageSize(g.image, origin)),
  ]);
  return {
    gallery: gallery.map((g, i) => ({ ...g, image_size: sizes[i] ?? null })),
    galleryCover: { ...cover, size: coverSize ?? null },
  };
}

/**
 * Adds the natural pixel size of each package's main photo: cards and the package page show it
 * whole (not cropped), so the page needs its shape before it loads. Cached with the rest.
 */
export async function withPackageSizes(packages: Package[]): Promise<Package[]> {
  const origin = siteUrl();
  const sizes = await Promise.all(packages.map((p) => probeImageSize(p.image, origin)));
  return packages.map((p, i) => ({ ...p, image_size: sizes[i] ?? null }));
}

function must<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`Failed to load ${what}: ${result.error.message}`);
  if (result.data === null) throw new Error(`Missing ${what} — run the seed (npm run seed)`);
  return result.data;
}

async function loadFromSupabase(): Promise<SiteContent> {
  const db = publicDb();
  const [contact, hero, announcement, pages, seo, services, packages, vehicles, places, gallery, testimonials] = await Promise.all([
    db.from('contact_info').select('*').eq('id', 1).maybeSingle(),
    db.from('hero_section').select('*').eq('id', 1).maybeSingle(),
    db.from('announcement_bar').select('*').eq('id', 1).maybeSingle(),
    db.from('page_content').select('key, data'),
    db.from('seo_meta').select('*'),
    db.from('services').select('*').eq('is_published', true).order('sort_order'),
    db.from('packages').select('*').eq('is_published', true).order('sort_order').order('created_at', { ascending: false }),
    db.from('vehicles').select('*').eq('is_published', true).order('sort_order'),
    db.from('places').select('*').eq('is_published', true).order('sort_order'),
    db.from('gallery_items').select('*').eq('is_published', true).order('sort_order'),
    db.from('testimonials').select('*').eq('is_published', true).order('sort_order'),
  ]);

  const pageRows = must(pages, 'page content') as { key: string; data: unknown }[];
  const page = <T>(key: string): T => {
    const row = pageRows.find((r) => r.key === key);
    if (!row) throw new Error(`Missing page_content "${key}" — run the seed (npm run seed)`);
    return row.data as T;
  };

  // Reading the image sizes takes a request per file: all at once.
  const settings = pageRows.find((r) => r.key === 'site_settings')?.data;
  const [heroSized, aboutSized, gallerySized, packagesSized] = await Promise.all([
    withHeroSizes(normalizeHero(must(hero, 'hero section') as Record<string, unknown>)),
    withAboutBanner(page<AboutPageContent>('about')),
    withGallerySizes(must(gallery, 'gallery') as GalleryItem[], normalizeGalleryCover(settings)),
    withPackageSizes(must(packages, 'packages') as Package[]),
  ]);

  return {
    // The top bar colour (optional page_content "site_settings") travels with the contact details,
    // which every page already passes to the shared layout.
    contact: {
      ...(must(contact, 'contact info') as ContactInfo),
      topbar_bg: normalizeSiteSettings(settings).topbar_bg,
    },
    hero: heroSized,
    announcement: normalizeAnnouncement(announcement.data as Record<string, unknown> | null),
    stats: page<Stat[]>('stats'),
    homeAbout: page<HomeAboutContent>('home_about'),
    about: aboutSized,
    contactPage: page<ContactPageContent>('contact'),
    seo: Object.fromEntries((must(seo, 'SEO meta') as SeoMeta[]).map((s) => [s.page_key, s])),
    services: must(services, 'services') as Service[],
    packages: packagesSized,
    vehicles: must(vehicles, 'vehicles') as Vehicle[],
    places: must(places, 'destinations') as Place[],
    ...gallerySized,
    testimonials: must(testimonials, 'testimonials') as Testimonial[],
    // Optional: until it is first saved in the admin, the defaults (the current look) apply.
    homeSections: normalizeHomeSections(pageRows.find((r) => r.key === 'home_sections')?.data),
  };
}

const cachedSupabaseContent = unstable_cache(loadFromSupabase, ['site-content-v7'], {
  tags: [CONTENT_TAG],
  revalidate: 3600,
});

export async function getSiteContent(): Promise<SiteContent> {
  const source = process.env.CONTENT_SOURCE ?? 'supabase';
  if (source === 'seed')
    return {
      ...seedContent,
      hero: await withHeroSizes(seedContent.hero),
      about: await withAboutBanner(seedContent.about),
      ...(await withGallerySizes(seedContent.gallery, seedContent.galleryCover)),
      packages: await withPackageSizes(seedContent.packages),
    };
  if (source !== 'supabase') throw new Error(`Unknown CONTENT_SOURCE "${source}"`);
  return cachedSupabaseContent();
}
