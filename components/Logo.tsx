import { APP_NAME } from '@/lib/config';

export default function Logo() {
  const [first, ...rest] = APP_NAME.split(' ');
  return (
    <a href="/" className="logo" style={{ textDecoration: 'none' }}>
      {first}
      {rest.length ? <b> {rest.join(' ')}</b> : null}
    </a>
  );
}
