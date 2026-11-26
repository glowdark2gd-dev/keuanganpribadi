create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  category text not null default 'Lainnya',
  purchase_date date not null default current_date,
  purchase_value numeric(15, 2) not null default 0 check (purchase_value >= 0),
  current_value numeric(15, 2) not null default 0 check (current_value >= 0),
  notes text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists assets_user_purchase_date_idx
  on public.assets (user_id, purchase_date desc);

alter table public.assets enable row level security;

grant select, insert, update, delete on public.assets to authenticated;

create policy "Users can view their own assets"
  on public.assets for select
  using (auth.uid() = user_id);

create policy "Users can insert their own assets"
  on public.assets for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own assets"
  on public.assets for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own assets"
  on public.assets for delete
  using (auth.uid() = user_id);
