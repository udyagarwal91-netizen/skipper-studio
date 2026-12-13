import { NextResponse } from 'next/server';
import { getUser, isAdmin } from '@/lib/auth';
import { balance, q } from '@/lib/db';
import { isLive } from '@/lib/ai';

export async function GET() {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const [brand] = await q('select brand_name, category, audience, style_notes from brands where user_id=$1', [u.id]);
  return NextResponse.json({ user: u, credits: await balance(u.id), brand: brand || null, admin: isAdmin(u.email), live: isLive() });
}
