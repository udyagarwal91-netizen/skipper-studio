// Prompt builder + fal.ai queue. With no FAL_KEY set, runs in DEMO mode (no real generation, no cost).
import { fal } from '@fal-ai/client';
import { CATEGORIES, CATEGORY_RULES, MODEL_LOOKS, POSES, SCENES, PACK_VIEWS, VIDEO_MOTIONS } from './config';
import type { GarmentAnalysis } from './llm';

export const isLive = () => !!process.env.FAL_KEY;
if (process.env.FAL_KEY) fal.config({ credentials: process.env.FAL_KEY });

export type Brand = { brand_name?: string | null; category?: string | null; audience?: string | null; style_notes?: string | null };
export type SavedModel = { id: number; name: string; look: string; description: string | null; image_url: string };

const QUALITY =
  'Photorealistic, natural skin texture, realistic body proportions and hands, sharp focus on the garment, high-end e-commerce catalogue quality. No added text, watermarks or logos beyond what is printed on the garment itself.';

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];

/** How the prompt refers to the garment photos, which always come first in image_urls. */
const garmentRef = (n = 1) => (n > 1 ? `first ${n} reference images` : 'first reference image');

function fidelity(a?: GarmentAnalysis | null, photos = 1) {
  const lines = [
    ...(photos > 1
      ? [`The ${garmentRef(photos)} all show the same single garment from different angles. Use whichever photo matches the requested view, e.g. the back photo for a back view.`]
      : []),
    `The garment must stay 100% identical to the ${garmentRef(photos)}: same colour, fabric texture and knit, print, logo, label and waistband text, stitching, trims, seams and cut. Do not redesign, recolour, add or remove any detail. Keep every colour in a print as strong and contrasting as in the photo, with the same motif size and density.`,
  ];
  if (a?.description) lines.push(`Garment specification: ${a.description}`);
  if (a?.colours) lines.push(`Exact colours: ${a.colours}.`);
  if (a?.logo_text)
    lines.push(
      `The garment carries the printed text "${a.logo_text}"${a.logo_placement ? ` (${a.logo_placement})` : ''}. Reproduce this text exactly, letter for letter, in the same position, colour and weight. Do not invent any other text.`
    );
  if (a?.waistband) lines.push(`Waistband: ${a.waistband}.`);
  return lines.join(' ');
}

/** Which part of the body the product covers. Older garments have no `covers`, so fall back to the garment type. */
function coverage(a?: GarmentAnalysis | null): string {
  if (a?.covers) return a.covers;
  const t = a?.garment_type || '';
  if (/\b(set|combo|dress|saree|lehenga|suit|gown|jumpsuit|co-?ord)\b/i.test(t)) return 'full';
  if (/\b(panty|panties|briefs?|trunks?|boxers?|hipster|shorts|pants?|trackpants?|joggers?|jeans|trousers?|leggings?|skirt|bottoms?)\b/i.test(t)) return 'bottom';
  if (/\b(bra|bralette|camisole|vest|t-?shirt|tee|polo|shirt|top|kurta|kurti|jacket|hoodie|sweatshirt)\b/i.test(t)) return 'top';
  return '';
}

/** What the model wears besides the product. Without this the AI invents matching pieces the brand does not sell. */
export function stylingLine(category: string, a?: GarmentAnalysis | null): string {
  const part = coverage(a);
  const item = a?.garment_type || 'garment in the reference photos';
  if (part === 'full') return `The product is the complete ${item}. Show all of its pieces and add no extra printed or matching clothing.`;
  // White reads as "not included", unless the product itself is white
  const plain = /\b(white|cream|ivory|off-?white)\b/i.test(a?.colours || '') ? 'solid skin-tone beige' : 'solid white';
  let other = 'Everything else worn is plain, solid and neutral.';
  if (category === 'innerwear-women' && part === 'bottom') other = `On top the model wears a simple, completely plain, ${plain}, full-coverage bra with no print, pattern, lace or logo.`;
  else if (category === 'innerwear-women' && part === 'top') other = `Below, the model wears simple, completely plain, ${plain}, full-coverage briefs with no print, pattern, lace or logo.`;
  else if (category === 'innerwear-men' && part === 'top') other = `Below, the model wears completely plain, ${plain} trunks with no print or logo.`;
  else if (category === 'innerwear-men' && part === 'bottom') other = 'No other garment is worn.';
  return `The ONLY product is the ${item}. ${other} No other clothing may copy the print, pattern or colour of the product, or look like part of a matching set.`;
}

const rulesLine = (rules?: string[]) => (rules?.length ? `Always follow these rules: ${rules.map((r) => r.replace(/[.\s]*$/, '.')).join(' ')}` : '');

/** Edit of a finished photo: image 1 is the photo, the rest are the real garment. */
export function editPrompt(instruction: string, a: GarmentAnalysis | null, photos: number) {
  return [
    `Edit the first reference image. Requested change: ${instruction}`,
    'Change only what was requested. Keep the same person, face, body, pose, framing, background and lighting wherever the request does not mention them.',
    photos
      ? `The product being sold is the ${a?.garment_type || 'garment'} shown in the other ${photos > 1 ? `${photos} reference images` : 'reference image'}. It must match those photos exactly: same colours, print, text, trims and cut.${a?.logo_text ? ` Its printed text reads "${a.logo_text}", letter for letter.` : ''}`
      : 'Keep the product garment exactly as it is.',
    'Neutral, non-suggestive catalogue photo with the same or greater clothing coverage.',
    QUALITY,
  ].join(' ');
}

function brandLine(b?: Brand | null) {
  if (!b) return '';
  const parts = [] as string[];
  if (b.brand_name) parts.push(`Brand: ${b.brand_name}.`);
  if (b.audience) parts.push(`Target customer: ${b.audience}.`);
  if (b.style_notes) parts.push(`Brand look: ${b.style_notes}.`);
  return parts.join(' ');
}

function categoryLine(catId: string) {
  const c = CATEGORIES.find((x) => x.id === catId);
  if (!c) return '';
  return `Product category: ${c.label}. ${CATEGORY_RULES[catId] || ''}`;
}

function subject(look: string, saved?: SavedModel | null, photos = 1) {
  if (saved)
    return `the same person shown in the ${ORDINALS[photos]} reference image (${saved.description || saved.name}) (keep their face, skin tone, hair and body type identical),`;
  return MODEL_LOOKS.find((m) => m.id === look)!.prompt;
}

/** Returns an error message, or null when the model/category combination is allowed. */
export function validateLook(lookId: string, catId: string, saved?: SavedModel | null): string | null {
  const baseLook = saved ? saved.look : lookId;
  const look = MODEL_LOOKS.find((m) => m.id === baseLook);
  const cat = CATEGORIES.find((c) => c.id === catId);
  if (!look) return 'Choose a model.';
  if (!cat) return 'Choose a product category.';
  if (!look.adult && cat.innerwear) return 'Child models are not available for innerwear. Choose an adult model.';
  return null;
}

export function photoshootPrompt(
  o: { look: string; pose: string; scene: string; category: string; direction?: string },
  ctx: { brand?: Brand | null; garment?: GarmentAnalysis | null; saved?: SavedModel | null; photos?: number; rules?: string[] }
) {
  const pose = POSES.find((p) => p.id === o.pose) || POSES[0];
  const scene = SCENES.find((s) => s.id === o.scene) || SCENES[0];
  const inner = !!CATEGORIES.find((c) => c.id === o.category)?.innerwear;
  // innerwear is cropped neck-to-thigh, so drop "full body" from the pose
  const poseText = inner ? pose.prompt.replace(/,?\s*full body/gi, '') : pose.prompt;
  return [
    `Professional fashion e-commerce photoshoot. Show ${subject(o.look, ctx.saved, ctx.photos)} wearing exactly the garment from the ${garmentRef(ctx.photos)}${ctx.garment?.garment_type ? ` (${ctx.garment.garment_type})` : ''}.`,
    fidelity(ctx.garment, ctx.photos),
    `Pose: ${poseText}.`,
    `Setting: ${scene.prompt}.`,
    categoryLine(o.category),
    stylingLine(o.category, ctx.garment),
    brandLine(ctx.brand),
    rulesLine(ctx.rules),
    o.direction ? `Art direction: ${o.direction}` : '',
    QUALITY,
  ]
    .filter(Boolean)
    .join(' ');
}

export function packPrompt(
  view: (typeof PACK_VIEWS)[number],
  o: { look: string; category: string },
  ctx: { brand?: Brand | null; garment?: GarmentAnalysis | null; saved?: SavedModel | null; photos?: number; rules?: string[] }
) {
  const inner = !!CATEGORIES.find((c) => c.id === o.category)?.innerwear;
  const viewText = inner ? view.prompt.replace(/,?\s*full body/gi, '') : view.prompt;
  return [
    `Marketplace product listing photo. Show ${subject(o.look, ctx.saved, ctx.photos)} wearing exactly the garment from the ${garmentRef(ctx.photos)}${ctx.garment?.garment_type ? ` (${ctx.garment.garment_type})` : ''}.`,
    fidelity(ctx.garment, ctx.photos),
    `View: ${viewText}.`,
    'Plain seamless white background, even shadow-free studio lighting, garment centred, consistent framing, same model and lighting across the whole set.',
    categoryLine(o.category),
    stylingLine(o.category, ctx.garment),
    brandLine(ctx.brand),
    rulesLine(ctx.rules),
    QUALITY,
  ]
    .filter(Boolean)
    .join(' ');
}

export function portraitPrompt(look: string, description: string) {
  const base = MODEL_LOOKS.find((m) => m.id === look)!;
  return [
    `Professional model test shoot (comp card) of ${base.prompt}${description ? `, ${description}` : ''}.`,
    'Front-facing, head to mid-thigh, relaxed neutral expression, wearing a plain fitted white crew-neck t-shirt and plain dark trousers.',
    'Plain light grey seamless studio background, soft even lighting, sharp focus, photorealistic natural skin, no text.',
  ].join(' ');
}

const SECOND_SHOT = 'The model makes one small, natural change of stance, then holds a confident catalogue pose facing the camera. The camera moves in slowly and settles on the garment.';

/** `shot` replaces the motion text (written by planReel); `second` is the fallback for shot 2 of a 20s reel. */
export function videoPrompt(motionId: string, extra?: string, garment?: GarmentAnalysis | null, o: { shot?: string; second?: boolean } = {}) {
  const m = VIDEO_MOTIONS.find((v) => v.id === motionId) || VIDEO_MOTIONS[0];
  return [
    o.shot || (o.second ? SECOND_SHOT : m.prompt),
    `Keep the garment exactly as in the image${garment?.garment_type ? ` (${garment.garment_type}${garment.colours ? `, ${garment.colours}` : ''})` : ''}: same colour, print, logo text and fit. Realistic fabric movement, natural body motion, no morphing.`,
    extra ? extra.slice(0, 300) : '',
  ]
    .filter(Boolean)
    .join(' ');
}

// ── queue ─────────────────────────────────────────────────
export async function submit(endpoint: string, input: Record<string, unknown>): Promise<string> {
  if (!isLive()) return `demo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const r = await fal.queue.submit(endpoint, { input });
  return r.request_id;
}

export type Output = { type: 'image' | 'video'; url: string; qa?: any; retried?: boolean };
export type CheckResult = { status: 'pending' | 'done' | 'failed'; outputs?: Output[]; error?: string };

export async function check(endpoint: string, requestId: string, job: { kind: string; created_at: string | Date; updated_at?: string | Date; input: any }): Promise<CheckResult> {
  if (requestId.startsWith('demo-')) {
    const since = new Date(job.updated_at || job.created_at).getTime();
    if (Date.now() - since < 4000) return { status: 'pending' };
    const src = job.input?.image_urls?.[0] || job.input?.image_url || '/demo-model.svg';
    const n = job.input?.num_images || 1;
    return { status: 'done', outputs: Array.from({ length: n }, () => ({ type: 'image' as const, url: src })) };
  }
  try {
    const st: any = await fal.queue.status(endpoint, { requestId, logs: false });
    if (st.status !== 'COMPLETED') return { status: 'pending' };
    const res: any = await fal.queue.result(endpoint, { requestId });
    const d = res?.data || {};
    const outputs: Output[] = [];
    for (const img of d.images || []) if (img?.url) outputs.push({ type: 'image', url: img.url });
    if (d.video?.url) outputs.push({ type: 'video', url: d.video.url });
    if (!outputs.length) return { status: 'failed', error: 'The AI returned no output. Try a clearer garment photo.' };
    return { status: 'done', outputs };
  } catch (e: any) {
    const msg = e?.body?.detail ? JSON.stringify(e.body.detail).slice(0, 300) : String(e?.message || e).slice(0, 300);
    if (e?.status && e.status >= 400) return { status: 'failed', error: msg };
    return { status: 'pending' };
  }
}

export async function uploadToStorage(file: File): Promise<string> {
  if (isLive()) return await fal.storage.upload(file);
  const fs = await import('fs/promises');
  const path = await import('path');
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const dir = path.join(process.cwd(), 'public', 'uploads');
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  return `/uploads/${name}`;
}
