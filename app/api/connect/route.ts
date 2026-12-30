import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { keyStatus, newKey, removeKey } from '@/lib/connect';

// GET -> is a connector link active? POST -> make a new link (cancels the old one). DELETE -> switch it off.
export async function GET() {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  return NextResponse.json({ link: await keyStatus(u.id) });
}

export async function POST(req: Request) {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const key = await newKey(u.id);
  return NextResponse.json({ url: `${new URL(req.url).origin}/api/mcp/${key}`, link: await keyStatus(u.id) });
}

export async function DELETE() {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  await removeKey(u.id);
  return NextResponse.json({ link: null });
}
