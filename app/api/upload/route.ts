import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { uploadToStorage } from '@/lib/ai';

export async function POST(req: Request) {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'No file received.' }, { status: 400 });
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return NextResponse.json({ error: 'Upload a JPG, PNG or WEBP photo.' }, { status: 400 });
  if (file.size > 4 * 1024 * 1024) return NextResponse.json({ error: 'Photo is too large (max 4 MB).' }, { status: 400 });
  try {
    const url = await uploadToStorage(file);
    return NextResponse.json({ url });
  } catch (e: any) {
    // fal.ai puts the real reason (e.g. "Exhausted balance") in body.detail; the message is often just "ApiError"
    console.error('upload failed', e?.status, JSON.stringify(e?.body ?? e?.message ?? String(e)).slice(0, 300));
    const busy = e?.status === 401 || e?.status === 403;
    const msg = busy ? 'The image service is temporarily unavailable. Please try again in a few minutes.' : 'Upload failed. Please try again.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
