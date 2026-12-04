-- Daily problem generation (docs/PROBLEM_GENERATION.md §10, decision 2026-12-02).
-- Run once in Supabase: Dashboard -> SQL Editor -> paste -> Run. Safe to run again.
--
-- What it adds:
--   1. idea_cards: columns for cards made automatically from the Google Drive papers (competition, ladder fit, ...)
--   2. source_files: every PDF found in the Drive folder and whether its ideas were extracted
--   3. generation_runs: one row per daily run (counts and cost)
--   4. generated_ladders: every ladder the generator wrote, with its checks; uploaded ones point to their Challenge
-- All tables are internal: RLS on and no policies, so the website's public key can neither read nor write them.
-- The admin page /admin/generation and the scripts in olympiad/generate/ use the service-role key.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. idea_cards: new columns (existing 524 cards keep their values; ladder_fit is copied from their notes)
-- ---------------------------------------------------------------------------------------------------------------
alter table public.idea_cards add column if not exists origin        text not null default 'manual'; -- 'manual' | 'auto'
alter table public.idea_cards add column if not exists competition   text;          -- e.g. 'AMC 10A 2019'
alter table public.idea_cards add column if not exists ladder_fit    text;          -- 'good' | 'fair' | 'poor'
alter table public.idea_cards add column if not exists confidence    text;          -- auto cards: 'high' | 'medium'
alter table public.idea_cards add column if not exists drive_file_id text;          -- the paper the card came from

update public.idea_cards
set ladder_fit = lower(substring(notes from 'Ladder fit: (good|fair|poor)'))
where ladder_fit is null and notes ~ 'Ladder fit: (good|fair|poor)';

update public.idea_cards set competition = 'IMO Shortlist ' || substring(source_ref from 'SL(\d{4})')
where competition is null and source_ref ~ '^SL\d{4}-';

create index if not exists idea_cards_fit_idx on public.idea_cards (ladder_fit);

-- ---------------------------------------------------------------------------------------------------------------
-- 2. source_files: PDFs in the Drive folder
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.source_files (
  drive_file_id  text primary key,
  name           text not null,
  path           text not null,                     -- folder path inside the Drive folder
  competition    text,                              -- first folder name, e.g. 'AMC10'
  md5            text,
  size_bytes     bigint,
  modified_time  timestamptz,
  status         text not null default 'new'
                 check (status in ('new', 'done', 'skipped', 'duplicate', 'failed')),
  attempts       smallint not null default 0,
  cards_made     integer not null default 0,
  note           text,
  first_seen_at  timestamptz not null default now(),
  processed_at   timestamptz
);
create index if not exists source_files_status_idx on public.source_files (status, modified_time desc);
alter table public.source_files enable row level security;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. generation_runs
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.generation_runs (
  id              uuid primary key default gen_random_uuid(),
  started_at      timestamptz not null default now(),
  finished_at     timestamptz,
  status          text not null default 'running' check (status in ('running', 'ok', 'partial', 'failed')),
  trigger         text,                             -- 'schedule' | 'workflow_dispatch' | 'local'
  dry_run         boolean not null default false,
  model           text,
  files_found     integer not null default 0,       -- PDFs seen in Drive this run
  files_new       integer not null default 0,       -- new or changed since the last run
  files_processed integer not null default 0,
  cards_added     integer not null default 0,
  ladders_made    integer not null default 0,       -- passed every check
  ladders_failed  integer not null default 0,
  cost_usd        numeric(10, 4) not null default 0,
  github_run_url  text,
  note            text
);
create index if not exists generation_runs_started_idx on public.generation_runs (started_at desc);
alter table public.generation_runs enable row level security;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. generated_ladders
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.generated_ladders (
  id               uuid primary key default gen_random_uuid(),
  run_id           uuid references public.generation_runs (id) on delete set null,
  idea_card_id     uuid references public.idea_cards (id) on delete set null,
  source_ref       text,
  ladder_key       text not null unique,            -- 'A1', 'A2', ... (auto ladders)
  name             text,
  category_id      integer,
  status           text not null
                   check (status in ('uploaded', 'draft', 'failed_checks', 'failed_upload', 'removed')),
  markdown         text,                            -- the ladder block (contains answers: internal only)
  verify_py        text,
  checks           jsonb not null default '{}',     -- errors, lint output, verify output
  root_problem_id  uuid references public.problems (id) on delete set null,
  cost_usd         numeric(10, 4) not null default 0,
  created_at       timestamptz not null default now()
);
create index if not exists generated_ladders_created_idx on public.generated_ladders (created_at desc);
alter table public.generated_ladders enable row level security;

comment on table public.source_files is 'Internal: PDFs found in the Google Drive materials folder (daily generator).';
comment on table public.generation_runs is 'Internal: one row per daily problem generation run.';
comment on table public.generated_ladders is 'Internal: ladders written by the daily generator, with their checks.';

-- ---------------------------------------------------------------------------------------------------------------
-- 5. Check
-- ---------------------------------------------------------------------------------------------------------------
select ladder_fit, count(*) from public.idea_cards group by 1 order by 1;   -- expected: fair 155, good 121, poor 221, null 27
select count(*) as source_files from public.source_files;
