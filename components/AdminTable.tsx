'use client';
import { useEffect, useState } from 'react';

type Row = { id: number; email: string; name: string | null; phone: string | null; brand_name: string | null; credits: number; jobs: number; purchased: number; created_at: string };

export default function AdminTable() {
  const [rows, setRows] = useState<Row[]>([]);
  const [qtext, setQ] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => fetch('/api/admin/credits').then((r) => r.json()).then((j) => setRows(j.users || []));
  useEffect(() => {
    load();
  }, []);

  async function add(userId: number, form: HTMLFormElement) {
    const fd = new FormData(form);
    const r = await fetch('/api/admin/credits', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ userId, amount: fd.get('amount'), note: fd.get('note') }),
    });
    const j = await r.json();
    setMsg(r.ok ? 'Credits updated.' : j.error);
    if (r.ok) {
      form.reset();
      load();
    }
  }

  const list = rows.filter((r) => !qtext || `${r.email} ${r.name} ${r.phone} ${r.brand_name}`.toLowerCase().includes(qtext.toLowerCase()));
  const paying = rows.filter((r) => r.purchased > 0).length;
  return (
    <div>
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="card"><div className="tiny">Sign-ups</div><div className="price">{rows.length}</div></div>
        <div className="card"><div className="tiny">Paying customers</div><div className="price">{paying}</div></div>
        <div className="card"><div className="tiny">Credits sold</div><div className="price">{Math.round(rows.reduce((s, r) => s + r.purchased, 0))}</div></div>
        <div className="card"><div className="tiny">Jobs run</div><div className="price">{rows.reduce((s, r) => s + r.jobs, 0)}</div></div>
      </div>
      <input placeholder="Search email, name, phone, brand" value={qtext} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 360 }} />
      {msg && <div className="okmsg">{msg}</div>}
      <div className="card" style={{ marginTop: 14, padding: 0, overflowX: 'auto' }}>
        <table>
          <thead>
            <tr><th>Customer</th><th>Brand</th><th>Phone</th><th>Credits</th><th>Jobs</th><th>Add credits</th></tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id}>
                <td><b>{r.name || '—'}</b><div className="tiny">{r.email}</div></td>
                <td>{r.brand_name || '—'}</td>
                <td>{r.phone ? <a href={`https://wa.me/${r.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">{r.phone}</a> : '—'}</td>
                <td>{Math.round(r.credits * 100) / 100}</td>
                <td>{r.jobs}</td>
                <td>
                  <form className="row" style={{ flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); add(r.id, e.currentTarget); }}>
                    <input name="amount" type="number" step="1" placeholder="100" style={{ width: 80 }} required />
                    <input name="note" placeholder="UPI ref" style={{ width: 120 }} />
                    <button className="btn small">Add</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
