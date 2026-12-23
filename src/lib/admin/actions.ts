'use server';
/**
 * Admin server actions for the website's content (signing in: auth-actions.ts, the Account page:
 * account-actions.ts). Every action:
 *   1. calls requireAdmin() (validated session + admin_users membership),
 *   2. validates input on the server (parseForm / explicit checks),
 *   3. writes with the admin's own Supabase session, so RLS enforces admin-only writes again,
 *   4. invalidates the cached public content so the website updates immediately.
 * Next.js rejects server-action POSTs whose Origin does not match the host (CSRF protection),
 * and so does the middleware.
 */
import { redirect } from 'next/navigation';
import { revalidatePath, revalidateTag } from 'next/cache';
import { CONTENT_TAG } from '../content';
import { requireAdmin } from './auth';
import { applyFields, parseForm, submittedValues, type Field, type FieldErrors, type FormValues } from './fields';
import { CONTACT_INFO_FIELDS, PAGE_DOCS, getCollection, type PageDocKey } from './schema';
import { isMediaPath, MEDIA_BUCKET } from './media';
import { SERVICE_LINK_ERROR, isValidServiceLink } from '../service-links';
import { storeImage } from './store-image';
import { FIRST_ORDER_COLUMNS, ORDER_COLUMNS, autoFill, slugify, uniqueSlug } from './auto-fill';

export interface ActionState {
  ok?: boolean;
  message?: string;
  errors?: FieldErrors;
  values?: FormValues;
  /** Changes on every response so the form re-mounts with fresh values. */
  nonce?: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function publicContentChanged(key?: string) {
  revalidateTag(CONTENT_TAG);
  // Packages: also drop the cached pages that list them (Home, /packages and every
  // /packages/<slug>), so an added, edited, hidden or deleted package shows at once.
  if (key === 'packages') {
    revalidatePath('/');
    revalidatePath('/packages', 'layout');
  }
}

function invalid(fields: Field[], form: FormData, errors: FieldErrors): ActionState {
  return { ok: false, message: 'Some details are missing or need a change. Please check the fields marked in red.', errors, values: submittedValues(fields, form), nonce: Date.now() };
}

function dbFailure(fields: Field[], form: FormData, error: { code?: string; message: string }): ActionState {
  if (error.code === '23505') return { ok: false, message: 'Another item already uses this name. Please try a slightly different name.', values: submittedValues(fields, form), nonce: Date.now() };
  console.error('[admin] database error:', error.message);
  return { ok: false, message: 'The change could not be saved. Please try again.', values: submittedValues(fields, form), nonce: Date.now() };
}

// ---------------------------------------------------------------------------------------------
// Collections (vehicles, packages, services, gallery, destinations)
// ---------------------------------------------------------------------------------------------
export async function saveCollectionItem(key: string, id: string | null, _prev: ActionState, form: FormData): Promise<ActionState> {
  const { db } = await requireAdmin();
  const def = getCollection(key);
  if (!def || (id !== null && !UUID.test(id))) return { ok: false, message: 'Unknown item.' };

  // Edit: the stored record (a select field may keep its current custom value; values filled in
  // automatically follow the change only while they are still the automatic ones).
  let old: Record<string, unknown> | null = null;
  if (id) {
    const { data: row, error } = await db.from(def.table).select('*').eq('id', id).maybeSingle();
    if (error) return dbFailure(def.fields, form, error);
    if (!row) return { ok: false, message: 'This item no longer exists (or you are not allowed to edit it).' };
    old = row as Record<string, unknown>;
  }

  const { data, errors } = parseForm(def.fields, form, old);
  if (Object.keys(errors).length) return invalid(def.fields, form, errors);

  // Services: the Home card link must lead to an existing page or section (empty = /services).
  if (key === 'services' && typeof data.home_link === 'string' && data.home_link.trim()) {
    const [pkgs, svcs] = await Promise.all([
      db.from('packages').select('slug').eq('is_published', true),
      db.from('services').select('id, slug').eq('is_published', true).eq('show_on_services_page', true),
    ]);
    if (pkgs.error || svcs.error) return dbFailure(def.fields, form, (pkgs.error ?? svcs.error)!);
    // This service as submitted (its own slug or visibility may be changing).
    const sectionSlugs = (svcs.data ?? []).filter((s) => s.id !== id).map((s) => String(s.slug));
    if (data.is_published === true && data.show_on_services_page === true && typeof data.slug === 'string') sectionSlugs.push(data.slug);
    if (!isValidServiceLink(data.home_link, { packageSlugs: (pkgs.data ?? []).map((p) => String(p.slug)), serviceSectionSlugs: sectionSlugs })) {
      return invalid(def.fields, form, { home_link: SERVICE_LINK_ERROR });
    }
  }

  if (id) {
    // Only the fields on the form, plus automatic values that follow them (lib/admin/auto-fill.ts).
    const { data: updated, error } = await db.from(def.table).update({ ...data, ...autoFill({ key, data, old }) }).eq('id', id).select('id');
    if (error) return dbFailure(def.fields, form, error);
    if (!updated?.length) return { ok: false, message: 'This item no longer exists (or you are not allowed to edit it).' };
    publicContentChanged(key);
    revalidatePath(`/admin/${key}`, 'layout');
    return { ok: true, message: data.is_published === false ? 'Saved. This item is hidden from the website until you turn on “Show on website”.' : 'Saved. The website is updated.', nonce: Date.now() };
  }

  // New record: last in the list (a package: first), with every automatic value and a unique
  // slug from its name.
  const maxOrder: Record<string, number> = {};
  for (const col of ORDER_COLUMNS[key] ?? []) {
    const { data: top, error } = await db.from(def.table).select(col).order(col, { ascending: false }).limit(1);
    if (error) return dbFailure(def.fields, form, error);
    maxOrder[col] = Number((top?.[0] as unknown as Record<string, unknown> | undefined)?.[col]) || 0;
  }
  const minOrder: Record<string, number> = {};
  for (const col of FIRST_ORDER_COLUMNS[key] ?? []) {
    const { data: low, error } = await db.from(def.table).select(col).order(col, { ascending: true }).limit(1);
    if (error) return dbFailure(def.fields, form, error);
    const lowest = Number((low?.[0] as unknown as Record<string, unknown> | undefined)?.[col]);
    if (low?.length && Number.isFinite(lowest)) minOrder[col] = lowest;
  }
  const row = { ...def.defaults, ...data, ...autoFill({ key, data, old: null, maxOrder, minOrder }) };
  let created: { id: string } | null = null;
  for (let attempt = 0; attempt < 2 && !created; attempt++) {
    if (def.slugFrom && !data.slug) {
      const base = slugify(String(data[def.slugFrom] ?? ''), def.singular.replace(/\s+/g, '-'));
      const { data: taken, error } = await db.from(def.table).select('slug').like('slug', `${base}%`);
      if (error) return dbFailure(def.fields, form, error);
      row.slug = uniqueSlug(base, (taken ?? []).map((r) => String((r as { slug: unknown }).slug)));
    }
    const res = await db.from(def.table).insert(row).select('id').single();
    // Another item took the same slug a moment ago: pick the next free one once more.
    if (res.error?.code === '23505' && def.slugFrom && !data.slug && attempt === 0) continue;
    if (res.error) return dbFailure(def.fields, form, res.error);
    created = res.data as { id: string };
  }
  if (!created) return { ok: false, message: 'The change could not be saved. Please try again.', values: submittedValues(def.fields, form), nonce: Date.now() };
  publicContentChanged(key);
  revalidatePath(`/admin/${key}`, 'layout');
  redirect(`/admin/${key}/${created.id}?saved=1`);
}

export async function deleteCollectionItem(key: string, id: string): Promise<void> {
  const { db } = await requireAdmin();
  const def = getCollection(key);
  if (!def || !UUID.test(id)) throw new Error('Unknown item.');
  const { error } = await db.from(def.table).delete().eq('id', id);
  if (error) throw new Error('The item could not be deleted.');
  publicContentChanged(key);
  revalidatePath(`/admin/${key}`, 'layout');
  redirect(`/admin/${key}?deleted=1`);
}

export async function setPublished(key: string, id: string, value: boolean): Promise<void> {
  const { db } = await requireAdmin();
  const def = getCollection(key);
  if (!def || !UUID.test(id)) throw new Error('Unknown item.');
  const { error } = await db.from(def.table).update({ is_published: value }).eq('id', id);
  if (error) throw new Error('Could not change the published status.');
  publicContentChanged(key);
  revalidatePath(`/admin/${key}`, 'layout');
}

// ---------------------------------------------------------------------------------------------
// Single-row settings (contact details). The hero is saved through /api/admin/hero.
// ---------------------------------------------------------------------------------------------
const SINGLETONS = {
  contact_info: { table: 'contact_info', fields: CONTACT_INFO_FIELDS, path: '/admin/contact' },
} as const;
export type SingletonKey = keyof typeof SINGLETONS;

export async function saveSingleton(key: SingletonKey, _prev: ActionState, form: FormData): Promise<ActionState> {
  const { db } = await requireAdmin();
  const def = SINGLETONS[key];
  if (!def) return { ok: false, message: 'Unknown settings.' };
  const { data, errors } = parseForm(def.fields, form);
  if (Object.keys(errors).length) return invalid(def.fields, form, errors);

  // contact_info.social is a JSON column edited as three fields: keep any other keys in it.
  let row: Record<string, unknown> = data;
  if (key === 'contact_info') {
    const { data: current } = await db.from(def.table).select('social').eq('id', 1).maybeSingle();
    row = { ...data, social: { ...((current?.social as object) ?? {}), ...(data.social as object) } };
  }
  const { error } = await db.from(def.table).upsert({ id: 1, ...row });
  if (error) return dbFailure(def.fields, form, error);
  publicContentChanged();
  revalidatePath(def.path);
  return { ok: true, message: 'Saved. The website is updated.', nonce: Date.now() };
}

// ---------------------------------------------------------------------------------------------
// page_content documents (About page, home "About" block, stats strip, Contact page texts)
// ---------------------------------------------------------------------------------------------
export async function savePageDoc(key: PageDocKey, returnPath: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const { db } = await requireAdmin();
  const def = PAGE_DOCS[key];
  if (!def) return { ok: false, message: 'Unknown page.' };
  const fields = def.fields as unknown as Field[];
  const { data, errors } = parseForm(fields, form);
  if (Object.keys(errors).length) return invalid(fields, form, errors);

  const { data: current, error: readError } = await db.from('page_content').select('data').eq('key', key).maybeSingle();
  if (readError) return dbFailure(fields, form, readError);
  // Stats are stored as a bare array; the form edits it as "items".
  const next = key === 'stats' ? data.items : applyFields(current?.data, fields, data);
  const { error } = await db.from('page_content').upsert({ key, data: next });
  if (error) return dbFailure(fields, form, error);
  publicContentChanged();
  revalidatePath(returnPath);
  return { ok: true, message: 'Saved. The website is updated.', nonce: Date.now() };
}

// ---------------------------------------------------------------------------------------------
// Images (Supabase Storage bucket "media"; bucket policies also allow admin writes only)
// ---------------------------------------------------------------------------------------------
export interface UploadResult {
  url?: string;
  error?: string;
}

export async function uploadImage(form: FormData): Promise<UploadResult> {
  const { db } = await requireAdmin();
  const result = await storeImage(db, form.get('file'));
  if (result.error !== undefined) return { error: result.error };
  revalidatePath('/admin/media');
  return { url: result.url };
}

const CONTENT_TABLES = ['contact_info', 'hero_section', 'announcement_bar', 'page_content', 'seo_meta', 'services', 'packages', 'vehicles', 'places', 'gallery_items', 'testimonials'];

/** Tables whose content mentions the URL (an image still in use must not be deleted). */
async function findImageUsage(db: Awaited<ReturnType<typeof requireAdmin>>['db'], url: string): Promise<string[]> {
  const results = await Promise.all(CONTENT_TABLES.map((t) => db.from(t).select('*')));
  const used: string[] = [];
  results.forEach((r, i) => {
    if (r.error) throw new Error(`Could not check ${CONTENT_TABLES[i]}: ${r.error.message}`);
    if (JSON.stringify(r.data).includes(url)) used.push(CONTENT_TABLES[i]);
  });
  return used;
}

export async function deleteImage(path: string): Promise<void> {
  const { db } = await requireAdmin();
  if (!isMediaPath(path)) throw new Error('Invalid file.');
  const url = db.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
  const used = await findImageUsage(db, url);
  if (used.length) redirect(`/admin/media?inuse=${encodeURIComponent(path)}`);
  const { error } = await db.storage.from(MEDIA_BUCKET).remove([path]);
  if (error) throw new Error('The image could not be deleted.');
  revalidatePath('/admin/media');
  redirect('/admin/media?deleted=1');
}
