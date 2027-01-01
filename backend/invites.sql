-- ═══════════════════════════════════════════════════════════════════════
-- Pure Focus — invite rewards
-- Run after backend/supabase.sql. Safe to run again (idempotent). It only adds
-- objects: nothing in supabase.sql, pf_my_plan or the Stripe functions changes.
--
-- A new account that signed up from an invite link (app.html#invite/<friend code>)
-- calls pf_claim_invite once. When it has finished enough focus sessions, the person
-- who invited it gets days of Focus Pro. Everything is decided here, from the server's
-- own session facts; the app only shows the result.
--
-- The numbers live in pf_invite_settings, which no client can read. With no row there,
-- invites are off. This file never sets them, because this repository is public:
--   insert into public.pf_invite_settings (reward_days, sessions_needed, max_rewards) values (…);
-- ═══════════════════════════════════════════════════════════════════════

begin;

create table if not exists public.pf_invite_settings (
  only_row        boolean  primary key default true check (only_row),
  reward_days     smallint not null check (reward_days between 1 and 60),
  sessions_needed smallint not null check (sessions_needed between 1 and 100),
  max_rewards     smallint not null check (max_rewards >= 0)
);
alter table public.pf_invite_settings enable row level security;      -- no policies
revoke all on public.pf_invite_settings from anon, authenticated;
grant all on public.pf_invite_settings to service_role;

-- One row per invited account. It outlives the invited account (invitee_id becomes null),
-- so deleting an account never gives a reward back.
create table if not exists public.pf_invites (
  id           bigint      generated always as identity primary key,
  inviter_id   uuid        not null references auth.users (id) on delete cascade,
  invitee_id   uuid        unique references auth.users (id) on delete set null,
  count_from   timestamptz not null,               -- when the invited account was created
  created_at   timestamptz not null default now(),
  completed_at timestamptz,
  pro_from     timestamptz,                        -- both null: finished, but past the limit
  pro_until    timestamptz,
  check (inviter_id <> invitee_id)
);
create index if not exists pf_invites_inviter_idx on public.pf_invites (inviter_id);
alter table public.pf_invites enable row level security;              -- no policies
revoke all on public.pf_invites from anon, authenticated;
grant all on public.pf_invites to service_role;

-- Finished focus sessions since the account was created. Sessions that overlap count once,
-- and pf_session_fact already refuses sessions that end in the future or claim more time than
-- passed, so the count cannot be made up faster than real time. Internal.
create or replace function public.pf_invite_sessions(p_user uuid, p_from timestamptz)
returns integer language sql stable set search_path = '' as $$
  with f as (
    select s.start_at,
           max(s.end_at) over (order by s.start_at, s.session_id collate "C"
                               rows between unbounded preceding and 1 preceding) as prev_end
    from public.pf_session_facts s
    where s.user_id = p_user and s.qualified and s.start_at >= p_from and s.end_at <= now() + interval '1 minute'
  )
  select count(*)::integer from f where f.prev_end is null or f.start_at >= f.prev_end - interval '5 seconds';
$$;

-- Called once by a new account that came from an invite link. Also makes the two friends.
-- status: joined | already | not_new | bad_code | no_such_code | own_code | rate_limited | off
create or replace function public.pf_claim_invite(p_code text)
returns table (status text, display_name text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_code text := translate(upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')), 'ILO', '110');
  v_born timestamptz;
  v_inviter uuid;
  v_name text;
  v_new integer;
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not exists (select 1 from public.pf_invite_settings) then return query select 'off'::text, null::text; return; end if;
  -- Shares the friend-code limit, so this is no second way to guess codes.
  delete from public.pf_rate_hits h where h.user_id = v_uid and h.at < now() - interval '1 day';
  if (select count(*) from public.pf_rate_hits h where h.user_id = v_uid and h.action = 'add_friend'
        and h.at > now() - interval '1 hour') >= 20 then
    return query select 'rate_limited'::text, null::text; return;
  end if;
  insert into public.pf_rate_hits (user_id, action) values (v_uid, 'add_friend');

  if exists (select 1 from public.pf_invites i where i.invitee_id = v_uid) then
    return query select 'already'::text, null::text; return;
  end if;
  select u.created_at into v_born from auth.users u where u.id = v_uid;
  if v_born is null or v_born < now() - interval '3 days' then
    return query select 'not_new'::text, null::text; return;
  end if;
  if v_code !~ '^[0-9A-HJKMNP-TV-Z]{8}$' then return query select 'bad_code'::text, null::text; return; end if;
  select p.user_id, p.display_name into v_inviter, v_name from public.pf_profiles p where p.friend_code = v_code;
  if v_inviter is null then return query select 'no_such_code'::text, null::text; return; end if;
  if v_inviter = v_uid then return query select 'own_code'::text, null::text; return; end if;

  insert into public.pf_invites (inviter_id, invitee_id, count_from) values (v_inviter, v_uid, v_born)
    on conflict (invitee_id) do nothing;
  get diagnostics v_new = row_count;
  if v_new = 0 then return query select 'already'::text, null::text; return; end if;

  if (select count(*) from public.pf_friendships f where f.user_id = v_uid) < 50
     and (select count(*) from public.pf_friendships f where f.user_id = v_inviter) < 50 then
    insert into public.pf_friendships (user_id, friend_id) values (v_uid, v_inviter), (v_inviter, v_uid)
      on conflict do nothing;
  end if;
  return query select 'joined'::text, v_name;
end $$;

-- The caller's invites. Gives out any reward that is due first, so the days start when the
-- person next opens the app, not while they are away; rewards earned together run one after
-- the other. 'limit' is only there once someone has used every reward and invited past it.
create or replace function public.pf_my_invites()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_set public.pf_invite_settings%rowtype;
  v_row record;
  v_earned integer;
  v_until timestamptz;
  v_invited integer;
  v_friends jsonb;
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into v_set from public.pf_invite_settings;
  if not found then return jsonb_build_object('on', false); end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pf_invites:' || v_uid::text, 0));

  select count(*) filter (where i.pro_until is not null), max(i.pro_until), count(*)
    into v_earned, v_until, v_invited from public.pf_invites i where i.inviter_id = v_uid;

  for v_row in
    select i.id from public.pf_invites i join auth.users u on u.id = i.invitee_id
    where i.inviter_id = v_uid and i.completed_at is null and u.email_confirmed_at is not null
      and public.pf_invite_sessions(i.invitee_id, i.count_from) >= v_set.sessions_needed
    order by i.id
  loop
    if v_earned < v_set.max_rewards then
      update public.pf_invites i set completed_at = now(), pro_from = greatest(now(), coalesce(v_until, now())),
             pro_until = greatest(now(), coalesce(v_until, now())) + make_interval(days => v_set.reward_days)
      where i.id = v_row.id returning i.pro_until into v_until;
      v_earned := v_earned + 1;
    else
      update public.pf_invites i set completed_at = now() where i.id = v_row.id;
    end if;
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object(
           'name', coalesce(p.display_name, 'A friend'),
           'sessions', case when i.completed_at is not null then v_set.sessions_needed
                            else least(public.pf_invite_sessions(i.invitee_id, i.count_from), v_set.sessions_needed) end,
           'done', i.completed_at is not null,
           'rewarded', i.pro_until is not null) order by i.id), '[]'::jsonb)
    into v_friends
  from (select * from public.pf_invites x where x.inviter_id = v_uid and (x.invitee_id is not null or x.completed_at is not null)
        order by x.id limit 50) i
  left join public.pf_profiles p on p.user_id = i.invitee_id;

  return jsonb_build_object('on', true, 'reward_days', v_set.reward_days, 'sessions_needed', v_set.sessions_needed,
                            'earned', v_earned, 'pro_until', v_until, 'friends', v_friends)
      || case when v_earned >= v_set.max_rewards and v_invited > v_set.max_rewards
              then jsonb_build_object('limit', v_set.max_rewards) else '{}'::jsonb end;
end $$;

revoke execute on function public.pf_invite_sessions(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.pf_claim_invite(text) from public, anon;
revoke execute on function public.pf_my_invites() from public, anon;
grant execute on function public.pf_claim_invite(text) to authenticated;
grant execute on function public.pf_my_invites() to authenticated;

commit;
