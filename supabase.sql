-- Bib's mind: one row per user holding all of the app's data.
-- Paste this whole file into Supabase → SQL Editor → Run.

create table if not exists public.app_state (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_state enable row level security;

-- Each signed-in person can only see and change their own row.
create policy "read own" on public.app_state for select to authenticated using (auth.uid() = user_id);
create policy "insert own" on public.app_state for insert to authenticated with check (auth.uid() = user_id);
create policy "update own" on public.app_state for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update on public.app_state to authenticated;

-- Vision board pictures (one row per picture). Safe to run again.
create table if not exists public.images (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  data text not null,
  primary key (user_id, id)
);
alter table public.images enable row level security;
drop policy if exists "read own images" on public.images;
drop policy if exists "insert own images" on public.images;
drop policy if exists "delete own images" on public.images;
create policy "read own images" on public.images for select to authenticated using (auth.uid() = user_id);
create policy "insert own images" on public.images for insert to authenticated with check (auth.uid() = user_id);
create policy "delete own images" on public.images for delete to authenticated using (auth.uid() = user_id);
grant select, insert, delete on public.images to authenticated;
