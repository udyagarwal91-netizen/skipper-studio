import { redirect } from 'next/navigation';
import { getUser } from '@/lib/auth';
import { balance, q } from '@/lib/db';
import { CREDITS } from '@/lib/config';

export const dynamic = 'force-dynamic';

export default async function StudioHome() {
  const user = await getUser();
  if (!user) redirect('/login');
  const [brand] = await q('select brand_name, category from brands where user_id=$1', [user.id]);
  const credits = await balance(user.id);
  const [{ n }] = await q<{ n: number }>("select count(*)::int as n from jobs where user_id=$1 and status='done'", [user.id]);
  return (
    <div style={{ padding: '28px 0 60px' }}>
      <h2>Hi {user.name?.split(' ')[0] || 'there'}{brand?.brand_name ? ` — ${brand.brand_name}` : ''}</h2>
      <p className="muted">
        You have <b>{Math.round(credits * 100) / 100} credits</b> · {n} finished creations.
        {!brand?.category && (
          <>
            {' '}
            <a href="/studio/brand">Complete your brand profile</a> for better results.
          </>
        )}
      </p>
      <div className="grid g3 tools" style={{ marginTop: 22 }}>
        <a className="card" href="/studio/photoshoot">
          <span className="pill">{CREDITS.photo} credit / image</span>
          <h3 style={{ marginTop: 10 }}>Fashion photoshoot</h3>
          <p className="small muted">Garment photo → on-model images. Choose model, pose and scene.</p>
        </a>
        <a className="card" href="/studio/pack">
          <span className="pill">{CREDITS.pack} credits / pack</span>
          <h3 style={{ marginTop: 10 }}>Marketplace photo pack</h3>
          <p className="small muted">Front, back, side and close-up on white. Ready for Myntra, Flipkart, Amazon, Meesho.</p>
        </a>
        <a className="card" href="/studio/video">
          <span className="pill">{CREDITS.video5} credits / 5s reel</span>
          <h3 style={{ marginTop: 10 }}>Product reel</h3>
          <p className="small muted">Turn any image into a short video for Reels, ads and WhatsApp status.</p>
        </a>
      </div>
      <a className="card tools" href="/studio/models" style={{ display: 'block', marginTop: 16, color: 'inherit', textDecoration: 'none' }}>
        <span className="pill">{CREDITS.model} credits / model</span>
        <h3 style={{ marginTop: 10 }}>Brand models</h3>
        <p className="small muted" style={{ margin: 0 }}>Create your own models once and use the same faces across every SKU.</p>
      </a>
      <div className="card" style={{ marginTop: 22 }}>
        <h3>Tips for the best results</h3>
        <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
          <li>Photograph the garment flat on a plain surface or on a mannequin, in daylight, with the whole piece in frame.</li>
          <li>Make labels, prints and waistband text clearly visible: the AI copies what it can see.</li>
          <li>Start with 1 image to check the look, then make more variations.</li>
        </ul>
      </div>
    </div>
  );
}
