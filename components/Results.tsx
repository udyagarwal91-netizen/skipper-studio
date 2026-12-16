'use client';
import { useEffect, useState } from 'react';
import EditChat from './EditChat';
import { refreshCredits } from './CreditBadge';

export type Job = {
  id: string;
  batch_id: string;
  kind: string;
  label: string;
  status: 'pending' | 'done' | 'failed';
  stage?: string | null;
  outputs: Output[];
  error: string | null;
  created_at: string;
};

export type Output = { type: 'image' | 'video'; url: string; retried?: boolean; qa?: { score: number; ok: boolean; issues?: string; skipped?: boolean } };

function QABadge({ o }: { o?: Output }) {
  if (!o?.qa || o.qa.skipped) return null;
  if (o.qa.ok) return <span className="pill ok" title={o.retried ? 'Redone once and passed' : 'Matches your garment'}>✓ {o.qa.score}/10{o.retried ? ' · redone' : ''}</span>;
  return <span className="pill warn" title={o.qa.issues || ''}>Check · {o.qa.score}/10</span>;
}

/** All tiles for a job: finished outputs, plus a spinner tile while it is still working. */
export function jobTiles(job: Job, extra?: (o: Output, i: number) => React.ReactNode) {
  const tiles = (Array.isArray(job.outputs) ? job.outputs : []).map((o, i) => (
    <div key={job.id + i}>
      <Tile job={{ ...job, status: 'done' }} output={o} i={i} />
      {extra?.(o, i)}
    </div>
  ));
  if (job.status !== 'done' || !tiles.length) tiles.push(<Tile key={job.id + '-state'} job={job} />);
  return tiles;
}

export function Tile({ job, output, i }: { job: Job; output?: Output; i?: number }) {
  const [editing, setEditing] = useState(false);
  const editable = output?.type === 'image' && ['photoshoot', 'pack', 'edit'].includes(job.kind);
  return (
    <div className="tile">
      <div className="media">
        {job.status === 'pending' ? (
          <div style={{ textAlign: 'center' }}>
            <div className="spinner" style={{ margin: '0 auto 8px' }} />
            <div className="tiny">{job.stage || (job.kind === 'video' ? 'Making reel… 1–3 min' : 'Creating… ~1 min')}</div>
          </div>
        ) : job.status === 'failed' ? (
          <div className="small" style={{ padding: 14, textAlign: 'center', color: 'var(--bad)' }}>
            Failed — credits refunded
            <div className="tiny">{job.error}</div>
          </div>
        ) : output?.type === 'video' ? (
          <video src={output.url} controls playsInline loop />
        ) : output ? (
          <a href={output.url} target="_blank" rel="noreferrer">
            <img src={output.url} alt={job.label} loading="lazy" />
          </a>
        ) : null}
      </div>
      <div className="meta">
        <span className="name">{job.label}{typeof i === 'number' && i > 0 ? ` ${i + 1}` : ''}</span>
        <QABadge o={output} />
        <span className="spacer" />
        {editable && <button type="button" className="btn small" onClick={() => setEditing(true)}>Edit</button>}
        {output && (
          <a className="btn small ghost" href={output.url} target="_blank" rel="noreferrer" download>
            Download
          </a>
        )}
      </div>
      {editing && output && <EditChat source={{ jobId: job.id, index: i || 0, url: output.url }} onClose={() => setEditing(false)} />}
    </div>
  );
}

/** Polls the given job ids until all are finished and renders them. */
export default function Results({ ids }: { ids: string[] }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  useEffect(() => {
    if (!ids.length) return;
    let stop = false;
    let timer: any;
    const tick = async () => {
      try {
        const r = await fetch(`/api/jobs?ids=${ids.join(',')}`);
        const j = await r.json();
        if (stop) return;
        const list: Job[] = (j.jobs || []).sort((a: Job, b: Job) => ids.indexOf(a.id) - ids.indexOf(b.id));
        setJobs(list);
        if (list.some((x) => x.status === 'failed')) refreshCredits();
        if (list.length && list.every((x) => x.status !== 'pending')) return;
      } catch {}
      timer = setTimeout(tick, 4000);
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [ids.join(',')]);

  if (!ids.length) return null;
  return (
    <div className="results">
      {jobs.length === 0 && (
        <div className="tile">
          <div className="media">
            <div className="spinner" />
          </div>
        </div>
      )}
      {jobs.flatMap((job) => jobTiles(job))}
    </div>
  );
}
