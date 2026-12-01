create table public.vision_sector_rankings (
  sector text primary key,
  captured_at timestamptz not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and payload->>'sector' = sector)
);

alter table public.vision_sector_rankings enable row level security;
revoke all on public.vision_sector_rankings from anon, authenticated;
grant select, insert, update on public.vision_sector_rankings to service_role;
