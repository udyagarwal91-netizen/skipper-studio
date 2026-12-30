// Connector for Claude (Model Context Protocol, streamable HTTP, stateless).
// Every tool goes through the same API routes as the website, so credits, safety rules and quality checks are identical.
import { userForKey } from '@/lib/connect';
import { runAs, type User } from '@/lib/auth';
import { q, balance } from '@/lib/db';
import { isLive, uploadToStorage } from '@/lib/ai';
import { CREDITS, MODEL_LOOKS, POSES, SCENES, VIDEO_MOTIONS } from '@/lib/config';
import { POST as garmentsPOST } from '@/app/api/garments/route';
import { POST as generatePOST } from '@/app/api/generate/route';
import { GET as jobsGET } from '@/app/api/jobs/route';
import { GET as modelsGET } from '@/app/api/models/route';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const LOOKS = MODEL_LOOKS.filter((l) => l.adult);
const pick = (l: { id: string; label: string }[]) => l.map(({ id, label }) => ({ id, label }));
const str = (description: string, extra = {}) => ({ type: 'string', description, ...extra });

const TOOLS = [
  {
    name: 'studio_info',
    description: 'Credits left, credit costs, and the models, poses, scenes and reel movements that can be chosen.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { title: 'Studio info', readOnlyHint: true },
  },
  {
    name: 'upload_garment',
    description: 'Upload one flat-lay or hanger photo of a garment and read its type, colours, logo text and details. Costs no credits. Returns garment_id.',
    inputSchema: { type: 'object', properties: { image_base64: str('JPG, PNG or WEBP photo as base64, up to 700 KB'), mime_type: str('image/jpeg, image/png or image/webp') }, required: ['image_base64'] },
    annotations: { title: 'Upload a garment', readOnlyHint: false, destructiveHint: false },
  },
  {
    name: 'create_photos',
    description: `Start on-model photos of an uploaded garment, one per pose. Costs ${CREDITS.photo} credit per photo. Adult models only. Returns job ids for check_jobs; photos take one to three minutes.`,
    inputSchema: {
      type: 'object',
      properties: {
        garment_id: { type: 'number' },
        category: str('Product category; leave out to use the one read from the photo', { enum: ['innerwear-men', 'innerwear-women', 'tshirt', 'trackpants', 'ethnic', 'western'] }),
        look: str(`Model: ${LOOKS.map((l) => l.id).join(', ')}, or a saved brand model such as saved:3`),
        poses: { type: 'array', items: { type: 'string', enum: POSES.map((p) => p.id) }, maxItems: 4 },
        scene: str('Background', { enum: SCENES.map((s) => s.id) }),
        aspect: str('Shape', { enum: ['3:4', '1:1', '9:16'] }),
        direction: str('Optional art direction'),
      },
      required: ['garment_id', 'look', 'poses'],
    },
    annotations: { title: 'Create model photos', readOnlyHint: false, destructiveHint: false },
  },
  {
    name: 'create_reel',
    description: `Start a reel from one finished photo. 5 seconds costs ${CREDITS.video5} credits, 10 seconds ${CREDITS.video10}, 20 seconds ${CREDITS.video20}.`,
    inputSchema: {
      type: 'object',
      properties: { job_id: str('Job of the finished photo'), index: { type: 'number' }, seconds: { type: 'number', enum: [5, 10, 20] }, motion: str('Movement', { enum: VIDEO_MOTIONS.map((m) => m.id) }) },
      required: ['job_id'],
    },
    annotations: { title: 'Create a reel', readOnlyHint: false, destructiveHint: false },
  },
  {
    name: 'check_jobs',
    description: 'Progress of photos and reels. Without ids it lists the latest finished work.',
    inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, maxItems: 20 } } },
    annotations: { title: 'Check progress', readOnlyHint: true },
  },
  {
    name: 'get_photo',
    description: 'One finished photo as a JPG.',
    inputSchema: { type: 'object', properties: { job_id: str('Job id'), index: { type: 'number' }, width: { type: 'number', description: '200 to 1400, default 1200' } }, required: ['job_id'] },
    annotations: { title: 'Get a photo', readOnlyHint: true },
  },
];

class ToolError extends Error {}

async function api(res: Response) {
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new ToolError(j.error || 'Skipper Studio could not do this. Try again.');
  return j;
}
const post = (body: unknown) => new Request('http://studio.local/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function finished(u: User, jobId: unknown, index: unknown): Promise<string> {
  const [j] = await q<{ outputs: { type: string; url: string }[] | null }>("select outputs from jobs where id=$1 and user_id=$2 and status='done'", [String(jobId || ''), u.id]);
  const o = j?.outputs?.[Number(index) || 0];
  if (o?.type !== 'image') throw new ToolError('This photo is not ready or was not found.');
  return o.url;
}

async function readFileOrUrl(url: string): Promise<Buffer> {
  if (/^https:\/\//.test(url)) {
    const r = await fetch(url);
    if (!r.ok) throw new ToolError('This photo is no longer stored. Create it again.');
    return Buffer.from(await r.arrayBuffer());
  }
  // demo mode keeps files in /public
  const path = await import('path');
  const root = path.join(process.cwd(), 'public');
  const file = path.normalize(path.join(root, url));
  if (!file.startsWith(root + path.sep)) throw new ToolError('Photo not found.');
  return (await import('fs/promises')).readFile(file);
}

type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };

async function run(u: User, name: string, a: any): Promise<unknown | Content[]> {
  switch (name) {
    case 'studio_info': {
      const { models } = await api(await modelsGET());
      return {
        credits: await balance(u.id),
        live: isLive(),
        costs: { photo: CREDITS.photo, reel5: CREDITS.video5, reel10: CREDITS.video10, reel20: CREDITS.video20 },
        looks: [...models.filter((m: any) => m.adult && m.status === 'done').map((m: any) => ({ id: `saved:${m.id}`, label: `${m.name} (your model)` })), ...pick(LOOKS)],
        poses: pick(POSES),
        scenes: pick(SCENES),
        motions: pick(VIDEO_MOTIONS),
      };
    }
    case 'upload_garment': {
      const type = String(a.mime_type || 'image/jpeg');
      if (!/^image\/(jpeg|png|webp)$/.test(type)) throw new ToolError('Send a JPG, PNG or WEBP photo.');
      const bytes = Buffer.from(String(a.image_base64 || '').replace(/^data:[^,]*,/, ''), 'base64');
      if (bytes.length < 500 || bytes.length > 4 * 1024 * 1024) throw new ToolError('The photo is empty or larger than 4 MB.');
      let url: string;
      try {
        url = await uploadToStorage(new File([new Uint8Array(bytes)], 'garment.jpg', { type }));
      } catch (e: any) {
        console.error('connector upload failed', e?.status, e?.message || e);
        throw new ToolError('The image service is not available just now. Try again in a few minutes.');
      }
      const g = await api(await garmentsPOST(post({ images: [url] })));
      return { garment_id: g.id, analysis: g.analysis, warning: g.warning || '' };
    }
    case 'create_photos': {
      const look = String(a.look || '');
      if (look.startsWith('saved:')) {
        const [m] = await q<{ look: string }>('select look from brand_models where id=$1 and user_id=$2', [Number(look.slice(6)) || 0, u.id]);
        if (!m || !LOOKS.some((l) => l.id === m.look)) throw new ToolError('Choose an adult model.');
      } else if (!LOOKS.some((l) => l.id === look)) throw new ToolError('Choose an adult model.');
      const r = await api(
        await generatePOST(
          post({ kind: 'photoshoot', garmentId: Number(a.garment_id) || -1, category: a.category, look, poses: a.poses, scene: a.scene || 'white', aspect: a.aspect || '3:4', count: 1, extra: a.direction || '' })
        )
      );
      return { job_ids: r.ids, cost: r.cost, credits_left: await balance(u.id) };
    }
    case 'create_reel': {
      const imageUrl = await finished(u, a.job_id, a.index);
      const r = await api(await generatePOST(post({ kind: 'video', imageUrl, duration: String(a.seconds || 5), motion: a.motion || 'turn' })));
      return { job_ids: r.ids, cost: r.cost, credits_left: await balance(u.id) };
    }
    case 'check_jobs': {
      const ids = Array.isArray(a.ids) ? a.ids.map(String).filter((x: string) => /^[\w-]+$/.test(x)).slice(0, 20) : [];
      const { jobs } = await api(await jobsGET(new Request(`http://studio.local/${ids.length ? `?ids=${ids.join(',')}` : ''}`)));
      return {
        jobs: jobs
          .filter((j: any) => ids.length || j.status === 'done')
          .slice(0, 40)
          .map((j: any) => ({
            id: j.id,
            kind: j.kind,
            label: j.label,
            status: j.status,
            stage: j.stage,
            error: j.error,
            created_at: j.created_at,
            outputs: j.outputs.map((o: any) => ({ type: o.type, url: o.url, score: o.qa?.skipped ? null : o.qa?.score ?? null, issues: o.qa?.ok === false ? o.qa.issues : '' })),
          })),
      };
    }
    case 'get_photo': {
      const file = await readFileOrUrl(await finished(u, a.job_id, a.index));
      const width = Math.min(1400, Math.max(200, Number(a.width) || 1200));
      const sharp = (await import('sharp')).default;
      const jpg = await sharp(file).rotate().resize({ width, withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 82 }).toBuffer();
      return [{ type: 'image', data: jpg.toString('base64'), mimeType: 'image/jpeg' }] as Content[];
    }
  }
  throw new ToolError('Unknown tool.');
}

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
const headers = { 'cache-control': 'no-store' };

async function answer(u: User, m: any) {
  const ok = (result: unknown) => ({ jsonrpc: '2.0', id: m.id, result });
  switch (m?.method) {
    case 'initialize':
      return ok({
        protocolVersion: VERSIONS.includes(m.params?.protocolVersion) ? m.params.protocolVersion : VERSIONS[1],
        capabilities: { tools: {} },
        serverInfo: { name: 'Skipper Studio', version: '1.0.0' },
        instructions: 'Makes on-model photos and reels from garment photos. Photos and reels spend credits: tell the user the cost and get a yes first.',
      });
    case 'ping':
      return ok({});
    case 'tools/list':
      return ok({ tools: TOOLS });
    case 'tools/call':
      try {
        const out = await runAs(u, () => run(u, String(m.params?.name), m.params?.arguments || {}));
        return ok({ content: Array.isArray(out) ? out : [{ type: 'text', text: JSON.stringify(out) }] });
      } catch (e: any) {
        if (!(e instanceof ToolError)) console.error('connector tool failed', m.params?.name, e?.message || e);
        return ok({ isError: true, content: [{ type: 'text', text: e instanceof ToolError ? e.message : 'Skipper Studio had a problem. Try again.' }] });
      }
    default:
      return { jsonrpc: '2.0', id: m?.id ?? null, error: { code: -32601, message: 'Method not found' } };
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const u = await userForKey((await params).key);
  if (!u) return Response.json({ error: 'This connector link is not active. Make a new one in Skipper Studio, Brand page.' }, { status: 404, headers });
  const body = await req.json().catch(() => null);
  if (!body) return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, { status: 400, headers });
  const list = (Array.isArray(body) ? body : [body]).slice(0, 10).filter((m) => m && m.id !== undefined && m.method);
  if (!list.length) return new Response(null, { status: 202, headers });
  const out = [];
  for (const m of list) out.push(await answer(u, m));
  return Response.json(Array.isArray(body) ? out : out[0], { headers });
}

// No server-to-client stream and no sessions
export const GET = () => new Response(null, { status: 405, headers: { allow: 'POST', ...headers } });
export const DELETE = GET;
