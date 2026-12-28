-- 11:11 Academy ERP · Supabase database setup
-- Run this once: Supabase dashboard → SQL Editor → New query → paste everything → Run.

-- 1) User profiles and roles -------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  name text,
  role text not null default 'none' check (role in ('super_admin','admin','academy_head','none')),
  must_change boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- A new login gets a profile automatically. The role comes from app_metadata,
-- which only the server (service role) can set, so nobody can give themselves a role.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    coalesce(nullif(new.raw_app_meta_data->>'role', ''), 'none')
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'none')
$$;

create or replace function public.is_app_user()
returns boolean language sql stable security definer set search_path = public as $$
  select public.my_role() in ('super_admin','admin','academy_head')
$$;

-- Called by the app after a user sets their own new password.
create or replace function public.password_changed()
returns void language sql security definer set search_path = public as $$
  update public.profiles set must_change = false where id = auth.uid()
$$;

drop policy if exists "profiles: read own, super admin reads all" on public.profiles;
create policy "profiles: read own, super admin reads all" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.my_role() = 'super_admin');
-- No insert/update/delete policies: profile changes go through the server function only.

-- 2) App data tables ---------------------------------------------------------
-- Each record is stored as JSON. Only logged-in Super Admin / Admin / Academy Head can read or write.
do $$
declare t text;
begin
  foreach t in array array['students','staff','batches','enquiries','fees','marks','attendance','settings'] loop
    execute format('create table if not exists public.%I (
        id text primary key,
        data jsonb not null,
        updated_at timestamptz not null default now(),
        updated_by uuid default auth.uid())', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "app users: full access" on public.%I', t);
    execute format('create policy "app users: full access" on public.%I for all to authenticated
        using (public.is_app_user()) with check (public.is_app_user())', t);
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- 3) Make yourself Super Admin ------------------------------------------------
-- After creating your own login in Authentication → Users → Add user,
-- replace the email below and run just these two lines:
--
-- update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"super_admin"}' where email = 'you@example.com';
-- insert into public.profiles (id, email, name, role, must_change)
--   select id, email, 'Super Admin', 'super_admin', false from auth.users where email = 'you@example.com'
--   on conflict (id) do update set role = 'super_admin', must_change = false;
