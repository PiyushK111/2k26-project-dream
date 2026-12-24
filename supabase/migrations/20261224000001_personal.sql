-- Personal data, mirrored from the app's on-device database.
-- Every table: a person can reach only their own rows. Nothing is readable signed out.
-- The trusted contact and the safety plan have no table here on purpose: they never leave the phone.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.profiles (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  display_name text, locale text, timezone text, country text,
  energy_level text check (energy_level in ('low', 'medium', 'high')),
  reasons jsonb not null default '[]',
  onboarding_done boolean not null default false,
  unique (user_id)
);

create table public.preferences (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  faith_practice text,
  culture_packs jsonb not null default '[]',
  reminder_settings jsonb not null default '{}',
  theme text, app_lock text,
  unique (user_id)
);

create table public.visions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  statement text not null,
  life_areas jsonb not null default '[]',
  unique (user_id, id)
);

create table public.year_goals (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  vision_id uuid,
  year integer not null,
  title text not null,
  why text, success_criteria text, life_area text,
  status text not null default 'active',
  unique (user_id, id),
  -- Two-column links: a row can only point at a parent owned by the same person.
  foreign key (user_id, vision_id) references public.visions (user_id, id) deferrable initially deferred
);

create table public.month_milestones (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  year_goal_id uuid not null,
  month date not null check (extract(day from month) = 1),
  title text not null,
  target_value double precision,
  unit text,
  status text not null default 'active',
  unique (user_id, id),
  foreign key (user_id, year_goal_id) references public.year_goals (user_id, id) deferrable initially deferred
);

create table public.actions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  milestone_id uuid,
  title text not null,
  tiny_version text, duration_min integer, time_of_day text, repeat_rule text,
  active boolean not null default true,
  unique (user_id, id),
  foreign key (user_id, milestone_id) references public.month_milestones (user_id, id) deferrable initially deferred
);

create table public.action_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  action_id uuid not null,
  local_date date not null,
  status text not null check (status in ('done', 'tiny', 'moved', 'let_go')),
  note text,
  moved_to date,
  unique (action_id, local_date),
  foreign key (user_id, action_id) references public.actions (user_id, id) deferrable initially deferred
);

create table public.reviews (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  period_type text not null check (period_type in ('day', 'month', 'year')),
  period_start date not null,
  worked text, hard text, change text,
  unique (user_id, period_type, period_start)
);

create table public.mood_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  logged_at timestamptz not null,
  local_date date not null,
  mood integer not null check (mood between 1 and 5),
  energy integer check (energy between 1 and 5),
  tags jsonb not null default '[]'
);

create table public.journal_entries (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  local_date date not null,
  body text not null,
  prompt_id text,
  tags jsonb not null default '[]',
  mood integer check (mood between 1 and 5)
);

create table public.gratitude_notes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  local_date date not null,
  body text not null
);

create table public.intentions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  body text not null
);

create table public.recovery_goals (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  type text not null,
  name text,
  mode text not null check (mode in ('reduce', 'quit')),
  reasons jsonb not null default '[]',
  triggers jsonb not null default '[]',
  replacements jsonb not null default '[]',
  start_date date not null,
  daily_minutes integer,
  daily_cost double precision,
  active boolean not null default true,
  unique (user_id, id)
);

create table public.urge_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  recovery_goal_id uuid not null,
  local_date date not null,
  intensity integer check (intensity between 1 and 10),
  trigger text, helped_by text, outcome text,
  foreign key (user_id, recovery_goal_id) references public.recovery_goals (user_id, id) deferrable initially deferred
);

create table public.usage_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  recovery_goal_id uuid not null,
  local_date date not null,
  minutes integer not null check (minutes between 0 and 1440),
  unique (recovery_goal_id, local_date),
  foreign key (user_id, recovery_goal_id) references public.recovery_goals (user_id, id) deferrable initially deferred
);

create table public.practice_sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  type text not null,
  duration_sec integer not null,
  local_date date not null
);

create table public.game_sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  game text not null,
  duration_sec integer not null,
  local_date date not null,
  result jsonb not null default '{}'
);

create table public.lesson_progress (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  lesson_id text not null,
  status text not null,
  completed_at timestamptz,
  unique (user_id, lesson_id)
);

-- What the person agreed to and when. Rows are added, never edited.
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('backup', 'circles')),
  version integer not null,
  granted boolean not null,
  created_at timestamptz not null default now()
);
alter table public.consents enable row level security;
create policy own_read on public.consents for select to authenticated using (user_id = (select auth.uid()));
create policy own_insert on public.consents for insert to authenticated with check (user_id = (select auth.uid()));
revoke all on public.consents from anon, authenticated;
grant select on public.consents to authenticated;
grant insert (kind, version, granted) on public.consents to authenticated;

-- Last write wins, decided here so that an old phone cannot overwrite newer data.
create function private.keep_newest() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id then
      raise exception 'user_id cannot change' using errcode = '42501';
    end if;
    if new.updated_at <= old.updated_at then
      return null; -- keep what is stored; the app will fetch it on its next sync
    end if;
  end if;
  -- A phone with a clock set in the future must not win forever.
  if new.updated_at > now() + interval '5 minutes' then
    new.updated_at := date_trunc('milliseconds', now());
  end if;
  new.synced_at := clock_timestamp();
  return new;
end $$;

create function private.personal_tables() returns text[]
language sql immutable set search_path = '' as $$
  select array[
    'action_logs', 'urge_logs', 'usage_logs', 'actions', 'month_milestones', 'year_goals', 'visions', 'recovery_goals',
    'reviews', 'mood_logs', 'journal_entries', 'gratitude_notes', 'intentions', 'practice_sessions', 'game_sessions',
    'lesson_progress', 'profiles', 'preferences']
$$;

do $$
declare t text;
begin
  foreach t in array private.personal_tables() loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy own_read on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy own_insert on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy own_update on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create trigger keep_newest before insert or update on public.%I for each row execute function private.keep_newest()', t);
    execute format('create index %I on public.%I (user_id, synced_at, id)', t || '_sync', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = 'local_date') then
      execute format('create index %I on public.%I (user_id, local_date)', t || '_user_date', t);
    end if;
  end loop;
end $$;

-- Turns backup off and removes the copy on the server. The account stays.
create function public.delete_my_backup() returns void
language plpgsql security definer set search_path = '' as $$
declare t text; me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  foreach t in array private.personal_tables() loop
    execute format('delete from public.%I where user_id = $1', t) using me;
  end loop;
  insert into public.consents (user_id, kind, version, granted) values (me, 'backup', 1, false);
end $$;

-- Removes the account. Every table that holds a person's data cascades from auth.users.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  delete from auth.users where id = me;
end $$;

-- Clears rows the person deleted more than 30 days ago. Run daily (see README).
create function private.purge_deleted() returns void
language plpgsql security definer set search_path = '' as $$
declare t text;
begin
  foreach t in array private.personal_tables() loop
    begin
      execute format('delete from public.%I where deleted_at < now() - interval ''30 days''', t);
      set constraints all immediate;
    exception when foreign_key_violation then
      null; -- still linked from a kept row; tried again next time
    end;
    set constraints all deferred;
  end loop;
end $$;

revoke all on function public.delete_my_backup(), public.delete_my_account() from public, anon;
grant execute on function public.delete_my_backup(), public.delete_my_account() to authenticated;

-- Public, read-only content. The app ships its own copy; these allow updates without a release.
create table public.lessons (
  id text primary key, version integer not null, language text not null default 'en,hi',
  review_status text not null default 'draft' check (review_status in ('draft', 'approved')),
  reviewed_by text, reviewed_at timestamptz, content jsonb not null, updated_at timestamptz not null default now()
);
create table public.culture_packs (like public.lessons including all);
create table public.helplines (
  id text primary key, country text not null, version integer not null, language text not null default 'en,hi',
  last_verified date, content jsonb not null, updated_at timestamptz not null default now()
);
alter table public.lessons enable row level security;
alter table public.culture_packs enable row level security;
alter table public.helplines enable row level security;
create policy approved_only on public.lessons for select to anon, authenticated using (review_status = 'approved');
create policy approved_only on public.culture_packs for select to anon, authenticated using (review_status = 'approved');
create policy verified_only on public.helplines for select to anon, authenticated using (last_verified is not null);
revoke all on public.lessons, public.culture_packs, public.helplines from anon, authenticated;
grant select on public.lessons, public.culture_packs, public.helplines to anon, authenticated;
