import { SignJWT, jwtVerify } from 'jose';
import { AsyncLocalStorage } from 'async_hooks';
import { cookies } from 'next/headers';
import { q } from './db';

const COOKIE = 'ss_session';

function key() {
  const s = process.env.AUTH_SECRET;
  if (!s && process.env.NODE_ENV === 'production') throw new Error('AUTH_SECRET is not set');
  return new TextEncoder().encode(s || 'local-dev-secret-change-me-0123456789');
}

export type User = { id: number; email: string; name: string | null; phone: string | null };

export async function createSession(userId: number) {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(key());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

// Lets the connector (app/api/mcp) reuse the normal API routes for the account its key belongs to
const acting = new AsyncLocalStorage<User>();
export const runAs = <T>(user: User, fn: () => Promise<T>) => acting.run(user, fn);

export async function getUser(): Promise<User | null> {
  const as = acting.getStore();
  if (as) return as;
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    const rows = await q<User>('select id, email, name, phone from users where id=$1', [payload.uid]);
    return rows[0] || null;
  } catch {
    return null;
  }
}

export function isAdmin(email?: string | null) {
  if (!email) return false;
  return (process.env.ADMIN_EMAILS || '')
    .toLowerCase()
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .includes(email.toLowerCase());
}
