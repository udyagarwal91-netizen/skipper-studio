'use client';
import { useEffect, useState } from 'react';

export type Me = {
  user: { id: number; email: string; name: string | null };
  credits: number;
  brand: { brand_name: string | null; category: string | null; audience: string | null; style_notes: string | null } | null;
  admin: boolean;
  live: boolean;
};

export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    fetch('/api/me')
      .then((r) => r.json())
      .then(setMe)
      .catch(() => {});
  }, []);
  return me;
}

export async function generate(body: Record<string, unknown>) {
  const r = await fetch('/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong.');
  return j as { ids: string[]; cost: number };
}
