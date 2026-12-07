-- Standalone intake storage: also applies to a fresh Supabase project.
-- Deliberately separate from editorial content and newsletter subscriptions.
begin;
create table public.form_requests (
  id uuid primary key,
  created_at timestamptz not null default now(),
  source text not null check (length(source) between 1 and 200),
  form_type text not null check (form_type in ('contact', 'newsletter')),
  email text not null check (length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  fields jsonb not null check (jsonb_typeof(fields) = 'object' and octet_length(fields::text) <= 20000),
  terms_version text not null,
  newsletter_requested boolean not null default false,
  newsletter_status text not null default 'not_requested' check (newsletter_status in ('not_requested','pending_confirmation','confirmed','unsubscribed')),
  status text not null default 'new' check (status in ('new','replied','completed','spam')),
  notification_status text not null default 'pending' check (notification_status in ('pending','sent','failed')),
  internal_note text,
  check (newsletter_requested or newsletter_status = 'not_requested')
);
alter table public.form_requests enable row level security;
revoke all on public.form_requests from public, anon, authenticated;
grant select, insert, update, delete on public.form_requests to service_role;
create index form_requests_created_idx on public.form_requests (created_at desc);
create index form_requests_email_idx on public.form_requests (email);
comment on table public.form_requests is 'Private website submissions. No anonymous or authenticated client access. Newsletter interest is not an active subscription.';
commit;
