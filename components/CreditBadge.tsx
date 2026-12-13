'use client';
import { useEffect, useState } from 'react';

export function refreshCredits() {
  window.dispatchEvent(new Event('credits-changed'));
}

export default function CreditBadge({ buyHref, upi }: { buyHref?: string; upi?: string }) {
  const [credits, setCredits] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const load = () =>
      fetch('/api/me')
        .then((r) => r.json())
        .then((j) => setCredits(typeof j.credits === 'number' ? j.credits : null))
        .catch(() => {});
    load();
    window.addEventListener('credits-changed', load);
    return () => window.removeEventListener('credits-changed', load);
  }, []);
  return (
    <div style={{ position: 'relative' }}>
      <button className="btn small ghost" onClick={() => setOpen(!open)} title="Credits">
        {credits === null ? '…' : `${Math.round(credits * 100) / 100} credits`}
      </button>
      {open && (
        <div className="card" style={{ position: 'absolute', right: 0, top: 44, width: 280, zIndex: 20, boxShadow: '0 10px 30px rgba(0,0,0,.08)' }}>
          <b>Buy credits</b>
          <p className="small muted" style={{ marginTop: 6 }}>
            Pay by UPI{upi ? <> to <b>{upi}</b></> : ''} and send the screenshot. Credits are added the same day.
          </p>
          {buyHref ? (
            <a className="btn small block accent" href={buyHref} target="_blank" rel="noreferrer">Buy on WhatsApp</a>
          ) : (
            <p className="tiny">Contact the team to top up.</p>
          )}
        </div>
      )}
    </div>
  );
}
