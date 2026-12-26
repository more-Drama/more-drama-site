-- More Drama: read-only, non-sensitive heartbeat for Supabase Free.
-- This migration is standalone. It does not alter or read form_requests.
begin;
create table if not exists public.more_drama_keepalive (
  id smallint primary key check (id = 1)
);
insert into public.more_drama_keepalive (id) values (1)
on conflict (id) do nothing;

alter table public.more_drama_keepalive enable row level security;
revoke all on table public.more_drama_keepalive from public, anon, authenticated;
grant select on table public.more_drama_keepalive to anon;
drop policy if exists more_drama_keepalive_read on public.more_drama_keepalive;
create policy more_drama_keepalive_read
  on public.more_drama_keepalive for select to anon
  using (id = 1);
comment on table public.more_drama_keepalive is 'Public, read-only heartbeat containing only a fixed id; no personal data.';
notify pgrst, 'reload schema';
commit;
