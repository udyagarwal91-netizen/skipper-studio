import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { addRule, cleanRule, deleteRule, listRules } from '@/lib/rules';
import { reviewRule } from '@/lib/llm';
import { CATEGORIES } from '@/lib/config';

export const maxDuration = 60;
const no = () => NextResponse.json({ error: 'Not logged in' }, { status: 401 });

export async function GET() {
  const u = await getUser();
  if (!u) return no();
  return NextResponse.json({ rules: await listRules(u.id) });
}

// POST { text, category? } -> remember a rule for this customer's brand
export async function POST(req: Request) {
  const u = await getUser();
  if (!u) return no();
  const b = await req.json().catch(() => ({}));
  const text = cleanRule(b.text);
  if (text.length < 4) return NextResponse.json({ error: 'Write the rule first.' }, { status: 400 });
  const review = await reviewRule(text);
  if (!review.allowed) return NextResponse.json({ error: review.reason }, { status: 400 });
  const err = await addRule(u.id, text, CATEGORIES.find((c) => c.id === b.category)?.id || null);
  if (err) return NextResponse.json({ error: err }, { status: 400 });
  return NextResponse.json({ rules: await listRules(u.id) });
}

export async function DELETE(req: Request) {
  const u = await getUser();
  if (!u) return no();
  await deleteRule(u.id, Number(new URL(req.url).searchParams.get('id')) || 0);
  return NextResponse.json({ rules: await listRules(u.id) });
}
