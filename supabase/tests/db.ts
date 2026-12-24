import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

import { PGlite, types } from '@electric-sql/pglite';

const migrationsDir = new URL('../migrations/', import.meta.url);

/** What a Supabase project provides before our migrations run, including its generous default grants. */
const PLATFORM = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, created_at timestamptz not null default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

export async function openServer(): Promise<PGlite> {
  const pg = await PGlite.create({
    // Dates and times as text, the way Supabase's web API returns them.
    parsers: { [types.DATE]: (v: string) => v, [types.TIMESTAMPTZ]: (v: string) => v },
  });
  await pg.exec(PLATFORM);
  for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort()) {
    await pg.exec(readFileSync(new URL(file, migrationsDir), 'utf8'));
  }
  return pg;
}

export async function addUser(pg: PGlite, email = `${randomUUID()}@example.test`, daysOld = 30): Promise<string> {
  const id = randomUUID();
  await pg.query(`insert into auth.users (id, email, created_at) values ($1, $2, now() - make_interval(days => $3))`, [id, email, daysOld]);
  return id;
}

export type Role = 'anon' | 'authenticated' | 'service_role';

/** Runs one statement exactly as a signed-in person (or anyone else) would. */
export async function as<T = Record<string, unknown>>(pg: PGlite, user: string | null, sql: string, params: unknown[] = [], role: Role = user ? 'authenticated' : 'anon'): Promise<T[]> {
  return pg.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user ?? '']);
    await tx.exec(`set local role ${role}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}
