'use client';
import { useEffect, useState } from 'react';
import { MODEL_LOOKS } from '@/lib/config';

type Saved = { id: number; name: string; status: string; image_url: string | null; adult: boolean };

/** Stock looks + the brand's own saved models (same face across every SKU). */
export default function ModelSelect({ value, onChange, innerwear }: { value: string; onChange: (v: string) => void; innerwear: boolean }) {
  const [saved, setSaved] = useState<Saved[]>([]);
  useEffect(() => {
    fetch('/api/models')
      .then((r) => r.json())
      .then((j) => setSaved((j.models || []).filter((m: Saved) => m.status === 'done' && m.image_url)))
      .catch(() => {});
  }, []);

  const stock = MODEL_LOOKS.filter((m) => m.adult || !innerwear);
  const own = saved.filter((m) => m.adult || !innerwear);
  const allowed = [...own.map((m) => `saved:${m.id}`), ...stock.map((m) => m.id)];

  useEffect(() => {
    if (!allowed.includes(value)) onChange(allowed[0]);
  }, [innerwear, saved.length]);

  const pick = own.find((m) => `saved:${m.id}` === value);
  return (
    <div>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {own.length > 0 && (
          <optgroup label="Your brand models">
            {own.map((m) => (
              <option key={m.id} value={`saved:${m.id}`}>{m.name}</option>
            ))}
          </optgroup>
        )}
        <optgroup label="Stock looks (new face each time)">
          {stock.map((m) => (
            <option key={m.id} value={m.id}>{m.label}</option>
          ))}
        </optgroup>
      </select>
      <div className="row tiny" style={{ marginTop: 6 }}>
        {pick?.image_url && <img src={pick.image_url} alt="" style={{ width: 34, height: 44, objectFit: 'cover', borderRadius: 6 }} />}
        <span>
          {own.length ? 'Brand models keep the same face across your catalogue.' : 'Want the same face on every SKU?'}{' '}
          <a href="/studio/models">{own.length ? 'Manage models' : 'Create a brand model'}</a>
        </span>
      </div>
    </div>
  );
}
