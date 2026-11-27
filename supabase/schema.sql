-- Cuaderno de gym — esquema de Supabase
-- Un administrador (el primer usuario que se registra) ve y edita todo e invita gente.
-- El resto de miembros ven y editan solo lo suyo. Quien se registre sin invitación no tiene acceso a nada.

create extension if not exists pgcrypto;

-- ---------- tablas ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  name text not null,
  color text not null default '#e02d3c',
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.invitations (
  email text primary key,
  name text not null,
  invited_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.exercises (
  id text primary key,
  name text not null,
  grp text not null default 'Otros',
  muscle text,
  equipment text,
  rest int not null default 90,
  what text,
  how text,
  mistakes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- owner null = rutina compartida (visible para todos)
create table if not exists public.routines (
  id uuid primary key default gen_random_uuid(),
  owner uuid references public.profiles(id) on delete cascade,
  name text not null,
  focus text,
  exercises text[] not null default '{}',
  sort int not null default 100,
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  title text,
  notes text not null default '',
  exercises jsonb not null default '[]',
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

-- varias actividades por día (rutina + caminar, etc.)
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  type text not null check (type in ('rutina','caminar','cardio','piscina','descanso','otro')),
  routine_id uuid references public.routines(id) on delete set null,
  label text,
  note text,
  done boolean not null default false,
  status text check (status is null or status in ('hecho','parcial','fallido')),
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists plans_user_date on public.plans(user_id, date);

create table if not exists public.coach_notes (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  text text not null default '',
  updated_at timestamptz not null default now()
);

-- ---------- helpers ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid())
$$;

-- Alta: el primer usuario es admin; el resto solo si su correo está invitado.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv public.invitations; n int; cols text[] := array['#e02d3c','#2a6fdb','#d99a00','#14a0bf','#7a52c7','#2b8a5e'];
begin
  select count(*) into n from public.profiles;
  if n = 0 then
    insert into public.profiles(id,email,name,color,is_admin)
    values (new.id, lower(new.email), coalesce(new.raw_user_meta_data->>'name', split_part(new.email,'@',1)), cols[1], true);
    perform public.seed_admin_data(new.id);  -- definida en migrate-fran.sql
    return new;
  end if;
  select * into inv from public.invitations where email = lower(new.email);
  if found then
    insert into public.profiles(id,email,name,color)
    values (new.id, lower(new.email), inv.name, cols[1 + (n % 6)]);
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Si ya existe la cuenta cuando se invita, crea el perfil al momento.
create or replace function public.handle_invitation() returns trigger
language plpgsql security definer set search_path = public as $$
declare u auth.users; n int; cols text[] := array['#e02d3c','#2a6fdb','#d99a00','#14a0bf','#7a52c7','#2b8a5e'];
begin
  select * into u from auth.users where lower(email) = new.email;
  if found and not exists (select 1 from public.profiles where id = u.id) then
    select count(*) into n from public.profiles;
    insert into public.profiles(id,email,name,color) values (u.id, new.email, new.name, cols[1 + (n % 6)]);
  end if;
  return new;
end $$;

drop trigger if exists on_invitation_created on public.invitations;
create trigger on_invitation_created after insert on public.invitations
  for each row execute function public.handle_invitation();

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.invitations enable row level security;
alter table public.exercises enable row level security;
alter table public.routines enable row level security;
alter table public.sessions enable row level security;
alter table public.plans enable row level security;
alter table public.coach_notes enable row level security;

drop policy if exists p_profiles_read on public.profiles;
create policy p_profiles_read on public.profiles for select using (id = auth.uid() or public.is_admin());
drop policy if exists p_profiles_update on public.profiles;
create policy p_profiles_update on public.profiles for update using (id = auth.uid() or public.is_admin())
  with check (public.is_admin() or (id = auth.uid() and is_admin = false));
drop policy if exists p_profiles_delete on public.profiles;
create policy p_profiles_delete on public.profiles for delete using (public.is_admin() and id <> auth.uid());

drop policy if exists p_inv_all on public.invitations;
create policy p_inv_all on public.invitations for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists p_ex_read on public.exercises;
create policy p_ex_read on public.exercises for select using (public.is_member());
drop policy if exists p_ex_insert on public.exercises;
create policy p_ex_insert on public.exercises for insert with check (public.is_member() and created_by = auth.uid());
drop policy if exists p_ex_update on public.exercises;
create policy p_ex_update on public.exercises for update using (public.is_admin() or created_by = auth.uid());
drop policy if exists p_ex_delete on public.exercises;
create policy p_ex_delete on public.exercises for delete using (public.is_admin() or created_by = auth.uid());

drop policy if exists p_rt_read on public.routines;
create policy p_rt_read on public.routines for select using (public.is_member() and (owner is null or owner = auth.uid() or public.is_admin()));
drop policy if exists p_rt_write on public.routines;
create policy p_rt_write on public.routines for all using (public.is_admin() or owner = auth.uid())
  with check (public.is_admin() or owner = auth.uid());

drop policy if exists p_ss_all on public.sessions;
create policy p_ss_all on public.sessions for all using (user_id = auth.uid() or public.is_admin())
  with check ((user_id = auth.uid() and public.is_member()) or public.is_admin());

drop policy if exists p_pl_all on public.plans;
create policy p_pl_all on public.plans for all using (user_id = auth.uid() or public.is_admin())
  with check ((user_id = auth.uid() and public.is_member()) or public.is_admin());

drop policy if exists p_cn_read on public.coach_notes;
create policy p_cn_read on public.coach_notes for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists p_cn_write on public.coach_notes;
create policy p_cn_write on public.coach_notes for all using (public.is_admin()) with check (public.is_admin());

-- ---------- permisos de las funciones ----------
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.handle_invitation() from public, anon, authenticated;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.is_member() from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_member() to authenticated;

-- ---------- ficha personal ----------
alter table public.profiles
  add column if not exists birth_date date,
  add column if not exists height_cm numeric(5,1) check (height_cm is null or height_cm between 50 and 250),
  add column if not exists weight_kg numeric(5,1) check (weight_kg is null or weight_kg between 20 and 350),
  add column if not exists about text,
  add column if not exists body_updated_at timestamptz;
