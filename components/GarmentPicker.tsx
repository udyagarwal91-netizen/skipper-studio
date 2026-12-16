'use client';
import { useRef, useState } from 'react';
import { uploadPhoto } from './Uploader';
import { COVERS, MAX_GARMENT_PHOTOS } from '@/lib/config';

export type Analysis = {
  garment_type: string;
  gender: string;
  covers: string;
  category: string;
  colours: string;
  fabric: string;
  pattern: string;
  logo_text: string;
  logo_placement: string;
  waistband: string;
  details: string;
  description: string;
};
/** images[0] is the main photo; the rest are other angles of the same garment. */
export type Garment = { id: number; images: string[]; analysis: Analysis };

/** Saves the customer's corrections and current photos. Call before generating. */
export async function saveGarment(g: Garment) {
  const r = await fetch('/api/garments', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(g) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Could not save the garment details. Try again.');
}

/**
 * Upload one or more photos of a garment → AI reads the garment → customer checks and corrects the details.
 * The confirmed details are locked into every prompt and used by the quality check.
 */
export default function GarmentPicker({ value, onChange }: { value: Garment | null; onChange: (g: Garment | null) => void }) {
  const [reading, setReading] = useState(false);
  const [warn, setWarn] = useState('');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  // Uploads take a few seconds: read the latest value afterwards so edits made meanwhile are kept
  const latest = useRef(value);
  latest.current = value;

  const images = value?.images || [];
  const busy = uploading || reading;
  const room = MAX_GARMENT_PHOTOS - images.length;

  async function addFiles(list: FileList | null) {
    const files = Array.from(list || []);
    if (!files.length || busy || room <= 0) return;
    setWarn('');
    setUploading(true);
    const results = await Promise.allSettled(files.slice(0, room).map(uploadPhoto));
    setUploading(false);
    const urls = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    let note = '';
    if (failed) note = `${results.length - urls.length} of ${results.length} photos did not upload: ${failed.reason?.message || 'Upload failed'}`;
    else if (files.length > room) note = `Only the first ${room} were added. The limit is ${MAX_GARMENT_PHOTOS} photos per garment.`;
    if (urls.length) {
      const cur = latest.current;
      if (cur) onChange({ ...cur, images: [...cur.images, ...urls] });
      else await read(urls);
    }
    if (note) setWarn(note);
  }

  function remove(url: string) {
    if (!value) return;
    const rest = value.images.filter((x) => x !== url);
    onChange(rest.length ? { ...value, images: rest } : null);
  }

  async function read(urls: string[]) {
    setReading(true);
    try {
      const r = await fetch('/api/garments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ images: urls }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Could not read garment');
      onChange({ id: j.id, images: j.images, analysis: j.analysis });
      if (j.warning) setWarn(j.warning);
      setOpen(true);
    } catch (e: any) {
      setWarn(e.message);
    } finally {
      setReading(false);
    }
  }

  function edit(k: keyof Analysis, v: string) {
    if (!value) return;
    onChange({ ...value, analysis: { ...value.analysis, [k]: v } });
  }

  async function save() {
    if (!value) return;
    setSaving(true);
    setWarn('');
    try {
      await saveGarment(value);
      setOpen(false);
    } catch (e: any) {
      setWarn(e.message);
    } finally {
      setSaving(false);
    }
  }

  const a = value?.analysis;
  return (
    <div>
      {images.length > 0 && (
        <div className="thumbs">
          {images.map((url, i) => (
            <div className="thumb" key={url}>
              <img src={url} alt={`Garment photo ${i + 1}`} />
              {i === 0 && <span className="pill">Main</span>}
              <button type="button" aria-label={`Remove photo ${i + 1}`} disabled={busy} onClick={() => remove(url)}>×</button>
            </div>
          ))}
        </div>
      )}
      {room > 0 && (
        <div
          className="drop"
          onClick={() => !busy && input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            addFiles(e.dataTransfer.files);
          }}
        >
          {uploading ? (
            <div className="row" style={{ justifyContent: 'center' }}>
              <div className="spinner" /> Uploading…
            </div>
          ) : (
            <div className="small">
              <b>{images.length ? 'Add more photos' : 'Upload garment photos'}</b>
              <div className="tiny">
                {images.length
                  ? `Back, side or close-up of the same garment. ${room} more allowed.`
                  : `Up to ${MAX_GARMENT_PHOTOS} photos of one garment: front, back, close-up. Select them together, front first.`}
              </div>
            </div>
          )}
        </div>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = ''; // lets the same file be picked again after removing it
        }}
      />
      {reading && (
        <div className="row small" style={{ marginTop: 10 }}>
          <div className="spinner" style={{ width: 18, height: 18 }} /> Reading your garment: colours, fabric, logo and waistband text…
        </div>
      )}
      {warn && <div className="err">{warn}</div>}
      {value && a && (
        <div className="card" style={{ marginTop: 12, padding: 14, background: '#fbfcfe' }}>
          <div className="row">
            <b className="small">What we'll protect</b>
            <span className="spacer" />
            <button type="button" className="btn small ghost" onClick={() => (open ? save() : setOpen(true))}>
              {open ? (saving ? 'Saving…' : 'Save') : 'Edit'}
            </button>
          </div>
          {!open ? (
            <div className="small muted" style={{ marginTop: 6 }}>
              {a.garment_type || 'Garment'}
              {a.colours ? ` · ${a.colours}` : ''}
              {a.logo_text ? (
                <>
                  {' '}· text <b>“{a.logo_text}”</b>
                </>
              ) : null}
              <div className="tiny" style={{ marginTop: 4 }}>
                Check the printed text is exactly right. The AI copies it letter for letter.
              </div>
            </div>
          ) : (
            <div>
              <label>Garment type</label>
              <input value={a.garment_type} onChange={(e) => edit('garment_type', e.target.value)} />
              <label>What are you selling?</label>
              <select value={a.covers || ''} onChange={(e) => edit('covers', e.target.value)}>
                <option value="">Not sure</option>
                {COVERS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <p className="tiny" style={{ margin: '4px 0 0' }}>Anything else the model wears is kept plain, so shoppers know it is not included.</p>
              <label>Colours</label>
              <input value={a.colours} onChange={(e) => edit('colours', e.target.value)} />
              <label>Exact printed text (logo / waistband / label)</label>
              <input value={a.logo_text} onChange={(e) => edit('logo_text', e.target.value)} placeholder="Leave empty if none" />
              <label>Where the text sits</label>
              <input value={a.logo_placement} onChange={(e) => edit('logo_placement', e.target.value)} placeholder="e.g. white text on navy waistband, centre front" />
              <label>Full description</label>
              <textarea value={a.description} onChange={(e) => edit('description', e.target.value)} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
