create table public.earnings_briefs (
  id uuid primary key default gen_random_uuid(),
  call_key text not null,
  requested_by uuid not null,
  reserved_at timestamptz not null default now(),
  summary jsonb
);
create unique index earnings_briefs_completed on public.earnings_briefs(call_key) where summary is not null;
create index earnings_briefs_recent on public.earnings_briefs(reserved_at);
alter table public.earnings_briefs enable row level security;
revoke all on public.earnings_briefs from public, anon, authenticated;
grant select, insert, update(summary) on public.earnings_briefs to service_role;

create function public.reserve_earnings_brief(p_key text, p_user uuid, p_limit integer)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  saved jsonb;
  reservation uuid;
begin
  -- Serialize only the short cache/allowance check, never the provider requests.
  perform pg_advisory_xact_lock(2026121716);
  select summary into saved from public.earnings_briefs where call_key = p_key and summary is not null;
  if found then return jsonb_build_object('status','cached','summary',saved); end if;
  if exists (select 1 from public.earnings_briefs where call_key = p_key and reserved_at > now() - interval '10 minutes') then
    return '{"status":"pending"}';
  end if;
  if p_limit is null or p_limit <= (select count(*) from public.earnings_briefs
      where reserved_at >= date_trunc('month', now(), 'UTC')) then
    return '{"status":"budget"}';
  end if;
  if (select count(*) from public.earnings_briefs where requested_by = p_user
      and reserved_at > now() - interval '1 hour') >= 5 then
    return '{"status":"limited"}';
  end if;
  insert into public.earnings_briefs(call_key, requested_by) values(p_key, p_user) returning id into reservation;
  return jsonb_build_object('status','reserved','id',reservation);
end;
$$;
revoke all on function public.reserve_earnings_brief(text,uuid,integer) from public, anon, authenticated;
grant execute on function public.reserve_earnings_brief(text,uuid,integer) to service_role;
