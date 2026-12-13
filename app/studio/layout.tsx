import { redirect } from 'next/navigation';
import Logo from '@/components/Logo';
import CreditBadge from '@/components/CreditBadge';
import LogoutButton from '@/components/LogoutButton';
import { getUser, isAdmin } from '@/lib/auth';
import { isLive } from '@/lib/ai';
import { UPI_ID, WHATSAPP } from '@/lib/config';

export const dynamic = 'force-dynamic';

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  if (!user) redirect('/login');
  const wa = WHATSAPP ? `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Hi, I want to buy credits. My account: ${user.email}`)}` : '';
  return (
    <>
      <header className="topbar">
        <div className="wrap">
          <Logo />
          <nav className="nav">
            <a href="/studio">Home</a>
            <a href="/studio/photoshoot">Photoshoot</a>
            <a href="/studio/pack">Marketplace pack</a>
            <a href="/studio/video">Reels</a>
            <a href="/studio/gallery">My library</a>
            <a href="/studio/models">Models</a>
            <a href="/studio/brand">Brand</a>
            {isAdmin(user.email) && <a href="/admin">Admin</a>}
          </nav>
          <div className="spacer" />
          <CreditBadge buyHref={wa || undefined} upi={UPI_ID || undefined} />
          <LogoutButton />
        </div>
      </header>
      <div className="wrap">
        {!isLive() && (
          <div className="banner">
            <b>Demo mode:</b> no AI key is set, so results show your uploaded photo instead of real generations. Add <code>FAL_KEY</code> to go live.
          </div>
        )}
        {children}
      </div>
    </>
  );
}
