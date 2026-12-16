import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { q, grant } from '@/lib/db';
import { check, submit, type Output } from '@/lib/ai';
import { qualityCheck, type GarmentAnalysis } from '@/lib/llm';
import { REEL_STAGE, canRepeat, nextStep, repeatStep, type Reel, type ReelRequest } from '@/lib/reel';
import { QA_MIN_SCORE } from '@/lib/config';

export const maxDuration = 60;

type Job = {
  id: string;
  batch_id: string;
  kind: string;
  label: string;
  endpoint: string;
  request_id: string;
  status: string;
  input: any;
  meta: any;
  outputs: Output[] | null;
  cost: number;
  error: string | null;
  retries: number | null;
  garment_id: number | null;
  created_at: string;
  updated_at: string;
  user_id: number;
};

const publicJob = (j: Job) => ({
  id: j.id,
  batch_id: j.batch_id,
  kind: j.kind,
  label: j.label,
  // 'checking' is shown as still working
  status: j.status === 'checking' ? 'pending' : j.status,
  stage: j.input?.reel ? REEL_STAGE[(j.input.reel as Reel).step] : j.status === 'checking' ? 'Quality check…' : (j.retries || 0) > 0 && j.status === 'pending' ? 'Improving a result…' : null,
  outputs: j.outputs || [],
  error: j.error,
  created_at: j.created_at,
});

const active = (j: Job) =>
  j.status === 'pending' || (j.status === 'checking' && Date.now() - new Date(j.updated_at).getTime() > 3 * 60 * 1000);

// GET /api/jobs?ids=a,b  -> refreshes and returns those jobs
// GET /api/jobs          -> recent jobs for the library
export async function GET(req: Request) {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const ids = new URL(req.url).searchParams.get('ids');
  const kind = new URL(req.url).searchParams.get('kind');

  if (!ids) {
    const sql = `select * from jobs where user_id=$1 ${kind ? 'and kind=$2' : "and kind <> 'model'"} order by created_at desc limit 120`;
    const params = kind ? [u.id, kind] : [u.id];
    const rows = await q<Job>(sql, params);
    await Promise.all(rows.filter(active).slice(0, 8).map(refresh));
    const fresh = await q<Job>(sql, params);
    return NextResponse.json({ jobs: fresh.map(publicJob) });
  }

  const list = ids.split(',').slice(0, 20);
  const rows = await q<Job>('select * from jobs where user_id=$1 and id = any($2::text[])', [u.id, list]);
  await Promise.all(rows.filter(active).map(refresh));
  const fresh = await q<Job>('select * from jobs where user_id=$1 and id = any($2::text[])', [u.id, list]);
  return NextResponse.json({ jobs: fresh.map(publicJob) });
}

async function refresh(j: Job) {
  if (j.status === 'checking') {
    // a previous check died half-way: release it
    await q("update jobs set status='pending', updated_at=now() where id=$1 and status='checking'", [j.id]);
    return;
  }
  const r = await check(j.endpoint, j.request_id, j);
  const reel: Reel | undefined = j.input?.reel;

  if (r.status === 'pending') {
    // Long reels restart the clock at every step: a customer may only come back later to continue it
    if (Date.now() - new Date(reel ? j.updated_at : j.created_at).getTime() > 25 * 60 * 1000) {
      const upd = await q("update jobs set status='failed', error='Timed out', updated_at=now() where id=$1 and status='pending' returning id", [j.id]);
      if (upd.length && j.cost) await grant(j.user_id, j.cost, 'Refund: timed out');
    }
    return;
  }

  if (reel && (r.status === 'done' ? reel.step !== 'merge' : canRepeat(reel))) {
    await advanceReel(j, reel, r.status === 'done' ? r.outputs![0].url : null);
    return;
  }

  if (r.status === 'failed') {
    const prev = j.outputs || [];
    if (prev.length) {
      // retry failed but first-round passes exist: keep them, refund the missing images
      const upd = await q("update jobs set status='done', updated_at=now() where id=$1 and status='pending' returning id", [j.id]);
      const missing = Number(j.input?.num_images || 0);
      if (upd.length && missing && j.cost) await grant(j.user_id, (j.cost * missing) / (prev.length + missing), 'Refund: images that failed the quality check');
      return;
    }
    const upd = await q("update jobs set status='failed', error=$2, updated_at=now() where id=$1 and status='pending' returning id", [j.id, r.error || 'Failed']);
    if (upd.length && j.cost) await grant(j.user_id, j.cost, 'Refund: generation failed');
    return;
  }

  // Done: lock the job so only one poller runs the quality check
  const locked = await q<Job>("update jobs set status='checking', updated_at=now() where id=$1 and status='pending' returning *", [j.id]);
  if (!locked.length) return;
  const job = locked[0];
  const outs = r.outputs || [];
  const prev = job.outputs || [];

  // Photos of a garment get a quality check; reels and model portraits do not
  const checkable = (job.kind === 'photoshoot' || job.kind === 'pack' || job.kind === 'edit') && job.garment_id;
  if (!checkable) {
    await q("update jobs set status='done', outputs=$2::jsonb, updated_at=now() where id=$1", [job.id, JSON.stringify([...prev, ...outs])]);
    return;
  }

  const [g] = await q<{ image_url: string; extra_images: string[] | null; analysis: GarmentAnalysis }>('select image_url, extra_images, analysis from garments where id=$1', [job.garment_id]);
  const photos = g ? [g.image_url, ...(g.extra_images || [])] : [];
  // An edit is judged on the requested change, not on the outfit and rules it may deliberately override
  const m = job.meta || {};
  const qa = { view: m.view || job.label, styling: m.styling, rules: m.rules, instruction: m.instruction };
  const firstRound = (job.retries || 0) === 0;
  const checked: Output[] = await Promise.all(
    outs.map(async (o) => ({ ...o, retried: !firstRound, qa: await qualityCheck(photos, o.url, g?.analysis || null, QA_MIN_SCORE, qa) }))
  );
  const passed = checked.filter((o) => o.qa?.ok);
  const failedOuts = checked.filter((o) => !o.qa?.ok);

  if (failedOuts.length && firstRound) {
    // One free retry for the images that failed, with a new seed
    try {
      const issues = [...new Set(failedOuts.map((o) => o.qa?.issues).filter(Boolean))].join('; ').slice(0, 400);
      const prompt = issues ? `${job.input.prompt} A previous attempt was rejected for these problems, avoid them: ${issues}` : job.input.prompt;
      const input = { ...job.input, prompt, num_images: failedOuts.length, seed: Math.floor(Math.random() * 1e9) };
      const requestId = await submit(job.endpoint, input);
      await q("update jobs set status='pending', request_id=$2, input=$3::jsonb, outputs=$4::jsonb, retries=1, updated_at=now() where id=$1", [
        job.id,
        requestId,
        JSON.stringify(input),
        JSON.stringify([...prev, ...passed]),
      ]);
      return;
    } catch (e) {
      console.error('retry submit failed', e);
    }
  }
  // Keep everything after the retry (flagged ones show their QA note)
  await q("update jobs set status='done', outputs=$2::jsonb, updated_at=now() where id=$1", [job.id, JSON.stringify([...prev, ...checked])]);
}

/** Moves a 20s reel to its next step, or repeats the current one when `url` is null. */
async function advanceReel(j: Job, reel: Reel, url: string | null) {
  // Lock on the request too, so two pollers never start the same step twice
  const locked = await q("update jobs set status='checking', updated_at=now() where id=$1 and status='pending' and request_id=$2 returning id", [j.id, j.request_id]);
  if (!locked.length) return;
  try {
    const n = (url === null ? await repeatStep(reel) : await nextStep(reel, url)) as ReelRequest;
    await q("update jobs set status='pending', endpoint=$2, request_id=$3, input=$4::jsonb, updated_at=now() where id=$1", [
      j.id,
      n.endpoint,
      n.requestId,
      JSON.stringify({ ...j.input, reel: n.reel }),
    ]);
  } catch (e: any) {
    console.error('reel step failed', reel.step, e?.status, e?.message || e);
    const tries = reel.tries + 1;
    if (tries < 3) {
      // The finished step is still on fal, so the next poll simply tries to move on again
      await q("update jobs set status='pending', input=$2::jsonb, updated_at=now() where id=$1", [j.id, JSON.stringify({ ...j.input, reel: { ...reel, tries } })]);
      return;
    }
    const upd = await q("update jobs set status='failed', error='Could not finish the reel', updated_at=now() where id=$1 and status='checking' returning id", [j.id]);
    if (upd.length && j.cost) await grant(j.user_id, j.cost, 'Refund: generation failed');
  }
}
