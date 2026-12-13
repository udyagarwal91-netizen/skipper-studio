'use client';
import { useState } from 'react';

export default function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const data = Object.fromEntries(new FormData(e.currentTarget).entries());
    const r = await fetch(`/api/auth/${mode}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(j.error || 'Something went wrong.');
    window.location.href = mode === 'signup' ? '/studio/brand?welcome=1' : '/studio';
  }

  return (
    <form onSubmit={onSubmit}>
      {mode === 'signup' && (
        <>
          <label htmlFor="name">Your name</label>
          <input id="name" name="name" required autoComplete="name" />
          <label htmlFor="brand">Brand name</label>
          <input id="brand" name="brand" required placeholder="e.g. Colin" />
          <label htmlFor="phone">WhatsApp number</label>
          <input id="phone" name="phone" inputMode="tel" placeholder="+91" autoComplete="tel" />
        </>
      )}
      <label htmlFor="email">Email</label>
      <input id="email" name="email" type="email" required autoComplete="email" />
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" required minLength={8} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
      {err && <div className="err">{err}</div>}
      <button className="btn block" style={{ marginTop: 18 }} disabled={busy}>
        {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Log in'}
      </button>
    </form>
  );
}
