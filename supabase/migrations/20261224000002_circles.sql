-- Circles: small moderated groups.
-- The app has NO direct access to any table here. It can only call the functions
-- below, which return what a member may see. Messages can be added only by the
-- send-message Edge Function, which holds the service role.
-- Members see each other's community id, never the account id.

create table public.community_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  nickname text not null unique,
  avatar_key text not null check (avatar_key in ('sun', 'leaf', 'river', 'hill', 'bird', 'lamp', 'moon', 'tree', 'cloud', 'boat', 'flower', 'star')),
  adult_confirmed_at timestamptz not null,
  rules_accepted_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'muted', 'suspended', 'removed')),
  status_until timestamptz,
  created_at timestamptz not null default now()
);

create table public.circles (
  id uuid primary key default gen_random_uuid(),
  topic text not null check (topic in ('less_scrolling', 'feeling_alone', 'building_myself')),
  language text not null check (language in ('en', 'hi')),
  max_members integer not null default 12 check (max_members between 2 and 12),
  is_open boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.circle_members (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  member_id uuid not null references public.community_profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz
);
create unique index one_active_membership on public.circle_members (circle_id, member_id) where left_at is null;
create index circle_members_member on public.circle_members (member_id) where left_at is null;

create table public.circle_messages (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  author_id uuid not null references public.community_profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  status text not null check (status in ('visible', 'held', 'removed')),
  priority text not null default 'normal' check (priority in ('normal', 'high', 'urgent')),
  category text not null default 'none',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index circle_messages_feed on public.circle_messages (circle_id, created_at desc);
create index circle_messages_queue on public.circle_messages (created_at) where status = 'held';

create table public.message_reactions (
  message_id uuid not null references public.circle_messages (id) on delete cascade,
  member_id uuid not null references public.community_profiles (id) on delete cascade,
  type text not null check (type in ('hear_you', 'me_too', 'proud')),
  created_at timestamptz not null default now(),
  primary key (message_id, member_id, type)
);

create table public.user_blocks (
  blocker_id uuid not null references public.community_profiles (id) on delete cascade,
  blocked_id uuid not null references public.community_profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index user_blocks_blocked on public.user_blocks (blocked_id);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.circle_messages (id) on delete cascade,
  reporter_id uuid references public.community_profiles (id) on delete set null,
  reason text not null check (reason in ('hurtful', 'sexual', 'threat', 'contact', 'self_harm', 'other')),
  status text not null default 'open' check (status in ('open', 'resolved')),
  priority text not null default 'normal' check (priority in ('normal', 'high', 'urgent')),
  created_at timestamptz not null default now(),
  unique (message_id, reporter_id)
);

create table public.moderators (
  user_id uuid primary key references auth.users (id) on delete cascade,
  active boolean not null default true,
  trained_at date not null,
  created_at timestamptz not null default now()
);

-- The audit log. Rows outlive the people in them, with the links cleared.
create table public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  moderator_id uuid references auth.users (id) on delete set null,
  target_id uuid references public.community_profiles (id) on delete set null,
  message_id uuid references public.circle_messages (id) on delete set null,
  action text not null,
  reason text,
  created_at timestamptz not null default now()
);

create table public.blocked_terms (
  id uuid primary key default gen_random_uuid(),
  term text not null,
  language text not null check (language in ('en', 'hi', 'hinglish')),
  category text not null check (category in ('abuse', 'slur', 'sexual', 'threat', 'drugs', 'self_harm_encouragement')),
  severity text not null check (severity in ('block', 'hold')),
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (term, language)
);

create table public.appeals (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.community_profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  status text not null default 'open' check (status in ('open', 'upheld', 'overturned')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index one_open_appeal on public.appeals (member_id) where status = 'open';

-- One row: the switch that pauses every circle at once. Circles start paused.
create table public.app_config (
  id boolean primary key default true check (id),
  circles_paused boolean not null default true
);
insert into public.app_config default values;

-- Every try counts towards the limits, also the ones that were stopped. No text is kept here.
create table public.message_attempts (
  member_id uuid not null references public.community_profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index message_attempts_member on public.message_attempts (member_id, created_at);

-- So that a removed person cannot return with a new account. A one-way code of the email, kept for a year.
create table public.removed_accounts (
  email_hash text primary key,
  removed_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 year'
);

do $$
declare t text;
begin
  foreach t in array array['community_profiles', 'circles', 'circle_members', 'circle_messages', 'message_reactions', 'user_blocks', 'reports',
    'moderators', 'moderation_actions', 'blocked_terms', 'appeals', 'app_config', 'message_attempts', 'removed_accounts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- helpers

create function private.email_hash(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select encode(sha256(convert_to(lower(email), 'UTF8')), 'hex') from auth.users where id = p_user
$$;

create function private.member_of(p_user uuid) returns public.community_profiles
language sql stable security definer set search_path = '' as $$
  select * from public.community_profiles where user_id = p_user
$$;

create function private.current_status(p public.community_profiles) returns text
language sql stable set search_path = '' as $$
  select case when p.status in ('muted', 'suspended') and p.status_until <= now() then 'active' else p.status end
$$;

create function private.is_moderator() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.moderators where user_id = auth.uid() and active)
$$;

create function private.require_moderator() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_moderator() then raise exception 'moderators only' using errcode = '42501'; end if;
end $$;

/* Circles run only while they are switched on and a trained moderator is assigned. */
create function private.circles_running() returns boolean
language sql stable security definer set search_path = '' as $$
  select not circles_paused and exists (select 1 from public.moderators where active) from public.app_config
$$;

create function private.in_circle(p_member uuid, p_circle uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.circle_members where member_id = p_member and circle_id = p_circle and left_at is null)
$$;

create function private.blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;

/* The message, if this person may see it. */
create function private.visible_message(p_me public.community_profiles, p_message uuid) returns public.circle_messages
language sql stable security definer set search_path = '' as $$
  select m.* from public.circle_messages m
  where m.id = p_message and m.status = 'visible' and private.in_circle(p_me.id, m.circle_id)
    and private.current_status(p_me) in ('active', 'muted') and not private.blocked_between(p_me.id, m.author_id)
$$;

-- ---------------------------------------------------------------- for members

create function public.circles_home() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.community_profiles := private.member_of(auth.uid());
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  return jsonb_build_object(
    'running', private.circles_running(),
    'profile', case when me.id is null then null else jsonb_build_object(
      'nickname', me.nickname, 'avatar', me.avatar_key, 'status', private.current_status(me), 'until', me.status_until,
      'appeal_open', exists (select 1 from public.appeals where member_id = me.id and status = 'open')) end,
    'circles', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'topic', c.topic, 'language', c.language, 'max_members', c.max_members,
        'members', c.members, 'joined', c.joined) order by c.topic, c.language, c.created_at)
      from (
        select c.*, (select count(*) from public.circle_members m where m.circle_id = c.id and m.left_at is null) as members,
          me.id is not null and private.in_circle(me.id, c.id) as joined
        from public.circles c where c.is_open
      ) c), '[]'::jsonb));
end $$;

/* Nicknames are made of set words and a number, so they cannot carry a real name, an insult or a contact detail. */
create function public.save_community_profile(p_nickname text, p_avatar text, p_adult boolean, p_rules boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if p_adult is not true or p_rules is not true then raise exception 'consent_needed' using errcode = 'P0001'; end if;
  if p_nickname !~ '^(calm|kind|quiet|brave|gentle|bright|steady|warm|patient|hopeful)-(river|sparrow|mango|lantern|hill|cloud|banyan|lotus|monsoon|kite)-[1-9][0-9]{1,2}$' then
    raise exception 'bad_nickname' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.removed_accounts where email_hash = private.email_hash(me) and expires_at > now()) then
    raise exception 'removed' using errcode = 'P0001';
  end if;
  insert into public.community_profiles (user_id, nickname, avatar_key, adult_confirmed_at, rules_accepted_at)
  values (me, p_nickname, p_avatar, now(), now())
  on conflict (user_id) do update set nickname = excluded.nickname, avatar_key = excluded.avatar_key
    where private.current_status(community_profiles) = 'active';
  insert into public.consents (user_id, kind, version, granted) values (me, 'circles', 1, true);
exception when unique_violation then
  raise exception 'nickname_taken' using errcode = 'P0001';
end $$;

create function public.join_circle(p_circle uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.community_profiles := private.member_of(auth.uid()); c public.circles;
begin
  if me.id is null then raise exception 'profile_needed' using errcode = 'P0001'; end if;
  if private.current_status(me) not in ('active', 'muted') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  -- Locked, so two people cannot take the last place.
  select * into c from public.circles where id = p_circle for update;
  if c.id is null or not c.is_open or not private.circles_running() then raise exception 'closed' using errcode = 'P0001'; end if;
  if private.in_circle(me.id, c.id) then return; end if;
  if (select count(*) from public.circle_members where circle_id = c.id and left_at is null) >= c.max_members then raise exception 'full' using errcode = 'P0001'; end if;
  if (select count(*) from public.circle_members where member_id = me.id and left_at is null) >= 3 then raise exception 'too_many' using errcode = 'P0001'; end if;
  insert into public.circle_members (circle_id, member_id) values (c.id, me.id);
end $$;

create function public.leave_circle(p_circle uuid) returns void
language sql security definer set search_path = '' as $$
  update public.circle_members set left_at = now()
  where circle_id = p_circle and left_at is null and member_id = (private.member_of(auth.uid())).id
$$;

/* One page, newest first. A person also sees their own messages that are waiting for a check. */
create function public.circle_feed(p_circle uuid, p_before timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.community_profiles := private.member_of(auth.uid());
begin
  if me.id is null or not private.in_circle(me.id, p_circle) or private.current_status(me) not in ('active', 'muted')
    or not private.circles_running() or not exists (select 1 from public.circles where id = p_circle and is_open) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'body', m.body, 'created_at', m.created_at, 'waiting', m.status = 'held', 'mine', m.author_id = me.id,
      'author', jsonb_build_object('id', a.id, 'nickname', a.nickname, 'avatar', a.avatar_key),
      -- Which kinds of support were given, never how many: no scores.
      'reactions', (select coalesce(jsonb_agg(distinct r.type), '[]'::jsonb) from public.message_reactions r where r.message_id = m.id and not private.blocked_between(me.id, r.member_id)),
      'my_reactions', (select coalesce(jsonb_agg(r.type), '[]'::jsonb) from public.message_reactions r where r.message_id = m.id and r.member_id = me.id)
    ) order by m.created_at desc, m.id)
    from (
      select * from public.circle_messages x
      where x.circle_id = p_circle and (p_before is null or x.created_at < p_before)
        and (x.status = 'visible' or (x.status = 'held' and x.author_id = me.id))
        and not private.blocked_between(me.id, x.author_id)
      order by x.created_at desc, x.id limit 30
    ) m join public.community_profiles a on a.id = m.author_id), '[]'::jsonb);
end $$;

create function public.react_to_message(p_message uuid, p_type text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.community_profiles := private.member_of(auth.uid()); m public.circle_messages := private.visible_message(me, p_message);
begin
  if m.id is null or m.author_id = me.id or private.current_status(me) <> 'active' then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if p_on then insert into public.message_reactions (message_id, member_id, type) values (m.id, me.id, p_type) on conflict do nothing;
  else delete from public.message_reactions where message_id = m.id and member_id = me.id and type = p_type; end if;
end $$;

create function public.block_member(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.community_profiles := private.member_of(auth.uid());
begin
  if me.id is null then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  insert into public.user_blocks (blocker_id, blocked_id) values (me.id, p_member) on conflict do nothing;
end $$;

create function public.unblock_member(p_member uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.user_blocks where blocked_id = p_member and blocker_id = (private.member_of(auth.uid())).id
$$;

create function public.my_blocks() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname, 'avatar', p.avatar_key) order by b.created_at desc), '[]'::jsonb)
  from public.user_blocks b join public.community_profiles p on p.id = b.blocked_id
  where b.blocker_id = (private.member_of(auth.uid())).id
$$;

create function public.report_message(p_message uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.community_profiles := private.member_of(auth.uid());
  m public.circle_messages := private.visible_message(me, p_message);
  p text := case p_reason when 'self_harm' then 'urgent' when 'threat' then 'urgent' when 'sexual' then 'high' else 'normal' end;
begin
  if m.id is null or m.author_id = me.id then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if (select count(*) from public.reports where reporter_id = me.id and created_at > now() - interval '1 day') >= 20 then raise exception 'slow_down' using errcode = 'P0001'; end if;
  insert into public.reports (message_id, reporter_id, reason, priority) values (m.id, me.id, p_reason, p) on conflict do nothing;
  -- Two people saying the same thing is enough to hide it until a moderator has looked.
  if (select count(*) from public.reports where message_id = m.id and status = 'open') >= 2 then
    update public.circle_messages set status = 'held', priority = greatest_priority.p
    from (select case when bool_or(priority = 'urgent') then 'urgent' when bool_or(priority = 'high') then 'high' else 'normal' end as p from public.reports where message_id = m.id and status = 'open') greatest_priority
    where id = m.id;
  end if;
end $$;

create function public.submit_appeal(p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.community_profiles := private.member_of(auth.uid());
begin
  if me.id is null or private.current_status(me) = 'active' then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  insert into public.appeals (member_id, body) values (me.id, p_body);
exception when unique_violation then
  raise exception 'already_open' using errcode = 'P0001';
end $$;

create function public.export_my_community_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.community_profiles := private.member_of(auth.uid());
begin
  if me.id is null then return null; end if;
  return jsonb_build_object(
    'profile', to_jsonb(me),
    'circles', (select coalesce(jsonb_agg(jsonb_build_object('topic', c.topic, 'language', c.language, 'joined_at', m.joined_at, 'left_at', m.left_at)), '[]'::jsonb)
      from public.circle_members m join public.circles c on c.id = m.circle_id where m.member_id = me.id),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('body', body, 'status', status, 'created_at', created_at) order by created_at), '[]'::jsonb) from public.circle_messages where author_id = me.id),
    'reactions', (select coalesce(jsonb_agg(jsonb_build_object('type', type, 'created_at', created_at)), '[]'::jsonb) from public.message_reactions where member_id = me.id),
    'reports_made', (select coalesce(jsonb_agg(jsonb_build_object('reason', reason, 'created_at', created_at)), '[]'::jsonb) from public.reports where reporter_id = me.id),
    'appeals', (select coalesce(jsonb_agg(jsonb_build_object('body', body, 'status', status, 'created_at', created_at)), '[]'::jsonb) from public.appeals where member_id = me.id),
    'decisions_about_me', (select coalesce(jsonb_agg(jsonb_build_object('action', action, 'reason', reason, 'created_at', created_at)), '[]'::jsonb) from public.moderation_actions where target_id = me.id));
end $$;

-- ---------------------------------------------------------------- for the send-message function only

create function public.begin_message(p_user uuid, p_circle uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me public.community_profiles; fresh boolean; recent integer; daily integer;
begin
  select * into me from public.community_profiles where user_id = p_user for update; -- one message at a time per person
  if me.id is null then return 'profile_needed'; end if;
  if not private.circles_running() or not exists (select 1 from public.circles where id = p_circle and is_open) then return 'paused'; end if;
  if not private.in_circle(me.id, p_circle) then return 'not_member'; end if;
  if private.current_status(me) <> 'active' then return private.current_status(me); end if;
  fresh := me.created_at > now() - interval '7 days';
  select count(*) filter (where created_at > now() - interval '10 minutes'), count(*) into recent, daily
    from public.message_attempts where member_id = me.id and created_at > now() - interval '1 day';
  if recent >= (case when fresh then 4 else 10 end) or daily >= (case when fresh then 20 else 60 end) then return 'slow_down'; end if;
  insert into public.message_attempts (member_id) values (me.id);
  return 'ok';
end $$;

create function public.finish_message(p_user uuid, p_circle uuid, p_body text, p_status text, p_priority text, p_category text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me public.community_profiles := private.member_of(p_user); new_id uuid;
begin
  if p_status not in ('visible', 'held') then raise exception 'bad status'; end if;
  -- Checked again: something may have changed while the message was being read.
  if me.id is null or private.current_status(me) <> 'active' or not private.in_circle(me.id, p_circle) or not private.circles_running() then return null; end if;
  insert into public.circle_messages (circle_id, author_id, body, status, priority, category)
  values (p_circle, me.id, p_body, p_status, p_priority, p_category) returning id into new_id;
  return new_id;
end $$;

-- ---------------------------------------------------------------- for moderators

create function public.mod_queue() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_moderator();
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', q.id, 'body', q.body, 'status', q.status, 'category', q.category, 'priority', q.priority, 'created_at', q.created_at,
        'topic', q.topic, 'language', q.language, 'author', q.nickname, 'author_status', q.author_status, 'reports', q.reasons, 'past_actions', q.past)
      order by array_position(array['urgent', 'high', 'normal'], q.priority), q.created_at)
    from (
      select m.id, m.body, m.status, m.category, m.created_at, c.topic, c.language, a.nickname, private.current_status(a) as author_status,
        (select coalesce(jsonb_agg(r.reason order by r.created_at), '[]'::jsonb) from public.reports r where r.message_id = m.id and r.status = 'open') as reasons,
        (select count(*) from public.moderation_actions x where x.target_id = a.id and x.action in ('remind', 'mute', 'suspend')) as past,
        case when m.status = 'held' and m.priority = 'urgent' or exists (select 1 from public.reports r where r.message_id = m.id and r.status = 'open' and r.priority = 'urgent') then 'urgent'
          when m.status = 'held' and m.priority = 'high' or exists (select 1 from public.reports r where r.message_id = m.id and r.status = 'open' and r.priority = 'high') then 'high'
          else 'normal' end as priority
      from public.circle_messages m join public.circles c on c.id = m.circle_id join public.community_profiles a on a.id = m.author_id
      where a.user_id <> auth.uid()
        and (m.status = 'held' or (m.status = 'visible' and exists (select 1 from public.reports r where r.message_id = m.id and r.status = 'open')))
      limit 200
    ) q), '[]'::jsonb);
end $$;

/* The few messages just before, so a line can be understood. Looking is written to the log. */
create function public.mod_context(p_message uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.circle_messages;
begin
  perform private.require_moderator();
  select * into m from public.circle_messages where id = p_message;
  if m.id is null then return '[]'::jsonb; end if;
  insert into public.moderation_actions (moderator_id, target_id, message_id, action) values (auth.uid(), m.author_id, m.id, 'view_context');
  return coalesce((select jsonb_agg(jsonb_build_object('body', x.body, 'author', a.nickname, 'created_at', x.created_at) order by x.created_at)
    from (select * from public.circle_messages where circle_id = m.circle_id and status = 'visible' and created_at < m.created_at order by created_at desc limit 5) x
    join public.community_profiles a on a.id = x.author_id), '[]'::jsonb);
end $$;

create function public.mod_decide(p_message uuid, p_action text, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.circle_messages; author public.community_profiles;
begin
  perform private.require_moderator();
  if p_action not in ('approve', 'remove_message', 'remind', 'mute', 'suspend', 'remove_member') then raise exception 'unknown action' using errcode = 'P0001'; end if;
  if p_action <> 'approve' and coalesce(trim(p_reason), '') = '' then raise exception 'reason_needed' using errcode = 'P0001'; end if;
  select * into m from public.circle_messages where id = p_message for update;
  select * into author from public.community_profiles where id = m.author_id;
  if m.id is null or author.user_id = auth.uid() then raise exception 'not_allowed' using errcode = 'P0001'; end if;

  update public.circle_messages set status = case when p_action = 'approve' then 'visible' else 'removed' end, reviewed_at = now() where id = m.id;
  update public.reports set status = 'resolved' where message_id = m.id;
  if p_action = 'mute' then update public.community_profiles set status = 'muted', status_until = now() + interval '24 hours' where id = author.id and status <> 'removed';
  elsif p_action = 'suspend' then update public.community_profiles set status = 'suspended', status_until = now() + interval '7 days' where id = author.id and status <> 'removed';
  elsif p_action = 'remove_member' then
    update public.community_profiles set status = 'removed', status_until = null where id = author.id;
    update public.circle_members set left_at = now() where member_id = author.id and left_at is null;
    update public.circle_messages set status = 'removed' where author_id = author.id;
    insert into public.removed_accounts (email_hash) select private.email_hash(author.user_id) where private.email_hash(author.user_id) is not null
      on conflict (email_hash) do update set removed_at = now(), expires_at = now() + interval '1 year';
  end if;
  insert into public.moderation_actions (moderator_id, target_id, message_id, action, reason) values (auth.uid(), author.id, m.id, p_action, p_reason);
end $$;

create function public.mod_appeals() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_moderator();
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'body', a.body, 'created_at', a.created_at, 'author', p.nickname, 'status', private.current_status(p),
      'history', (select coalesce(jsonb_agg(jsonb_build_object('action', x.action, 'reason', x.reason, 'created_at', x.created_at) order by x.created_at), '[]'::jsonb)
        from public.moderation_actions x where x.target_id = p.id and x.action <> 'view_context')) order by a.created_at)
    from public.appeals a join public.community_profiles p on p.id = a.member_id where a.status = 'open' and p.user_id <> auth.uid()), '[]'::jsonb);
end $$;

create function public.mod_decide_appeal(p_appeal uuid, p_overturn boolean, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.appeals; owner uuid;
begin
  perform private.require_moderator();
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_needed' using errcode = 'P0001'; end if;
  select * into a from public.appeals where id = p_appeal and status = 'open' for update;
  select user_id into owner from public.community_profiles where id = a.member_id;
  if a.id is null or owner = auth.uid() then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  update public.appeals set status = case when p_overturn then 'overturned' else 'upheld' end, decided_at = now() where id = a.id;
  if p_overturn then
    update public.community_profiles set status = 'active', status_until = null where id = a.member_id;
    delete from public.removed_accounts where email_hash = private.email_hash(owner);
  end if;
  insert into public.moderation_actions (moderator_id, target_id, action, reason) values (auth.uid(), a.member_id, case when p_overturn then 'appeal_overturned' else 'appeal_upheld' end, p_reason);
end $$;

/* p_circle null: the switch for all circles. */
create function public.mod_set_paused(p_circle uuid, p_paused boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_moderator();
  if p_circle is null then update public.app_config set circles_paused = p_paused where id;
  else update public.circles set is_open = not p_paused where id = p_circle; end if;
  insert into public.moderation_actions (moderator_id, action, reason) values (auth.uid(), case when p_paused then 'pause' else 'open' end, coalesce(p_circle::text, 'all'));
end $$;

create function public.mod_circles() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_moderator();
  return jsonb_build_object('paused', (select circles_paused from public.app_config), 'circles', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'topic', c.topic, 'language', c.language, 'is_open', c.is_open,
    'members', (select count(*) from public.circle_members m where m.circle_id = c.id and m.left_at is null)) order by c.topic, c.language) from public.circles c), '[]'::jsonb));
end $$;

create function public.mod_terms() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_moderator();
  return coalesce((select jsonb_agg(jsonb_build_object('term', term, 'language', language, 'category', category, 'severity', severity, 'active', active) order by language, category, term) from public.blocked_terms), '[]'::jsonb);
end $$;

create function public.mod_save_term(p_term text, p_language text, p_category text, p_severity text, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_moderator();
  if char_length(trim(p_term)) not between 2 and 80 then raise exception 'bad_term' using errcode = 'P0001'; end if;
  insert into public.blocked_terms (term, language, category, severity, active) values (lower(trim(p_term)), p_language, p_category, p_severity, p_active)
  on conflict (term, language) do update set category = excluded.category, severity = excluded.severity, active = excluded.active, updated_at = now();
  insert into public.moderation_actions (moderator_id, action, reason) values (auth.uid(), case when p_active then 'term_on' else 'term_off' end, lower(trim(p_term)));
end $$;

create function public.mod_audit() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_moderator();
  return coalesce((select jsonb_agg(jsonb_build_object('created_at', x.created_at, 'moderator', left(x.moderator_id::text, 8), 'target', p.nickname, 'action', x.action, 'reason', x.reason) order by x.created_at desc)
    from (select * from public.moderation_actions order by created_at desc limit 200) x left join public.community_profiles p on p.id = x.target_id), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------- clearing up and rights

create or replace function private.purge_circles() returns void
language sql security definer set search_path = '' as $$
  delete from public.message_attempts where created_at < now() - interval '2 days';
  delete from public.circle_messages where status = 'removed' and coalesce(reviewed_at, created_at) < now() - interval '90 days';
  delete from public.moderation_actions where created_at < now() - interval '1 year';
  delete from public.removed_accounts where expires_at < now();
$$;

-- Leave nothing open by default: take every right away, then hand out the few that are meant.
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function
  public.delete_my_backup(), public.delete_my_account(), public.circles_home(), public.save_community_profile(text, text, boolean, boolean),
  public.join_circle(uuid), public.leave_circle(uuid), public.circle_feed(uuid, timestamptz), public.react_to_message(uuid, text, boolean),
  public.block_member(uuid), public.unblock_member(uuid), public.my_blocks(), public.report_message(uuid, text), public.submit_appeal(text),
  public.export_my_community_data(), public.mod_queue(), public.mod_context(uuid), public.mod_decide(uuid, text, text), public.mod_appeals(),
  public.mod_decide_appeal(uuid, boolean, text), public.mod_set_paused(uuid, boolean), public.mod_circles(), public.mod_terms(),
  public.mod_save_term(text, text, text, text, boolean), public.mod_audit()
  to authenticated;
grant execute on function public.begin_message(uuid, uuid), public.finish_message(uuid, uuid, text, text, text, text) to service_role;
grant select on public.blocked_terms to service_role;
