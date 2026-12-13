import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { q } from '@/lib/db';
import { createSession } from '@/lib/auth';

export async function POST(req: Request) {
  const { email, password } = await req.json().catch(() => ({}));
  const rows = await q<{ id: number; password_hash: string }>('select id, password_hash from users where email=$1', [
    String(email || '').trim().toLowerCase(),
  ]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(String(password || ''), u.password_hash)))
    return NextResponse.json({ error: 'Wrong email or password.' }, { status: 401 });
  await createSession(u.id);
  return NextResponse.json({ ok: true });
}
