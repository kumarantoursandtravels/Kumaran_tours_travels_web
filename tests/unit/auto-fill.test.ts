import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoFill, slugify, uniqueSlug } from '../../src/lib/admin/auto-fill';
import { parseForm, submittedValues, toFormValues, type Field } from '../../src/lib/admin/fields';
import { packages, places, services, vehicles } from '../../src/content/seed-data';

/** FormData-like object; arrays are repeated fields. */
function form(values: Record<string, string | string[]>) {
  const map = new Map(Object.entries(values).map(([k, v]) => [k, Array.isArray(v) ? v : [v]]));
  return { get: (k: string) => map.get(k)?.[0] ?? null, getAll: (k: string) => map.get(k) ?? [] };
}

test('slugs: lowercase words with hyphens; unique with -2, -3', () => {
  assert.equal(slugify('Toyota Innova Crysta (7+1)'), 'toyota-innova-crysta-7-1');
  assert.equal(slugify('Rameswaram & Madurai Darshan'), 'rameswaram-and-madurai-darshan');
  assert.equal(slugify('Café Ooty'), 'cafe-ooty');
  assert.equal(slugify('!!!', 'vehicle'), 'vehicle');
  assert.ok(slugify('x'.repeat(200)).length <= 80);
  assert.equal(uniqueSlug('ooty', ['munnar']), 'ooty');
  assert.equal(uniqueSlug('ooty', ['ooty']), 'ooty-2');
  assert.equal(uniqueSlug('ooty', ['ooty', 'ooty-2', 'ooty-3']), 'ooty-4');
});

test('new vehicle: pills, buttons, WhatsApp text, home tile and order are filled in', () => {
  const out = autoFill({ key: 'vehicles', data: { name: 'Force Urbania', seats: 12, category_label: 'Tempo & Group Bus', show_on_home: true }, old: null, maxOrder: { sort_order: 5, home_sort_order: 4 } });
  assert.equal(out.category, 'group');
  assert.equal(out.image_alt, 'Force Urbania');
  assert.deepEqual(out.specs, [{ icon: 'fas fa-user', text: '12 Seats' }]);
  assert.equal(out.book_label, 'Book Force Urbania');
  assert.match(String(out.whatsapp_message), /book the Force Urbania/);
  assert.equal(out.home_seats_label, '12 Seater');
  assert.deepEqual(out.secondary_cta, { label: 'Book Form', href: '/booking' });
  assert.equal(out.sort_order, 15);
  assert.equal(out.home_sort_order, 14);
});

test('editing an existing (seeded) record never touches its custom hidden values', () => {
  for (const [key, rows, title] of [
    ['vehicles', vehicles, 'name'],
    ['packages', packages, 'title'],
    ['services', services, 'title'],
    ['destinations', places, 'name'],
  ] as const) {
    for (const row of rows as unknown as Record<string, unknown>[]) {
      // Same values re-saved: nothing extra changes.
      assert.deepEqual(autoFill({ key, data: { [title]: row[title] }, old: row }), {}, `${key}/${row.slug}`);
      // A new name: custom image descriptions, pills, badges and buttons stay as they are.
      const out = autoFill({ key, data: { [title]: `${row[title]} New` }, old: row });
      for (const col of ['specs', 'meta', 'secondary_cta', 'primary_cta', 'tag_label', 'category_label'])
        assert.ok(!(col in out), `${key}/${row.slug}: ${col} changed`);
      // A text may follow the new name only when it was exactly the automatic text for the old one
      // (e.g. "Book Maruti Swift"), never when it was written by hand.
      for (const [col, value] of Object.entries(out)) {
        assert.ok(['book_label', 'whatsapp_message', 'enquire_message', 'image_alt'].includes(col), `${key}/${row.slug}: ${col} changed`);
        assert.equal(value, String(row[col]).replace(String(row[title]), `${row[title]} New`), `${key}/${row.slug}: ${col}`);
      }
    }
  }
});

test('editing a record made with the short form: automatic values follow the change', () => {
  const data = { name: 'Swift Dzire', seats: 4, category_label: 'Sedan', show_on_home: false };
  const created = { ...data, ...autoFill({ key: 'vehicles', data, old: null }) };
  const out = autoFill({ key: 'vehicles', data: { name: 'Swift Dzire Tour', seats: 5, category_label: 'SUV' }, old: created });
  assert.equal(out.image_alt, 'Swift Dzire Tour');
  assert.deepEqual(out.specs, [{ icon: 'fas fa-user', text: '5 Seats' }]);
  assert.equal(out.home_seats_label, '5 Seater');
  assert.equal(out.category, 'suv');
  assert.equal(out.book_label, 'Book Swift Dzire Tour');
  // Never on edit: slug, order, buttons set once.
  for (const col of ['slug', 'sort_order', 'home_sort_order', 'secondary_cta']) assert.ok(!(col in out), col);
});

test('turning on the home tile of an old vehicle without seats text fills it', () => {
  const swift = vehicles.find((v) => v.slug === 'maruti-swift')! as unknown as Record<string, unknown>;
  assert.equal(swift.home_seats_label, null);
  assert.deepEqual(autoFill({ key: 'vehicles', data: { show_on_home: true }, old: swift }), { home_seats_label: '5 Seater' });
  assert.deepEqual(autoFill({ key: 'vehicles', data: { show_on_home: false }, old: swift }), {});
});

test('new package, service and destination get the default badges and buttons', () => {
  const p = autoFill({ key: 'packages', data: { title: 'Yercaud Weekend', category: 'hills', duration_label: '2 Days / 1 Night' }, old: null });
  assert.equal(p.category_label, 'Hill Station');
  assert.deepEqual(p.meta, [{ icon: 'fas fa-tag', text: 'Hill Station' }, { icon: 'fas fa-car', text: 'Flexible Group Size' }]);
  assert.equal(p.enquire_service, 'Tour Package');
  assert.equal(p.enquire_message, 'Enquiry for Yercaud Weekend (2 Days / 1 Night)');
  assert.ok(!('seo_title' in p), 'SEO is built from title, summary and photo when the page is rendered');

  const s = autoFill({ key: 'services', data: { title: 'Wedding Cars', categories: ['group', 'taxi'] }, old: null });
  assert.equal(s.tag_label, 'Corporate & Groups');
  assert.deepEqual(s.primary_cta, { label: 'Book Now', href: '/booking' });
  assert.deepEqual(s.secondary_cta, { label: 'Enquire', enquire: { service: 'Tourist Bus / Tempo Traveller', message: 'I would like to know more about Wedding Cars.' } });

  const d = autoFill({ key: 'destinations', data: { name: 'Yercaud', kicker: 'Jewel of the South • Shevaroys' }, old: null });
  assert.equal(d.tagline, 'Jewel of the South');
  assert.deepEqual(d.primary_cta, { label: 'View Packages', href: '/packages' });
  assert.deepEqual(d.secondary_cta, { label: 'Enquire', enquire: { service: 'Round Trip / Outstation', message: 'I would like to plan a trip to Yercaud.' } });
});

test('list, rows and photos: parsed from repeated fields, blank rows ignored, round trip', () => {
  const fields: Field[] = [
    { kind: 'list', name: 'features', label: 'Features' },
    { kind: 'images', name: 'gallery', label: 'More photos' },
    {
      kind: 'rows',
      name: 'itinerary',
      label: 'Day-wise plan',
      keys: [
        { key: 'day', label: 'Day', number: true },
        { key: 'title', label: 'Title' },
        { key: 'description', label: 'Description', optional: true, multiline: true },
      ],
    },
    { kind: 'rows', name: 'panels', label: 'Panels', keys: [{ key: 'icon', label: 'Icon', hidden: true, default: 'fas fa-check' }, { key: 'title', label: 'Title' }] },
    { kind: 'rows', name: 'phones', label: 'Phones', keys: [{ key: 'display', label: 'Shown as' }, { key: 'tel', label: 'Dial', digitsFrom: 'display' }] },
  ];
  const f = form({
    features: [' AC ', '', 'Music system'],
    gallery: ['/assets/a.jpg', 'https://x.supabase.co/storage/v1/object/public/media/uploads/b.webp'],
    'itinerary.day': ['1', '', '2'],
    'itinerary.title': ['Arrive', '', 'Lake'],
    'itinerary.description': ['', '', 'Boat ride'],
    'panels.icon': ['fas fa-eye', ''],
    'panels.title': ['Vision', 'New'],
    'phones.display': ['+91 89402 62025'],
    'phones.tel': [''],
  });
  const { data, errors } = parseForm(fields, f);
  assert.deepEqual(errors, {});
  assert.deepEqual(data.features, ['AC', 'Music system']);
  assert.equal((data.gallery as string[]).length, 2);
  assert.deepEqual(data.itinerary, [{ day: 1, title: 'Arrive' }, { day: 2, title: 'Lake', description: 'Boat ride' }]);
  assert.deepEqual(data.panels, [{ icon: 'fas fa-eye', title: 'Vision' }, { icon: 'fas fa-check', title: 'New' }]);
  assert.deepEqual(data.phones, [{ display: '+91 89402 62025', tel: '+918940262025' }]);

  // What failed validation is shown again exactly as typed.
  const again = submittedValues(fields, f);
  assert.deepEqual(JSON.parse(String(again.features)), [' AC ', '', 'Music system']);
  // Stored values → form → same values.
  const values = toFormValues(fields, data);
  assert.deepEqual(JSON.parse(String(values.itinerary)), [{ day: '1', title: 'Arrive', description: '' }, { day: '2', title: 'Lake', description: 'Boat ride' }]);

  const bad = parseForm(fields, form({ 'itinerary.day': ['x'], 'itinerary.title': [''], gallery: ['javascript:alert(1)'] })).errors;
  assert.match(bad.itinerary, /Row 1/);
  assert.match(bad.gallery, /could not be used/);
});

test('new package goes first: lowest order - 10 (below zero if need be); others keep theirs', () => {
  assert.equal(autoFill({ key: 'packages', data: { title: 'A' }, old: null, minOrder: { sort_order: 1 } }).sort_order, -9);
  assert.equal(autoFill({ key: 'packages', data: { title: 'B' }, old: null, minOrder: { sort_order: -9 } }).sort_order, -19);
  assert.equal(autoFill({ key: 'packages', data: { title: 'C' }, old: null }).sort_order, 10, 'first package in an empty table');
  // Other collections still go last.
  assert.equal(autoFill({ key: 'services', data: { title: 'D' }, old: null, maxOrder: { sort_order: 30 } }).sort_order, 40);
  // Editing never changes the order.
  assert.ok(!('sort_order' in autoFill({ key: 'packages', data: { title: 'E' }, old: { title: 'x', sort_order: 5 } })));
});
