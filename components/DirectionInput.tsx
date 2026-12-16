'use client';
import { useEffect, useRef, useState } from 'react';

const ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone is blocked. Allow it for this site in your browser settings, then try again.',
  'service-not-allowed': 'Voice typing is turned off in this browser. Please type instead.',
  'audio-capture': 'No microphone found.',
  'no-speech': 'Did not hear anything. Tap Speak and try again.',
  network: 'Voice typing needs an internet connection. Please try again.',
};

/** "Extra direction" box: type, or speak in English using the browser's own speech recognition (free). */
export default function DirectionInput({ value, onChange, placeholder, max = 300, label = 'Extra direction' }: { value: string; onChange: (v: string) => void; placeholder?: string; max?: number; label?: string }) {
  const rec = useRef<any>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [on, setOn] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    const w = window as any;
    setSupported(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => rec.current?.abort();
  }, []);

  function toggle() {
    if (on) return rec.current?.stop();
    setErr('');
    const w = window as any;
    const r = new (w.SpeechRecognition || w.webkitSpeechRecognition)();
    r.lang = 'en-IN';
    r.interimResults = true; // words appear while speaking
    r.continuous = false; // Android repeats words in continuous mode; tap again to add more
    const before = value.trim();
    r.onresult = (e: any) => {
      const said = Array.from(e.results as ArrayLike<any>, (x) => x[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
      onChange([before, said].filter(Boolean).join(' ').slice(0, max));
    };
    r.onerror = (e: any) => {
      if (e.error !== 'aborted') setErr(ERRORS[e.error] || 'Voice typing did not work. Please type instead.');
    };
    r.onend = () => setOn(false);
    rec.current = r;
    try {
      r.start();
      setOn(true);
    } catch {
      setErr('Voice typing did not work. Please type instead.');
    }
  }

  return (
    <div>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={max} readOnly={on} aria-label={label} />
      <div className="row" style={{ marginTop: 6 }}>
        {supported && (
          <button type="button" className={`btn small ${on ? 'accent' : 'ghost'}`} aria-pressed={on} onClick={toggle} disabled={!on && value.length >= max}>
            {on ? '● Listening… tap to stop' : '🎤 Speak'}
          </button>
        )}
        <span className="tiny">
          {supported === false ? 'To speak instead of typing, open this page in Chrome, Edge or Safari. ' : ''}
          {value.length}/{max}
        </span>
      </div>
      {err && <div className="err">{err}</div>}
    </div>
  );
}
