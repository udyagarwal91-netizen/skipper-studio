'use client';
import { useEffect, useState } from 'react';
import { CATEGORIES } from '@/lib/config';
import ConnectCard from '@/components/ConnectCard';
import RulesCard from '@/components/RulesCard';
import { useMe } from '@/components/useMe';

export default function BrandPage() {
  const me = useMe();
  const [f, setF] = useState({ brand_name: '', category: '', audience: '', style_notes: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [welcome, setWelcome] = useState(false);
  useEffect(() => setWelcome(new URLSearchParams(window.location.search).has('welcome')), []);

  useEffect(() => {
    if (me?.brand)
      setF({
        brand_name: me.brand.brand_name || '',
        category: me.brand.category || '',
        audience: me.brand.audience || '',
        style_notes: me.brand.style_notes || '',
      });
  }, [me]);

  const set = (k: keyof typeof f) => (e: any) => setF({ ...f, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    const r = await fetch('/api/brand', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(f) });
    setBusy(false);
    if (r.ok) {
      if (welcome) window.location.href = '/studio/photoshoot';
      else setMsg('Saved.');
    } else setMsg('Could not save.');
  }

  return (
    <div style={{ maxWidth: 640, padding: '28px 0 60px' }}>
      <h2>{welcome ? 'Tell us about your brand' : 'Brand profile'}</h2>
      <p className="muted">This is added to every generation so the photos match your brand and customer.</p>
      <form className="card" onSubmit={save}>
        <label>Brand name</label>
        <input value={f.brand_name} onChange={set('brand_name')} required />
        <label>Main product category</label>
        <select value={f.category} onChange={set('category')} required>
          <option value="">Choose…</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
        <label>Who buys your products?</label>
        <input value={f.audience} onChange={set('audience')} placeholder="e.g. men 25–45, value-conscious, tier 2 and 3 cities" />
        <label>Brand look and feel</label>
        <textarea value={f.style_notes} onChange={set('style_notes')} placeholder="e.g. clean, bright, premium yet affordable, sporty, Indian models" />
        <button className="btn" style={{ marginTop: 16 }} disabled={busy}>{welcome ? 'Save and start' : 'Save'}</button>
        {msg && <div className="okmsg">{msg}</div>}
      </form>
      {!welcome && <RulesCard />}
      {!welcome && <ConnectCard />}
    </div>
  );
}
