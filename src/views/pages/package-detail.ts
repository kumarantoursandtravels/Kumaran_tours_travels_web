/**
 * One tour package (/packages/<slug>, route: src/app/packages/[slug]/route.ts). Built only from
 * the package's own fields (CMS: Packages); a section whose data is empty is left out.
 * Styles: the PACKAGE DETAIL block in pages.css (.pkd-*). Thumbnails: /js/package-detail.js.
 */
import type { Package, SiteContent } from '@/content/types';
import { html, type SafeHtml } from '../html';
import { renderPage } from '../layout';
import { breadcrumb, ctaBand, curve } from '../partials';
import { heroImg } from '../hero-image';
import { waLink } from '@/lib/whatsapp';
import { byOrder } from '@/lib/sort';
import { packageSeo } from '@/lib/seo';
import { tripNode } from '../json-ld';
import { packageBadges, packageCard, packageEnquire, packageImageSize, packagePrice, packageUrl } from './packages';

/** The published package with this slug, or undefined. */
export function findPackage(c: SiteContent, slug: string): Package | undefined {
  return c.packages.find((p) => p.is_published && p.slug === slug);
}

/** Plain-text WhatsApp message for this package (no markdown or emoji). */
export function packageWhatsAppMessage(p: Package): string {
  const duration = p.duration_label?.trim();
  return `Hi Kumaran Elite Travels, I am interested in the ${p.title} package${duration ? ` (${duration})` : ''}. Please share the details.`;
}

/** The meta item that gives the group size ("Up to 20 Travelers", "Flexible Group Size"), if any. */
function groupSize(p: Package): string | null {
  const m = p.meta.find((x) => /\b(group|travell?ers?|people|persons?|pax|guests?)\b/i.test(x.text));
  return m ? m.text : null;
}

const paragraphs = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean);

function gallery(p: Package): SafeHtml {
  const images = [...new Set([p.image, ...(p.gallery ?? [])].map((s) => (s ?? '').trim()).filter(Boolean))];
  const alt = (i: number) => (i === 0 ? p.image_alt || p.title : `${p.title}: photo ${i + 1} of ${images.length}`);
  // The whole photo at its own shape (the badges are above the title, not on the photo).
  const size = images[0] === p.image ? packageImageSize(p) : { width: 1200, height: 750 };
  const main = (src: string, i: number) =>
    heroImg({ src, alt: alt(i), className: 'pkd-main-img', sizes: '(min-width: 1024px) 66vw, 100vw', ...size, eager: i === 0 });
  return html`        <div class="pkd-gallery"${images.length > 1 ? html` data-pkd-gallery` : ''}>
          <div class="pkd-main">
            ${main(images[0], 0)}
          </div>
${
  images.length > 1
    ? html`          <ul class="pkd-thumbs" aria-label="Package photos">
${images.map(
  (src, i) => html`            <li><button type="button" class="pkd-thumb" aria-pressed="${i === 0 ? 'true' : 'false'}" data-alt="${alt(i)}" aria-label="Show photo ${i + 1} of ${images.length}">${heroImg({
    src,
    alt: '',
    className: 'pkd-thumb-img',
    sizes: '120px',
    width: 160,
    height: 100,
  })}</button></li>`,
)}
          </ul>`
    : ''
}
        </div>`;
}

function summaryCard(p: Package, wa: string): SafeHtml {
  const rows: [string, string | null][] = [
    ['Duration', p.duration_label || null],
    ['Group size', groupSize(p)],
    ['Category', p.category_label || null],
    ['Price', packagePrice(p)],
  ];
  return html`        <aside class="pkd-summary" aria-label="Package summary">
          <dl class="pkd-facts">
${rows
  .filter(([, v]) => v)
  .map(([k, v]) => html`            <div class="pkd-fact${k === 'Price' ? ' pkd-fact--price' : ''}"><dt>${k}</dt><dd>${v}</dd></div>`)}
          </dl>
          <div class="pkd-summary-actions">
            ${packageEnquire(p, 'Enquire Now', 'btn-pill-primary')}
            <a class="btn-pill-secondary" href="${waLink(wa, packageWhatsAppMessage(p))}" target="_blank" rel="noopener noreferrer"><i class="fab fa-whatsapp" aria-hidden="true"></i> Book via WhatsApp<span class="ket-sr-only"> (opens in a new tab)</span></a>
          </div>
        </aside>`;
}

function sectionHead(title: string): SafeHtml {
  return html`<h2 class="pkd-h2">${title}</h2>`;
}

function contentSections(p: Package): SafeHtml {
  const overview = paragraphs(p.description || p.summary || '');
  const highlights = [
    ...p.meta.map((m) => ({ icon: m.icon, text: m.text })),
    ...p.chips.filter((c) => c.kind === 'custom').map((c) => ({ icon: c.icon || 'fas fa-sliders-h', text: c.text })),
  ];
  const included = p.inclusions?.length ? p.inclusions : p.chips.filter((c) => c.kind === 'yes').map((c) => c.text);
  const excluded = p.exclusions?.length ? p.exclusions : p.chips.filter((c) => c.kind === 'no').map((c) => c.text);
  const days = [...(p.itinerary ?? [])].filter((d) => d.title || d.description).sort((a, b) => a.day - b.day);

  return html`        <div class="pkd-content">
${
  overview.length
    ? html`          <section class="pkd-section" aria-labelledby="pkd-overview">
            <h2 class="pkd-h2" id="pkd-overview">Overview</h2>
${overview.map((t) => html`            <p>${t}</p>`)}
          </section>`
    : ''
}
${
  highlights.length
    ? html`          <section class="pkd-section">
            ${sectionHead('Highlights')}
            <ul class="pkd-highlights">
${highlights.map((h) => html`              <li><i class="${h.icon}" aria-hidden="true"></i> ${h.text}</li>`)}
            </ul>
          </section>`
    : ''
}
${
  included.length || excluded.length
    ? html`          <section class="pkd-section">
            ${sectionHead('What’s included')}
            <div class="pkd-incl">
${
  included.length
    ? html`              <div class="pkd-incl-col">
                <h3>Included</h3>
                <ul class="pkd-incl-list">
${included.map((t) => html`                  <li><i class="fas fa-check" aria-hidden="true"></i> ${t}</li>`)}
                </ul>
              </div>`
    : ''
}
${
  excluded.length
    ? html`              <div class="pkd-incl-col pkd-incl-col--no">
                <h3>Not included</h3>
                <ul class="pkd-incl-list">
${excluded.map((t) => html`                  <li><i class="fas fa-times" aria-hidden="true"></i> ${t}</li>`)}
                </ul>
              </div>`
    : ''
}
            </div>
          </section>`
    : ''
}
${
  days.length
    ? html`          <section class="pkd-section">
            ${sectionHead('Itinerary')}
            <ol class="pkd-days">
${days.map(
  (d) => html`              <li class="pkd-day">
                <span class="pkd-day-num">Day ${d.day}</span>
                <div>
${d.title ? html`                  <h3>${d.title}</h3>` : ''}
${d.description ? html`                  <p>${d.description}</p>` : ''}
                </div>
              </li>`,
)}
            </ol>
          </section>`
    : ''
}
        </div>`;
}

export function renderPackageDetail(c: SiteContent, p: Package): string {
  const wa = c.contact.whatsapp_number;
  const others = c.packages
    .filter((x) => x.is_published && x.slug !== p.slug)
    .sort(byOrder('sort_order'))
    .slice(0, 3);
  const path = packageUrl(p);

  const main = html`    <!-- PACKAGE: image, summary card (sticky on desktop) and the details -->
    <section class="pkd">
      <div class="inner-container">
        ${breadcrumb(p.title, [{ href: '/packages', label: 'Packages' }])}
${packageBadges(p, '        ')}        <h1 class="pkd-title">${p.title}</h1>
        <div class="pkd-layout">
${gallery(p)}
${summaryCard(p, wa)}
${contentSections(p)}
        </div>
      </div>
    </section>
${
  others.length
    ? html`
    <!-- MORE PACKAGES -->
    <section class="page-section page-section--cream pkd-more" aria-labelledby="pkd-more-title">
      <div class="inner-container">
        <h2 class="section-title-serif pkd-more-title" id="pkd-more-title">More packages</h2>
        <div class="packages-editorial-grid pkd-more-grid">
${others.map((o) => packageCard(o))}        </div>
      </div>
    </section>
${curve('cream-to-dark', 'M0,40 C460,0 980,54 1440,12 L1440,54 L0,54 Z', '#111113')}`
    : html`
${curve('white-to-dark', 'M0,38 C460,0 980,54 1440,14 L1440,54 L0,54 Z', '#111113')}`
}
${ctaBand(p.title.toUpperCase(), 'Plan this trip', 'Send us your travel dates and group size, and our team will get back to you with the details.', [
  packageEnquire(p, 'Enquire', 'btn-pill-gold'),
  html`<a class="btn-pill-light-outline" href="${waLink(wa, packageWhatsAppMessage(p))}" target="_blank" rel="noopener noreferrer"><i class="fab fa-whatsapp" aria-hidden="true"></i> WhatsApp<span class="ket-sr-only"> (opens in a new tab)</span></a>`,
])}`;

  return renderPage({
    variant: 'inner',
    active: 'packages',
    path,
    trail: [
      { name: 'Packages', path: '/packages' },
      { name: p.title, path },
    ],
    jsonLd: [tripNode(p)],
    seo: packageSeo(p, c),
    contact: c.contact,
    announcement: c.announcement,
    main,
    scripts: ['/js/pages.js', '/js/package-detail.js'],
  });
}
