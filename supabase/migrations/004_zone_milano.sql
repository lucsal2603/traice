-- TrAIce Gestionale: le zone di Milano (i 9 Municipi) nei contatti.
-- Ogni azienda di Milano città ha il suo Municipio (1-9), preso dall'indirizzo: così si vedono raggruppate per zona.
-- Da eseguire una volta nel progetto Supabase: SQL Editor > New query > incolla > Run.

alter table leads add column if not exists address text;
alter table leads add column if not exists zone smallint check (zone between 1 and 9);
create index if not exists leads_zone on leads (zone) where zone is not null;
