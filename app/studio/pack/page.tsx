'use client';
import { useEffect, useState } from 'react';
import GarmentPicker, { type Garment } from '@/components/GarmentPicker';
import ModelSelect from '@/components/ModelSelect';
import Results from '@/components/Results';
import { refreshCredits } from '@/components/CreditBadge';
import { useMe, generate } from '@/components/useMe';
import { ASPECTS, CATEGORIES, CREDITS, MODEL_LOOKS, PACK_VIEWS } from '@/lib/config';

export default function Pack() {
  const me = useMe();
  const [garment, setGarment] = useState<Garment | null>(null);
  const [category, setCategory] = useState('');
  const [look, setLook] = useState(MODEL_LOOKS[0].id);
  const [aspect, setAspect] = useState(ASPECTS[0].id);
  const [ids, setIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (me?.brand?.category && !category) setCategory(me.brand.category);
  }, [me]);
  useEffect(() => {
    if (garment?.analysis?.category) setCategory(garment.analysis.category);
  }, [garment?.id]);
  const cat = CATEGORIES.find((c) => c.id === category);

  async function go() {
    if (!garment) return;
    setErr('');
    setBusy(true);
    try {
      await fetch('/api/garments', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: garment.id, analysis: garment.analysis }) });
      const r = await generate({ kind: 'pack', garmentId: garment.id, category, look, aspect });
      setIds(r.ids);
      refreshCredits();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="studio">
      <div className="card">
        <h3>Marketplace photo pack</h3>
        <p className="small muted">{PACK_VIEWS.map((v) => v.label).join(' · ')} on a white background.</p>
        <GarmentPicker value={garment} onChange={setGarment} />
        <label>Product category</label>
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Choose…</option>
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <label>Model</label>
        <ModelSelect value={look} onChange={setLook} innerwear={!!cat?.innerwear} />
        <label>Marketplace size</label>
        <select value={aspect} onChange={(e) => setAspect(e.target.value)}>
          {ASPECTS.filter((a) => a.id !== '9:16').map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
        {err && <div className="err">{err}</div>}
        <button className="btn block" style={{ marginTop: 18 }} disabled={!garment || !category || busy} onClick={go}>
          {busy ? 'Starting…' : `Create pack · ${CREDITS.pack} credits`}
        </button>
        <p className="tiny" style={{ marginTop: 10 }}>Tip: use a brand model so all 4 views show the same person.</p>
      </div>
      <div>{ids.length ? <Results ids={ids} /> : <div className="card muted small">Your 4 listing photos will appear here.</div>}</div>
    </div>
  );
}
