'use client';
import { useEffect, useState } from 'react';
import GarmentPicker, { type Garment } from '@/components/GarmentPicker';
import ModelSelect from '@/components/ModelSelect';
import Results from '@/components/Results';
import { refreshCredits } from '@/components/CreditBadge';
import { useMe, generate } from '@/components/useMe';
import { ASPECTS, CATEGORIES, CREDITS, MODEL_LOOKS, POSES, SCENES } from '@/lib/config';

export default function Photoshoot() {
  const me = useMe();
  const [garment, setGarment] = useState<Garment | null>(null);
  const [category, setCategory] = useState('');
  const [look, setLook] = useState(MODEL_LOOKS[0].id);
  const [pose, setPose] = useState(POSES[0].id);
  const [scene, setScene] = useState(SCENES[0].id);
  const [aspect, setAspect] = useState(ASPECTS[0].id);
  const [count, setCount] = useState(2);
  const [extra, setExtra] = useState('');
  const [enhance, setEnhance] = useState(true);
  const [ids, setIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (me?.brand?.category && !category) setCategory(me.brand.category);
  }, [me]);
  useEffect(() => {
    // the AI's reading of the garment suggests the category
    if (garment?.analysis?.category) setCategory(garment.analysis.category);
  }, [garment?.id]);

  const cat = CATEGORIES.find((c) => c.id === category);

  async function go() {
    if (!garment) return;
    setErr('');
    setBusy(true);
    try {
      // save any edits the customer made to the garment details first
      await fetch('/api/garments', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: garment.id, analysis: garment.analysis }) });
      const r = await generate({ kind: 'photoshoot', garmentId: garment.id, category, look, pose, scene, aspect, count, extra, enhance });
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
        <h3>Fashion photoshoot</h3>
        <GarmentPicker value={garment} onChange={setGarment} />
        <label>Product category</label>
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Choose…</option>
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <label>Model</label>
        <ModelSelect value={look} onChange={setLook} innerwear={!!cat?.innerwear} />
        <label>Pose</label>
        <select value={pose} onChange={(e) => setPose(e.target.value)}>
          {POSES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        <label>Scene</label>
        <select value={scene} onChange={(e) => setScene(e.target.value)}>
          {SCENES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <label>Size</label>
        <select value={aspect} onChange={(e) => setAspect(e.target.value)}>
          {ASPECTS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
        <label>Number of images</label>
        <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
          {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <label>Extra direction (optional)</label>
        <input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="e.g. smiling, confident, summer feel" maxLength={300} />
        <label className="row" style={{ fontWeight: 500, gap: 8 }}>
          <input type="checkbox" checked={enhance} onChange={(e) => setEnhance(e.target.checked)} style={{ width: 'auto' }} />
          Enhance my direction with AI
        </label>
        {err && <div className="err">{err}</div>}
        <button className="btn block" style={{ marginTop: 18 }} disabled={!garment || !category || busy} onClick={go}>
          {busy ? 'Starting…' : `Create ${count} image${count > 1 ? 's' : ''} · ${count * CREDITS.photo} credits`}
        </button>
        <p className="tiny" style={{ marginTop: 10 }}>Every image is checked against your garment. If the logo or colour is off, we redo it once for free.</p>
      </div>
      <div>
        {ids.length ? (
          <Results ids={ids} />
        ) : (
          <div className="card muted small">Your images will appear here. Each takes about a minute. They are also saved in <a href="/studio/gallery">My library</a>.</div>
        )}
      </div>
    </div>
  );
}
