-- TrAIce: gestionale (clienti, monitoraggio AI, interventi, visite dalle AI)
-- Da eseguire una volta nel progetto Supabase: SQL Editor > New query > incolla > Run.

create extension if not exists pgcrypto;

-- Chi può usare il gestionale: solo le email elencate qui
create table if not exists team_members (
  email text primary key,
  name text,
  created_at timestamptz not null default now()
);

create or replace function is_team_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from team_members where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

-- Clienti
create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,64}$'),   -- uguale all'id del tag (data-site)
  website text,
  sector text,
  city text,
  brand_names text[] not null default '{}',                      -- nomi e varianti con cui le AI possono citarlo
  status text not null default 'attivo' check (status in ('prova', 'attivo', 'pausa', 'chiuso')),
  monthly_fee numeric(10, 2),
  started_on date default current_date,
  notes text,
  created_at timestamptz not null default now()
);

-- Concorrenti da confrontare nelle risposte
create table if not exists competitors (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  name text not null,
  aliases text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- Domande che i clienti del settore fanno agli assistenti
create table if not exists prompts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  text text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Un giro di monitoraggio (di solito uno al giorno)
create table if not exists runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'in corso' check (status in ('in corso', 'completato', 'errori')),
  questions integer not null default 0,
  errors integer not null default 0
);

-- Una risposta di un assistente a una domanda
create table if not exists results (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references runs(id) on delete set null,
  client_id uuid not null references clients(id) on delete cascade,
  prompt_id uuid references prompts(id) on delete set null,
  engine text not null check (engine in ('chatgpt', 'perplexity', 'gemini')),
  model text,
  asked_at timestamptz not null default now(),
  answer text,
  mentioned boolean not null default false,
  position integer,                         -- 1 = primo nome citato nella risposta
  competitors_mentioned jsonb not null default '[]',   -- [{ "name": "...", "position": 2 }]
  sources jsonb not null default '[]',      -- URL citati dall'assistente
  error text
);
create index if not exists results_client_day on results (client_id, asked_at desc);
create index if not exists results_engine on results (engine);

-- Diario degli interventi fatti per ogni cliente
create table if not exists interventions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  done_on date not null default current_date,
  kind text not null default 'altro',       -- contenuti, dati strutturati, digital pr, tag, altro
  description text not null,
  author text,
  created_at timestamptz not null default now()
);

-- Visite dalle AI (campo "beacon" della configurazione GEO):
-- kind 'visita' = persona arrivata da una risposta AI; 'contatto' = quella persona ha telefonato, scritto o compilato un modulo (tag);
-- 'utente', 'ricerca', 'addestramento' = robot delle AI che leggono il sito (worker)
create table if not exists ai_visits (
  id bigint generated always as identity primary key,
  site text not null,
  source text not null,
  kind text not null default 'visita',
  path text,
  visited_at timestamptz not null default now()
);
create index if not exists ai_visits_site on ai_visits (site, visited_at desc);

-- Andamento giornaliero: quota di risposte in cui il cliente compare, per assistente
create or replace view daily_presence with (security_invoker = true) as
select
  client_id,
  engine,
  (asked_at at time zone 'Europe/Rome')::date as day,
  count(*) filter (where error is null) as answers,
  count(*) filter (where mentioned) as mentions,
  round(100.0 * count(*) filter (where mentioned) / nullif(count(*) filter (where error is null), 0), 1) as presence_pct,
  round(avg(position) filter (where mentioned), 2) as avg_position
from results
group by 1, 2, 3;

-- Sicurezza: tutto chiuso, aperto solo ai membri del team.
-- Il motore di monitoraggio usa la chiave "service_role", che scavalca queste regole.
alter table team_members enable row level security;
alter table clients enable row level security;
alter table competitors enable row level security;
alter table prompts enable row level security;
alter table runs enable row level security;
alter table results enable row level security;
alter table interventions enable row level security;
alter table ai_visits enable row level security;

do $$
declare t text;
begin
  foreach t in array array['clients', 'competitors', 'prompts', 'runs', 'results', 'interventions', 'ai_visits'] loop
    execute format('drop policy if exists team_all on %I', t);
    execute format('create policy team_all on %I for all to authenticated using (is_team_member()) with check (is_team_member())', t);
  end loop;
end $$;

drop policy if exists team_read on team_members;
create policy team_read on team_members for select to authenticated using (is_team_member());

-- Permessi sulle tabelle: i progetti Supabase nuovi non li danno più in automatico.
-- Chi è entrato (authenticated) può lavorare sulle tabelle, ma le regole qui sopra lasciano passare solo il team.
-- La funzione ai-visit usa service_role. Gli anonimi (anon) non ricevono nulla.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on function is_team_member() to authenticated, service_role;

-- Primo accesso: sostituite con le vostre email, poi eseguite
-- insert into team_members (email, name) values ('tua@email.it', 'Nome'), ('seba@email.it', 'Seba');
