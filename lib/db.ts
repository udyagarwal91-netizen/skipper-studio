// Database: Postgres in production (DATABASE_URL, e.g. Neon via Vercel),
// an embedded Postgres file (PGlite) for local testing when no URL is set.
import postgres from 'postgres';

type G = { __sql?: ReturnType<typeof postgres>; __pg?: any; __ready?: Promise<void> };
const g = globalThis as unknown as G;

async function raw(text: string, params: unknown[] = []): Promise<any[]> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    if (!g.__sql) {
      const local = /localhost|127\.0\.0\.1/.test(url);
      g.__sql = postgres(url, {
        ssl: local ? false : 'require',
        max: 5,
        prepare: false,
        // The app passes JSON already stringified (`$1::jsonb` with JSON.stringify(...)).
        // postgres.js would stringify it a second time and store a JSON *string*; pass strings through as-is.
        types: {
          json: {
            to: 3802,
            from: [114, 3802],
            serialize: (x: unknown) => (typeof x === 'string' ? x : JSON.stringify(x)),
            parse: (x: string) => JSON.parse(x),
          },
        },
      });
    }
    return (await g.__sql.unsafe(text, params as any[])) as any[];
  }
  if (process.env.NODE_ENV === 'production' && !process.env.ALLOW_LOCAL_DB) {
    throw new Error('DATABASE_URL is not set. Add a Postgres database (see README).');
  }
  if (!g.__pg) {
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = process.env.PGLITE_DIR || './.data/pglite';
    (await import('fs')).mkdirSync(dir, { recursive: true });
    const pg = new PGlite(dir);
    await pg.waitReady;
    g.__pg = pg;
  }
  const r = await g.__pg.query(text, params);
  return r.rows;
}

const SCHEMA = [
  `create table if not exists users (
    id serial primary key,
    email text unique not null,
    password_hash text not null,
    name text,
    phone text,
    created_at timestamptz default now()
  )`,
  `create table if not exists brands (
    user_id int primary key references users(id),
    brand_name text,
    category text,
    audience text,
    style_notes text,
    updated_at timestamptz default now()
  )`,
  `create table if not exists credit_ledger (
    id serial primary key,
    user_id int not null references users(id),
    delta double precision not null,
    reason text,
    created_at timestamptz default now()
  )`,
  `create table if not exists jobs (
    id text primary key,
    user_id int not null references users(id),
    batch_id text,
    kind text not null,
    label text,
    endpoint text,
    request_id text,
    status text not null default 'pending',
    input jsonb,
    outputs jsonb,
    cost double precision default 0,
    error text,
    created_at timestamptz default now(),
    updated_at timestamptz default now()
  )`,
  `create index if not exists jobs_user_idx on jobs(user_id, created_at desc)`,
  `alter table jobs add column if not exists retries int default 0`,
  `alter table jobs add column if not exists garment_id int`,
  `create table if not exists garments (
    id serial primary key,
    user_id int not null references users(id),
    image_url text not null,
    analysis jsonb,
    created_at timestamptz default now()
  )`,
  `create table if not exists brand_models (
    id serial primary key,
    user_id int not null references users(id),
    name text not null,
    look text not null,
    description text,
    job_id text,
    created_at timestamptz default now()
  )`,
  `create index if not exists ledger_user_idx on credit_ledger(user_id)`,
  // Extra photos of the same garment (back, side, close-up); image_url stays the main one
  `alter table garments add column if not exists extra_images jsonb default '[]'::jsonb`,
  // Facts about a job that are not sent to the image model: category, styling, rules, edit instruction
  `alter table jobs add column if not exists meta jsonb`,
  `create table if not exists rules (
    id serial primary key,
    user_id int references users(id),
    text text not null,
    category text,
    created_at timestamptz default now()
  )`,
  // One private connector key per account. Only a hash is kept, so the link cannot be read back from the database
  `create table if not exists connect_keys (
    user_id int primary key references users(id),
    key_hash text unique not null,
    created_at timestamptz default now(),
    used_at timestamptz
  )`,
  // Repair rows saved double-encoded (a JSON string holding JSON) before the serializer fix above
  `update jobs set outputs = (outputs #>> '{}')::jsonb where jsonb_typeof(outputs) = 'string'`,
  `update jobs set input = (input #>> '{}')::jsonb where jsonb_typeof(input) = 'string'`,
  `update garments set analysis = (analysis #>> '{}')::jsonb where jsonb_typeof(analysis) = 'string'`,
];

function ready() {
  if (!g.__ready) {
    g.__ready = (async () => {
      for (const s of SCHEMA) await raw(s);
    })().catch((e) => {
      g.__ready = undefined;
      throw e;
    });
  }
  return g.__ready;
}

export async function q<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  await ready();
  return (await raw(text, params)) as T[];
}

// ── credits ────────────────────────────────────────────────
export async function balance(userId: number): Promise<number> {
  const r = await q<{ b: number }>('select coalesce(sum(delta),0)::float8 as b from credit_ledger where user_id=$1', [userId]);
  return Number(r[0]?.b || 0);
}

/** Deducts credits only if the balance covers it. Returns true on success. */
export async function spend(userId: number, amount: number, reason: string): Promise<boolean> {
  const r = await q(
    `insert into credit_ledger (user_id, delta, reason)
     select $1, $2, $3
     where (select coalesce(sum(delta),0) from credit_ledger where user_id=$1) >= $4
     returning id`,
    [userId, -amount, reason, amount]
  );
  return r.length > 0;
}

export async function grant(userId: number, amount: number, reason: string) {
  await q('insert into credit_ledger (user_id, delta, reason) values ($1,$2,$3)', [userId, amount, reason]);
}
