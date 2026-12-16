import { redirect } from 'next/navigation';
import Logo from '@/components/Logo';
import AdminTable from '@/components/AdminTable';
import RulesCard from '@/components/RulesCard';
import { getUser, isAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function Admin() {
  const u = await getUser();
  if (!u) redirect('/login');
  if (!isAdmin(u.email)) redirect('/studio');
  return (
    <>
      <header className="topbar">
        <div className="wrap">
          <Logo />
          <span className="pill warn">Admin</span>
          <div className="spacer" />
          <a href="/studio" className="small">Back to studio</a>
        </div>
      </header>
      <div className="wrap" style={{ padding: '28px 20px 60px' }}>
        <h2>Customers and credits</h2>
        <p className="muted small">When a customer pays by UPI, find them here and add their credits. Use a negative number to correct a mistake.</p>
        <AdminTable />
        <RulesCard admin />
      </div>
    </>
  );
}
