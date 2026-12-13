import AuthForm from '@/components/AuthForm';
import Logo from '@/components/Logo';
import { FREE_CREDITS } from '@/lib/config';

export default function Signup() {
  return (
    <div className="authbox">
      <div className="card">
        <Logo />
        <h2 style={{ marginTop: 18 }}>Start free</h2>
        <p className="muted small">You get {FREE_CREDITS} free credits to try every tool.</p>
        <AuthForm mode="signup" />
        <p className="small muted" style={{ marginTop: 16 }}>
          Already have an account? <a href="/login">Log in</a>
        </p>
      </div>
    </div>
  );
}
