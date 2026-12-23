import type { ImageSize, SiteContent } from '@/content/types';
import { html, raw, safeUrl, jsonScript } from '../html';
import { renderPage } from '../layout';
import { renderHero, renderHeroPreload } from '../hero';
import { cardImg } from '../hero-image';
import { byOrder, packageOrder } from '@/lib/sort';
import { fallbackUrl, srcSet } from '@/lib/images';
import { DEFAULT_GALLERY_COLOR } from '@/lib/home-sections';
import { resolveServiceLink } from '@/lib/service-links';
import { pageSeo } from '@/lib/seo';

/** A package card photo's shape: its natural size (shown whole, not cropped), or the old 375 × 235 box when unknown. */
const pkgSize = (s: ImageSize | null | undefined) => (s ? { width: s.width, height: s.height } : { width: 375, height: 235 });

/** Width cap for the blurred Gallery background: blur hides detail, so a small copy is enough. */
const BLUR_BG_WIDTH = 828;

export function renderHome(c: SiteContent): string {
  const homeServices = c.services.filter((s) => s.show_on_home).sort(byOrder('home_sort_order'));
  // Card links must lead to an existing page or section (else /services): src/lib/service-links.ts.
  const linkTargets = { packageSlugs: c.packages.map((p) => p.slug), serviceSectionSlugs: c.services.filter((s) => s.show_on_services_page).map((s) => s.slug) };
  const featured = c.places.filter((p) => p.is_featured).sort(byOrder('featured_sort_order'));
  const fleet = c.vehicles.filter((v) => v.show_on_home).sort(byOrder('home_sort_order'));
  const pkgs = c.packages.filter((p) => p.is_published && p.show_on_home).sort(packageOrder);
  const carousel = c.gallery.filter((g) => g.show_in_home_carousel).sort(byOrder('sort_order'));
  const reviews = [...c.testimonials].sort(byOrder('sort_order'));

  // Gallery background (admin: Home page → Gallery section). Default: the #171719 colour.
  const galleryBg = c.homeSections.gallery_background;
  const galleryStyle = galleryBg.color !== DEFAULT_GALLERY_COLOR ? html` style="--gallery-bg:${galleryBg.color}"` : '';
  // Blurred mode: each photo also gets a small resized copy (max 828 px wide) for its background.
  const blurSlides = carousel.map((g) => {
    const src = safeUrl(g.image);
    return { bg: fallbackUrl(src, BLUR_BG_WIDTH), bgSet: srcSet(src, BLUR_BG_WIDTH) };
  });
  const blurBg = galleryBg.mode === 'blur' && blurSlides.length > 0;

  // "Write a Google review" (admin: Home page → Testimonials section). Empty link = no button.
  const reviewUrl = c.homeSections.google_review_url;
  const googleBtn = html`<a href="${safeUrl(reviewUrl)}" class="btn-pkg-toggle reviews-google-btn" target="_blank" rel="noopener noreferrer"><svg class="reviews-google-star" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2.5l2.94 6.1 6.56.86-4.8 4.6 1.2 6.54L12 17.4l-5.9 3.2 1.2-6.54-4.8-4.6 6.56-.86z"/></svg><span>Write a Google review</span><span class="ket-sr-only"> (opens in a new tab)</span></a>`;
  const initial = (name: string) => (name.trim().charAt(0) || '?').toUpperCase();

  const main = html`
${renderHero(c.hero, c.homeSections.hero_slides)}
    <!-- OUR SERVICES SECTION -->
    <section class="services-section-home" id="services">
      <div class="home-section">
        <div class="services-header-home">
          <div>
            <div class="section-eyebrow"><span class="eyebrow-line"></span><span class="eyebrow-text">WHAT WE
                OFFER</span></div>
            <h2 class="section-heading">Our Services</h2>
          </div>
          <div class="services-filter-tabs" role="tablist" aria-label="Service categories">
            <button class="svc-tab active" data-filter="all" role="tab" aria-selected="true">All</button>
            <button class="svc-tab" data-filter="travels" role="tab" aria-selected="false">Travels</button>
            <button class="svc-tab" data-filter="tours" role="tab" aria-selected="false">Tours</button>
          </div>
        </div>
        <div class="services-cards-grid" id="services-grid">
${homeServices.map(
  (s) => html`          <a href="${safeUrl(resolveServiceLink(s.home_link, linkTargets))}" class="svc-card" data-category="${s.home_category ?? 'travels'}">
            <div class="svc-card-thumb">
              ${cardImg({ src: s.home_image || s.image, alt: s.home_title || s.title, sizes: '(max-width: 767px) 300px, 370px', width: 370, height: 230 })}
            </div>
            <h3 class="svc-card-name">${s.home_title || s.title}</h3>
            <p class="svc-card-desc">${s.home_summary || s.summary}</p>
            <span class="svc-card-link">${s.home_link_label || 'Book Now'} <i class="fas fa-arrow-right"></i></span>
          </a>`,
)}
        </div>
      </div>
    </section><!-- TOP DESTINATIONS -->
    <section class="home-section" id="destinations">
      <div class="section-header-row">
        <div>
          <div class="section-eyebrow"><span class="eyebrow-line"></span><span class="eyebrow-text">EXPLORE</span></div>
          <h2 class="section-heading">Top Destinations</h2>
        </div>
        <a href="/destinations" class="view-all-link">Explore All Destinations &#x2192;</a>
      </div>
      <div class="dest-collage">
${featured.map(
  (p, i) => html`        <a href="/destinations#dest-${p.slug}" class="dest-item${i === 0 ? ' dest-item-prominent' : ''}">${cardImg({
    src: p.image,
    alt: p.image_alt,
    // The photos fill boxes of another shape (object-fit: cover), so they are drawn wider than the box.
    sizes: i === 0 ? '(max-width: 767px) 92vw, 600px' : '(max-width: 767px) 46vw, 340px',
    width: 600,
    height: 450,
  })}
          <div class="dest-overlay"></div>
          <div class="dest-info">
            <h3>${p.name}</h3><span>${p.tagline}</span>
          </div>
        </a>`,
)}
      </div>
    </section>

    <!-- VEHICLE FLEET -->
    <section class="fleet-section-new" id="fleet">
      <div class="home-section">
        <div class="section-header-row">
          <div>
            <div class="section-eyebrow"><span class="eyebrow-line"></span><span class="eyebrow-text">OUR FLEET</span>
            </div>
            <h2 class="section-heading">Travel With a Comfortable Fleet</h2>
          </div>
          <a href="/vehicles" class="view-all-link">View All Vehicles &#x2192;</a>
        </div>
        <div class="fleet-grid-new">
${fleet.map(
  (v) => html`          <a href="/vehicles" class="fleet-item">
            <div class="fleet-item-img">${cardImg({ src: v.home_image || v.image, alt: v.image_alt, sizes: '(max-width: 767px) 155px, 215px', width: 215, height: 115 })}</div>
            <h4>${v.home_name || v.name}</h4><span>${v.home_seats_label ?? ''}</span>
            <div class="fleet-item-cta">Enquire Now</div>
          </a>`,
)}
        </div>
      </div>
    </section>

    <!-- CURATED TRAVEL PACKAGES -->
    <section class="home-section" id="packages">
      <div class="section-header-row">
        <div>
          <div class="section-eyebrow"><span class="eyebrow-line"></span><span class="eyebrow-text">HANDPICKED</span>
          </div>
          <h2 class="section-heading">Curated Travel Packages</h2>
        </div>
        <a href="/packages" class="view-all-link">View All Packages &#x2192;</a>
      </div>
      <div class="pkg-grid" id="pkgGrid">
${pkgs.map(
  (p) => html`        <a href="/packages/${p.slug}" class="pkg-card">${cardImg({ src: p.image, alt: p.image_alt || p.title, sizes: '(max-width: 600px) 92vw, (max-width: 1023px) 46vw, 375px', ...pkgSize(p.image_size) })}
          <div class="pkg-overlay"></div>
          <div class="pkg-info">
            <h4>${p.title}</h4><span>${p.home_duration_label || p.duration_label}</span>
          </div>
        </a>`,
)}
      </div>
      <div class="pkg-toggle-wrapper">
        <button type="button" class="btn-pkg-toggle" id="pkgToggleBtn" aria-expanded="false">
          <span class="btn-text">View More Packages</span>
          <i class="fas fa-chevron-down toggle-icon"></i>
        </button>
      </div>
    </section>${
  // Only featured (and published) photos; with none, the whole band is left out.
  carousel.length
    ? html`<!-- GALLERY SECTION - Polaroid Carousel -->
    <section class="gallery-section${blurBg ? ' gallery-section--blur' : ''}" id="gallery"${galleryStyle}>
${blurBg
  ? html`      <div class="gallery-bg" id="galleryBg" aria-hidden="true">
        <img class="gallery-bg-img is-on" src="${blurSlides[0].bg}"${blurSlides[0].bgSet ? html` srcset="${blurSlides[0].bgSet}" sizes="100vw"` : ''} alt="" loading="lazy" decoding="async">
        <img class="gallery-bg-img" alt="" decoding="async">
      </div>`
  : ''}
      <div class="gallery-header">
        <div class="section-eyebrow centered"><span class="eyebrow-line"></span><span class="eyebrow-text">OUR
            GALLERY</span><span class="eyebrow-line"></span></div>
        <h2 class="gallery-heading">Moments From Our Journeys</h2>
      </div>
      <div class="polaroid-stage" id="polaroidStage" role="region" aria-label="Gallery carousel" tabindex="0">
        <svg class="polaroid-string-svg" aria-hidden="true">
          <path id="polaroidStringPath" fill="none" stroke="#a89070" stroke-width="1.5" stroke-linecap="round" />
        </svg>
        <div class="polaroid-cards" id="polaroidCards"></div>
        <div class="polaroid-bar">
          <div class="polaroid-caption" id="polaroidCaption" aria-live="polite"></div>
        </div>
        <div class="pol-sr-only" aria-live="polite" id="polAriaLive"></div>
      </div>
    </section>`
    : ''
}

    <!-- CUSTOMER REVIEWS -->
    <section class="reviews-section" id="reviews">
      <div class="reviews-container">
        <div class="reviews-header-row${reviewUrl ? ' has-google' : ''}">
          <div class="reviews-header-text">
          <div class="section-eyebrow"><span class="eyebrow-line"></span><span class="eyebrow-text">TESTIMONIALS</span>
          </div>
          <h2 class="reviews-title">What Our Customers Say</h2>
          </div>
${reviewUrl ? googleBtn : ''}
        </div>
        <div class="reviews-carousel-wrap">
          <div class="reviews-track" id="reviewsTrack">
${reviews.map(
  (r) => html`            <div class="review-slide">
              <div class="review-card">
                <div class="review-card-top">${r.avatar
                  ? cardImg({ src: r.avatar, alt: r.name, className: 'review-card-avatar', sizes: '48px', width: 48, height: 48 })
                  : html`<span class="review-card-avatar review-card-avatar--initial" aria-hidden="true">${initial(r.name)}</span>`}
                  <div>
                    <div class="review-card-name">${r.name}</div>
                    <div class="review-card-city">${r.city}</div>
                  </div>
                  <div class="review-card-stars">${'★'.repeat(r.rating)}</div>
                </div><span class="review-card-quote">&ldquo;</span>
                <p class="review-card-text">${r.text}</p>
              </div>
            </div>`,
)}
          </div>
        </div>
        <div class="reviews-nav-row">
          <button id="reviewPrev" class="reviews-nav-btn" aria-label="Previous review"><svg viewBox="0 0 24 24"
              fill="currentColor">
              <path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z" />
            </svg></button>
          <div class="review-dots" id="reviewDots">
            ${raw(reviews.map((_, i) => `<span${i === 0 ? ' class="active"' : ''} data-idx="${i}"></span>`).join(''))}
          </div>
          <button id="reviewNext" class="reviews-nav-btn" aria-label="Next review"><svg viewBox="0 0 24 24"
              fill="currentColor">
              <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" />
            </svg></button>
        </div>
      </div>
    </section>



`;

  const slides = carousel.map((g, i) => ({
    image: g.image,
    set: srcSet(safeUrl(g.image), g.image_size?.width),
    // Natural size, for the <img> width and height (null = unknown).
    w: g.image_size?.width ?? null,
    h: g.image_size?.height ?? null,
    title: g.title,
    caption: g.caption,
    ...(blurBg ? blurSlides[i] : {}),
  }));
  return renderPage({
    variant: 'home',
    active: 'home',
    path: '/',
    seo: pageSeo('home', c),
    contact: c.contact,
    announcement: c.announcement,
    main,
    preload: renderHeroPreload(c.hero),
    beforeScripts: html`  <script type="application/json" id="polaroidData">${jsonScript(slides)}</script>`,
  });
}
