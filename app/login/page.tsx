import AuthForm from '@/components/AuthForm';
import Logo from '@/components/Logo';

export default function Login() {
  return (
    <div className="authbox">
      <div className="card">
        <Logo />
        <h2 style={{ marginTop: 18 }}>Log in</h2>
        <AuthForm mode="login" />
        <p className="small muted" style={{ marginTop: 16 }}>
          New here? <a href="/signup">Create an account</a>
        </p>
      </div>
    </div>
  );
}
