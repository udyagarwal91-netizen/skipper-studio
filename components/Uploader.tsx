'use client';
import { useRef, useState } from 'react';

// Resizes to max 2048px JPEG in the browser (keeps uploads small and fast), then uploads.
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const max = 2048;
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  return await new Promise((res) => c.toBlob((b) => res(b!), 'image/jpeg', 0.9));
}

/** Shrinks and uploads one photo; returns its URL. */
export async function uploadPhoto(f: File): Promise<string> {
  if (!/^image\//.test(f.type)) throw new Error('Choose a photo (JPG, PNG or WEBP).');
  const blob = await shrink(f);
  const fd = new FormData();
  fd.append('file', new File([blob], 'garment.jpg', { type: 'image/jpeg' }));
  const r = await fetch('/api/upload', { method: 'POST', body: fd });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'Upload failed');
  return j.url;
}

export default function Uploader({ value, onChange, hint }: { value: string; onChange: (url: string) => void; hint?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function pick(f?: File | null) {
    if (!f) return;
    setErr('');
    setBusy(true);
    try {
      onChange(await uploadPhoto(f));
    } catch (e: any) {
      setErr(e.message || 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div
        className="drop"
        onClick={() => input.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          pick(e.dataTransfer.files?.[0]);
        }}
      >
        {value ? <img src={value} alt="Garment" /> : null}
        {busy ? (
          <div className="row" style={{ justifyContent: 'center' }}>
            <div className="spinner" /> Uploading…
          </div>
        ) : (
          <div className="small">
            <b>{value ? 'Change photo' : 'Upload garment photo'}</b>
            <div className="tiny">{hint || 'Flat-lay or mannequin photo, good light, whole garment visible'}</div>
          </div>
        )}
      </div>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      {err && <div className="err">{err}</div>}
    </div>
  );
}
