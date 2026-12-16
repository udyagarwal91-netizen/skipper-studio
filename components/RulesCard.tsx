'use client';
import { useEffect, useState } from 'react';
import { CATEGORIES } from '@/lib/config';

type Rule = { id: number; text: string; category: string | null };
type Edit = { text: string; category: string | null; times: number; customers: number; example: string };
const catLabel = (id: string | null) => CATEGORIES.find((c) => c.id === id)?.label || 'All products';

/** List of remembered rules with add and delete. `admin` manages the rules for every customer. */
export default function RulesCard({ admin = false }: { admin?: boolean }) {
  const api = admin ? '/api/admin/rules' : '/api/rules';
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [edits, setEdits] = useState<Edit[]>([]);
  const [text, setText] = useState('');
  const [category, setCategory] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function call(method: string, query = '', body?: unknown) {
    setErr('');
    setBusy(true);
    try {
      const r = await fetch(api + query, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Something went wrong. Try again.');
      setRules(j.rules);
      if (j.edits) setEdits(j.edits);
      return true;
    } catch (e: any) {
      setErr(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    call('GET');
  }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (await call('POST', '', { text, category })) setText('');
  }

  return (
    <div className="card" style={{ marginTop: 18 }}>
      <h3>{admin ? 'Rules for all customers' : 'What the AI remembers'}</h3>
      <p className="small muted">
        {admin
          ? 'Added to every photo prompt and quality check, for every customer.'
          : 'Added to every photo you create. You can also save a rule after editing an image.'}
      </p>
      {rules?.map((r) => (
        <div className="row rule" key={r.id}>
          <span className="small" style={{ flex: 1, minWidth: 0 }}>
            {r.text}
            <span className="tiny" style={{ display: 'block' }}>{catLabel(r.category)}</span>
          </span>
          <button type="button" className="btn small ghost" disabled={busy} aria-label={`Delete rule: ${r.text}`} onClick={() => call('DELETE', `?id=${r.id}`)}>Delete</button>
        </div>
      ))}
      {rules?.length === 0 && <p className="tiny">No rules yet.</p>}
      <form onSubmit={add}>
        <label htmlFor="rule-text">Add a rule</label>
        <input id="rule-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="e.g. Always use bright, even lighting" />
        <label htmlFor="rule-cat">Applies to</label>
        <select id="rule-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All products</option>
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <button className="btn small" style={{ marginTop: 12 }} disabled={busy || text.trim().length < 4}>{busy ? 'Working…' : 'Add rule'}</button>
      </form>
      {err && <div className="err">{err}</div>}
      {admin && (
        <>
          <h3 style={{ marginTop: 26 }}>What customers keep correcting</h3>
          {edits.length === 0 && <p className="tiny">No image edits yet.</p>}
          {edits.map((x) => (
            <div className="row rule" key={x.text}>
              <span className="small" style={{ flex: 1, minWidth: 0 }}>
                {x.text}
                <span className="tiny" style={{ display: 'block' }}>
                  {x.times} edit{x.times > 1 ? 's' : ''} by {x.customers} customer{x.customers > 1 ? 's' : ''} · {catLabel(x.category)} · “{x.example}”
                </span>
              </span>
              {rules?.some((r) => r.text.toLowerCase() === x.text.toLowerCase()) ? (
                <span className="pill ok">Rule for all</span>
              ) : (
                <button type="button" className="btn small ghost" disabled={busy} onClick={() => call('POST', '', { text: x.text, category: x.category })}>Make it a rule for all</button>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
