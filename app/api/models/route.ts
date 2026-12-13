import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getUser } from '@/lib/auth';
import { q, spend, grant } from '@/lib/db';
import { submit, portraitPrompt } from '@/lib/ai';
import { CREDITS, MODELS, MODEL_LOOKS } from '@/lib/config';

export const maxDuration = 60;

// GET -> the brand's saved models with their status/portrait
export async function GET() {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const rows = await q(
    `select m.id, m.name, m.look, m.description, m.created_at, j.id as job_id, j.status, j.outputs
     from brand_models m left join jobs j on j.id = m.job_id
     where m.user_id=$1 order by m.created_at desc`,
    [u.id]
  );
  return NextResponse.json({
    models: rows.map((r: any) => ({
      id: r.id,
      name: r.name,
      look: r.look,
      description: r.description,
      job_id: r.job_id,
      status: r.status || 'failed',
      image_url: r.outputs?.[0]?.url || null,
      adult: !!MODEL_LOOKS.find((l) => l.id === r.look)?.adult,
    })),
  });
}

// POST { name, look, description } -> generates a portrait to reuse in every shoot
export async function POST(req: Request) {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const look = MODEL_LOOKS.find((l) => l.id === b.look);
  const name = String(b.name || '').trim().slice(0, 40);
  const description = String(b.description || '').trim().slice(0, 240);
  if (!look) return NextResponse.json({ error: 'Choose a base look.' }, { status: 400 });
  if (!name) return NextResponse.json({ error: 'Give the model a name.' }, { status: 400 });
  const count = await q<{ n: number }>('select count(*)::int as n from brand_models where user_id=$1', [u.id]);
  if ((count[0]?.n || 0) >= 12) return NextResponse.json({ error: 'You can save up to 12 models.' }, { status: 400 });

  if (!(await spend(u.id, CREDITS.model, `Brand model: ${name}`)))
    return NextResponse.json({ error: `Not enough credits. This needs ${CREDITS.model} credits.` }, { status: 402 });

  const input = { prompt: portraitPrompt(look.id, description), image_size: { width: 1920, height: 2560 }, num_images: 1 };
  const jobId = randomUUID();
  try {
    const requestId = await submit(MODELS.portrait, input);
    await q(
      `insert into jobs (id, user_id, batch_id, kind, label, endpoint, request_id, status, input, cost)
       values ($1,$2,$1,'model',$3,$4,$5,'pending',$6::jsonb,$7)`,
      [jobId, u.id, `Model: ${name}`, MODELS.portrait, requestId, JSON.stringify(input), CREDITS.model]
    );
    const [m] = await q<{ id: number }>('insert into brand_models (user_id, name, look, description, job_id) values ($1,$2,$3,$4,$5) returning id', [
      u.id,
      name,
      look.id,
      description || null,
      jobId,
    ]);
    return NextResponse.json({ ok: true, id: m.id, jobId });
  } catch (e: any) {
    await grant(u.id, CREDITS.model, 'Refund: could not start model');
    return NextResponse.json({ error: 'The AI service is not responding. Credits refunded.' }, { status: 502 });
  }
}

// DELETE ?id= -> remove a saved model
export async function DELETE(req: Request) {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const id = Number(new URL(req.url).searchParams.get('id'));
  await q('delete from brand_models where id=$1 and user_id=$2', [id, u.id]);
  return NextResponse.json({ ok: true });
}
