create extension if not exists pgcrypto;
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  congress smallint not null,
  chamber text not null check (chamber in ('house','senate')),
  bill_type text not null,
  bill_number integer not null,
  title text not null,
  summary text,
  status text not null default 'scheduled' check (status in ('scheduled','open','completed','withdrawn')),
  scheduled_for timestamptz,
  roll_call_id uuid,
  source_url text,
  source_updated_at timestamptz,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  unique (congress,chamber,bill_type,bill_number)
);
create table public.roll_calls (
  id uuid primary key default gen_random_uuid(),
  chamber text not null check (chamber in ('house','senate')),
  congress smallint not null,
  session smallint,
  roll_number integer not null,
  question text not null,
  result text,
  vote_date timestamptz not null,
  yes_count integer not null default 0,
  no_count integer not null default 0,
  present_count integer not null default 0,
  not_voting_count integer not null default 0,
  source_url text not null,
  source_updated_at timestamptz,
  unique(chamber,congress,session,roll_number)
);
alter table public.bills add constraint bills_roll_call_fk foreign key (roll_call_id) references public.roll_calls(id);
create table public.members (
  bioguide_id text primary key,
  full_name text not null,
  party text,
  state text not null,
  district text,
  chamber text not null check (chamber in ('house','senate')),
  photo_url text
);
create table public.member_votes (
  roll_call_id uuid not null references public.roll_calls(id) on delete cascade,
  bioguide_id text not null references public.members(bioguide_id),
  vote text not null check (vote in ('yea','nay','present','not_voting')),
  primary key(roll_call_id,bioguide_id)
);
create table public.ballots (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills(id) on delete cascade,
  visitor_key text not null check (length(visitor_key) between 20 and 100),
  choice text not null check (choice in ('yes','no','present')),
  created_at timestamptz not null default now(),
  unique(bill_id,visitor_key)
);
create index ballots_bill_choice_idx on public.ballots(bill_id,choice);
alter table public.bills enable row level security;
alter table public.roll_calls enable row level security;
alter table public.members enable row level security;
alter table public.member_votes enable row level security;
alter table public.ballots enable row level security;
create policy "published bills are public" on public.bills for select to anon, authenticated using (is_published);
create policy "final roll calls are public" on public.roll_calls for select to anon, authenticated using (exists (select 1 from public.bills b where b.roll_call_id = id and b.is_published));
create policy "members are public" on public.members for select to anon, authenticated using (true);
create policy "published member votes are public" on public.member_votes for select to anon, authenticated using (exists (select 1 from public.bills b where b.roll_call_id = member_votes.roll_call_id and b.is_published));
create policy "visitors can submit one ballot per bill" on public.ballots for insert to anon, authenticated with check (true);
create policy "public ballot totals only" on public.ballots for select to anon, authenticated using (false);
