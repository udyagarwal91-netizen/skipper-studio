import { NextResponse } from 'next/server';
import { getUser, isAdmin } from '@/lib/auth';
import { q } from '@/lib/db';
import { addRule, cleanRule, deleteRule, listRules } from '@/lib/rules';
import { isUnsafe } from '@/lib/llm';
import { CATEGORIES } from '@/lib/config';

const denied = async () => {
  const u = await getUser();
  return !u || !isAdmin(u.email) ? NextResponse.json({ error: 'Admins only' }, { status: 403 }) : null;
};

async function state() {
  const [rules, edits] = await Promise.all([
    listRules(null),
    // What customers keep correcting: the same complaint grouped together, most frequent first
    q(`select coalesce(nullif(meta->>'rule',''), meta->>'instruction') as text, min(meta->>'category') as category,
         count(*)::int as times, count(distinct user_id)::int as customers, max(meta->>'instruction') as example, max(created_at) as last
       from jobs where kind='edit' and meta->>'instruction' is not null
       group by 1 order by customers desc, times desc, last desc limit 50`),
  ]);
  return NextResponse.json({ rules, edits });
}

export async function GET() {
  return (await denied()) || state();
}

// POST { text, category? } -> rule for every customer
export async function POST(req: Request) {
  const no = await denied();
  if (no) return no;
  const b = await req.json().catch(() => ({}));
  const text = cleanRule(b.text);
  if (text.length < 4) return NextResponse.json({ error: 'Write the rule first.' }, { status: 400 });
  if (isUnsafe(text)) return NextResponse.json({ error: 'Rules must suit a shopping catalogue.' }, { status: 400 });
  const err = await addRule(null, text, CATEGORIES.find((c) => c.id === b.category)?.id || null);
  return err ? NextResponse.json({ error: err }, { status: 400 }) : state();
}

export async function DELETE(req: Request) {
  const no = await denied();
  if (no) return no;
  await deleteRule(null, Number(new URL(req.url).searchParams.get('id')) || 0);
  return state();
}
