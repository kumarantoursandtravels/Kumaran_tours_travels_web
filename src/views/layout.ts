/**
 * Shared page shell: <head>, header, mobile menu, enquiry modal, footer, floating tabs.
 * Markup is a 1:1 port of the approved pages (baseline c34e7a9). The Home page differs from the
 * inner pages in a few places (stylesheet set, footer quick links, plain-text footer email);
 * those differences are reproduced via `variant` so nothing shifts.
 */
import type { AnnouncementBar, ContactInfo, SeoMeta } from '@/content/types';
import { html, raw, safeUrl, jsonScript, type SafeHtml } from './html';
import { waLink } from '@/lib/whatsapp';
import { DEFAULT_TOPBAR_BG, readableTextOn } from '@/lib/site-settings';
import { absoluteUrl } from '@/lib/site';
import { ENQUIRY_SERVICES } from '@/lib/enquiry';
import { optimizedUrl } from '@/lib/images';
import { pageGraph, type PageLd } from './json-ld';
import { renderEnquiryModal } from './enquiry';
import { needsFullIconFont } from './icon-subset';
import { popupPosterData } from './popup-poster';

export type NavKey = 'home' | 'about' | 'services' | 'packages' | 'destinations' | 'gallery' | 'vehicles' | 'contact' | 'none';

export interface LayoutOptions {
  variant: 'home' | 'inner';
  active: NavKey;
  seo: SeoMeta;
  path: string;
  contact: ContactInfo;
  /** No longer rendered (the announcement bar was removed); kept so the page renderers need no change. */
  announcement?: AnnouncementBar | null;
  main: SafeHtml;
  /** Structured data (json-ld.ts): the page's type, its breadcrumb after Home, and what it shows. The business and the website are always included. */
  pageType?: PageLd['type'];
  trail?: PageLd['trail'];
  jsonLd?: PageLd['nodes'];
  /** Extra enquiry services, added after the standard list (src/lib/enquiry.ts) when not already in it. */
  enquiryServices?: string[];
  /** Scripts loaded at the end of <body>. Defaults: home → /js/home.js, inner → /js/pages.js */
  scripts?: string[];
  /** Extra SafeHtml inserted right before the scripts (e.g. JSON data blocks). */
  beforeScripts?: SafeHtml;
  /** Extra <link rel="preload"> tags for the <head> (Home: the first hero image). */
  preload?: SafeHtml;
  noindex?: boolean;
}

/** The enquiry form's services (one list: src/lib/enquiry.ts). */
export const DEFAULT_ENQUIRY_SERVICES = ENQUIRY_SERVICES.map((s) => s.name);

/**
 * Production: the minified, content-hashed files made by scripts/build-assets.ts (next.config.ts
 * puts their names in ASSET_MANIFEST at build time). Development and tests: the original files,
 * with a version bumped when they change.
 */
const MANIFEST: Record<string, string> = JSON.parse(process.env.ASSET_MANIFEST || '{}');
const ASSET_VERSION = '31';
const v = (path: string) => MANIFEST[path.split('/').pop() ?? ''] ?? `${path}?v=${ASSET_VERSION}`;

/** First message of the desktop WhatsApp button: plain text, no formatting characters. */
const WHATSAPP_FAB_MESSAGE = 'Hi Kumaran Elite Travels, I would like to make an enquiry.';

/** The site font's main file (fonts.css has the rest). Its family name is set once in home.css (--font-sans). */
const FONT_PRELOAD = '/fonts/inter-latin.v21.woff2';
/** The complete icon library, only for pages with an icon outside the subset in fonts.css. */
const FULL_ICON_CSS = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0-beta3/css/all.min.css';

/** The logo (1600 px original) resized for a small slot, for 1x / 2x / 3x screens. */
const LOGO = '/assets/kumaran_logo.png';
function logoSrc(w1: number, w2: number, w3: number): SafeHtml {
  return html`src="${optimizedUrl(LOGO, w2)}" srcset="${optimizedUrl(LOGO, w1)} 1x, ${optimizedUrl(LOGO, w2)} 2x, ${optimizedUrl(LOGO, w3)} 3x"`;
}

function renderHead(o: LayoutOptions, fullIcons: boolean) {
  const s = o.seo;
  const canonical = absoluteUrl(o.path);
  const ogImage = absoluteUrl(s.og_image || '/assets/kumaran_logo.png');
  const bundle = MANIFEST[o.variant === 'home' ? 'home.css' : 'inner.css'];
  const styles = bundle
    ? [bundle]
    : ['/css/fonts.css', ...(o.variant === 'home' ? ['/css/style.css', '/css/home.css'] : ['/css/home.css', '/css/pages.css']), '/css/site-extras.css'].map(
        (path) => `${path}?v=${ASSET_VERSION}`,
      );
  const ld = pageGraph(o.contact, { path: o.path, title: s.title, description: s.description, type: o.pageType, trail: o.trail ?? [], nodes: o.jsonLd });
  return html`<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="icon" href="/assets/favicon-64.png" type="image/png">
  <title>${s.title}</title>
  <meta name="description" content="${s.description}">
${s.keywords ? html`  <meta name="keywords" content="${s.keywords}">` : ''}
  <meta name="robots" content="${o.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}">
  <meta name="author" content="Kumaran Elite Travels">
  <link rel="canonical" href="${canonical}">
  <meta property="og:title" content="${s.og_title || s.title}">
  <meta property="og:description" content="${s.og_description || s.description}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${ogImage}">
  <meta property="og:site_name" content="Kumaran Elite Travels">
  <meta property="og:locale" content="en_IN">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${s.og_title || s.title}">
  <meta name="twitter:description" content="${s.og_description || s.description}">
  <meta name="twitter:image" content="${ogImage}">
  <script type="application/ld+json">${jsonScript(ld)}</script>
${o.preload ?? ''}  <link rel="preload" as="font" type="font/woff2" href="${FONT_PRELOAD}" crossorigin>
${fullIcons ? html`  <link rel="stylesheet" href="${FULL_ICON_CSS}">` : ''}
${styles.map((href) => html`  <link rel="stylesheet" href="${href}">`)}
</head>`;
}

/**
 * Header icons: 24 × 24 outline paths (stroke, no fill), drawn at 20 px. Inline like the site's
 * other line icons (search, arrows), because Font Awesome's free set has no outline house, car,
 * suitcase or headset.
 */
const ICON_PATHS: Record<string, string> = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
  about: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.5h.01"/>',
  services: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/>',
  packages: '<rect x="5" y="7" width="14" height="13" rx="2"/><path d="M9 7V4h6v3"/><path d="M9 11v5"/><path d="M15 11v5"/><path d="M8 20v1.5"/><path d="M16 20v1.5"/>',
  destinations: '<path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  gallery: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5-11 10"/>',
  vehicles: '<path d="M5 17H4a1 1 0 0 1-1-1v-3l2.1-5a2 2 0 0 1 1.8-1.2h10.2a2 2 0 0 1 1.8 1.2L21 13v3a1 1 0 0 1-1 1h-1"/><path d="M9 17h6"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M3.5 12h17"/>',
  contact: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  headset: '<path d="M3 14v-2a9 9 0 0 1 18 0v2"/><path d="M21 15a2 2 0 0 1-2 2h-1v-6h1a2 2 0 0 1 2 2z"/><path d="M3 15a2 2 0 0 0 2 2h1v-6H5a2 2 0 0 0-2 2z"/><path d="M18 17v1a3 3 0 0 1-3 3h-3"/>',
};

function icon(name: keyof typeof ICON_PATHS, className: string, size = 20): SafeHtml {
  return html`<svg class="${className}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${raw(ICON_PATHS[name])}</svg>`;
}

const NAV_ITEMS: [href: string, label: string, key: Exclude<NavKey, 'none'>][] = [
  ['/', 'Home', 'home'],
  ['/about', 'About Us', 'about'],
  ['/services', 'Services', 'services'],
  ['/packages', 'Packages', 'packages'],
  ['/destinations', 'Destinations', 'destinations'],
  ['/gallery', 'Gallery', 'gallery'],
  ['/vehicles', 'Vehicles', 'vehicles'],
  ['/contact', 'Contact', 'contact'],
];

function navLink(href: string, label: string, key: Exclude<NavKey, 'none'>, active: NavKey) {
  const inner = html`${icon(key, 'nav-link-icon')}<span class="nav-link-label">${label}</span>`;
  return key === active ? html`<a href="${href}" class="active" aria-current="page">${inner}</a>` : html`<a href="${href}">${inner}</a>`;
}

function mobileLink(href: string, label: string, key: NavKey, active: NavKey) {
  return key === active ? html`<a href="${href}" aria-current="page">${label}</a>` : html`<a href="${href}">${label}</a>`;
}

/**
 * Colours of the top bar (admin: Contact settings → Top bar). Set as CSS variables on the bar in
 * the server HTML, so the chosen colour shows from the first paint. The default (white) sets
 * nothing, so the bar keeps its original text and icon colours. The value is validated #rrggbb
 * (normalizeSiteSettings), so it is safe inside style="".
 */
function topbarStyle(c: ContactInfo): string {
  const bg = c.topbar_bg && /^#[0-9a-f]{6}$/i.test(c.topbar_bg) ? c.topbar_bg.toLowerCase() : DEFAULT_TOPBAR_BG;
  return bg === DEFAULT_TOPBAR_BG ? '' : `--ket-topbar-bg: ${bg}; --ket-topbar-fg: ${readableTextOn(bg)}`;
}

/**
 * Slim bar above the nav (all screen sizes; one compact row on phones): the phone numbers on the left (the first two from Contact
 * settings, the same list the footer shows; one when only one is set), and Contact Us.
 */
function renderUtilityBar(c: ContactInfo) {
  const [first, second] = c.phones;
  const style = topbarStyle(c);
  return html`  <!-- UTILITY BAR -->
  <div class="ket-utility" aria-label="Quick contact"${style ? html` style="${style}"` : ''}>
    <div class="ket-utility-inner">
${first
  ? html`      <div class="ket-utility-phones">
        <a href="tel:${first.tel}" class="ket-utility-link">${icon('phone', 'ket-utility-icon', 18)}<span>${first.display}</span></a>${
          second
            ? html`
        <span class="ket-utility-sep" aria-hidden="true"></span>
        <a href="tel:${second.tel}" class="ket-utility-link"><span>${second.display}</span></a>`
            : ''
        }
      </div>`
  : html`      <span></span>`}
      <a href="/contact" class="ket-utility-link">${icon('headset', 'ket-utility-icon', 18)}<span>Contact Us</span></a>
    </div>
  </div>
`;
}

/**
 * The dark pill that opens the enquiry popup. In the nav, enquiry.js opens it (data-enquire-service);
 * in the menu panel, menu.js closes the menu first, then opens it.
 */
const ENQUIRE_BTN = (inMenu: boolean) =>
  inMenu
    ? html`<button type="button" class="nav-cta-gold nav-enquire-btn--menu" id="menuEnquireBtn">Enquire Now</button>`
    : html`<button type="button" class="nav-cta-gold nav-enquire-btn" data-enquire-service="">Enquire Now</button>`;

function renderHeader(o: LayoutOptions) {
  const a = o.active;
  const phone = o.contact.phones[0];
  return html`${renderUtilityBar(o.contact)}
  <!-- NAVIGATION HEADER -->
  <nav class="home-nav" id="homeNav" aria-label="Main">
    <a href="/" class="nav-logo">
      <img ${logoSrc(48, 96, 256)} alt="Kumaran Elite Travels Logo" width="46" height="46">
      <div class="nav-logo-text">
        <div class="brand">Kumaran Elite Travels</div>
        <div class="sub">Tours and Travels</div>
      </div>
    </a>
    <div class="home-nav-right">
      <div class="home-nav-links">
${NAV_ITEMS.map(([href, label, key]) => html`        ${navLink(href, label, key, a)}
`)}      </div>
      ${ENQUIRE_BTN(false)}
    </div>
    <!-- Under 1024 px: an icon-only Enquire button beside the hamburger (enquiry.js opens the popup) -->
    <button type="button" class="nav-enquire-icon" id="navEnquireIcon" aria-label="Enquire now"><i class="fas fa-paper-plane" aria-hidden="true"></i></button>
    <button type="button" class="home-hamburger" id="homeHamburger" aria-label="Open menu"
      aria-controls="homeMobileMenu" aria-expanded="false"><span></span><span></span><span></span></button>
  </nav>

  <!-- Mobile Menu (under 1024 px): a full-width panel below the header, over a dimmed page; the
       hamburger above turns into its close icon (menu.js). -->
  <nav class="home-mobile-menu" id="homeMobileMenu" aria-label="Site menu">
${NAV_ITEMS.map(([href, label, key]) => html`    ${mobileLink(href, label, key, a)}
`)}    <div class="home-mobile-foot">
${phone ? html`      <a href="tel:${phone.tel}" class="home-mobile-phone">${icon('phone', 'home-mobile-phone-icon', 18)}<span>${phone.display}</span></a>` : ''}
      ${ENQUIRE_BTN(true)}
    </div>
  </nav>
  <div class="home-mobile-backdrop" aria-hidden="true"></div>
`;
}

function socialHref(url: string | undefined) {
  return url && url.trim() ? html`href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer"` : raw('href="#"');
}

function renderFooter(o: LayoutOptions) {
  const c = o.contact;
  const quickLinks =
    o.variant === 'home'
      ? [
          ['#home', 'Home'],
          ['/services', 'Services'],
          ['/destinations', 'Destinations'],
          ['/vehicles', 'Our Fleet'],
          ['/about', 'About Us'],
          ['/contact', 'Contact'],
        ]
      : [
          ['/', 'Home'],
          ['/about', 'About Us'],
          ['/services', 'Services'],
          ['/packages', 'Packages'],
          ['/destinations', 'Destinations'],
          ['/vehicles', 'Our Fleet'],
          ['/contact', 'Contact'],
        ];
  const emailHtml =
    o.variant === 'home'
      ? html`${c.email}`
      : html`<a href="mailto:${c.email}" class="ket-inherit">${c.email}</a>`;
  return html`
  <!-- FOOTER -->
  <footer id="contact" class="site-footer">
    <div class="footer-inner">
      <div class="footer-grid">
        <div class="footer-brand">
          <div class="footer-logo">
            <img ${logoSrc(96, 256, 256)} alt="Kumaran Elite Travels" height="80" width="80" loading="lazy" decoding="async">
            <div class="footer-logo-text">
              <div class="brand">Kumaran Elite Travels</div>
              <div class="sub">Premium Travel, Trichy</div>
            </div>
          </div>
          <p class="footer-desc">Trichy's most trusted taxi and travel partner. Committed to premium, safe journeys since 2012.</p>
          <div class="footer-social" aria-label="Social Media Links">
            <a href="${waLink(c.whatsapp_number)}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" class="footer-social-btn"><i
                class="fab fa-whatsapp" aria-hidden="true"></i></a>
            <a ${socialHref(c.social?.instagram)} aria-label="Instagram" class="footer-social-btn" data-social="instagram"><i
                class="fab fa-instagram" aria-hidden="true"></i></a>
            <a ${socialHref(c.social?.tripo)} aria-label="TripO app" title="TripO app" class="footer-social-btn" data-social="tripo"><span
                class="footer-social-tripo" aria-hidden="true"></span></a>
            <a ${socialHref(c.social?.facebook)} aria-label="Facebook" class="footer-social-btn" data-social="facebook"><i
                class="fab fa-facebook-f" aria-hidden="true"></i></a>
          </div>
        </div>
        <div class="footer-col">
          <h4>Quick Links</h4>
          <ul>
${quickLinks.map(([href, label]) => html`            <li><a href="${href}">${label}</a></li>`)}
          </ul>
        </div>
        <div class="footer-col">
          <h4>Our Services</h4>
          <ul>
            <li><a href="/booking?service=airport">Airport Transfers</a></li>
            <li><a href="/booking?service=oneway">One Way Taxi</a></li>
            <li><a href="/booking?service=outstation">Outstation Trips</a></li>
            <li><a href="/packages">Temple Tours</a></li>
            <li><a href="/packages">Tour Packages</a></li>
            <li><a href="/vehicles">Tourist Bus Booking</a></li>
          </ul>
        </div>
        <div class="footer-col footer-col--contact">
          <h4>Contact Us</h4>
${c.phones.map(
  (p) => html`          <div class="contact-item"><span class="contact-icon"><i class="fas fa-phone"></i></span><span
              class="contact-text"><a href="tel:${p.tel}" class="ket-inherit">${p.display}</a></span></div>`,
)}
          <div class="contact-item"><span class="contact-icon"><i class="fas fa-message"></i></span><span
              class="contact-text">${emailHtml}</span></div>
          <div class="contact-item"><span class="contact-icon"><i class="fas fa-location-arrow"></i></span><span
              class="contact-text">${c.address_line1}<br>${c.address_line2}<br>${c.address_line3}</span></div>
        </div>
      </div>
      <div class="footer-bottom">
        <div class="footer-copy">&copy; <span id="year">${new Date().getFullYear()}</span> <span>Kumaran Elite Travels</span>. All rights reserved. Made with <a href="https://madeby-mid.com/" target="_blank" rel="noopener noreferrer" class="footer-credit-link">MID Technologies</a></div>
      </div>
    </div>
  </footer>

  <!-- Sticky Floating WhatsApp Tab (under 1024 px; unchanged) -->
  <a href="${waLink(c.whatsapp_number)}" target="_blank" rel="noopener noreferrer" class="whatsapp-floating-tab"
    id="whatsappFloatingTab" aria-label="Chat on WhatsApp">
    <i class="fab fa-whatsapp" aria-hidden="true"></i>
    <span class="whatsapp-tab-text">Chat on WhatsApp</span>
  </a>

  <!-- Floating WhatsApp button (1024 px and up), with a plain-text first message -->
  <a href="${waLink(c.whatsapp_number, WHATSAPP_FAB_MESSAGE)}" target="_blank" rel="noopener noreferrer" class="whatsapp-fab"
    aria-label="Chat with us on WhatsApp (opens in a new tab)">
    <i class="fab fa-whatsapp" aria-hidden="true"></i>
  </a>

  <button id="backToTop" class="back-to-top-btn" aria-label="Back to top"><i class="fas fa-arrow-up"></i></button>
`;
}

export function renderPage(o: LayoutOptions): string {
  const bodyClass = o.variant === 'home' ? 'home-page' : 'home-page inner-page';
  // The pop-up poster (admin: Pop-up poster): its settings and script, only while one is switched on.
  const popup = popupPosterData(o.path);
  const scripts = [...(o.scripts ?? [o.variant === 'home' ? '/js/home.js' : '/js/pages.js']), '/js/menu.js', '/js/enquiry.js', ...(popup ? ['/js/popup-poster.js'] : [])];
  const body = html`<body class="${bodyClass}" data-whatsapp="${o.contact.whatsapp_number}" data-email="${o.contact.email}" data-phone="${o.contact.phones[0]?.display ?? ''}">
${renderHeader(o)}${renderEnquiryModal(o.contact, o.enquiryServices)}
  <main>
${o.main}
  </main>
${renderFooter(o)}
${o.beforeScripts ?? ''}
${popup ?? ''}${scripts.map((src) => html`  <script src="${v(src)}" defer></script>`)}
</body>`;
  const doc = html`<!DOCTYPE html>
<html lang="en-IN">

${renderHead(o, needsFullIconFont(body.value))}

${body}

</html>`;
  return doc.value;
}
