import Logo from '@/components/Logo';
import { APP_NAME, CREDITS, PLANS, WHATSAPP } from '@/lib/config';
import { getUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const user = await getUser().catch(() => null);
  const wa = WHATSAPP ? `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Hi, I want to try ${APP_NAME} for my brand`)}` : '/signup';
  return (
    <>
      <header className="topbar">
        <div className="wrap">
          <Logo />
          <nav className="nav">
            <a href="#how">How it works</a>
            <a href="#pricing">Pricing</a>
          </nav>
          <div className="spacer" />
          {user ? (
            <a className="btn small" href="/studio">Open studio</a>
          ) : (
            <>
              <a href="/login" className="small">Log in</a>
              <a className="btn small" href="/signup">Start free</a>
            </>
          )}
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="wrap">
            <span className="pill warn">Built by a garment manufacturer, for garment brands</span>
            <h1 style={{ marginTop: 16 }}>
              Catalogue shoots from
              <br />
              one garment photo.
            </h1>
            <p className="lead">
              Upload a flat-lay or mannequin photo. Get on-model images, Myntra / Flipkart / Amazon / Meesho photo packs and short
              reels in minutes. No studio, no models, no waiting for a shoot date.
            </p>
            <div className="row" style={{ marginTop: 24 }}>
              <a className="btn accent" href="/signup">Start free with {PLANS[0].credits} credits</a>
              <a className="btn ghost" href={wa}>{WHATSAPP ? 'Talk to us on WhatsApp' : 'Create an account'}</a>
            </div>
          </div>
        </section>

        <section className="section" id="how">
          <div className="wrap">
            <h2>How it works</h2>
            <div className="grid g3" style={{ marginTop: 20 }}>
              {[
                ['Upload your garment', 'A clear phone photo of the product, laid flat or on a mannequin, is enough.'],
                ['Pick model, pose and scene', 'Indian men, women and kids models. Studio, lifestyle, gym or festive settings.'],
                ['Download and list', 'High-resolution images sized for every marketplace, plus reels for Instagram and ads.'],
              ].map(([t, d], i) => (
                <div className="card" key={t}>
                  <div className="step-n">{i + 1}</div>
                  <h3>{t}</h3>
                  <p className="muted small">{d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="section">
          <div className="wrap">
            <h2>What you can make</h2>
            <div className="grid g3" style={{ marginTop: 20 }}>
              <div className="card">
                <h3>Fashion photoshoot</h3>
                <p className="muted small">On-model images in the pose and setting you choose. Up to 4 variations at a time.</p>
                <span className="pill">{CREDITS.photo} credit per image</span>
              </div>
              <div className="card">
                <h3>Marketplace photo pack</h3>
                <p className="muted small">Front, back, side and close-up on white. Consistent model and lighting across the set.</p>
                <span className="pill">{CREDITS.pack} credits per pack</span>
              </div>
              <div className="card">
                <h3>Product reels</h3>
                <p className="muted small">Turn any image into a 5, 10 or 20 second video for Reels, WhatsApp status and ads.</p>
                <span className="pill">{CREDITS.video5} credits for 5s · {CREDITS.video10} for 10s · {CREDITS.video20} for 20s</span>
              </div>
            </div>
          </div>
        </section>

        <section className="section">
          <div className="wrap">
            <h2>Your garment, exactly. Not a look-alike.</h2>
            <p className="muted" style={{ maxWidth: 680 }}>
              Generic AI tools change your print, blur your waistband and invent logos. {APP_NAME} is built around garment accuracy.
            </p>
            <div className="grid g3" style={{ marginTop: 20 }}>
              <div className="card">
                <h3>Reads your garment first</h3>
                <p className="muted small">AI notes the exact colours, fabric, print and the text on your logo and waistband. You check it, and it's locked into every shot.</p>
              </div>
              <div className="card">
                <h3>Checks every image</h3>
                <p className="muted small">Each result is compared with your real garment. If the colour or logo drifts, we redo it once for free. You see a score on every image.</p>
              </div>
              <div className="card">
                <h3>Your own brand models</h3>
                <p className="muted small">Create your models once. The same faces appear across your whole catalogue, like a real season shoot.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="pricing">
          <div className="wrap">
            <h2>Simple pricing</h2>
            <p className="muted">Buy credits, use them on any tool. Credits never expire. Failed generations are refunded automatically.</p>
            <div className="grid g4" style={{ marginTop: 20 }}>
              {PLANS.map((p) => (
                <div key={p.name} className={`card ${'highlight' in p && p.highlight ? 'hl' : ''}`}>
                  <h3>{p.name}</h3>
                  <div className="price">{p.price}</div>
                  <p className="small muted">{p.credits ? `${p.credits} credits` : 'Talk to us'}</p>
                  <p className="small">{p.note}</p>
                  <a className="btn small block" href={p.price === '₹0' ? '/signup' : wa}>
                    {p.price === '₹0' ? 'Start free' : WHATSAPP ? 'Buy on WhatsApp' : 'Get started'}
                  </a>
                </div>
              ))}
            </div>
            <p className="tiny" style={{ marginTop: 14 }}>Prices include GST where applicable. Pay by UPI; credits are added to your account the same day.</p>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="wrap row">
          <span>© {new Date().getFullYear()} {APP_NAME}</span>
          <div className="spacer" />
          <a href="/login">Log in</a>
          <a href="/signup">Sign up</a>
        </div>
      </footer>
    </>
  );
}
