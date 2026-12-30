// Private connector links: /api/mcp/<key>. The key identifies the account, so treat the link like a password.
import { createHash, randomBytes } from 'crypto';
import type { User } from './auth';
import { q } from './db';

const hash = (key: string) => createHash('sha256').update(key).digest('hex');

/** Makes a new key and cancels the old one. The key is only ever shown here. */
export async function newKey(userId: number): Promise<string> {
  const key = randomBytes(24).toString('base64url');
  await q(
    `insert into connect_keys (user_id, key_hash) values ($1,$2)
     on conflict (user_id) do update set key_hash=$2, created_at=now(), used_at=null`,
    [userId, hash(key)]
  );
  return key;
}

export const removeKey = (userId: number) => q('delete from connect_keys where user_id=$1', [userId]);

export async function keyStatus(userId: number) {
  const [r] = await q<{ created_at: string; used_at: string | null }>('select created_at, used_at from connect_keys where user_id=$1', [userId]);
  return r || null;
}

export async function userForKey(key: string): Promise<User | null> {
  if (!/^[\w-]{32}$/.test(key)) return null;
  const [k] = await q<{ user_id: number }>('update connect_keys set used_at=now() where key_hash=$1 returning user_id', [hash(key)]);
  if (!k) return null;
  const [u] = await q<User>('select id, email, name, phone from users where id=$1', [k.user_id]);
  return u || null;
}
