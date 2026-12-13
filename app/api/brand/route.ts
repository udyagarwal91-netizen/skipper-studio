import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { q } from '@/lib/db';

const s = (v: unknown, n: number) => (String(v ?? '').trim().slice(0, n) || null);

export async function POST(req: Request) {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  await q(
    `insert into brands (user_id, brand_name, category, audience, style_notes, updated_at)
     values ($1,$2,$3,$4,$5, now())
     on conflict (user_id) do update set brand_name=$2, category=$3, audience=$4, style_notes=$5, updated_at=now()`,
    [u.id, s(b.brand_name, 100), s(b.category, 40), s(b.audience, 200), s(b.style_notes, 500)]
  );
  return NextResponse.json({ ok: true });
}
