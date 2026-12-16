'use client';
import { useEffect, useState } from 'react';
import Uploader from '@/components/Uploader';
import DirectionInput from '@/components/DirectionInput';
import Results, { type Job } from '@/components/Results';
import { refreshCredits } from '@/components/CreditBadge';
import { generate } from '@/components/useMe';
import { CREDITS, VIDEO_MOTIONS } from '@/lib/config';

export default function Video() {
  const [image, setImage] = useState('');
  const [image2, setImage2] = useState('');
  const [library, setLibrary] = useState<string[]>([]);
  const [motion, setMotion] = useState(VIDEO_MOTIONS[0].id);
  const [duration, setDuration] = useState('5');
  const [extra, setExtra] = useState('');
  const [ids, setIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    const from = new URLSearchParams(window.location.search).get('image');
    if (from) setImage(from);
    fetch('/api/jobs')
      .then((r) => r.json())
      .then((j) => {
        const urls: string[] = [];
        for (const job of (j.jobs || []) as Job[])
          if (job.status === 'done') for (const o of job.outputs || []) if (o.type === 'image' && !urls.includes(o.url)) urls.push(o.url);
        setLibrary(urls.slice(0, 24));
      })
      .catch(() => {});
  }, []);

  const long = duration === '20';

  // Library taps fill the opening photo, then the optional second one; tapping a chosen photo removes it
  function pick(url: string) {
    if (!long) return setImage(url);
    if (url === image) {
      setImage(image2);
      setImage2('');
    } else if (url === image2) setImage2('');
    else if (!image) setImage(url);
    else setImage2(url);
  }

  async function go() {
    setErr('');
    setBusy(true);
    try {
      const r = await generate({ kind: 'video', imageUrl: image, imageUrl2: long ? image2 : '', motion, duration, extra });
      setIds(r.ids);
      refreshCredits();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  const cost = long ? CREDITS.video20 : duration === '10' ? CREDITS.video10 : CREDITS.video5;
  return (
    <div className="studio">
      <div className="card">
        <h3>Product reel</h3>
        <p className="small muted">Works best with an on-model image from your library.</p>
        <Uploader value={image} onChange={setImage} hint="Or pick one of your images below" />
        <label>Motion</label>
        <select value={motion} onChange={(e) => setMotion(e.target.value)}>
          {VIDEO_MOTIONS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
        <label>Length</label>
        <select value={duration} onChange={(e) => setDuration(e.target.value)}>
          <option value="5">5 seconds · {CREDITS.video5} credits</option>
          <option value="10">10 seconds · {CREDITS.video10} credits</option>
          <option value="20">20 seconds · {CREDITS.video20} credits</option>
        </select>
        {long && (
          <>
            <label>Second photo (optional)</label>
            <Uploader value={image2} onChange={setImage2} hint="Another pose of the same model and garment, for the second half" />
            {image2 && <button className="btn small ghost" style={{ marginTop: 8 }} onClick={() => setImage2('')}>Remove second photo</button>}
            <p className="tiny">With a second photo, the reel cuts to that view halfway. Without one, it carries on as a single take.</p>
          </>
        )}
        <label>Extra direction (optional)</label>
        <DirectionInput value={extra} onChange={setExtra} placeholder="e.g. model smiles at the end" />
        {err && <div className="err">{err}</div>}
        <button className="btn block" style={{ marginTop: 18 }} disabled={!image || busy} onClick={go}>
          {busy ? 'Starting…' : `Make reel · ${cost} credits`}
        </button>
      </div>
      <div>
        {ids.length ? <Results ids={ids} /> : null}
        {library.length > 0 && (
          <>
            <h3 style={{ marginTop: ids.length ? 26 : 0 }}>Pick from your library</h3>
            <div className="results">
              {library.map((u) => (
                <div key={u} className={`tile pick ${image === u || (long && image2 === u) ? 'picked' : ''}`} onClick={() => pick(u)}>
                  <div className="media"><img src={u} alt="" loading="lazy" /></div>
                </div>
              ))}
            </div>
          </>
        )}
        {!ids.length && !library.length && <div className="card muted small">Your reel will appear here. Reels take 1–3 minutes; 20-second reels take longer.</div>}
      </div>
    </div>
  );
}
