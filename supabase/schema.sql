-- ============================================================================
-- Rx Analyzer — Module 1: Supabase Database, Row-Level Security & Private Storage
-- Run this script in the Supabase SQL Editor.
-- ============================================================================

-- Enable pgcrypto for gen_random_uuid() (enabled by default on Supabase)
create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. TABLES
-- ============================================================================

-- Prescriptions table
create table if not exists public.prescriptions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    image_path text not null,
    created_at timestamptz not null default now(),
    medicine_count int not null default 0 check (medicine_count >= 0),
    has_flagged_items boolean not null default false,
    raw_result jsonb not null default '{}'::jsonb
);

create index if not exists idx_prescriptions_user_created
    on public.prescriptions (user_id, created_at desc);

-- Medicines table
create table if not exists public.medicines (
    id uuid primary key default gen_random_uuid(),
    prescription_id uuid not null references public.prescriptions(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    drug text not null,
    dose text not null default '',
    frequency text not null default '',
    duration text not null default '',
    instructions text not null default '',
    is_prn boolean not null default false,
    plain_english text not null default '',
    plain_urdu text not null default '',
    confidence text not null default 'please_confirm'
        check (confidence in ('clear', 'please_confirm')),
    warning text,
    suggested_times jsonb not null default '[]'::jsonb
);

create index if not exists idx_medicines_prescription_id
    on public.medicines (prescription_id);
create index if not exists idx_medicines_user_id
    on public.medicines (user_id);

-- User allergies table
create table if not exists public.user_allergies (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    allergen text not null,
    created_at timestamptz not null default now(),
    unique (user_id, allergen)
);

create index if not exists idx_user_allergies_user_id
    on public.user_allergies (user_id);

-- ============================================================================
-- 2. ROW-LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.prescriptions enable row level security;
alter table public.medicines enable row level security;
alter table public.user_allergies enable row level security;

-- Prescriptions policies
drop policy if exists "Users can view own prescriptions" on public.prescriptions;
create policy "Users can view own prescriptions"
    on public.prescriptions for select
    using (auth.uid() = user_id);

drop policy if exists "Users can insert own prescriptions" on public.prescriptions;
create policy "Users can insert own prescriptions"
    on public.prescriptions for insert
    with check (auth.uid() = user_id);

drop policy if exists "Users can update own prescriptions" on public.prescriptions;
create policy "Users can update own prescriptions"
    on public.prescriptions for update
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

drop policy if exists "Users can delete own prescriptions" on public.prescriptions;
create policy "Users can delete own prescriptions"
    on public.prescriptions for delete
    using (auth.uid() = user_id);

-- Medicines policies
drop policy if exists "Users can view own medicines" on public.medicines;
create policy "Users can view own medicines"
    on public.medicines for select
    using (auth.uid() = user_id);

drop policy if exists "Users can insert own medicines" on public.medicines;
create policy "Users can insert own medicines"
    on public.medicines for insert
    with check (auth.uid() = user_id);

drop policy if exists "Users can update own medicines" on public.medicines;
create policy "Users can update own medicines"
    on public.medicines for update
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

drop policy if exists "Users can delete own medicines" on public.medicines;
create policy "Users can delete own medicines"
    on public.medicines for delete
    using (auth.uid() = user_id);

-- User allergies policies
drop policy if exists "Users can view own allergies" on public.user_allergies;
create policy "Users can view own allergies"
    on public.user_allergies for select
    using (auth.uid() = user_id);

drop policy if exists "Users can insert own allergies" on public.user_allergies;
create policy "Users can insert own allergies"
    on public.user_allergies for insert
    with check (auth.uid() = user_id);

drop policy if exists "Users can update own allergies" on public.user_allergies;
create policy "Users can update own allergies"
    on public.user_allergies for update
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

drop policy if exists "Users can delete own allergies" on public.user_allergies;
create policy "Users can delete own allergies"
    on public.user_allergies for delete
    using (auth.uid() = user_id);

-- ============================================================================
-- 3. PRIVATE STORAGE BUCKET (`prescriptions`) & FOLDER-SCOPED POLICIES
-- Users may only upload, read, update, or delete inside `{auth.uid()}/*`.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'prescriptions',
    'prescriptions',
    false,
    10485760, -- 10 MB
    array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
    public = false,
    file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Users can upload own prescription images" on storage.objects;
create policy "Users can upload own prescription images"
    on storage.objects for insert
    to authenticated
    with check (
        bucket_id = 'prescriptions'
        and (storage.foldername(name))[1] = auth.uid()::text
    );

drop policy if exists "Users can read own prescription images" on storage.objects;
create policy "Users can read own prescription images"
    on storage.objects for select
    to authenticated
    using (
        bucket_id = 'prescriptions'
        and (storage.foldername(name))[1] = auth.uid()::text
    );

drop policy if exists "Users can update own prescription images" on storage.objects;
create policy "Users can update own prescription images"
    on storage.objects for update
    to authenticated
    using (
        bucket_id = 'prescriptions'
        and (storage.foldername(name))[1] = auth.uid()::text
    );

drop policy if exists "Users can delete own prescription images" on storage.objects;
create policy "Users can delete own prescription images"
    on storage.objects for delete
    to authenticated
    using (
        bucket_id = 'prescriptions'
        and (storage.foldername(name))[1] = auth.uid()::text
    );
