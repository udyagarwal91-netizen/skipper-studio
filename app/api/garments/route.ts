import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { analyseGarment, normaliseAnalysis, emptyAnalysis } from '@/lib/llm';
import { MAX_GARMENT_PHOTOS } from '@/lib/config';

const photoList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && /^(https:\/\/|\/uploads\/)/.test(x)).slice(0, MAX_GARMENT_PHOTOS) : [];

export const maxDuration = 60;

// POST { images: [main, ...others] }  -> registers one garment and runs the vision analysis on all its photos
export async function POST(req: Request) {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const images = photoList(body.images);
  if (!images.length) return NextResponse.json({ error: 'No image.' }, { status: 400 });
  let analysis = emptyAnalysis();
  let warning = '';
  try {
    analysis = await analyseGarment(images);
  } catch (e: any) {
    warning = 'Could not read the garment automatically. You can type the details yourself.';
    console.error('analyse failed', e?.message || e);
  }
  const [g] = await q<{ id: number }>('insert into garments (user_id, image_url, analysis, extra_images) values ($1,$2,$3::jsonb,$4::jsonb) returning id', [
    u.id,
    images[0],
    JSON.stringify(analysis),
    JSON.stringify(images.slice(1)),
  ]);
  return NextResponse.json({ id: g.id, images, analysis, warning });
}

// PATCH { id, analysis, images? } -> customer corrects the details (e.g. exact waistband text) or adds/removes photos
export async function PATCH(req: Request) {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const { id, analysis, images } = await req.json().catch(() => ({}));
  const a = normaliseAnalysis(analysis);
  const photos = photoList(images);
  const r = photos.length
    ? await q('update garments set analysis=$3::jsonb, image_url=$4, extra_images=$5::jsonb where id=$1 and user_id=$2 returning id', [
        Number(id),
        u.id,
        JSON.stringify(a),
        photos[0],
        JSON.stringify(photos.slice(1)),
      ])
    : await q('update garments set analysis=$3::jsonb where id=$1 and user_id=$2 returning id', [Number(id), u.id, JSON.stringify(a)]);
  if (!r.length) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ ok: true, analysis: a });
}
