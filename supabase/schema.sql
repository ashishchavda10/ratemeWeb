-- Run this whole file once in a NEW Supabase project: SQL Editor > New query > paste > Run.
-- Row Level Security decides which rows each visitor can read or write.

grant usage on schema public to anon, authenticated;

-- CREATORS ---------------------------------------------------------------
create table public.creators (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 30),
  ig_handle text not null unique check (ig_handle ~ '^[a-z0-9._]{1,30}$'),
  photo_path text not null,
  payout_upi text not null,
  payout_name text not null check (char_length(payout_name) between 2 and 50),
  bio_code text not null,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','hidden')),
  created_at timestamptz not null default now()
);
alter table public.creators enable row level security;
grant select, insert, delete on public.creators to authenticated;

-- A creator can read, create and delete only their own row. New profiles start as
-- 'pending'; you approve them yourself (set status = 'approved' in the Table Editor).
create policy "owner reads own" on public.creators
  for select to authenticated using (user_id = auth.uid());
create policy "owner creates pending" on public.creators
  for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending');
create policy "owner deletes own" on public.creators
  for delete to authenticated using (user_id = auth.uid());

-- Optional demo mode (MOCK_AUTO_APPROVE = true in src/lib/config.ts): let profiles go live
-- straight away by replacing the insert policy above with
--   with check (user_id = auth.uid() and status in ('pending','approved'))

-- REPORTS ---------------------------------------------------------------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators(id) on delete cascade,
  reason text not null default 'fake_or_scam',
  reporter text not null check (char_length(reporter) between 8 and 64), -- random id kept in the reporter's browser
  created_at timestamptz not null default now(),
  unique (creator_id, reporter) -- one report per device per profile
);
alter table public.reports enable row level security;
grant insert on public.reports to anon, authenticated;
create policy "anyone can report" on public.reports
  for insert to anon, authenticated with check (char_length(reporter) between 8 and 64);

-- 3 reports from 3 different devices auto-hide a profile (status = 'hidden') for manual review.
-- Known gap: a determined person can clear their browser data to look like a new device.
-- To review: select c.display_name, c.ig_handle, c.status, count(*) as reports
--   from public.reports r join public.creators c on c.id = r.creator_id
--   group by c.id order by reports desc;
-- Then set status = 'approved' (false alarm) or 'rejected' (scam) in the Table Editor.
create or replace function public.hide_if_reported() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.reports where creator_id = new.creator_id) >= 3 then
    update public.creators set status = 'hidden'
      where id = new.creator_id and status = 'approved';
  end if;
  return new;
end $$;
create trigger reports_auto_hide after insert on public.reports
  for each row execute function public.hide_if_reported();

-- VOTES -----------------------------------------------------------------
-- Fans rate creators 1–10 for support or dislike. paid_paise is what the fan SAYS they paid
-- through the company QR (₹1 = 100 paise). The website does not verify it.
create table public.votes (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creators(id) on delete cascade,
  kind text not null check (kind in ('support','dislike')),
  points int not null check (points between 1 and 10),
  paid_paise int not null default 0 check (paid_paise between 0 and 500000), -- max ₹5,000
  created_at timestamptz not null default now()
);
create index votes_creator_idx on public.votes (creator_id);
alter table public.votes enable row level security;
grant insert on public.votes to anon, authenticated;
grant select on public.votes to authenticated;

-- Fans can't read the creators table (it holds UPI IDs), so this helper answers only
-- "is this creator live?" on their behalf.
create or replace function public.is_live_creator(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.creators where id = cid and status = 'approved')
$$;
revoke all on function public.is_live_creator(uuid) from public;
grant execute on function public.is_live_creator(uuid) to anon, authenticated;

-- Anyone (fans don't log in) can add a vote, but only for a live creator and only 1–10.
create policy "anyone votes for live creators" on public.votes
  for insert to anon, authenticated
  with check (points between 1 and 10 and public.is_live_creator(creator_id));

-- A creator can see the votes they received (for their dashboard). Nobody else can.
create policy "creator reads own votes" on public.votes
  for select to authenticated
  using (creator_id in (select id from public.creators where user_id = auth.uid()));

-- PUBLIC SCORES VIEW: safe columns only, approved creators only ----------------
-- (payout_upi, bio_code and user_id are never exposed.)
create view public.creator_scores as
select c.id, c.display_name, c.ig_handle, c.photo_path,
  coalesce(sum(v.points)     filter (where v.kind = 'support'), 0)::int as support_points,
  coalesce(sum(v.points)     filter (where v.kind = 'dislike'), 0)::int as dislike_points,
  coalesce(sum(v.paid_paise) filter (where v.kind = 'support'), 0)::int as support_paid_paise,
  coalesce(sum(v.paid_paise) filter (where v.kind = 'dislike'), 0)::int as dislike_paid_paise
from public.creators c
left join public.votes v on v.creator_id = c.id
where c.status = 'approved'
group by c.id;
grant select on public.creator_scores to anon, authenticated;

-- PHOTO STORAGE -----------------------------------------------------------
-- Each user can add, read and delete files only in their own folder (photos/<user id>/).
insert into storage.buckets (id, name, public) values ('photos','photos',true)
on conflict (id) do nothing;
create policy "upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id='photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "read own files" on storage.objects for select to authenticated
  using (bucket_id='photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete own files" on storage.objects for delete to authenticated
  using (bucket_id='photos' and (storage.foldername(name))[1] = auth.uid()::text);
