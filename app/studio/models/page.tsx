'use client';
import { useEffect, useState } from 'react';
import { refreshCredits } from '@/components/CreditBadge';
import { CREDITS, MODEL_LOOKS } from '@/lib/config';

type M = { id: number; name: string; look: string; description: string | null; status: string; image_url: string | null; job_id: string | null };

export default function Models() {
  const [models, setModels] = useState<M[] | null>(null);
  const [name, setName] = useState('');
  const [look, setLook] = useState(MODEL_LOOKS[0].id);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function load() {
    const j = await fetch('/api/models').then((r) => r.json());
    const list: M[] = j.models || [];
    setModels(list);
    const pending = list.filter((m) => m.status === 'pending' && m.job_id).map((m) => m.job_id);
    if (pending.length) {
      await fetch(`/api/jobs?ids=${pending.join(',')}`);
      setTimeout(load, 4000);
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const r = await fetch('/api/models', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, look, description }) });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) return setErr(j.error);
    setName('');
    setDescription('');
    refreshCredits();
    load();
  }

  async function remove(id: number) {
    if (!window.confirm('Delete this model? Past images are kept.')) return;
    await fetch(`/api/models?id=${id}`, { method: 'DELETE' });
    load();
  }

  return (
    <div className="studio">
      <form className="card" onSubmit={create}>
        <h3>Create a brand model</h3>
        <p className="small muted">
          Create your model once, then pick them in Photoshoot and Marketplace pack. The same face appears on every SKU, like a real catalogue shoot.
        </p>
        <label>Name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Arjun" maxLength={40} required />
        <label>Base look</label>
        <select value={look} onChange={(e) => setLook(e.target.value)}>
          {MODEL_LOOKS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
        <label>Describe them (optional)</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={240}
          placeholder="e.g. wheatish skin, short neat hair, light stubble, friendly confident face, 5'10&quot;"
        />
        {err && <div className="err">{err}</div>}
        <button className="btn block" style={{ marginTop: 16 }} disabled={busy}>{busy ? 'Starting…' : `Create model · ${CREDITS.model} credits`}</button>
        <p className="tiny" style={{ marginTop: 10 }}>Not happy with the face? Delete it and create again with a different description.</p>
      </form>
      <div>
        <h3>Your models</h3>
        {models === null ? (
          <div className="spinner" />
        ) : models.length === 0 ? (
          <div className="card small muted">No models yet.</div>
        ) : (
          <div className="results">
            {models.map((m) => (
              <div className="tile" key={m.id}>
                <div className="media">
                  {m.status === 'done' && m.image_url ? (
                    <img src={m.image_url} alt={m.name} />
                  ) : m.status === 'pending' ? (
                    <div style={{ textAlign: 'center' }}><div className="spinner" style={{ margin: '0 auto 8px' }} /><div className="tiny">Creating…</div></div>
                  ) : (
                    <div className="small" style={{ color: 'var(--bad)', padding: 12 }}>Failed — credits refunded</div>
                  )}
                </div>
                <div className="meta">
                  <b>{m.name}</b>
                  <span className="spacer" />
                  <button className="btn small ghost" type="button" onClick={() => remove(m.id)}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
