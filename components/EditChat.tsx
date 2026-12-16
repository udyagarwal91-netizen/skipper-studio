'use client';
import { useEffect, useRef, useState } from 'react';
import DirectionInput from './DirectionInput';
import { refreshCredits } from './CreditBadge';
import { generate } from './useMe';
import { CREDITS } from '@/lib/config';
import type { Job } from './Results';

type Version = { jobId: string; index: number; url: string };
type Turn = { instruction: string; id: string; rule: string; ruleCategory: string | null; job?: Job; memory?: 'saving' | 'saved' | 'no'; memoryErr?: string };

/** Chat for changing one image. Every change makes a new version; the original is never touched. */
export default function EditChat({ source, onClose }: { source: Version; onClose: () => void }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [from, setFrom] = useState<Version>(source);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const end = useRef<HTMLDivElement>(null);

  const patch = (id: string, p: Partial<Turn>) => setTurns((ts) => ts.map((t) => (t.id === id ? { ...t, ...p } : t)));
  const working = turns.find((t) => !t.job);

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  useEffect(() => {
    if (turns.length) end.current?.scrollIntoView({ block: 'nearest' });
  }, [turns.length, working?.id]);

  useEffect(() => {
    if (!working) return;
    let stop = false;
    let timer: any;
    const tick = async () => {
      try {
        const j = await (await fetch(`/api/jobs?ids=${working.id}`)).json();
        const job: Job | undefined = j.jobs?.[0];
        if (stop) return;
        if (job && job.status !== 'pending') {
          patch(working.id, { job });
          if (job.outputs[0]) setFrom({ jobId: job.id, index: 0, url: job.outputs[0].url }); // the next change builds on this one
          else refreshCredits();
          return;
        }
      } catch {}
      if (!stop) timer = setTimeout(tick, 4000);
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [working?.id]);

  async function send() {
    const instruction = text.trim();
    if (!instruction || sending || working) return;
    setErr('');
    setSending(true);
    try {
      const r: any = await generate({ kind: 'edit', jobId: from.jobId, index: from.index, instruction });
      setTurns((ts) => [...ts, { instruction, id: r.ids[0], rule: r.rule || '', ruleCategory: r.ruleCategory || null }]);
      setText('');
      refreshCredits();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSending(false);
    }
  }

  async function remember(t: Turn) {
    patch(t.id, { memory: 'saving', memoryErr: '' });
    const r = await fetch('/api/rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: t.rule, category: t.ruleCategory }),
    }).catch(() => null);
    if (r?.ok) return patch(t.id, { memory: 'saved' });
    const j = await r?.json().catch(() => null);
    patch(t.id, { memory: undefined, memoryErr: j?.error || 'Could not save. Try again.' });
  }

  const version = (v: Version, name: string) => (
    <div className="version">
      <img src={v.url} alt={name} />
      <div className="row" style={{ gap: 8 }}>
        {from.jobId === v.jobId && from.index === v.index ? (
          <span className="pill ok">Editing this one</span>
        ) : (
          <button type="button" className="btn small ghost" disabled={!!working || sending} onClick={() => setFrom(v)}>Edit this one</button>
        )}
        <a className="btn small ghost" href={v.url} target="_blank" rel="noreferrer" download>Download</a>
      </div>
    </div>
  );

  const memory = (t: Turn) => {
    if (!t.rule || t.memory === 'no') return null;
    if (t.memory === 'saved')
      return <div className="remember small">✓ Remembered for your next photos. Manage rules on the <a href="/studio/brand">Brand page</a>.</div>;
    return (
      <div className="remember small">
        <b>Remember this for next time?</b>
        <input aria-label="Rule to remember" value={t.rule} maxLength={200} onChange={(e) => patch(t.id, { rule: e.target.value || ' ' })} />
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn small" disabled={t.memory === 'saving' || t.rule.trim().length < 4} onClick={() => remember(t)}>
            {t.memory === 'saving' ? 'Saving…' : 'Yes, remember'}
          </button>
          <button type="button" className="btn small ghost" onClick={() => patch(t.id, { memory: 'no' })}>No</button>
        </div>
        {t.memoryErr && <div className="err">{t.memoryErr}</div>}
      </div>
    );
  };

  const result = (t: Turn) => {
    if (!t.job) return <div className="row small muted"><div className="spinner" /> Making the change… about a minute</div>;
    const o = t.job.outputs[0];
    if (!o) return <div className="err">That did not work, so your credit was refunded. {t.job.error}</div>;
    return (
      <>
        {version({ jobId: t.job.id, index: 0, url: o.url }, t.instruction)}
        {o.qa && !o.qa.ok && <p className="tiny">Please check this one: {o.qa.issues || 'it may not match your garment exactly'}</p>}
        {memory(t)}
      </>
    );
  };

  return (
    <dialog ref={dialog} className="editchat" aria-label="Edit image" onClose={onClose}>
      <div className="row">
        <h3 style={{ margin: 0 }}>Edit image</h3>
        <span className="spacer" />
        <button type="button" className="btn small ghost" onClick={() => dialog.current?.close()}>Close</button>
      </div>
      <div className="thread">
        {version(source, 'Original')}
        {turns.map((t) => (
          <div key={t.id}>
            <div className="said">{t.instruction}</div>
            {result(t)}
          </div>
        ))}
        <div ref={end} />
      </div>
      <DirectionInput value={text} onChange={setText} label="What should change?" placeholder="What should change? e.g. make the bra plain white" />
      {err && <div className="err">{err}</div>}
      <button type="button" className="btn block" style={{ marginTop: 10 }} disabled={!text.trim() || sending || !!working} onClick={send}>
        {sending ? 'Reading your request…' : working ? 'Working…' : `Make this change · ${CREDITS.edit} credit`}
      </button>
    </dialog>
  );
}
