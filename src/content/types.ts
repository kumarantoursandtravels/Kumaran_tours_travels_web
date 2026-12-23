/** Row shapes — identical to the Supabase tables (see supabase/migrations). */
import type { HomeSections } from '../lib/home-sections';
import type { GalleryCover } from '../lib/gallery-cover';
import type { PageHero, PageHeroKey } from '../lib/page-hero';

export interface Phone {
  display: string;
  tel: string;
}

export interface Cta {
  label: string;
  href?: string;
  /** When set, the button opens the enquiry modal pre-filled instead of navigating. */
  enquire?: { service: string; message?: string; /** Package, vehicle or place to preselect (added by the card, not stored). */ item?: string };
  /** Optional Font Awesome class rendered before/after the label (as on the original page). */
  icon?: string;
}

export interface IconText {
  icon: string;
  text: string;
}

export interface ContactInfo {
  phones: Phone[];
  whatsapp_number: string;
  email: string;
  address_line1: string;
  address_line2: string;
  address_line3: string;
  street_address: string;
  locality: string;
  region: string;
  postal_code: string;
  country_code: string;
  hours_text: string;
  opening_hours: string;
  map_embed_url: string;
  map_link_url: string;
  social: { instagram?: string; facebook?: string; tripo?: string };
  /**
   * Top bar background (#rrggbb). Not a contact_info column: the content loader adds it from the
   * page_content document "site_settings" (src/lib/site-settings.ts). Missing = white.
   */
  topbar_bg?: string;
}

/** Natural pixel size of an image file. */
export interface ImageSize {
  width: number;
  height: number;
}

/** The Home hero: one image (plus an optional phone image) with the site search bar. */
export interface HeroSection {
  /** Desktop image, optional phone image, alt text (empty = decorative). */
  image: string | null;
  image_mobile: string | null;
  image_alt: string;
  /** Phones without a phone image: which part of the photo the 4:5 crop keeps (0 = left, 100 = right). */
  image_mobile_focus: number;
  /** Read from the files when content loads (not stored): the hero is sized from them. */
  image_size?: ImageSize | null;
  image_mobile_size?: ImageSize | null;
}

export interface AnnouncementBar {
  is_active: boolean;
  text: string;
  link_url: string | null;
  link_text: string | null;
  link_new_tab: boolean;
  /** #rrggbb */
  bg_color: string;
  text_color: string;
  starts_at: string | null;
  ends_at: string | null;
}

export interface SeoMeta {
  page_key: string;
  title: string;
  description: string;
  keywords: string;
  og_title: string | null;
  og_description: string | null;
  og_image: string | null;
}

export interface Stat {
  value: number;
  suffix: string;
  label: string;
}

export interface HomeAboutContent {
  image: string;
  image_alt: string;
  eyebrow: string;
  heading: string;
  paragraphs: string[];
  pillars: IconText[];
  link_label: string;
}

/** One About banner slide. `size` is read from the file when content loads (not stored). */
export interface AboutBannerSlide {
  image: string;
  alt: string;
  size?: ImageSize | null;
}

/** About page banner (admin: About page → Banner). Stored in the "about" page document. */
export interface AboutBanner {
  mode: 'single' | 'slideshow';
  /** Single image mode: image, optional phone image (≤ 767 px), alt text (empty = decorative). */
  image: string;
  image_mobile: string | null;
  image_alt: string;
  /** Slideshow mode: 2–6 slides, auto-advance every `interval` seconds (3–10). */
  slides: AboutBannerSlide[];
  interval: number;
  image_size?: ImageSize | null;
  image_mobile_size?: ImageSize | null;
}

export interface AboutPageContent {
  /** Missing in documents saved before the banner existed: normalizeAboutBanner() fills it in. */
  banner?: AboutBanner;
  hero: {
    eyebrow: string;
    title: string;
    description: string;
    actions: [Cta, Cta];
    meta: IconText[];
    image: string;
    image_alt: string;
    inset_image: string;
    inset_image_alt: string;
    badge_title: string;
    badge_subtitle: string;
  };
  story: {
    image: string;
    image_alt: string;
    pill_title: string;
    pill_subtitle: string;
    eyebrow: string;
    title: string;
    paragraphs: string[];
    actions: [Cta, Cta];
  };
  purpose: {
    eyebrow: string;
    title: string;
    lead: string;
    panels: { icon: string; title: string; text: string }[];
  };
  why: {
    eyebrow: string;
    title: string;
    lead: string;
    pillars: { icon: string; title: string; text: string }[];
    commitments: { kicker: string; title: string; text: string }[];
  };
  cta: { eyebrow: string; title: string; text: string; actions: [Cta, Cta] };
}

export interface ContactPageContent {
  hero: { eyebrow: string; title: string; description: string; image: string; image_alt: string; inset_image: string; inset_image_alt: string };
  info: { eyebrow: string; title: string; lead: string };
  form: { title: string; subtitle: string; services: string[] };
  map: { eyebrow: string; title: string; map_title: string };
  cta: { eyebrow: string; title: string; text: string; actions: [Cta, Cta] };
}

export interface Service {
  id?: string;
  slug: string;
  title: string;
  summary: string;
  description: string;
  image: string;
  image_alt: string;
  gallery: string[];
  tag_label: string;
  categories: string[];
  points: string[];
  primary_cta: Cta | null;
  secondary_cta: Cta | null;
  show_on_services_page: boolean;
  sort_order: number;
  show_on_home: boolean;
  home_title: string | null;
  home_summary: string | null;
  home_image: string | null;
  home_category: 'travels' | 'tours' | null;
  home_link: string | null;
  home_link_label: string | null;
  home_sort_order: number;
  is_published: boolean;
  seo_title: string | null;
  seo_description: string | null;
  og_image: string | null;
}

export interface PackageChip {
  kind: 'yes' | 'no' | 'custom';
  icon?: string;
  text: string;
}

export interface ItineraryDay {
  day: number;
  title: string;
  description: string;
}

export interface Package {
  id?: string;
  slug: string;
  title: string;
  summary: string;
  description: string;
  image: string;
  image_alt: string;
  gallery: string[];
  category: string;
  category_label: string;
  duration_label: string;
  home_duration_label: string | null;
  meta: IconText[];
  chips: PackageChip[];
  inclusions: string[];
  exclusions: string[];
  itinerary: ItineraryDay[];
  price_amount: number | null;
  price_text: string;
  whatsapp_message: string;
  enquire_service: string;
  enquire_message: string;
  show_on_home: boolean;
  sort_order: number;
  is_published: boolean;
  seo_title: string | null;
  seo_description: string | null;
  og_image: string | null;
  /** When the package was added (database rows; the seed content has none). Newest first on ties. */
  created_at?: string;
  /** Natural size of `image`, added when the content is loaded (null: unknown). Not a column. */
  image_size?: ImageSize | null;
}

export interface Vehicle {
  id?: string;
  slug: string;
  name: string;
  summary: string;
  image: string;
  image_alt: string;
  image_style: 'cutout' | 'photo';
  category: string;
  category_label: string;
  specs: IconText[];
  features: string[];
  book_label: string;
  whatsapp_message: string;
  secondary_cta: Cta | null;
  seats: number | null;
  show_on_home: boolean;
  home_name: string | null;
  home_seats_label: string | null;
  home_image: string | null;
  home_sort_order: number;
  sort_order: number;
  is_published: boolean;
}

export interface Place {
  id?: string;
  slug: string;
  name: string;
  tagline: string;
  kicker: string;
  summary: string;
  description: string;
  image: string;
  image_alt: string;
  gallery: string[];
  categories: string[];
  primary_cta: Cta | null;
  secondary_cta: Cta | null;
  is_featured: boolean;
  featured_sort_order: number;
  sort_order: number;
  is_published: boolean;
  seo_title: string | null;
  seo_description: string | null;
  og_image: string | null;
}

export interface GalleryItem {
  id?: string;
  image: string;
  title: string;
  caption: string;
  category: string;
  show_in_home_carousel: boolean;
  sort_order: number;
  is_published: boolean;
  created_at?: string;
  /** Natural pixel size (added by the content loader, not a column). */
  image_size?: ImageSize | null;
}

export interface Testimonial {
  id?: string;
  name: string;
  city: string;
  avatar: string;
  rating: number;
  text: string;
  sort_order: number;
  is_published: boolean;
}

/** Everything a public page may need, loaded once per request. */
export interface SiteContent {
  contact: ContactInfo;
  hero: HeroSection;
  announcement: AnnouncementBar | null;
  stats: Stat[];
  homeAbout: HomeAboutContent;
  about: AboutPageContent;
  contactPage: ContactPageContent;
  seo: Record<string, SeoMeta>;
  services: Service[];
  packages: Package[];
  vehicles: Vehicle[];
  places: Place[];
  gallery: GalleryItem[];
  testimonials: Testimonial[];
  /** Home Gallery background and Google review link (page_content "home_sections"). */
  homeSections: HomeSections;
  /** Optional Gallery page cover image (page_content "site_settings"); image null = none. */
  galleryCover: GalleryCover;
  /**
   * The rendered page's hero (table page_hero), loaded per page by htmlPage(): only the page being
   * rendered is present. Missing = the page shows its current image (views/page-hero.ts).
   */
  pageHeroes?: Partial<Record<PageHeroKey, PageHero>>;
}
