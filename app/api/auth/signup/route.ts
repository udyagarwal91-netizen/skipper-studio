import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { q, grant } from '@/lib/db';
import { createSession } from '@/lib/auth';
import { FREE_CREDITS } from '@/lib/config';

export async function POST(req: Request) {
  const { email, password, name, phone, brand } = await req.json().catch(() => ({}));
  const e = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return NextResponse.json({ error: 'Enter a valid email.' }, { status: 400 });
  if (String(password || '').length < 8) return NextResponse.json({ error: 'Password must be at least 8 characters.' }, { status: 400 });
  const exists = await q('select id from users where email=$1', [e]);
  if (exists.length) return NextResponse.json({ error: 'An account with this email already exists. Log in instead.' }, { status: 409 });
  const hash = await bcrypt.hash(String(password), 10);
  const [u] = await q<{ id: number }>('insert into users (email, password_hash, name, phone) values ($1,$2,$3,$4) returning id', [
    e,
    hash,
    String(name || '').slice(0, 100) || null,
    String(phone || '').slice(0, 20) || null,
  ]);
  if (brand) await q('insert into brands (user_id, brand_name) values ($1,$2) on conflict (user_id) do nothing', [u.id, String(brand).slice(0, 100)]);
  if (FREE_CREDITS > 0) await grant(u.id, FREE_CREDITS, 'Free trial credits');
  await createSession(u.id);
  return NextResponse.json({ ok: true });
}
