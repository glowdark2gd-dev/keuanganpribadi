create table if not exists public.family_niks (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  nik text not null unique check (nik ~ '^[0-9]{16}$'),
  created_at timestamptz not null default now()
);

create index if not exists family_niks_owner_user_id_idx
  on public.family_niks (owner_user_id);

alter table public.family_niks enable row level security;
grant select, insert, delete on public.family_niks to authenticated;

create policy "Users can view their own family NIKs"
  on public.family_niks for select
  using (auth.uid() = owner_user_id);

create policy "Users can add their own family NIKs"
  on public.family_niks for insert
  with check (auth.uid() = owner_user_id);

create policy "Users can remove their own family NIKs"
  on public.family_niks for delete
  using (auth.uid() = owner_user_id);

create or replace function public.prevent_duplicate_profile_and_family_nik()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_table_name = 'profiles' then
    if exists (
      select 1
      from public.family_niks family
      where family.nik = new.nik
    ) then
      raise exception 'NIK is already used as a family login';
    end if;
  else
    if exists (
      select 1
      from public.profiles profile
      where profile.nik = new.nik
    ) then
      raise exception 'NIK is already used by an account';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.prevent_duplicate_profile_and_family_nik() from public, anon, authenticated;

create trigger prevent_duplicate_family_nik_on_profile
  before insert or update of nik on public.profiles
  for each row execute function public.prevent_duplicate_profile_and_family_nik();

create trigger prevent_duplicate_profile_nik_on_family
  before insert or update of nik on public.family_niks
  for each row execute function public.prevent_duplicate_profile_and_family_nik();

alter table public.profiles enable row level security;
grant select on public.profiles to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'profiles'
      and policyname = 'Users can view their own profile'
  ) then
    create policy "Users can view their own profile"
      on public.profiles for select
      using (auth.uid() = id);
  end if;
end;
$$;
