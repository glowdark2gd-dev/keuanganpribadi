create table if not exists public.active_login_sessions (
  session_id uuid primary key,
  login_nik text not null unique check (login_nik ~ '^[0-9]{16}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists active_login_sessions_user_id_idx
  on public.active_login_sessions (user_id);

alter table public.active_login_sessions enable row level security;
revoke all on public.active_login_sessions from public, anon, authenticated;
grant all on public.active_login_sessions to service_role;

create or replace function public.has_active_login_session()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.active_login_sessions active_session
    where active_session.session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and active_session.user_id = auth.uid()
      and active_session.expires_at > statement_timestamp()
      and (
        lower(auth.jwt() ->> 'email') = lower(active_session.login_nik || '@keuangan.local')
        or exists (
          select 1
          from public.profiles profile
          where profile.id = active_session.user_id
            and profile.nik = active_session.login_nik
        )
        or exists (
          select 1
          from public.family_niks family
          where family.owner_user_id = active_session.user_id
            and family.nik = active_session.login_nik
        )
      )
  );
$$;

revoke all on function public.has_active_login_session() from public, anon;
grant execute on function public.has_active_login_session() to authenticated;

do $$
declare
  table_name text;
  table_oid regclass;
begin
  foreach table_name in array array[
    'profiles',
    'family_niks',
    'transactions',
    'assets',
    'debts_receivables',
    'installment_payments',
    'subscriptions'
  ]
  loop
    table_oid := to_regclass(format('public.%I', table_name));
    if table_oid is not null then
      if not (
        select relrowsecurity
        from pg_class
        where oid = table_oid
      ) then
        raise exception 'Enable row-level security on public.% before applying device sessions.', table_name;
      end if;

      execute format(
        'drop policy if exists active_login_session_required on public.%I',
        table_name
      );
      execute format(
        'create policy active_login_session_required on public.%I as restrictive for all to authenticated using (public.has_active_login_session()) with check (public.has_active_login_session())',
        table_name
      );
    end if;
  end loop;
end
$$;
