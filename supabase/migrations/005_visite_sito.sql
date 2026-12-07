-- TrAIce: le visite al nostro sito traice.it (Luca, 7/12/2026: «come facciamo a portare gente e vedere il nostro sito?»).
-- Niente cookie, niente indirizzi IP, niente dati personali: per ogni pagina vista si salvano solo
-- la pagina, da dove arriva (Google, LinkedIn, un'email, ChatGPT...), se è l'inizio di una visita e se è un telefono.
-- Le scrive lo script del sito (assets/js/visite.js) con la chiave pubblica, solo attraverso la funzione conta_visita:
-- gli anonimi non possono leggere né scrivere la tabella direttamente. Le legge solo il team, nel gestionale.

create table if not exists site_visits (
  id bigint generated always as identity primary key,
  visited_at timestamptz not null default now(),
  path text not null,
  source text not null,
  ref_host text,
  new_visit boolean not null default false,
  mobile boolean not null default false
);
create index if not exists site_visits_at on site_visits (visited_at desc);

alter table site_visits enable row level security;
drop policy if exists team_all on site_visits;
create policy team_all on site_visits for all to authenticated using (is_team_member()) with check (is_team_member());
grant select, insert, update, delete on site_visits to authenticated, service_role;
grant usage, select on sequence site_visits_id_seq to authenticated, service_role;

create or replace function conta_visita(p_path text, p_source text, p_ref text default null, p_new boolean default false, p_mobile boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- solo valori corti e puliti: il resto si scarta senza errori
  if p_path is null or length(p_path) > 200 or p_path !~ '^/' then return; end if;
  if p_source is null or length(p_source) > 60 or p_source !~ '^[a-z0-9 ._-]+$' then return; end if;
  if p_ref is not null and (length(p_ref) > 100 or p_ref !~ '^[a-z0-9.-]+$') then p_ref := null; end if;
  -- un freno contro chi riempie la tabella: al massimo 5000 pagine all'ora
  if (select count(*) from site_visits where visited_at > now() - interval '1 hour') >= 5000 then return; end if;
  insert into site_visits (path, source, ref_host, new_visit, mobile) values (lower(p_path), p_source, p_ref, coalesce(p_new, false), coalesce(p_mobile, false));
end $$;

revoke all on function conta_visita(text, text, text, boolean, boolean) from public;
grant execute on function conta_visita(text, text, text, boolean, boolean) to anon, authenticated;
grant usage on schema public to anon;
