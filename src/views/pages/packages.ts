import type { Package, SiteContent } from '@/content/types';
import { html, type SafeHtml } from '../html';
import { renderPage } from '../layout';
import { heroTitle, kbBannerMedia, resolveHeroText } from '../page-hero';
import { ctaBand, ctaButton, curve, phoneButton, sectionIntro } from '../partials';
import { bannerImg, pictureImg } from '../hero-image';
import { listedPackages } from '@/lib/sort';
import { pageSeo } from '@/lib/seo';
import { packageListNodes } from '../json-ld';

/** Category tabs in the hero: the categories the packages already use. */
const PACKAGE_TABS: [string, string][] = [
  ['all', 'All Packages'],
  ['hills', 'Hill Stations'],
  ['temple', 'Temple & Heritage'],
  ['coastal', 'Coastal & City'],
];

/** The package's own page (/packages/<slug>, src/app/packages/[slug]/route.ts). */
export const packageUrl = (p: Package) => `/packages/${encodeURIComponent(p.slug)}`;

/** The starting price ("From ₹12,000"), the admin's price text, or "Contact for pricing". */
export function packagePrice(p: Package): string {
  if (typeof p.price_amount === 'number' && p.price_amount > 0) return `From ₹${p.price_amount.toLocaleString('en-IN')}`;
  return p.price_text?.trim() || 'Contact for pricing';
}

/** "Enquire": the popup with Tour Package chosen and this package preselected. */
export function packageEnquire(p: Package, label: string, className: string): SafeHtml | '' {
  return ctaButton({ label, enquire: { service: p.enquire_service || 'Tour Package', message: p.enquire_message, item: p.title } }, className);
}

/**
 * The category and duration badges, in a row above the package's name (outside the photo, so
 * they never hide part of it). Empty when the package has neither.
 */
export function packageBadges(p: Package, indent: string): SafeHtml | '' {
  if (!p.category_label && !p.duration_label) return '';
  return html`${indent}<div class="pk-badges">${p.category_label ? html`<span class="package-category-badge">${p.category_label}</span>` : ''}${
    p.duration_label ? html`<span class="package-duration-badge"><i class="far fa-clock" aria-hidden="true"></i> ${p.duration_label}</span>` : ''
  }</div>
`;
}

/** The main photo's shape (width/height attributes): its natural size, or 16:10 when unknown. */
export function packageImageSize(p: Package): { width: number; height: number; naturalWidth?: number } {
  const s = p.image_size;
  return s ? { width: s.width, height: s.height, naturalWidth: s.width } : { width: 800, height: 500 };
}

/**
 * Card photos (Packages page, Home section): every card has the same 16:10 photo box and the
 * photo fills it (object-fit: cover), so no photo changes a card's size. A portrait photo (a
 * poster) is anchored to its top, where posters carry their title. The whole photo is shown only
 * on the package's own page.
 */
export function isPortrait(p: Package): boolean {
  return Boolean(p.image_size && p.image_size.height > p.image_size.width);
}

/**
 * The short package card (Packages page and "More packages" on a package's page): the photo in a
 * fixed box, the category and duration badges, name (2 lines at most), a 2-line description, up
 * to two meta items, the price and two buttons. Everything else is on the package's own page.
 */
export function packageCard(p: Package, attrs: SafeHtml | '' = ''): SafeHtml {
  const url = packageUrl(p);
  return html`          <article class="package-editorial-card"${attrs}>
            <div class="package-card-media">
              <a href="${url}" class="pk-card-img-link">${pictureImg({
                src: p.image,
                alt: p.image_alt || p.title,
                className: isPortrait(p) ? 'pk-card-img pk-card-img--portrait' : 'pk-card-img',
                sizes: '(min-width: 1024px) 400px, (min-width: 600px) 50vw, 100vw',
                width: 800,
                height: 500,
                naturalWidth: p.image_size?.width,
              })}</a>
            </div>
            <div class="package-card-body">
${packageBadges(p, '              ')}              <h3><a href="${url}" class="ket-title-link pk-card-title-link">${p.title}</a></h3>
${p.summary ? html`              <p class="package-card-desc pk-card-desc">${p.summary}</p>` : ''}
${
  p.meta.length
    ? html`              <ul class="package-meta-list pk-card-meta">
${p.meta.slice(0, 2).map((m) => html`                <li><i class="${m.icon}" aria-hidden="true"></i> ${m.text}</li>`)}
              </ul>`
    : ''
}
              <p class="pk-card-price">${packagePrice(p)}</p>
              <div class="card-action-row pk-card-actions">
                <a href="${url}" class="btn-pill-primary">View Details<span class="ket-sr-only">: ${p.title}</span></a>
                ${packageEnquire(p, 'Enquire', 'btn-pill-secondary')}
              </div>
            </div>
          </article>
`;
}

/** Text the home-page search matches against (/packages?search=…): name, destination, tags. */
function searchText(p: Package): string {
  return [p.title, p.slug.replace(/-/g, ' '), p.summary, p.category, p.category_label, ...p.meta.map((m) => m.text)].join(' ').toLowerCase();
}

export function renderPackages(c: SiteContent): string {
  const list = listedPackages(c.packages, 'all');
  const phone = c.contact.phones[0];

  const hero = resolveHeroText('packages', c);
  const main = html`    <!-- HERO: short banner + category tabs (the tabs filter the package cards below) -->
    <section class="pk-hero kb-hero">
      <div class="kb-banner">
        ${kbBannerMedia('packages', c, () => bannerImg({ src: '/assets/ooty.jpg', alt: 'Ooty Hill Station Tour Package', className: 'kb-banner-img', sizes: '100vw', width: 1024, height: 1024, naturalWidth: 1024 }))}
        <div class="kb-banner-shade" aria-hidden="true"></div>
        <div class="inner-container kb-banner-inner">
          <div class="section-eyebrow eyebrow-gold">
            <span class="eyebrow-line"></span>
            <span class="eyebrow-text">${hero.eyebrow}</span>
          </div>
          <h1 class="kb-title">${heroTitle(hero)}</h1>
          <p class="kb-lead">${hero.description}</p>
          <div class="kb-actions">
            ${ctaButton(
              { label: 'Plan Custom Package', enquire: { service: 'South India Tour Package', message: 'I would like to plan a custom tour package.' } },
              'btn-pill-light-outline',
            )}
          </div>
        </div>
      </div>
      <div class="inner-container pk-tabs-wrap">
        <div class="filter-pills pk-tabs" data-filter-container=".package-editorial-card" data-tabs-keys role="tablist" aria-label="Filter tour packages">
${PACKAGE_TABS.map(
  ([key, text], i) =>
    html`          <button type="button" class="filter-pill${i === 0 ? ' active' : ''}" id="pk-tab-${key}" data-filter="${key}" role="tab" aria-selected="${i === 0 ? 'true' : 'false'}" aria-controls="packages-grid" tabindex="${i === 0 ? '0' : '-1'}">${text}</button>`,
)}
        </div>
      </div>
    </section>

    <!-- PACKAGES LISTING -->
    <section class="page-section" id="packages-list">
      <div class="inner-container">
${sectionIntro('HANDPICKED PACKAGES', 'Explore Our Curated Journeys')}
        <p class="ket-search-status" id="packageSearchStatus" role="status" hidden></p>
        <div class="packages-editorial-grid" id="packages-grid" role="tabpanel" aria-label="Tour packages">
${list.map((p) => packageCard(p, html` data-category="${p.category}" data-search="${searchText(p)}"`))}        </div>
      </div>
    </section>

    <!-- CURVED TRANSITION: WHITE TO DARK CTA -->
${curve('white-to-dark', 'M0,38 C460,0 980,54 1440,14 L1440,54 L0,54 Z', '#111113')}
${ctaBand(
  'CUSTOMIZED TRAVEL PLANNING',
  'Looking for a Tailored Multi-City Itinerary?',
  'Combine hill stations, temple towns, and coastal destinations into one seamless schedule with the right vehicle for your family or group.',
  [
    ctaButton(
      {
        label: 'Plan Custom Trip',
        enquire: { service: 'South India Tour Package', message: 'I would like to plan a customized multi-destination tour package.' },
      },
      'btn-pill-gold',
    ),
    phone ? phoneButton(phone.display, phone.tel) : '',
  ],
)}`;

  return renderPage({
    variant: 'inner',
    active: 'packages',
    path: '/packages',
    pageType: 'CollectionPage',
    trail: [{ name: 'Packages', path: '/packages' }],
    jsonLd: packageListNodes(list),
    seo: pageSeo('packages', c),
    contact: c.contact,
    announcement: c.announcement,
    main,
  });
}
