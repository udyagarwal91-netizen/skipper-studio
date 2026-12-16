// The "thinking" steps around generation, like Scalio's pipeline:
//  1. analyseGarment  – a vision model reads the garment photo (type, colours, logo text…)
//  2. enhanceDirection – rewrites the user's short direction into clear art direction
//  3. qualityCheck    – compares each result with the real garment; failures are retried once
import { fal } from '@fal-ai/client';
import { CATEGORIES, MODELS } from './config';
import { isLive } from './ai';

export type GarmentAnalysis = {
  garment_type: string;
  gender: string;
  category: string;
  colours: string;
  fabric: string;
  pattern: string;
  logo_text: string;
  logo_placement: string;
  waistband: string;
  details: string;
  description: string;
};

export type QA = { score: number; ok: boolean; colour_match?: boolean; logo_text_match?: boolean | null; design_match?: boolean; anatomy_ok?: boolean; issues?: string; skipped?: boolean };

async function ask(prompt: string, opts: { images?: string[]; system?: string; temperature?: number; maxTokens?: number } = {}): Promise<string> {
  // Try the main model, then the backup: providers retire model IDs, which shows up as a 422.
  const models = [MODELS.llm, MODELS.llmFallback].filter((m, i, a) => m && a.indexOf(m) === i);
  let lastErr: unknown;
  for (const model of models) {
    try {
      const r: any = await fal.subscribe(MODELS.visionEndpoint, {
        input: {
          model,
          prompt,
          system_prompt: opts.system,
          image_urls: opts.images,
          temperature: opts.temperature ?? 0.2,
          max_tokens: opts.maxTokens ?? 800,
        },
      });
      return String(r?.data?.output || '');
    } catch (e: any) {
      lastErr = e;
      console.error(`vision model ${model} failed`, e?.status, JSON.stringify(e?.body?.detail ?? e?.message ?? e).slice(0, 300));
      if (e?.status !== 422) break; // only a model/input problem is worth retrying with the backup
    }
  }
  throw lastErr;
}

function parseJSON<T>(text: string): T | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  // Models sometimes leave a trailing comma before the closing brace, which strict JSON rejects
  for (const t of [m[0], m[0].replace(/,(\s*[}\]])/g, '$1')]) {
    try {
      return JSON.parse(t) as T;
    } catch {}
  }
  return null;
}

const clean = (v: unknown, n = 300) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export function emptyAnalysis(): GarmentAnalysis {
  return { garment_type: '', gender: '', category: '', colours: '', fabric: '', pattern: '', logo_text: '', logo_placement: '', waistband: '', details: '', description: '' };
}

export function normaliseAnalysis(a: Partial<GarmentAnalysis> | null | undefined): GarmentAnalysis {
  const out = emptyAnalysis();
  if (!a) return out;
  for (const k of Object.keys(out) as (keyof GarmentAnalysis)[]) out[k] = clean(a[k], k === 'description' ? 700 : 200);
  if (!CATEGORIES.find((c) => c.id === out.category)) out.category = '';
  return out;
}

export async function analyseGarment(imageUrls: string[]): Promise<GarmentAnalysis> {
  if (!isLive()) {
    return normaliseAnalysis({
      garment_type: 'Demo garment (add FAL_KEY for real analysis)',
      colours: 'navy blue',
      fabric: 'cotton jersey',
      logo_text: '',
      description: 'Demo mode: in live mode a vision model describes the exact garment here: type, colours, fabric, print, logo and waistband text, seams and trims.',
    });
  }
  const cats = CATEGORIES.map((c) => `'${c.id}'`).join(' | ');
  const system =
    'You are a senior garment merchandiser and QC inspector. You describe garments so precisely that an AI image model can reproduce them exactly. You never guess text you cannot read.';
  const prompt = `${imageUrls.length > 1 ? `These ${imageUrls.length} photos show the same garment from different angles. Combine what you see in all of them.` : 'Look at this garment photo.'} Return ONLY a JSON object with these keys:
garment_type (e.g. "men's mid-rise trunk", "round-neck half-sleeve t-shirt"),
gender ("men" | "women" | "boys" | "girls" | "unisex"),
category (one of ${cats}),
colours (main and secondary colours, precise names),
fabric (likely fabric and knit/weave, finish),
pattern (solid / stripes / print — describe the print),
logo_text (the EXACT text printed on the garment, label or waistband, letter for letter; "" if none or unreadable),
logo_placement (where the text/logo sits, its colour and size),
waistband (width, colour, text/jacquard, or "" if not applicable),
details (seams, stitching, neckline, sleeves, pockets, fly, trims, tags),
description (one dense paragraph of 50–90 words that fully specifies the garment for exact reproduction).`;
  const out = await ask(prompt, { images: imageUrls, system, temperature: 0.1 });
  return normaliseAnalysis(parseJSON<GarmentAnalysis>(out));
}

export async function enhanceDirection(direction: string, context: string): Promise<string> {
  const d = direction.trim();
  if (!d || !isLive()) return d;
  try {
    const out = await ask(
      `Context: ${context}\nUser's direction: "${d.slice(0, 300)}"\nRewrite the direction as one or two concrete, visual sentences for an image model (pose, expression, styling, lighting, camera). Do not mention or change the garment itself. Keep it non-suggestive. Output only the sentences.`,
      { system: 'You are an art director for Indian e-commerce fashion photography.', temperature: 0.5, maxTokens: 200 }
    );
    return clean(out, 400) || d;
  } catch {
    return d;
  }
}

/** Writes the two matching 10-second shots of a 20s reel. Returns null if unavailable, so the caller can use its own prompts. */
export async function planReel(o: { images: string[]; motion: string; direction: string; brand: string }): Promise<[string, string] | null> {
  if (!isLive()) return null;
  const two = o.images.length > 1;
  try {
    const out = await ask(
      `Plan a 20-second fashion product reel made of two 10-second shots for an image-to-video model.
${two ? 'Image 1 is the first frame of shot 1. Image 2 is the first frame of shot 2. The shots are joined with a clean cut.' : 'The image is the first frame of shot 1. Shot 2 continues without a cut from the last frame of shot 1, so shot 1 must end with the model steady, facing the camera, with the garment fully visible.'}
Main movement the customer chose: ${o.motion}
${o.direction ? `Customer's direction: "${o.direction}"` : ''}
${o.brand ? `Brand: ${o.brand}` : ''}
Rules:
- Each shot: 40 to 80 words, present tense, describing only model movement, camera movement and pacing that fit in 10 seconds. One or two simple, slow actions per shot.
- Shot 1 introduces the whole look; shot 2 adds something new (another angle, a detail or a confident finish) without repeating shot 1.
- Same person, setting, lighting and pace in both shots. Start from exactly what the image shows; never reveal a side of the garment that the images do not show.
- The garment is the hero: camera moves settle on the garment, never on the face alone. Do not zoom out beyond the starting frame, and no fades.
- Do not describe changes to the garment, its colour or its text. Non-suggestive, catalogue style. No text on screen, no scene changes inside a shot.
Return ONLY JSON: {"shot1": "...", "shot2": "..."}`,
      { images: o.images, system: 'You are a fashion film director who writes prompts for AI video models.', temperature: 0.5, maxTokens: 1500 }
    );
    const j = parseJSON<{ shot1: string; shot2: string }>(out);
    const a = clean(j?.shot1, 900);
    const b = clean(j?.shot2, 900);
    return a && b ? [a, b] : null;
  } catch {
    return null;
  }
}

export async function qualityCheck(garmentUrls: string[], outputUrl: string, a: GarmentAnalysis | null, minScore: number, view = ''): Promise<QA> {
  if (!isLive()) {
    // DEMO_QA=fail lets you test the retry flow without an AI key
    if (process.env.DEMO_QA === 'fail') return { score: 4, ok: false, issues: 'Demo: forced quality-check failure' };
    return { score: 0, ok: true, skipped: true };
  }
  const photos = garmentUrls.filter((x) => /^https?:/.test(x));
  if (!photos.length) return { score: 0, ok: true, skipped: true };
  try {
    const expected = a?.logo_text ? `Expected text on the garment: "${a.logo_text}" (${a.logo_placement || 'see image 1'}).` : 'The garment may have no readable text.';
    const out = await ask(
      `${photos.length > 1 ? `Images 1 to ${photos.length} are photos of the same real garment from different angles.` : 'Image 1 is the real garment.'} Image ${photos.length + 1} is an AI catalogue photo that must show EXACTLY that garment worn by a model.
${view ? `Requested view: "${view}". Judge only the parts of the garment visible from this view; do not mark it down for details that this view naturally hides.` : ''}
${a?.description ? `Garment spec: ${a.description}` : ''}
${expected}
Judge only garment fidelity and basic realism. Return ONLY JSON:
{"score": 1-10 (10 = indistinguishable garment), "colour_match": true/false, "logo_text_match": true/false/null (null if no text expected or this view hides it), "design_match": true/false (cut, print, trims, waistband), "anatomy_ok": true/false (hands, limbs, face natural), "issues": "short list of problems or ''"}`,
      { images: [...photos, outputUrl], temperature: 0, maxTokens: 300 }
    );
    const j = parseJSON<QA>(out);
    if (!j || typeof j.score !== 'number') return { score: 0, ok: true, skipped: true };
    const ok = j.score >= minScore && j.colour_match !== false && j.design_match !== false && j.logo_text_match !== false && j.anatomy_ok !== false;
    return { ...j, issues: clean(j.issues, 240), ok };
  } catch {
    return { score: 0, ok: true, skipped: true };
  }
}
