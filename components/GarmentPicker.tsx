'use client';
import { useState } from 'react';
import Uploader from './Uploader';

export type Analysis = {
  garment_type: string;
  gender: string;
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
export type Garment = { id: number; imageUrl: string; analysis: Analysis };

/**
 * Upload → AI reads the garment → customer checks and corrects the details.
 * The confirmed details are locked into every prompt and used by the quality check.
 */
export default function GarmentPicker({ value, onChange }: { value: Garment | null; onChange: (g: Garment | null) => void }) {
  const [reading, setReading] = useState(false);
  const [warn, setWarn] = useState('');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  async function onUploaded(url: string) {
    setReading(true);
    setWarn('');
    onChange(null);
    try {
      const r = await fetch('/api/garments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ imageUrl: url }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Could not read garment');
      onChange({ id: j.id, imageUrl: j.imageUrl, analysis: j.analysis });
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
    await fetch('/api/garments', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: value.id, analysis: value.analysis }) });
    setSaving(false);
    setOpen(false);
  }

  const a = value?.analysis;
  return (
    <div>
      <Uploader value={value?.imageUrl || ''} onChange={onUploaded} />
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
