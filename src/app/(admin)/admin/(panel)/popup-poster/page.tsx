import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { normalizePopupPoster } from '@/lib/popup-poster';
import { PopupPosterEditor } from '@/components/admin/PopupPosterEditor';

export const metadata: Metadata = { title: 'Pop-up poster' };

export default async function PopupPosterPage() {
  const { db } = await requireAdmin();
  const { data, error } = await db.from('popup_poster').select('*').eq('id', 1).maybeSingle();
  const missing = Boolean(error && /does not exist|schema cache/i.test(error.message));
  if (error && !missing) throw new Error(`Could not load popup_poster: ${error.message}`);
  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Pop-up poster</h1>
          <p className="adm-muted">A poster that opens over the website when someone visits, for offers, festival trips and special bookings.</p>
        </div>
      </div>
      <div className="adm-card">
        {missing ? (
          <div className="adm-flash adm-flash--err" role="alert">
            The database needs an update before this page can save: run supabase/migrations/20261224000000_popup_poster.sql in the Supabase SQL Editor.
          </div>
        ) : null}
        <PopupPosterEditor initial={normalizePopupPoster(data)} />
      </div>
    </>
  );
}
