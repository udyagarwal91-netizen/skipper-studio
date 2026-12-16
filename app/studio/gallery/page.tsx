'use client';
import { useEffect, useState } from 'react';
import { jobTiles, type Job } from '@/components/Results';

export default function Gallery() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    let timer: any;
    const load = () =>
      fetch('/api/jobs')
        .then((r) => r.json())
        .then((j) => {
          setJobs(j.jobs || []);
          if ((j.jobs || []).some((x: Job) => x.status === 'pending')) timer = setTimeout(load, 6000);
        })
        .catch(() => setJobs([]));
    load();
    return () => clearTimeout(timer);
  }, []);

  const list = (jobs || []).filter((j) => filter === 'all' || j.kind === filter);
  return (
    <div style={{ padding: '28px 0 60px' }}>
      <div className="row">
        <h2 style={{ margin: 0 }}>My library</h2>
        <div className="spacer" />
        <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: 200 }}>
          <option value="all">Everything</option>
          <option value="photoshoot">Photoshoots</option>
          <option value="pack">Marketplace packs</option>
          <option value="edit">Edits</option>
          <option value="video">Reels</option>
        </select>
      </div>
      <p className="tiny" style={{ marginTop: 8 }}>Download what you want to keep. Files are stored with the AI provider and may not be kept forever.</p>
      {jobs === null ? (
        <div className="spinner" style={{ margin: 40 }} />
      ) : list.length === 0 ? (
        <div className="card muted" style={{ marginTop: 16 }}>Nothing here yet. <a href="/studio/photoshoot">Create your first photoshoot</a>.</div>
      ) : (
        <div className="results" style={{ marginTop: 16 }}>
          {list.flatMap((job) =>
            jobTiles(job, (o) =>
              o.type === 'image' ? <a className="tiny" href={`/studio/video?image=${encodeURIComponent(o.url)}`}>Make a reel from this →</a> : null
            )
          )}
        </div>
      )}
    </div>
  );
}
