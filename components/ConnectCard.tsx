'use client';
import { useEffect, useState } from 'react';

/** Makes the private link that lets Skipper commerce desk (in Claude) use this account. */
export default function ConnectCard() {
  const [on, setOn] = useState(false);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function call(method: string) {
    setBusy(true);
    setMsg('');
    try {
      const r = await fetch('/api/connect', { method });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setOn(!!j.link);
      setUrl(j.url || '');
    } catch (e: any) {
      setMsg(e?.message || 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    call('GET');
  }, []);

  return (
    <div className="card" style={{ marginTop: 18 }}>
      <h3>Connect to Claude</h3>
      <p className="small muted">Lets Skipper commerce desk make model photos and reels with this account and its credits. Keep the link private: anyone who has it can spend your credits.</p>
      {url && (
        <>
          <label htmlFor="connect-url">Your connector link (shown once)</label>
          <input id="connect-url" readOnly value={url} onFocus={(e) => e.target.select()} />
          <p className="small muted">In Claude, open Customize, then Connectors, add a custom connector, name it exactly <b>Skipper Studio</b> and paste this link.</p>
          <button type="button" className="btn small" onClick={() => navigator.clipboard.writeText(url).then(() => setMsg('Link copied.'), () => setMsg('Press and hold the link to copy it.'))}>Copy link</button>{' '}
        </>
      )}
      <button type="button" className={`btn small ${url ? 'ghost' : ''}`} disabled={busy} onClick={() => call('POST')}>{on ? 'Make a new link' : 'Make my link'}</button>{' '}
      {on && <button type="button" className="btn small ghost" disabled={busy} onClick={() => call('DELETE')}>Switch off</button>}
      {on && !url && <p className="tiny">A link is active. Making a new one switches the old one off.</p>}
      {msg && <p className="small">{msg}</p>}
    </div>
  );
}
