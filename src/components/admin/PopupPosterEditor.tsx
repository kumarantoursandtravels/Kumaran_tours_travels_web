'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { uploadImage } from '@/lib/admin/actions';
import { MAX_UPLOAD_BYTES } from '@/lib/admin/media';
import { DEFAULT_DELAY, MAX_DELAY, MIN_CLEAR_WIDTH, parsePopupPosterInput, type PopupPoster, type PopupPosterErrors } from '@/lib/popup-poster';
import { thumbUrl } from '@/lib/thumb';
import { prepareImage } from './prepare-image';
import { ToastRegion, useToast } from './Toast';

const WHERE = [
  { value: 'home', label: 'Home page only' },
  { value: 'all', label: 'All pages' },
] as const;
const HOW_OFTEN = [
  { value: 'once_per_session', label: 'Once per visit (each time the browser is opened)' },
  { value: 'once_per_day', label: 'Once per day' },
  { value: 'every_visit', label: 'Every time a page loads' },
] as const;

function Badge({ required }: { required?: boolean }) {
  return required ? <span className="adm-need adm-need--req">Required</span> : <span className="adm-need adm-need--opt">Optional</span>;
}

/** Help and error lines under a field; the ids are named by the field's aria-describedby. */
function Foot({ id, help, error }: { id: string; help: string; error?: string }) {
  return (
    <>
      <span className="adm-help" id={`${id}-help`}>
        {help}
      </span>
      {error ? (
        <span className="adm-error" id={`${id}-err`}>
          {error}
        </span>
      ) : null}
    </>
  );
}
const describe = (id: string, error?: string) => `${id}-help${error ? ` ${id}-err` : ''}`;

interface PosterImageProps {
  id: string;
  label: string;
  help: string;
  required?: boolean;
  value: string | null;
  error?: string;
  onChange: (url: string | null) => void;
  onBusy: (busy: boolean) => void;
}

/** Poster upload: the whole picture as preview (never cropped), its size in pixels, Upload and Remove. */
function PosterImage({ id, label, help, required, value, error, onChange, onBusy }: PosterImageProps) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  // The size of the stored file itself, not of the small preview.
  useEffect(() => {
    setSize(null);
    if (!value) return;
    const img = new Image();
    img.onload = () => setSize({ width: img.naturalWidth, height: img.naturalHeight });
    img.src = value;
    return () => {
      img.onload = null;
    };
  }, [value]);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProblem('');
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return setProblem('Use a JPG, PNG or WebP image.');
    setBusy(true);
    onBusy(true);
    try {
      const prepared = await prepareImage(file);
      if (prepared.size > MAX_UPLOAD_BYTES) setProblem('The image is larger than 5 MB.');
      else {
        const body = new FormData();
        body.set('file', prepared);
        const result = await uploadImage(body);
        if (result.error || !result.url) setProblem(result.error ?? 'Upload failed.');
        else onChange(result.url);
      }
    } catch {
      setProblem('Upload failed. Check the file and try again.');
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <div className="adm-field" role="group" aria-labelledby={`${id}-label`} aria-describedby={describe(id, error)}>
      <span className="adm-legend" id={`${id}-label`}>
        {label}
        <Badge required={required} />
      </span>
      <div className="adm-image-top">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="adm-thumb" style={{ objectFit: 'contain' }} src={thumbUrl(value)} alt="" decoding="async" />
        ) : (
          <span className="adm-thumb" aria-hidden="true" />
        )}
        <div className="adm-image-side">
          <button type="button" className={`adm-btn adm-btn--ghost adm-btn--sm${busy ? ' is-busy' : ''}`} disabled={busy} aria-describedby={describe(id, error)} onClick={() => input.current?.click()}>
            {busy ? 'Uploading…' : value ? 'Change image' : 'Upload image'}
          </button>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} hidden aria-label={label} />
          <span className="adm-help">JPG, PNG or WebP, up to 5 MB.</span>
          {value ? (
            <button type="button" className="adm-link-btn" disabled={busy} onClick={() => onChange(null)}>
              Remove
            </button>
          ) : null}
        </div>
      </div>
      {size ? (
        <span className="adm-help" data-size>
          Uploaded image: {size.width} × {size.height} px.
        </span>
      ) : null}
      {size && size.width < MIN_CLEAR_WIDTH ? (
        <span className="adm-error" role="status">
          This image is only {size.width} px wide, so it may look small or unclear. Use one at least 1000 px wide if you can.
        </span>
      ) : null}
      {problem ? (
        <span className="adm-error" role="alert">
          {problem}
        </span>
      ) : null}
      <Foot id={id} help={help} error={error} />
    </div>
  );
}

/** A small screen with the poster in it, the way the website shows it: whole, centred, on a dark page. */
function Screen({ label, src, width, height }: { label: string; src: string | null; width: number; height: number }) {
  return (
    <figure style={{ margin: 0, display: 'grid', gap: 6, justifyItems: 'center' }}>
      <div style={{ width, height, maxWidth: '100%', display: 'grid', placeItems: 'center', background: '#4d4d4d', borderRadius: 8, overflow: 'hidden' }}>
        {src ? (
          <span style={{ position: 'relative', display: 'block', lineHeight: 0 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thumbUrl(src, 640)} alt="" style={{ display: 'block', width: 'auto', height: 'auto', maxWidth: width * 0.9, maxHeight: height * 0.85 }} />
            <span
              aria-hidden="true"
              style={{ position: 'absolute', top: -7, right: -7, width: 14, height: 14, borderRadius: '50%', background: '#fff', color: '#171717', font: '700 9px/14px sans-serif', textAlign: 'center' }}
            >
              ✕
            </span>
          </span>
        ) : (
          <span style={{ color: '#fff', fontSize: 13, padding: 12, textAlign: 'center' }}>No poster yet</span>
        )}
      </div>
      <figcaption className="adm-help">{label}</figcaption>
    </figure>
  );
}

/**
 * The /admin/popup-poster form. Saved through PUT /api/admin/popup-poster (admin session +
 * same-origin check); the same rules are checked here first (lib/popup-poster.ts).
 */
export function PopupPosterEditor({ initial }: { initial: PopupPoster }) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [enabled, setEnabled] = useState(initial.enabled);
  const [image, setImage] = useState(initial.image_url);
  const [mobileImage, setMobileImage] = useState(initial.mobile_image_url);
  const [showOn, setShowOn] = useState(initial.show_on);
  const [frequency, setFrequency] = useState(initial.frequency);
  const [link, setLink] = useState(initial.link_url ?? '');
  const [startDate, setStartDate] = useState(initial.start_date ?? '');
  const [endDate, setEndDate] = useState(initial.end_date ?? '');
  const [delay, setDelay] = useState(String(initial.delay_seconds));
  const [errors, setErrors] = useState<PopupPosterErrors>({});
  const [saving, setSaving] = useState(false);
  const [uploads, setUploads] = useState(0);
  const { toast, setToast, close } = useToast();
  const onBusy = (busy: boolean) => setUploads((n) => Math.max(0, n + (busy ? 1 : -1)));

  function fail(list: PopupPosterErrors, message: string) {
    setErrors(list);
    setToast({ ok: false, text: message });
    // Bring the first problem into view once the messages have been drawn.
    requestAnimationFrame(() => formRef.current?.querySelector('[id$="-err"]')?.scrollIntoView({ block: 'center' }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const check = parsePopupPosterInput({
      enabled,
      image_url: image,
      mobile_image_url: mobileImage,
      show_on: showOn,
      frequency,
      link_url: link,
      start_date: startDate,
      end_date: endDate,
      delay_seconds: delay,
    });
    if (Object.keys(check.errors).length) return fail(check.errors, 'Not saved — please fix the highlighted fields.');
    setSaving(true);
    try {
      const res = await fetch('/api/admin/popup-poster', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(check.data) });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; errors?: PopupPosterErrors };
      if (res.ok && data.ok) {
        setErrors({});
        setLink(check.data.link_url ?? '');
        setDelay(String(check.data.delay_seconds));
        setToast({ ok: true, text: data.message ?? 'Saved.' });
      } else if (res.status === 401) {
        setToast({ ok: false, text: 'Your session has expired. Sign in again in another tab, then save.' });
      } else fail(data.errors ?? {}, data.message ?? `Not saved (${res.status}).`);
    } catch {
      setToast({ ok: false, text: 'Could not reach the server. Check your connection and try again.' });
    } finally {
      setSaving(false);
    }
  }

  const field = (key: string, label: string, required: boolean, help: string, error: string | undefined, control: (props: { id: string; 'aria-invalid'?: true; 'aria-describedby': string }) => ReactNode) => (
    <div className="adm-field">
      <label htmlFor={`${id}-${key}`}>
        {label}
        <Badge required={required} />
      </label>
      {control({ id: `${id}-${key}`, 'aria-invalid': error ? true : undefined, 'aria-describedby': describe(`${id}-${key}`, error) })}
      <Foot id={`${id}-${key}`} help={help} error={error} />
    </div>
  );

  const choices = <T extends string>(key: string, label: string, help: string, error: string | undefined, list: readonly { value: T; label: string }[], value: T, set: (v: T) => void) => (
    <fieldset className="adm-fieldset" aria-describedby={describe(`${id}-${key}`, error)}>
      <legend className="adm-legend">
        {label}
        <Badge required />
      </legend>
      {list.map((o) => (
        <label key={o.value} className="adm-check">
          <input type="radio" name={`${id}-${key}`} value={o.value} checked={value === o.value} onChange={() => set(o.value)} /> {o.label}
        </label>
      ))}
      <Foot id={`${id}-${key}`} help={help} error={error} />
    </fieldset>
  );

  return (
    <form ref={formRef} className="adm-form adm-form--simple" noValidate onSubmit={save}>
      <div className="adm-field">
        <label className="adm-check adm-switch">
          <input type="checkbox" role="switch" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} aria-describedby={describe(`${id}-on`, errors.enabled)} />{' '}
          <span>Show the pop-up on the website</span>
          <Badge required />
        </label>
        <Foot id={`${id}-on`} help="Switch on to show the poster to visitors. Switch off to hide it." error={errors.enabled} />
      </div>

      <PosterImage
        id={`${id}-image`}
        label="Poster image"
        required
        help="Upload your poster. The whole poster will be shown without cropping. Use a clear image at least 1000 px wide."
        value={image}
        error={errors.image_url}
        onChange={setImage}
        onBusy={onBusy}
      />

      {choices('where', 'Where to show', 'Choose the pages where the pop-up can open.', errors.show_on, WHERE, showOn, setShowOn)}
      {choices('often', 'How often to show', 'How often the same visitor sees the poster. After you save a change, everyone can see it again.', errors.frequency, HOW_OFTEN, frequency, setFrequency)}

      {field('link', 'Link when the poster is clicked', false, 'Leave empty if the poster only needs to be seen.', errors.link_url, (p) => (
        <input {...p} className="adm-input" value={link} onChange={(e) => setLink(e.target.value)} placeholder="/packages, https://… or https://wa.me/91…" inputMode="url" autoComplete="off" spellCheck={false} />
      ))}

      <div className="adm-fieldset-grid">
        {field('start', 'Start date', false, 'Leave empty to show it until you switch it off.', errors.start_date, (p) => (
          <input {...p} className="adm-input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        ))}
        {field('end', 'End date', false, 'The last day it is shown (India time). Leave empty to show it until you switch it off.', errors.end_date, (p) => (
          <input {...p} className="adm-input" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        ))}
      </div>

      {field('delay', 'Delay before showing', false, `Seconds to wait after the page has loaded, 0 to ${MAX_DELAY}. Leave empty for ${DEFAULT_DELAY}.`, errors.delay_seconds, (p) => (
        <input {...p} className="adm-input adm-input--narrow" type="number" min={0} max={MAX_DELAY} step={1} value={delay} onChange={(e) => setDelay(e.target.value)} />
      ))}

      <PosterImage
        id={`${id}-mobile`}
        label="Mobile version of the poster"
        help="Only needed if the poster looks too small on phones."
        value={mobileImage}
        error={errors.mobile_image_url}
        onChange={setMobileImage}
        onBusy={onBusy}
      />

      <div className="adm-field" role="group" aria-labelledby={`${id}-pv`}>
        <span className="adm-legend" id={`${id}-pv`}>
          Preview
        </span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'end' }}>
          <Screen label="Computer" src={image} width={320} height={200} />
          <Screen label="Phone" src={mobileImage ?? image} width={120} height={240} />
        </div>
        <span className="adm-help">Not on the website until you save.</span>
      </div>

      <div className="adm-actions">
        <button type="submit" className="adm-btn" disabled={saving || uploads > 0} aria-busy={saving}>
          {saving ? 'Saving…' : uploads > 0 ? 'Waiting for upload…' : 'Save pop-up poster'}
        </button>
      </div>
      <ToastRegion toast={toast} onClose={close} />
    </form>
  );
}
