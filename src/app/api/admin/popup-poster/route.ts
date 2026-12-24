import { revalidateTag } from 'next/cache';
import { json, requireAdminApi } from '@/lib/admin/api';
import { POPUP_POSTER_TAG, normalizePopupPoster, parsePopupPosterInput } from '@/lib/popup-poster';

export const dynamic = 'force-dynamic';

const MIGRATION = 'The database needs an update first: run supabase/migrations/20261224000000_popup_poster.sql in the Supabase SQL Editor.';

/** Saves the pop-up poster (admin only). Body: JSON PopupPosterInput. Validated here, again by the table's constraints. */
export async function PUT(request: Request) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return json({ ok: false, message: 'Invalid request.' }, 400);
  }
  const { data, errors } = parsePopupPosterInput(input);
  if (Object.keys(errors).length) return json({ ok: false, message: 'Please fix the highlighted fields.', errors }, 400);

  const { data: row, error } = await admin.db
    .from('popup_poster')
    .upsert({ id: 1, ...data })
    .select('*')
    .single();
  if (error) {
    console.error('[admin] popup poster save failed:', error.message);
    const missing = /does not exist|schema cache/i.test(error.message);
    return json({ ok: false, message: missing ? MIGRATION : 'The pop-up poster could not be saved. Please try again.' }, 500);
  }
  // Every public page reads the poster under this tag, so all of them are renewed.
  revalidateTag(POPUP_POSTER_TAG);
  return json({ ok: true, message: data.enabled ? 'Saved. The website is updated.' : 'Saved. The pop-up is switched off.', poster: normalizePopupPoster(row) });
}
