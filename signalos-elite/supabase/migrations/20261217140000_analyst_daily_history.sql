create table public.analyst_research_interest (
  symbol text primary key check (symbol ~ '^[A-Z][A-Z0-9.-]{0,11}$'),
  last_requested_at timestamptz not null default now()
);

create index analyst_research_interest_recent_idx
  on public.analyst_research_interest (last_requested_at desc, symbol);

create table public.analyst_daily_snapshots (
  symbol text not null check (symbol ~ '^[A-Z][A-Z0-9.-]{0,11}$'),
  observed_on date not null default ((now() at time zone 'UTC')::date),
  recorded_at timestamptz not null default now(),
  consensus text,
  buy_count integer check (buy_count >= 0),
  hold_count integer check (hold_count >= 0),
  sell_count integer check (sell_count >= 0),
  target_consensus numeric check (target_consensus > 0),
  target_low numeric check (target_low > 0),
  target_high numeric check (target_high > 0),
  fiscal_end date,
  eps numeric,
  revenue numeric,
  primary key (symbol, observed_on),
  check (observed_on = (recorded_at at time zone 'UTC')::date),
  check (consensus is not null or eps is not null or revenue is not null),
  check (num_nonnulls(consensus, buy_count, hold_count, sell_count) in (0, 4)),
  check (fiscal_end is not null or (eps is null and revenue is null))
);

alter table public.analyst_research_interest enable row level security;
alter table public.analyst_daily_snapshots enable row level security;
revoke all on public.analyst_research_interest, public.analyst_daily_snapshots from public, anon, authenticated, service_role;
grant select, insert, update on public.analyst_research_interest to service_role;
grant select, insert on public.analyst_daily_snapshots to service_role;
