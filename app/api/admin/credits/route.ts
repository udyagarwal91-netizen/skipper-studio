import { NextResponse } from 'next/server';
import { getUser, isAdmin } from '@/lib/auth';
import { q, grant } from '@/lib/db';

export async function GET() {
  const u = await getUser();
  if (!u || !isAdmin(u.email)) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  const users = await q(`
    select u.id, u.email, u.name, u.phone, u.created_at, b.brand_name,
      coalesce((select sum(delta) from credit_ledger l where l.user_id=u.id),0)::float8 as credits,
      (select count(*) from jobs j where j.user_id=u.id)::int as jobs,
      coalesce((select sum(delta) from credit_ledger l where l.user_id=u.id and l.delta>0 and l.reason not like 'Refund%' and l.reason <> 'Free trial credits'),0)::float8 as purchased
    from users u left join brands b on b.user_id=u.id
    order by u.created_at desc limit 500`);
  return NextResponse.json({ users });
}

export async function POST(req: Request) {
  const u = await getUser();
  if (!u || !isAdmin(u.email)) return NextResponse.json({ error: 'Admins only' }, { status: 403 });
  const { userId, amount, note } = await req.json().catch(() => ({}));
  const amt = Number(amount);
  if (!userId || !Number.isFinite(amt) || amt === 0 || Math.abs(amt) > 100000)
    return NextResponse.json({ error: 'Enter a valid credit amount.' }, { status: 400 });
  const exists = await q('select id from users where id=$1', [Number(userId)]);
  if (!exists.length) return NextResponse.json({ error: 'User not found' }, { status: 404 });
  await grant(Number(userId), amt, `Admin top-up${note ? ': ' + String(note).slice(0, 120) : ''} (by ${u.email})`);
  return NextResponse.json({ ok: true });
}
