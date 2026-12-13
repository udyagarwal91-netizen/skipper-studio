import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { analyseGarment, normaliseAnalysis, emptyAnalysis } from '@/lib/llm';

export const maxDuration = 60;

// POST { imageUrl }  -> registers an uploaded garment and runs the vision analysis
export async function POST(req: Request) {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const { imageUrl } = await req.json().catch(() => ({}));
  const url = String(imageUrl || '');
  if (!url) return NextResponse.json({ error: 'No image.' }, { status: 400 });
  let analysis = emptyAnalysis();
  let warning = '';
  try {
    analysis = await analyseGarment(url);
  } catch (e: any) {
    warning = 'Could not read the garment automatically. You can type the details yourself.';
    console.error('analyse failed', e?.message || e);
  }
  const [g] = await q<{ id: number }>('insert into garments (user_id, image_url, analysis) values ($1,$2,$3::jsonb) returning id', [
    u.id,
    url,
    JSON.stringify(analysis),
  ]);
  return NextResponse.json({ id: g.id, imageUrl: url, analysis, warning });
}

// PATCH { id, analysis } -> customer corrects the details (e.g. exact waistband text)
export async function PATCH(req: Request) {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const { id, analysis } = await req.json().catch(() => ({}));
  const a = normaliseAnalysis(analysis);
  const r = await q('update garments set analysis=$3::jsonb where id=$1 and user_id=$2 returning id', [Number(id), u.id, JSON.stringify(a)]);
  if (!r.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ ok: true, analysis: a });
}
