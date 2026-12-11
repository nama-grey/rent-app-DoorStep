-- =====================================================================
-- RENT MANAGER - DATABASE SCHEMA (run this ONCE in Supabase SQL Editor)
-- =====================================================================
-- HOW THE TABLES RELATE (read this first!)
--
--   auth.users  (Supabase's own login table - stores HASHED passwords)
--       |
--       | 1 to 1   one login = one landlord profile
--       v
--   landlords
--       |
--       | 1 to many  a landlord owns many properties
--       v
--   properties  --1 to many-->  units        (a property has many units/flats)
--                                 |
--   tenants  ------1 to many----> leases <---- 1 to many (a unit has many leases over time,
--     |                             |                     but only ONE active at a time)
--     |                             | 1 to many
--     |                             v
--     +------------------------> payments     (every payment belongs to one lease)
--
--   units ---1 to many---> repair_requests     (a repair is for one unit)
--   properties --1 to many--> announcements    (or property_id NULL = "all tenants")
--
-- Why "leases" sits between tenants and units:
--   A tenant can move from Flat 1 to Flat 2, and Flat 1 gets new tenants
--   over the years. The lease records WHO rented WHAT, FROM WHEN, TO WHEN,
--   and FOR HOW MUCH. Rent owed is calculated from the lease.
--
-- SECURITY: every table has a landlord_id column and Row Level Security
-- (RLS). RLS is a rule inside Postgres: "you may only see/change rows
-- where landlord_id = your own login id (auth.uid())". Even if someone
-- copies your public API key, they can only ever see THEIR OWN rows.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. LANDLORDS (profile for each login)
-- ---------------------------------------------------------------------
-- We never store passwords here. Supabase Auth keeps them (hashed) in
-- auth.users. Our id IS the auth user's id, so they are linked 1-to-1.
create table public.landlords (
  id            uuid primary key references auth.users(id) on delete cascade,
  full_name     text not null,
  phone         text,
  business_name text,
  created_at    timestamptz not null default now()
);

-- When someone signs up, automatically create their landlord row using
-- the name/phone they typed on the sign-up form (sent as "metadata").
-- "security definer" lets this function write to landlords even though
-- the new user is not logged in yet at that exact moment.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.landlords (id, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', 'Landlord'),
    new.raw_user_meta_data->>'phone'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Only the trigger should run this function. Without this line, anyone
-- could call it through the API (Supabase's security advisor warns).
revoke execute on function public.handle_new_user() from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 2. PROPERTIES (a house, compound or building)
-- ---------------------------------------------------------------------
-- landlord_id defaults to auth.uid() = the logged-in landlord, so the
-- app never has to send it (and cannot fake someone else's id: RLS
-- below rejects it).
create table public.properties (
  id          uuid primary key default gen_random_uuid(),
  landlord_id uuid not null default auth.uid() references public.landlords(id) on delete cascade,
  name        text not null check (length(trim(name)) > 0),
  address     text,
  town        text,
  created_at  timestamptz not null default now(),
  -- This lets child tables point at (id, landlord_id) together, which
  -- guarantees a unit can only be attached to YOUR OWN property.
  unique (id, landlord_id)
);


-- ---------------------------------------------------------------------
-- 3. UNITS (a flat, room or shop inside a property)
-- ---------------------------------------------------------------------
create table public.units (
  id           uuid primary key default gen_random_uuid(),
  landlord_id  uuid not null default auth.uid() references public.landlords(id) on delete cascade,
  property_id  uuid not null,
  name         text not null check (length(trim(name)) > 0),
  monthly_rent numeric(12,2) not null default 0 check (monthly_rent >= 0),
  created_at   timestamptz not null default now(),
  unique (id, landlord_id),
  -- Composite foreign key: the property must belong to the same landlord.
  -- "on delete restrict" = you cannot delete a property that still has units.
  foreign key (property_id, landlord_id) references public.properties(id, landlord_id) on delete restrict
);


-- ---------------------------------------------------------------------
-- 4. TENANTS (people)
-- ---------------------------------------------------------------------
create table public.tenants (
  id          uuid primary key default gen_random_uuid(),
  landlord_id uuid not null default auth.uid() references public.landlords(id) on delete cascade,
  full_name   text not null check (length(trim(full_name)) > 0),
  phone       text not null,
  nrc_number  text,               -- optional National Registration Card number
  notes       text,
  created_at  timestamptz not null default now(),
  unique (id, landlord_id)
);


-- ---------------------------------------------------------------------
-- 5. LEASES (tenant <-> unit agreement)
-- ---------------------------------------------------------------------
-- Rent is charged on start_date, then on the same day every month.
create table public.leases (
  id           uuid primary key default gen_random_uuid(),
  landlord_id  uuid not null default auth.uid() references public.landlords(id) on delete cascade,
  tenant_id    uuid not null,
  unit_id      uuid not null,
  start_date   date not null,
  end_date     date,                                -- null = no fixed end
  monthly_rent numeric(12,2) not null check (monthly_rent > 0),
  deposit      numeric(12,2) not null default 0 check (deposit >= 0),
  status       text not null default 'active' check (status in ('active', 'ended')),
  created_at   timestamptz not null default now(),
  unique (id, landlord_id),
  check (end_date is null or end_date > start_date),
  foreign key (tenant_id, landlord_id) references public.tenants(id, landlord_id) on delete restrict,
  foreign key (unit_id,   landlord_id) references public.units(id, landlord_id)   on delete restrict
);

-- Only ONE active lease per unit (stops double-booking a flat).
create unique index one_active_lease_per_unit
  on public.leases (unit_id) where status = 'active';


-- ---------------------------------------------------------------------
-- 6. PAYMENTS (the rent ledger)
-- ---------------------------------------------------------------------
-- receipt_no is a number the database generates automatically, so
-- every payment gets a unique receipt number.
create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  landlord_id uuid not null default auth.uid() references public.landlords(id) on delete cascade,
  lease_id    uuid not null,
  tenant_id   uuid not null,
  amount      numeric(12,2) not null check (amount > 0),
  paid_on     date not null default current_date,
  method      text not null check (method in ('cash', 'airtel_money', 'mtn_momo', 'zamtel_kwacha', 'bank')),
  reference   text,              -- mobile money / bank transaction ID
  note        text,
  receipt_no  bigint generated always as identity,
  created_at  timestamptz not null default now(),
  foreign key (lease_id,  landlord_id) references public.leases(id, landlord_id)  on delete restrict,
  foreign key (tenant_id, landlord_id) references public.tenants(id, landlord_id) on delete restrict
);


-- ---------------------------------------------------------------------
-- 7. REPAIR REQUESTS
-- ---------------------------------------------------------------------
-- photo_path is the file's location in Supabase Storage (not the photo
-- itself - databases are a bad place for big files).
create table public.repair_requests (
  id          uuid primary key default gen_random_uuid(),
  landlord_id uuid not null default auth.uid() references public.landlords(id) on delete cascade,
  unit_id     uuid not null,
  tenant_id   uuid,
  title       text not null check (length(trim(title)) > 0),
  description text,
  priority    text not null default 'normal' check (priority in ('low', 'normal', 'urgent')),
  status      text not null default 'open'   check (status in ('open', 'in_progress', 'done')),
  photo_path  text,
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  foreign key (unit_id,   landlord_id) references public.units(id, landlord_id)   on delete restrict,
  foreign key (tenant_id, landlord_id) references public.tenants(id, landlord_id) on delete restrict
);


-- ---------------------------------------------------------------------
-- 8. ANNOUNCEMENTS (needed by the "Send Announcement" screen)
-- ---------------------------------------------------------------------
create table public.announcements (
  id          uuid primary key default gen_random_uuid(),
  landlord_id uuid not null default auth.uid() references public.landlords(id) on delete cascade,
  property_id uuid,                 -- null = sent to ALL tenants
  title       text not null check (length(trim(title)) > 0),
  message     text not null check (length(trim(message)) > 0),
  created_at  timestamptz not null default now(),
  foreign key (property_id, landlord_id) references public.properties(id, landlord_id) on delete cascade
);


-- =====================================================================
-- ROW LEVEL SECURITY: each landlord sees ONLY their own rows
-- =====================================================================
-- Step 1: switch RLS on. With RLS on and no policy, NOBODY can read
--         anything - safe by default.
-- Step 2: add one policy per table that allows the owner everything.
-- "(select auth.uid())" is the id of whoever is logged in.

alter table public.landlords       enable row level security;
alter table public.properties      enable row level security;
alter table public.units           enable row level security;
alter table public.tenants         enable row level security;
alter table public.leases          enable row level security;
alter table public.payments        enable row level security;
alter table public.repair_requests enable row level security;
alter table public.announcements   enable row level security;

-- Landlords: you can read and update only your own profile.
create policy "own profile - read"   on public.landlords for select to authenticated using (id = (select auth.uid()));
create policy "own profile - update" on public.landlords for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- All other tables: full access, but only to rows you own.
-- "using" filters which rows you can see/change;
-- "with check" stops you from saving a row with someone else's id.
create policy "owner only" on public.properties      for all to authenticated using (landlord_id = (select auth.uid())) with check (landlord_id = (select auth.uid()));
create policy "owner only" on public.units           for all to authenticated using (landlord_id = (select auth.uid())) with check (landlord_id = (select auth.uid()));
create policy "owner only" on public.tenants         for all to authenticated using (landlord_id = (select auth.uid())) with check (landlord_id = (select auth.uid()));
create policy "owner only" on public.leases          for all to authenticated using (landlord_id = (select auth.uid())) with check (landlord_id = (select auth.uid()));
create policy "owner only" on public.payments        for all to authenticated using (landlord_id = (select auth.uid())) with check (landlord_id = (select auth.uid()));
create policy "owner only" on public.repair_requests for all to authenticated using (landlord_id = (select auth.uid())) with check (landlord_id = (select auth.uid()));
create policy "owner only" on public.announcements   for all to authenticated using (landlord_id = (select auth.uid())) with check (landlord_id = (select auth.uid()));

-- Indexes make "find all rows for this landlord" fast.
create index on public.properties (landlord_id);
create index on public.units (landlord_id);
create index on public.tenants (landlord_id);
create index on public.leases (landlord_id);
create index on public.payments (landlord_id, paid_on);
create index on public.repair_requests (landlord_id);
create index on public.announcements (landlord_id);


-- =====================================================================
-- STORAGE for repair photos (private bucket)
-- =====================================================================
-- Photos are saved as  <landlord id>/<random name>.jpg
-- The policies below only allow you to touch files inside YOUR folder.
insert into storage.buckets (id, name, public)
values ('repair-photos', 'repair-photos', false)
on conflict (id) do nothing;

create policy "repair photos - own folder - read" on storage.objects
  for select to authenticated
  using (bucket_id = 'repair-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "repair photos - own folder - upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'repair-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "repair photos - own folder - delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'repair-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
