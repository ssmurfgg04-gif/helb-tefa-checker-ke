-- License orders for the Comrade Funding Pack.
-- Apply in the NEW isolated Supabase project (SQL Editor or `supabase db push`).
-- RLS is enabled with NO public policies: only the service-role key used by
-- Edge Functions can read/write these rows. Never expose this table via the API.

create table if not exists public.license_orders (
  reference text primary key,
  email text not null,
  amount_kes integer not null default 499,
  status text not null default 'paid',
  license_key text,
  created_at timestamptz not null default now()
);

alter table public.license_orders enable row level security;

create index if not exists license_orders_email_idx
  on public.license_orders (email);
