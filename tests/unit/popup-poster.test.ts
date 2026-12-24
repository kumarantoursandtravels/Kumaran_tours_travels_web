import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPosterCurrent, isPosterLink, normalizePopupPoster, parsePopupPosterInput, type PopupPoster } from '../../src/lib/popup-poster';

const valid = {
  enabled: true,
  image_url: 'https://x.supabase.co/storage/v1/object/public/media/uploads/a.webp',
  mobile_image_url: null,
  link_url: '',
  show_on: 'home',
  frequency: 'once_per_session',
  delay_seconds: '2',
  start_date: '',
  end_date: '',
};

test('a missing row is switched off, with the defaults', () => {
  const p = normalizePopupPoster(null);
  assert.equal(p.enabled, false);
  assert.equal(p.show_on, 'home');
  assert.equal(p.frequency, 'once_per_session');
  assert.equal(p.delay_seconds, 2);
  assert.equal(p.image_alt, 'Special offer from Kumaran Elite Travels');
});

test('valid input: empty optional fields become null', () => {
  const { data, errors } = parsePopupPosterInput(valid);
  assert.deepEqual(errors, {});
  assert.equal(data.link_url, null);
  assert.equal(data.start_date, null);
  assert.equal(data.delay_seconds, 2);
});

test('an image is required only when switched on', () => {
  assert.ok(parsePopupPosterInput({ ...valid, image_url: '' }).errors.image_url);
  assert.deepEqual(parsePopupPosterInput({ ...valid, enabled: false, image_url: '' }).errors, {});
  assert.ok(parsePopupPosterInput({ ...valid, image_url: 'javascript:alert(1)' }).errors.image_url);
});

test('links: pages of the site, web addresses and WhatsApp links only', () => {
  for (const ok of ['/packages', '/packages/navagraha?x=1#top', 'https://example.com', 'https://wa.me/918940262025?text=Hi%20there']) assert.ok(isPosterLink(ok), ok);
  for (const bad of ['packages', '//evil.example', 'javascript:alert(1)', 'www.example.com', 'https://', 'https://a b.com', 'https://nodot', '/a"b']) assert.ok(!isPosterLink(bad), bad);
  assert.ok(parsePopupPosterInput({ ...valid, link_url: 'packages' }).errors.link_url);
});

test('dates: real days, the end not before the start', () => {
  assert.ok(parsePopupPosterInput({ ...valid, start_date: '2026-12-25', end_date: '2026-12-24' }).errors.end_date);
  assert.deepEqual(parsePopupPosterInput({ ...valid, start_date: '2026-12-25', end_date: '2026-12-25' }).errors, {});
  assert.ok(parsePopupPosterInput({ ...valid, start_date: '2026-02-30' }).errors.start_date);
});

test('delay: whole seconds, 0 to 30, empty means 2', () => {
  assert.equal(parsePopupPosterInput({ ...valid, delay_seconds: '' }).data.delay_seconds, 2);
  assert.equal(parsePopupPosterInput({ ...valid, delay_seconds: 0 }).data.delay_seconds, 0);
  for (const bad of ['-1', '31', '1.5', 'x']) assert.ok(parsePopupPosterInput({ ...valid, delay_seconds: bad }).errors.delay_seconds, bad);
});

test('unknown choices are refused', () => {
  const { errors } = parsePopupPosterInput({ ...valid, show_on: 'admin', frequency: 'always' });
  assert.ok(errors.show_on && errors.frequency);
});

test('current: on, with an image, until the end of the end date', () => {
  const p: PopupPoster = normalizePopupPoster({ ...valid, end_date: '2026-12-24' });
  assert.equal(isPosterCurrent(p, '2026-12-24'), true);
  assert.equal(isPosterCurrent(p, '2026-12-25'), false);
  assert.ok(!isPosterCurrent({ ...p, enabled: false }, '2026-12-24'));
  assert.ok(!isPosterCurrent({ ...p, image_url: null }, '2026-12-24'));
  assert.ok(!isPosterCurrent(null, '2026-12-24'));
});
