-- TrAIce Gestionale: i contatti (CRM delle aziende a cui scriviamo, prima che diventino clienti).
-- Ogni azienda ha un settore, uno stato (da contattare -> contattata -> ha risposto -> interessata -> analisi fatta -> cliente,
-- oppure non interessata) e un diario di quello che è successo (email mandate, risposte, note).
-- Da eseguire una volta nel progetto Supabase: SQL Editor > New query > incolla > Run.

create table if not exists leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sector text not null default 'altro'
    check (sector in ('dentisti', 'legali', 'estetica', 'immobiliare', 'industria', 'hotel', 'altro')),
  city text,
  website text,
  domain text,                                   -- dominio del sito, minuscolo e senza www: una sola riga per azienda
  email text,                                    -- l'indirizzo a cui scriviamo (minuscolo)
  phone text,
  status text not null default 'da contattare'
    check (status in ('da contattare', 'contattata', 'ha risposto', 'interessata', 'analisi fatta', 'cliente', 'non interessata')),
  contacted_on date,                             -- prima email
  followup_on date,                              -- richiamo mandato
  replied_on date,                               -- prima risposta
  subject text,                                  -- oggetto della prima email
  notes text,
  client_id uuid references clients(id) on delete set null,   -- quando diventa cliente
  added_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists leads_domain_unique on leads (lower(domain)) where domain is not null and domain <> '';
create unique index if not exists leads_email_unique on leads (lower(email)) where email is not null and email <> '';
create index if not exists leads_sector_status on leads (sector, status);

-- Il diario di ogni azienda: email, richiami, risposte, cambi di stato, note
create table if not exists lead_events (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null default 'nota' check (kind in ('email', 'richiamo', 'risposta', 'stato', 'nota', 'analisi')),
  description text not null,
  author text
);
create index if not exists lead_events_lead on lead_events (lead_id, at desc);

create or replace function leads_touch() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists leads_touch on leads;
create trigger leads_touch before update on leads for each row execute function leads_touch();

-- Sicurezza: come il resto del gestionale, solo i membri del team
alter table leads enable row level security;
alter table lead_events enable row level security;
drop policy if exists team_all on leads;
create policy team_all on leads for all to authenticated using (is_team_member()) with check (is_team_member());
drop policy if exists team_all on lead_events;
create policy team_all on lead_events for all to authenticated using (is_team_member()) with check (is_team_member());
grant select, insert, update, delete on leads, lead_events to authenticated, service_role;
