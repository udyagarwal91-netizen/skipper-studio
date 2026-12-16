import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getUser } from '@/lib/auth';
import { q, spend, grant, balance } from '@/lib/db';
import { submit, editPrompt, photoshootPrompt, packPrompt, stylingLine, videoPrompt, validateLook, type Brand, type SavedModel } from '@/lib/ai';
import { clipInput, startReel, type Reel } from '@/lib/reel';
import { rulesFor } from '@/lib/rules';
import { enhanceDirection, isUnsafe, planReel, reviewEdit, type GarmentAnalysis } from '@/lib/llm';
import { ASPECTS, CATEGORIES, CREDITS, MODELS, MODEL_LOOKS, PACK_VIEWS, POSES, VIDEO_MOTIONS } from '@/lib/config';

export const maxDuration = 60;

type Task = { label: string; endpoint: string; input: Record<string, unknown>; reel?: { prompts: [string, string]; images: string[] }; meta?: Record<string, unknown> };

async function loadSavedModel(userId: number, look: string): Promise<SavedModel | null | 'missing'> {
  if (!look.startsWith('saved:')) return null;
  const rows = await q<any>(
    `select m.id, m.name, m.look, m.description, j.outputs from brand_models m join jobs j on j.id=m.job_id
     where m.id=$1 and m.user_id=$2 and j.status='done'`,
    [Number(look.slice(6)), userId]
  );
  const r = rows[0];
  if (!r?.outputs?.[0]?.url) return 'missing';
  return { id: r.id, name: r.name, look: r.look, description: r.description, image_url: r.outputs[0].url };
}

export async function POST(req: Request) {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const kind = String(body.kind || '');
  const [brand] = await q<Brand>('select brand_name, category, audience, style_notes from brands where user_id=$1', [u.id]);

  // Garment (with its analysis) for photo tools; plain image for reels
  let imageUrl = String(body.imageUrl || '');
  let photos: string[] = [];
  let garment: GarmentAnalysis | null = null;
  let garmentId: number | null = null;
  if (body.garmentId) {
    const [g] = await q<{ id: number; image_url: string; extra_images: string[] | null; analysis: GarmentAnalysis }>('select id, image_url, extra_images, analysis from garments where id=$1 and user_id=$2', [
      Number(body.garmentId),
      u.id,
    ]);
    if (!g) return NextResponse.json({ error: 'Garment not found. Upload it again.' }, { status: 400 });
    imageUrl = g.image_url;
    photos = [g.image_url, ...(g.extra_images || [])];
    garment = g.analysis;
    garmentId = g.id;
  }
  let reply: Record<string, unknown> = {};
  if (isUnsafe(String(body.extra || ''))) return NextResponse.json({ error: 'Please keep the direction suitable for a shopping catalogue.' }, { status: 400 });
  if (!imageUrl && kind !== 'edit') return NextResponse.json({ error: 'Upload a garment photo first.' }, { status: 400 });

  let cost = 0;
  let reason = '';
  const tasks: Task[] = [];

  if (kind === 'photoshoot' || kind === 'pack') {
    const category = String(body.category || garment?.category || brand?.category || '');
    const look = String(body.look || '');
    const saved = await loadSavedModel(u.id, look);
    if (saved === 'missing') return NextResponse.json({ error: 'That brand model is not ready yet.' }, { status: 400 });
    const err = validateLook(look, category, saved);
    if (err) return NextResponse.json({ error: err }, { status: 400 });
    // Garment photos first, then the saved model's portrait: the prompts refer to them in this order
    if (!photos.length) photos = [imageUrl];
    const refs = saved ? [...photos, saved.image_url] : photos;
    const aspect = ASPECTS.find((a) => a.id === body.aspect) || ASPECTS[0];
    const rules = await rulesFor(u.id, category);
    const ctx = { brand, garment, saved, photos: photos.length, rules };
    // Used by the quality check and by later edits of these images
    const child = MODEL_LOOKS.find((m) => m.id === (saved ? saved.look : look))?.adult === false;
    const meta = { category, child, rules, styling: stylingLine(category, garment) };

    if (kind === 'photoshoot') {
      const count = Math.min(4, Math.max(1, Number(body.count) || 1));
      const wanted: unknown[] = Array.isArray(body.poses) ? body.poses : [body.pose];
      const poses = POSES.filter((p) => wanted.includes(p.id));
      if (!poses.length) return NextResponse.json({ error: 'Choose at least one pose.' }, { status: 400 });
      cost = poses.length * count * CREDITS.photo;
      reason = `Photoshoot × ${poses.length * count}`;
      let direction = String(body.extra || '').slice(0, 300);
      if (body.enhance && direction) {
        const cat = CATEGORIES.find((c) => c.id === category)?.label || '';
        direction = await enhanceDirection(direction, `${cat}; ${garment?.garment_type || ''}; brand ${brand?.brand_name || ''}`);
      }
      // One job per pose, so all poses generate at the same time
      for (const p of poses)
        tasks.push({
          label: p.label,
          endpoint: MODELS.image,
          input: {
            prompt: photoshootPrompt({ look, pose: p.id, scene: String(body.scene), category, direction }, ctx),
            image_urls: refs,
            num_images: count,
            image_size: aspect.size,
          },
          meta,
        });
    } else {
      cost = CREDITS.pack;
      reason = 'Marketplace pack (4 views)';
      for (const v of PACK_VIEWS)
        tasks.push({
          label: v.label,
          endpoint: MODELS.image,
          input: { prompt: packPrompt(v, { look, category }, ctx), image_urls: refs, num_images: 1, image_size: aspect.size },
          meta,
        });
    }
  } else if (kind === 'edit') {
    const request = String(body.instruction || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (!request) return NextResponse.json({ error: 'Say what should change.' }, { status: 400 });
    const [src] = await q<any>("select * from jobs where id=$1 and user_id=$2 and status='done' and kind in ('photoshoot','pack','edit')", [String(body.jobId || ''), u.id]);
    const out = src?.outputs?.[Number(body.index) || 0];
    if (out?.type !== 'image') return NextResponse.json({ error: 'Image not found.' }, { status: 404 });
    cost = CREDITS.edit;
    reason = 'Image edit';
    if ((await balance(u.id)) < cost) return NextResponse.json({ error: `Not enough credits. This needs ${cost} credit.` }, { status: 402 });
    if (src.garment_id) {
      const [g] = await q<any>('select id, image_url, extra_images, analysis from garments where id=$1 and user_id=$2', [src.garment_id, u.id]);
      if (g) {
        garmentId = g.id;
        garment = g.analysis;
        photos = [g.image_url, ...(g.extra_images || [])];
      }
    }
    const category = String(src.meta?.category || garment?.category || '');
    const child = src.meta?.child === true || category === 'kidswear' || /aged 8 to 11/.test(src.input?.prompt || '');
    let review;
    try {
      review = await reviewEdit(request, { image: out.url, garment: garment?.garment_type || '', child });
    } catch (e: any) {
      console.error('edit review failed', e?.status, e?.message || e);
      return NextResponse.json({ error: 'Could not read your request just now. Please try again.' }, { status: 502 });
    }
    if (!review.allowed) return NextResponse.json({ error: review.reason }, { status: 400 });
    reply = { rule: review.rule, ruleCategory: review.everywhere ? null : category || null };
    tasks.push({
      label: `Edit: ${request.length > 40 ? request.slice(0, 39) + '…' : request}`,
      endpoint: MODELS.image,
      input: {
        prompt: editPrompt(review.instruction, garment, photos.length),
        image_urls: [out.url, ...photos],
        num_images: 1,
        ...(src.input?.image_size ? { image_size: src.input.image_size } : {}),
      },
      meta: { category, child, instruction: request, rule: review.rule, edit_of: src.id, view: src.meta?.view || src.label },
    });
  } else if (kind === 'video') {
    const duration = (['10', '20'] as const).find((d) => d === String(body.duration)) || '5';
    const motion = VIDEO_MOTIONS.find((m) => m.id === body.motion) ? String(body.motion) : VIDEO_MOTIONS[0].id;
    cost = { '5': CREDITS.video5, '10': CREDITS.video10, '20': CREDITS.video20 }[duration];
    reason = `Reel ${duration}s`;
    if (duration === '20') {
      if ((await balance(u.id)) < cost) return NextResponse.json({ error: `Not enough credits. This needs ${cost} credits.` }, { status: 402 });
      const image2 = String(body.imageUrl2 || '');
      const images = image2 && image2 !== imageUrl ? [imageUrl, image2] : [imageUrl];
      const extra = String(body.extra || '').slice(0, 300);
      const plan = await planReel({
        images,
        motion: VIDEO_MOTIONS.find((m) => m.id === motion)!.prompt,
        direction: extra,
        brand: [brand?.brand_name, brand?.style_notes].filter(Boolean).join('; '),
      });
      // The planner already works the customer's direction into both shots
      const prompts: [string, string] = plan
        ? [videoPrompt(motion, '', garment, { shot: plan[0] }), videoPrompt(motion, '', garment, { shot: plan[1] })]
        : [videoPrompt(motion, extra, garment), videoPrompt(motion, extra, garment, { second: true })];
      tasks.push({ label: 'Reel 20s', endpoint: MODELS.video, input: { image_url: imageUrl, duration }, reel: { prompts, images } });
    } else {
      tasks.push({ label: `Reel ${duration}s`, endpoint: MODELS.video, input: clipInput(videoPrompt(motion, body.extra, garment), imageUrl, duration) });
    }
  } else {
    return NextResponse.json({ error: 'Unknown tool.' }, { status: 400 });
  }

  if (!(await spend(u.id, cost, reason))) return NextResponse.json({ error: `Not enough credits. This needs ${cost} credits.` }, { status: 402 });

  const batchId = randomUUID();
  const ids: string[] = [];
  let failed = 0;
  for (const t of tasks) {
    const id = randomUUID();
    try {
      let requestId: string;
      let input: Record<string, unknown> & { reel?: Reel } = t.input;
      if (t.reel) {
        const started = await startReel(t.reel.prompts, t.reel.images);
        requestId = started.requestId;
        input = { ...t.input, reel: started.reel };
      } else requestId = await submit(t.endpoint, t.input);
      await q(
        `insert into jobs (id, user_id, batch_id, kind, label, endpoint, request_id, status, input, cost, garment_id, meta)
         values ($1,$2,$3,$4,$5,$6,$7,'pending',$8::jsonb,$9,$10,$11::jsonb)`,
        [id, u.id, batchId, kind, t.label, t.endpoint, requestId, JSON.stringify(input), cost / tasks.length, garmentId, t.meta ? JSON.stringify(t.meta) : null]
      );
      ids.push(id);
    } catch (e: any) {
      failed++;
      console.error('submit failed', e?.message || e);
    }
  }
  if (failed) await grant(u.id, (cost / tasks.length) * failed, 'Refund: could not start job');
  if (!ids.length) return NextResponse.json({ error: 'The AI service is not responding. Your credits were refunded.' }, { status: 502 });
  return NextResponse.json({ ok: true, batchId, ids, cost, ...reply });
}
