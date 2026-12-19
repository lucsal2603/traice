-- TrAIce: i partner che ci portano clienti (Luca, 19/12/2026: «fai quello che serve per fargli mettere un link
-- dove anche lui può vedere da una dashboard quante persone hanno cliccato quel link e quante altre hanno inviato
-- la richiesta e chi sono queste ultime»).
-- Ogni partner ha un link suo (traice.it/<nome>) e una pagina con i suoi numeri (traice.it/partner/?k=<chiave>).
-- Chi arriva dal link resta «suo» per 60 giorni su quel browser: se in quel tempo chiede l'analisi, la richiesta è sua.
-- Il partner vede solo i suoi numeri e, delle richieste, il nome, il sito e a che punto è: mai email né telefono.
-- Il sito scrive e legge con la chiave pubblica SOLO attraverso le funzioni qui sotto: le tabelle le vede solo il team.
-- Da eseguire una volta nell'editor SQL di Supabase; si può rilanciare senza errori.

create table if not exists partners (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,30}$'),   -- il nome nel link: traice.it/<slug>
  name text not null,                                                    -- come lo chiamiamo noi e come lo saluta la sua pagina
  token text not null unique check (length(token) >= 24),              -- la chiave della sua pagina
  active boolean not null default true,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists partner_clicks (
  id bigint generated always as identity primary key,
  partner_id uuid not null references partners(id) on delete cascade,
  at timestamptz not null default now(),
  new_person boolean not null default true,   -- prima volta da quel browser negli ultimi 60 giorni
  mobile boolean not null default false
);
create index if not exists partner_clicks_partner on partner_clicks (partner_id, at desc);

create table if not exists partner_requests (
  id bigint generated always as identity primary key,
  partner_id uuid not null references partners(id) on delete cascade,
  lead_id uuid references leads(id) on delete set null,
  at timestamptz not null default now(),
  person text not null,    -- il nome scritto nel modulo
  website text             -- il sito scritto nel modulo
);
create index if not exists partner_requests_partner on partner_requests (partner_id, at desc);

-- su ogni contatto: da quale partner è arrivato (il primo che l'ha portato)
alter table leads add column if not exists partner_id uuid references partners(id) on delete set null;

alter table partners enable row level security;
alter table partner_clicks enable row level security;
alter table partner_requests enable row level security;
drop policy if exists team_all on partners;
drop policy if exists team_all on partner_clicks;
drop policy if exists team_all on partner_requests;
create policy team_all on partners for all to authenticated using (is_team_member()) with check (is_team_member());
create policy team_all on partner_clicks for all to authenticated using (is_team_member()) with check (is_team_member());
create policy team_all on partner_requests for all to authenticated using (is_team_member()) with check (is_team_member());
grant select, insert, update, delete on partners, partner_clicks, partner_requests to authenticated, service_role;
grant usage, select on sequence partner_clicks_id_seq, partner_requests_id_seq to authenticated, service_role;

-- Un clic sul link del partner (lo manda il sito quando la pagina si apre con ?p=<slug>).
create or replace function clic_partner(p_slug text, p_nuovo boolean default true, p_mobile boolean default false)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_slug is null or p_slug !~ '^[a-z0-9][a-z0-9-]{1,30}$' then return false; end if;
  select id into v_id from partners where slug = p_slug and active;
  if v_id is null then return false; end if;
  -- un freno contro chi gonfia i numeri: al massimo 600 clic all'ora per partner
  if (select count(*) from partner_clicks where partner_id = v_id and at > now() - interval '1 hour') >= 600 then return false; end if;
  insert into partner_clicks (partner_id, new_person, mobile) values (v_id, coalesce(p_nuovo, true), coalesce(p_mobile, false));
  return true;
end $$;

-- La richiesta di analisi dal sito, ora anche col partner che l'ha portata (p_partner = slug, o vuoto).
create or replace function richiesta_dal_sito(p_nome text, p_email text, p_sito text, p_pagina text, p_fonte text, p_partner text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_ok boolean;
  v_partner partners%rowtype;
  v_email text := lower(trim(coalesce(p_email, '')));
  v_dominio text;
  v_lead uuid;
begin
  v_ok := richiesta_dal_sito(p_nome, p_email, p_sito, p_pagina, p_fonte);
  if not v_ok or p_partner is null or p_partner !~ '^[a-z0-9][a-z0-9-]{1,30}$' then return v_ok; end if;
  select * into v_partner from partners where slug = p_partner and active;
  if v_partner.id is null then return v_ok; end if;

  v_dominio := nullif(lower(regexp_replace(trim(coalesce(p_sito, '')), '^(https?://)?(www\.)?([^/?#\s]+).*$', '\3')), '');
  if v_dominio is not null and v_dominio !~ '^[a-z0-9.-]+\.[a-z]{2,}$' then v_dominio := null; end if;
  select id into v_lead from leads
    where lower(email) = v_email or (v_dominio is not null and lower(domain) = v_dominio)
    order by created_at limit 1;

  insert into partner_requests (partner_id, lead_id, person, website)
  values (v_partner.id, v_lead, left(trim(p_nome), 120), nullif(left(trim(coalesce(p_sito, '')), 200), ''));
  if v_lead is not null then
    update leads set partner_id = v_partner.id where id = v_lead and partner_id is null;
    insert into lead_events (lead_id, kind, description, author)
    values (v_lead, 'nota', 'Arrivato dal link del partner ' || v_partner.name || ' (traice.it/' || v_partner.slug || ').', 'sito');
  end if;
  return v_ok;
end $$;

-- La pagina del partner: solo i suoi numeri, con la sua chiave.
create or replace function pagina_partner(p_chiave text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v partners%rowtype;
begin
  if p_chiave is null or length(p_chiave) < 24 or length(p_chiave) > 100 then return null; end if;
  select * into v from partners where token = p_chiave;
  if v.id is null then return null; end if;
  return jsonb_build_object(
    'nome', v.name,
    'link', 'traice.it/' || v.slug,
    'da', v.created_at,
    'clic', (select count(*) from partner_clicks where partner_id = v.id),
    'persone', (select count(*) from partner_clicks where partner_id = v.id and new_person),
    'giorni', coalesce((
      select jsonb_agg(jsonb_build_object('giorno', g, 'clic', n, 'persone', p) order by g)
      from (
        select (at at time zone 'Europe/Rome')::date as g, count(*) as n, count(*) filter (where new_person) as p
        from partner_clicks where partner_id = v.id and at > now() - interval '90 days' group by 1
      ) d), '[]'::jsonb),
    'richieste', coalesce((
      select jsonb_agg(jsonb_build_object(
        'quando', r.at, 'nome', r.person, 'sito', coalesce(l.domain, r.website),
        'stato', case
          when l.status = 'cliente' then 'cliente'
          when l.status = 'non interessata' then 'non interessata'
          when l.status = 'analisi fatta' then 'analisi fatta'
          else 'richiesta ricevuta' end
      ) order by r.at desc)
      from partner_requests r left join leads l on l.id = r.lead_id
      where r.partner_id = v.id), '[]'::jsonb)
  );
end $$;

revoke all on function clic_partner(text, boolean, boolean) from public;
revoke all on function richiesta_dal_sito(text, text, text, text, text, text) from public;
revoke all on function pagina_partner(text) from public;
grant execute on function clic_partner(text, boolean, boolean) to anon, authenticated;
grant execute on function richiesta_dal_sito(text, text, text, text, text, text) to anon, authenticated;
grant execute on function pagina_partner(text) to anon, authenticated;
grant usage on schema public to anon;
notify pgrst, 'reload schema';
