-- TrAIce: le richieste di analisi gratuita dal sito finiscono anche nel gestionale (Luca, 9/12/2026).
-- Il modulo del sito manda la mail con FormSubmit, che però a volte risponde con un errore anche quando la mail parte:
-- chi compila vedeva «Invio non riuscito». Ora ogni richiesta si salva anche qui, fra i Contatti, con la pagina
-- da cui è partita e da dove era arrivata la persona (Google, pubblicità su ChatGPT...).
-- Il sito scrive con la chiave pubblica SOLO attraverso la funzione richiesta_dal_sito: gli anonimi non leggono niente.

create or replace function richiesta_dal_sito(p_nome text, p_email text, p_sito text, p_pagina text default '/', p_fonte text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_nome text := left(trim(coalesce(p_nome, '')), 120);
  v_sito text := left(trim(coalesce(p_sito, '')), 200);
  v_pagina text := lower(left(coalesce(p_pagina, '/'), 200));
  v_fonte text := lower(left(coalesce(p_fonte, ''), 60));
  v_dominio text;
  v_settore text;
  v_id uuid;
  v_stato text;
begin
  -- solo richieste sensate: il resto si scarta senza errori
  if v_nome = '' or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(v_email) > 200 then return false; end if;
  if v_fonte !~ '^[a-z0-9 ._-]*$' then v_fonte := ''; end if;
  -- un freno contro chi riempie i contatti: al massimo 30 richieste dal sito all'ora
  if (select count(*) from lead_events where author = 'sito' and at > now() - interval '1 hour') >= 30 then return false; end if;

  v_dominio := nullif(lower(regexp_replace(v_sito, '^(https?://)?(www\.)?([^/?#\s]+).*$', '\3')), '');
  if v_dominio is not null and v_dominio !~ '^[a-z0-9.-]+\.[a-z]{2,}$' then v_dominio := null; end if;
  v_settore := case
    when v_pagina like '/geo-hotel%' then 'hotel'
    when v_pagina like '/geo-dentisti%' then 'dentisti'
    when v_pagina like '/geo-agenzie-immobiliari%' then 'immobiliare'
    when v_pagina like '/geo-studi-professionali%' then 'legali'
    else 'altro' end;

  select id, status into v_id, v_stato from leads
    where lower(email) = v_email or (v_dominio is not null and lower(domain) = v_dominio)
    order by created_at limit 1;
  if v_id is null then
    insert into leads (name, sector, website, domain, email, status, notes, added_by)
    values (coalesce(v_dominio, v_nome), v_settore, nullif(v_sito, ''), v_dominio, v_email, 'interessata',
            'Contatto: ' || v_nome, 'sito')
    returning id into v_id;
  elsif v_stato not in ('analisi fatta', 'cliente') then
    update leads set status = 'interessata' where id = v_id;
  end if;

  insert into lead_events (lead_id, kind, description, author)
  values (v_id, 'risposta',
          'Ha chiesto l''analisi gratuita dal sito (pagina ' || v_pagina
          || case when v_fonte <> '' then ', arrivato da ' || v_fonte else '' end
          || '). Nome: ' || v_nome || ', email: ' || v_email
          || case when v_sito <> '' then ', sito: ' || v_sito else '' end || '.',
          'sito');
  return true;
end $$;

revoke all on function richiesta_dal_sito(text, text, text, text, text) from public;
grant execute on function richiesta_dal_sito(text, text, text, text, text) to anon, authenticated;
grant usage on schema public to anon;
notify pgrst, 'reload schema';
