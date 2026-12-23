/**
 * What the CMS edits. Each collection maps to one Supabase table (supabase/migrations); each
 * singleton to a one-row table or a page_content JSON document. Field names are the real column
 * names / JSON paths, so nothing here invents storage.
 */
import type { Field, Option } from './fields';
import { VEHICLE_TYPES } from './auto-fill';

const opts = (...pairs: [string, string][]): Option[] => pairs.map(([value, label]) => ({ value, label }));

// Shared fields of the simplified add/edit forms (values not asked for: lib/admin/auto-fill.ts).
/** The published switch. New items start hidden (CollectionDef.defaults). */
const showOnWebsite: Field = { kind: 'checkbox', name: 'is_published', label: 'Show on website', help: 'Turn on when it is ready. While off, the item is saved but hidden from visitors.' };
/** Heading between the required fields and the optional ones. */
const moreDetails: Field = { kind: 'section', label: 'More details (optional)' };
const photo = (help = 'A clear, wide photo works best.'): Field => ({ kind: 'image', name: 'image', label: 'Photo', required: true, requiredMessage: 'Please add a photo', help });
const morePhotos = (help: string): Field => ({ kind: 'images', name: 'gallery', label: 'More photos', help });

export interface CollectionDef {
  key: string;
  table: string;
  label: string;
  singular: string;
  titleColumn: string;
  /** New records get a unique slug made from this column (the slug never changes on edit). */
  slugFrom?: string;
  orderColumn: string;
  /** Extra columns shown in the list. */
  listColumns: { column: string; label: string }[];
  publicPath: string;
  imageColumn: string;
  fields: Field[];
  /** Values for a brand-new record (fields not on the form keep their database defaults). */
  defaults: Record<string, unknown>;
}

export const COLLECTIONS: CollectionDef[] = [
  {
    key: 'vehicles',
    slugFrom: 'name',
    table: 'vehicles',
    label: 'Vehicles',
    singular: 'vehicle',
    titleColumn: 'name',
    orderColumn: 'sort_order',
    listColumns: [{ column: 'category_label', label: 'Category' }],
    publicPath: '/vehicles',
    imageColumn: 'image',
    defaults: { is_published: false, image_style: 'cutout', show_on_home: false },
    // Filled in on save: slug, image description, filter group, seat pill, WhatsApp texts, the
    // "Book Form" button, home tile seats text and order (auto-fill.ts). The home tile uses the
    // vehicle's own name and photo.
    fields: [
      { kind: 'text', name: 'name', label: 'Name', required: true, requiredMessage: 'Please add a name', max: 120, placeholder: 'e.g. Toyota Innova Crysta' },
      photo('A side or front view of the vehicle. A cut-out image (PNG) or a photo both work.'),
      { kind: 'number', name: 'seats', label: 'Seats', required: true, requiredMessage: 'Please add the number of seats', integer: true, min: 1, max: 100, help: 'Number of passenger seats, e.g. 7.' },
      {
        kind: 'select',
        name: 'category_label',
        label: 'Category',
        required: true,
        requiredMessage: 'Please choose a category',
        keepCurrent: true,
        prompt: 'Choose a category',
        options: VEHICLE_TYPES.map((t) => ({ value: t.label, label: t.label })),
        help: 'Decides which tab the vehicle is listed under on the Vehicles page.',
      },
      moreDetails,
      { kind: 'textarea', name: 'summary', label: 'Short description', rows: 3, max: 1000, help: 'One or two sentences shown on the vehicle card.' },
      { kind: 'list', name: 'features', label: 'Features', addLabel: 'Add a feature', max: 200, help: 'For example: Air-conditioned, Music system, Extra luggage space.' },
      { kind: 'checkbox', name: 'show_on_home', label: 'Show on home page', help: 'Also shows this vehicle in the “Our Fleet” section of the home page, with its name and photo.' },
      showOnWebsite,
    ],
  },
  {
    key: 'packages',
    slugFrom: 'title',
    table: 'packages',
    label: 'Packages',
    singular: 'package',
    titleColumn: 'title',
    orderColumn: 'sort_order',
    listColumns: [
      { column: 'category_label', label: 'Category' },
      { column: 'duration_label', label: 'Duration' },
    ],
    publicPath: '/packages',
    imageColumn: 'image',
    // "Show on home page" starts ticked: a new package is listed first on the Home section too.
    defaults: { is_published: false, show_on_home: true },
    // Filled in on save: slug, image description, category badge, the two highlights on the card,
    // WhatsApp and enquiry texts, order (auto-fill.ts). SEO title, description and share image
    // are built from the title, short description and photo when the page is shown.
    fields: [
      { kind: 'text', name: 'title', label: 'Title', required: true, requiredMessage: 'Please add a title', max: 160, placeholder: 'e.g. Ooty Getaway' },
      photo('The main photo, shown on the card and at the top of the package page.'),
      { kind: 'text', name: 'duration_label', label: 'Duration', required: true, requiredMessage: 'Please add the duration', max: 80, placeholder: 'e.g. 2 Days / 1 Night' },
      {
        kind: 'select',
        name: 'category',
        label: 'Category',
        required: true,
        requiredMessage: 'Please choose a category',
        prompt: 'Choose a category',
        options: opts(['hills', 'Hill stations'], ['temple', 'Temple & heritage'], ['coastal', 'Coastal & city']),
        help: 'Decides which tab the package is listed under on the Packages page.',
      },
      { kind: 'text', name: 'price_text', label: 'Price', required: true, requiredMessage: 'Please add a price, or write "On request"', max: 120, placeholder: 'e.g. From Rs. 4,500 or On request' },
      moreDetails,
      { kind: 'textarea', name: 'summary', label: 'Short description', rows: 3, max: 1000, help: 'Two or three lines shown on the package card.' },
      { kind: 'textarea', name: 'description', label: 'Full description', rows: 6, help: 'Shown on the package page. Leave an empty line between paragraphs.' },
      { kind: 'list', name: 'inclusions', label: 'What is included', addLabel: 'Add an item', max: 200, help: 'For example: Hotel stay, Breakfast, AC vehicle with driver.' },
      { kind: 'list', name: 'exclusions', label: 'What is not included', addLabel: 'Add an item', max: 200, help: 'For example: Entry tickets, Lunch and dinner.' },
      {
        kind: 'rows',
        name: 'itinerary',
        label: 'Day-wise plan',
        addLabel: 'Add a day',
        keys: [
          { key: 'day', label: 'Day', number: true, narrow: true },
          { key: 'title', label: 'Title', placeholder: 'e.g. Trichy to Ooty' },
          { key: 'description', label: 'What happens this day', optional: true, multiline: true },
        ],
      },
      morePhotos('Extra photos shown on the package page, below the main photo.'),
      { kind: 'checkbox', name: 'show_on_home', label: 'Show on home page', help: 'Also shows this package in “Curated Travel Packages” on the home page.' },
      showOnWebsite,
    ],
  },
  {
    key: 'services',
    slugFrom: 'title',
    table: 'services',
    label: 'Services',
    singular: 'service',
    titleColumn: 'title',
    orderColumn: 'sort_order',
    listColumns: [{ column: 'tag_label', label: 'Tag' }],
    publicPath: '/services',
    imageColumn: 'image',
    defaults: { is_published: false, show_on_home: false, show_on_services_page: true, home_sort_order: 100 },
    // Filled in on save: slug, image description, the tag on the card, the "Book Now" and
    // "Enquire" buttons, order (auto-fill.ts). The home page cards keep their own settings.
    fields: [
      { kind: 'text', name: 'title', label: 'Title', required: true, requiredMessage: 'Please add a title', max: 160, placeholder: 'e.g. Airport Transfers' },
      photo(),
      { kind: 'textarea', name: 'summary', label: 'Short description', required: true, requiredMessage: 'Please add a short description', rows: 3, max: 1000, help: 'Two or three lines shown on the service card.' },
      {
        kind: 'tags',
        name: 'categories',
        label: 'Category',
        required: true,
        requiredMessage: 'Please choose at least one category',
        options: opts(['taxi', 'Taxi'], ['tours', 'Tours'], ['group', 'Group travel']),
        help: 'Decides which filter shows this service on the Services page. You can tick more than one.',
      },
      moreDetails,
      { kind: 'list', name: 'points', label: 'Key points', addLabel: 'Add a point', max: 200, help: 'Short points shown with a tick on the card, e.g. "24/7 airport pickups".' },
      { kind: 'textarea', name: 'description', label: 'Full description', rows: 6, help: 'Saved with the service for later use: the website has no separate page for each service yet.' },
      morePhotos('Saved with the service for later use: the website has no separate page for each service yet.'),
      showOnWebsite,
    ],
  },
  {
    key: 'gallery',
    table: 'gallery_items',
    label: 'Gallery',
    singular: 'gallery photo',
    titleColumn: 'title',
    orderColumn: 'sort_order',
    listColumns: [{ column: 'category', label: 'Category' }],
    publicPath: '/#gallery',
    imageColumn: 'image',
    defaults: { is_published: false, show_in_home_carousel: false },
    // Filled in on save: order (last). The category is not shown on the website: it stays as stored.
    fields: [
      photo('Any shape works: the Gallery page shows the whole photo.'),
      moreDetails,
      { kind: 'text', name: 'title', label: 'Title', max: 120, placeholder: 'e.g. Ooty lake', help: 'Shown on the photo.' },
      { kind: 'textarea', name: 'caption', label: 'Caption', rows: 2, max: 500, help: 'A longer description, shown when a visitor opens the photo.' },
      { kind: 'checkbox', name: 'show_in_home_carousel', label: 'Featured on home page', help: 'Also shows this photo in the home page gallery. The Gallery page shows every photo that is on the website.' },
      showOnWebsite,
    ],
  },
  {
    key: 'testimonials',
    table: 'testimonials',
    label: 'Customer reviews',
    singular: 'review',
    titleColumn: 'name',
    orderColumn: 'sort_order',
    listColumns: [
      { column: 'city', label: 'City' },
      { column: 'rating', label: 'Stars' },
    ],
    publicPath: '/#reviews',
    imageColumn: 'avatar',
    defaults: { is_published: false, rating: 5 },
    // Filled in on save: order (last).
    fields: [
      { kind: 'text', name: 'name', label: 'Customer name', required: true, requiredMessage: "Please add the customer's name", max: 80 },
      { kind: 'number', name: 'rating', label: 'Stars (1 to 5)', required: true, requiredMessage: 'Please add a star rating from 1 to 5', integer: true, min: 1, max: 5 },
      { kind: 'textarea', name: 'text', label: 'Review', required: true, requiredMessage: 'Please add the review text', rows: 5, max: 1200 },
      moreDetails,
      { kind: 'text', name: 'city', label: 'City', max: 80, placeholder: 'e.g. Chennai' },
      { kind: 'image', name: 'avatar', label: 'Photo of the customer', help: 'A small square photo. Without one, the first letter of their name is shown.' },
      { ...showOnWebsite, help: 'Shown in “What Our Customers Say” on the home page.' },
    ],
  },
  {
    key: 'destinations',
    slugFrom: 'name',
    table: 'places',
    label: 'Destinations',
    singular: 'destination',
    titleColumn: 'name',
    orderColumn: 'sort_order',
    listColumns: [{ column: 'kicker', label: 'Caption' }],
    publicPath: '/destinations',
    imageColumn: 'image',
    defaults: { is_published: false, is_featured: false },
    // Filled in on save: slug, image description, the home collage subtitle (from the caption),
    // the "View Packages" and "Enquire" buttons, orders (auto-fill.ts).
    fields: [
      { kind: 'text', name: 'name', label: 'Name', required: true, requiredMessage: 'Please add a name', max: 120, placeholder: 'e.g. Yercaud' },
      photo(),
      { kind: 'textarea', name: 'summary', label: 'Short description', required: true, requiredMessage: 'Please add a short description', rows: 3, max: 1000, help: 'Two or three lines shown on the destination card.' },
      {
        kind: 'tags',
        name: 'categories',
        label: 'Category',
        required: true,
        requiredMessage: 'Please choose at least one category',
        options: opts(['hills', 'Hill stations'], ['sacred', 'Temples & heritage'], ['coastal', 'Coastal & cities']),
        help: 'Decides which filter shows this place on the Destinations page. You can tick more than one.',
      },
      moreDetails,
      { kind: 'text', name: 'kicker', label: 'Caption', max: 160, placeholder: 'e.g. Queen of Hills • Nilgiris', help: 'A short line shown above the name. The part before “•” is also shown on the home page.' },
      { kind: 'checkbox', name: 'is_featured', label: 'Featured place', help: 'Shows this place in “Top Destinations” on the home page and first on the Destinations page.' },
      { kind: 'textarea', name: 'description', label: 'Full description', rows: 6, help: 'Saved with the destination for later use: the website has no separate page for each destination yet.' },
      morePhotos('Saved with the destination for later use: the website has no separate page for each destination yet.'),
      showOnWebsite,
    ],
  },
];

export function getCollection(key: string): CollectionDef | undefined {
  return COLLECTIONS.find((c) => c.key === key);
}

// ---------------------------------------------------------------------------------------------
// Singletons
// ---------------------------------------------------------------------------------------------
// The Home hero has its own editor (components/admin/HeroEditor.tsx); its rules are in lib/hero.ts.

export const CONTACT_INFO_FIELDS: Field[] = [
  {
    kind: 'rows',
    name: 'phones',
    label: 'Phone numbers',
    required: true,
    requiredMessage: 'Please add at least one phone number',
    addLabel: 'Add a phone number',
    keys: [
      { key: 'display', label: 'Phone number', placeholder: 'e.g. +91 89402 62025' },
      { key: 'tel', label: 'Number to dial', digitsFrom: 'display', pattern: '^\\+?[0-9]{6,15}$', patternMessage: 'the number to dial can only have digits (and a + at the start).', placeholder: 'Leave empty to use the number above' },
    ],
    help: 'The first two numbers also appear at the top of every page.',
  },
  {
    kind: 'text',
    name: 'whatsapp_number',
    label: 'WhatsApp number',
    required: true,
    requiredMessage: 'Please add the WhatsApp number',
    max: 20,
    pattern: '^[1-9][0-9]{7,14}$',
    patternMessage: 'Please use digits only, starting with the country code, e.g. 918940262025.',
    help: 'Digits only, starting with the country code (91 for India). Every WhatsApp button on the website uses it.',
  },
  { kind: 'email', name: 'email', label: 'Email', required: true, requiredMessage: 'Please add the email address' },
  { kind: 'text', name: 'address_line1', label: 'Address line 1', required: true, requiredMessage: 'Please add this address line', max: 200 },
  { kind: 'text', name: 'address_line2', label: 'Address line 2', required: true, requiredMessage: 'Please add this address line', max: 200 },
  { kind: 'text', name: 'address_line3', label: 'Address line 3', required: true, requiredMessage: 'Please add this address line', max: 200 },
  moreDetails,
  { kind: 'text', name: 'hours_text', label: 'Working hours', max: 200, placeholder: 'e.g. Open 24 hours, all days' },
  {
    kind: 'url',
    name: 'map_embed_url',
    label: 'Map on the Contact page',
    hosts: ['maps.google.com', 'www.google.com'],
    help: 'In Google Maps: Share → Embed a map → copy only the link inside src="…".',
  },
  { kind: 'url', name: 'map_link_url', label: 'Link to open the map', help: 'In Google Maps: Share → Copy link.' },
  { kind: 'url', name: 'social.instagram', label: 'Instagram page', placeholder: 'https://www.instagram.com/…' },
  { kind: 'url', name: 'social.facebook', label: 'Facebook page', placeholder: 'https://www.facebook.com/…' },
  { kind: 'url', name: 'social.tripo', label: 'TripO page', placeholder: 'https://…' },
  { kind: 'section', label: 'Address for Google search (optional)', help: 'Helps Google show the business correctly. Usually the same as the address above.' },
  { kind: 'text', name: 'street_address', label: 'Street', max: 200 },
  { kind: 'text', name: 'locality', label: 'City', max: 100 },
  { kind: 'text', name: 'region', label: 'State', max: 100 },
  { kind: 'text', name: 'postal_code', label: 'PIN code', max: 20 },
];

const twoCtas = (prefix: string): Field[] => [
  { kind: 'cta', name: `${prefix}.actions.0`, label: 'First button', required: true },
  { kind: 'cta', name: `${prefix}.actions.1`, label: 'Second button', required: true },
];
const smallHeading = (name: string): Field => ({ kind: 'text', name, label: 'Small heading', max: 120, help: 'The short line in capitals above the title.' });

// The top section's texts (small heading, heading, description) are edited in the Page hero card.
export const CONTACT_PAGE_FIELDS: Field[] = [
  { kind: 'section', label: 'Contact details block' },
  smallHeading('info.eyebrow'),
  { kind: 'text', name: 'info.title', label: 'Title', max: 200 },
  { kind: 'textarea', name: 'info.lead', label: 'Intro text', rows: 2, max: 600 },
  { kind: 'section', label: 'Enquiry form' },
  { kind: 'text', name: 'form.title', label: 'Form title', max: 200 },
  { kind: 'textarea', name: 'form.subtitle', label: 'Form subtitle', rows: 2, max: 600 },
  { kind: 'list', name: 'form.services', label: 'Services visitors can choose', required: true, requiredMessage: 'Please add at least one service', addLabel: 'Add a service', max: 120 },
  { kind: 'section', label: 'Map block' },
  smallHeading('map.eyebrow'),
  { kind: 'text', name: 'map.title', label: 'Title', max: 200 },
  { kind: 'text', name: 'map.map_title', label: 'Map description', max: 300, help: 'Read aloud to visitors who use a screen reader.' },
  { kind: 'section', label: 'Bottom band' },
  smallHeading('cta.eyebrow'),
  { kind: 'text', name: 'cta.title', label: 'Title', max: 200 },
  { kind: 'textarea', name: 'cta.text', label: 'Text', rows: 2, max: 600 },
  ...twoCtas('cta'),
];

/** Rows with an icon each: the icon is kept as stored (not shown); new rows get a tick. */
const iconRows = (name: string, label: string, addLabel: string, withTitle = true): Field => ({
  kind: 'rows',
  name,
  label,
  addLabel,
  keys: [
    { key: 'icon', label: 'Icon', hidden: true, default: 'fas fa-check' },
    ...(withTitle ? [{ key: 'title', label: 'Title' }] : []),
    { key: 'text', label: 'Text', multiline: withTitle },
  ],
});
const photoText = (name: string, label: string): Field => ({ kind: 'text', name, label, max: 200, help: 'A few words describing the photo, read aloud to visitors who use a screen reader.' });

export const ABOUT_PAGE_FIELDS: Field[] = [
  // The banner's image and texts, its buttons and the highlights row are edited in the Page hero card.
  { kind: 'section', label: 'Photos and badge beside the banner' },
  { kind: 'image', name: 'hero.image', label: 'Main photo' },
  photoText('hero.image_alt', 'Main photo description'),
  { kind: 'image', name: 'hero.inset_image', label: 'Small photo' },
  photoText('hero.inset_image_alt', 'Small photo description'),
  { kind: 'text', name: 'hero.badge_title', label: 'Badge line 1', max: 120 },
  { kind: 'text', name: 'hero.badge_subtitle', label: 'Badge line 2', max: 200 },
  { kind: 'section', label: 'Our story' },
  { kind: 'image', name: 'story.image', label: 'Photo' },
  photoText('story.image_alt', 'Photo description'),
  { kind: 'text', name: 'story.pill_title', label: 'Label on the photo', max: 80 },
  { kind: 'text', name: 'story.pill_subtitle', label: 'Label on the photo, second line', max: 120 },
  smallHeading('story.eyebrow'),
  { kind: 'text', name: 'story.title', label: 'Title', max: 200 },
  { kind: 'list', name: 'story.paragraphs', label: 'Paragraphs', multiline: true, addLabel: 'Add a paragraph', max: 3000 },
  ...twoCtas('story'),
  { kind: 'section', label: 'Vision & mission' },
  smallHeading('purpose.eyebrow'),
  { kind: 'text', name: 'purpose.title', label: 'Title', max: 200 },
  { kind: 'textarea', name: 'purpose.lead', label: 'Intro text', rows: 2, max: 600 },
  iconRows('purpose.panels', 'Panels', 'Add a panel'),
  { kind: 'section', label: 'Why choose us' },
  smallHeading('why.eyebrow'),
  { kind: 'text', name: 'why.title', label: 'Title', max: 200 },
  { kind: 'textarea', name: 'why.lead', label: 'Intro text', rows: 2, max: 600 },
  iconRows('why.pillars', 'Reasons', 'Add a reason'),
  {
    kind: 'rows',
    name: 'why.commitments',
    label: 'Promises',
    addLabel: 'Add a promise',
    keys: [
      { key: 'kicker', label: 'Small label', placeholder: 'e.g. Promise 01' },
      { key: 'title', label: 'Title' },
      { key: 'text', label: 'Text', multiline: true },
    ],
  },
  { kind: 'section', label: 'Bottom band' },
  smallHeading('cta.eyebrow'),
  { kind: 'text', name: 'cta.title', label: 'Title', max: 200 },
  { kind: 'textarea', name: 'cta.text', label: 'Text', rows: 2, max: 600, help: 'Write {phone} where the first phone number should appear.' },
  ...twoCtas('cta'),
];

// Not used by an admin page at present (kept, in the same simple style, for the home "About us" block).
export const HOME_ABOUT_FIELDS: Field[] = [
  { kind: 'image', name: 'image', label: 'Photo' },
  photoText('image_alt', 'Photo description'),
  smallHeading('eyebrow'),
  { kind: 'textarea', name: 'heading', label: 'Heading', rows: 2, max: 200, help: 'A new line starts a new line on the page.' },
  { kind: 'list', name: 'paragraphs', label: 'Paragraphs', multiline: true, addLabel: 'Add a paragraph', max: 3000 },
  iconRows('pillars', 'Highlights', 'Add a highlight', false),
  { kind: 'text', name: 'link_label', label: 'Link text', max: 60 },
];

export const STATS_FIELDS: Field[] = [
  {
    kind: 'rows',
    name: 'items',
    label: 'Numbers',
    required: true,
    requiredMessage: 'Please add at least one number',
    addLabel: 'Add a number',
    keys: [
      { key: 'value', label: 'Number', number: true, narrow: true },
      { key: 'suffix', label: 'After the number', optional: true, placeholder: 'e.g. +' },
      { key: 'label', label: 'Label', placeholder: 'e.g. Cities Covered' },
    ],
    help: 'Shown on the home and About pages.',
  },
];

/** page_content documents the CMS edits, by key. Stats are stored as a bare array. */
export const PAGE_DOCS = {
  about: { label: 'About page', fields: ABOUT_PAGE_FIELDS },
  home_about: { label: 'Home page "About us" block', fields: HOME_ABOUT_FIELDS },
  stats: { label: 'Statistics strip', fields: STATS_FIELDS },
  contact: { label: 'Contact page texts', fields: CONTACT_PAGE_FIELDS },
} as const;
export type PageDocKey = keyof typeof PAGE_DOCS;
