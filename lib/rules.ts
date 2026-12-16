// The app's memory. A rule with a user_id belongs to that customer's brand; a rule without one applies to
// every customer and can only be added by an admin. Rules go into every photo prompt and quality check.
import { q } from './db';

export type Rule = { id: number; user_id: number | null; text: string; category: string | null; created_at: string };
export const MAX_RULES = 20;
export const RULE_LENGTH = 200;

export const cleanRule = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, RULE_LENGTH);

/** Rules for this customer and product category, everyone's first so a brand's own rules have the last word. */
export async function rulesFor(userId: number, category: string): Promise<string[]> {
  const rows = await q<Rule>(
    `select * from rules where (user_id is null or user_id=$1) and (category is null or category=$2)
     order by (user_id is null) desc, id limit ${MAX_RULES * 2}`,
    [userId, category]
  );
  return rows.map((r) => r.text);
}

export const listRules = (userId: number | null) =>
  userId === null ? q<Rule>('select * from rules where user_id is null order by id') : q<Rule>('select * from rules where user_id=$1 order by id', [userId]);

/** Returns an error message, or null when saved (saving the same rule twice is fine). */
export async function addRule(userId: number | null, text: string, category: string | null): Promise<string | null> {
  const rules = await listRules(userId);
  if (rules.some((r) => r.text.toLowerCase() === text.toLowerCase() && (r.category === null || r.category === category))) return null;
  if (rules.length >= MAX_RULES) return `You can keep up to ${MAX_RULES} rules. Delete one first.`;
  await q('insert into rules (user_id, text, category) values ($1,$2,$3)', [userId, text, category]);
  return null;
}

export const deleteRule = (userId: number | null, id: number) =>
  userId === null ? q('delete from rules where id=$1 and user_id is null', [id]) : q('delete from rules where id=$1 and user_id=$2', [id, userId]);
