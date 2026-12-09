-- TrAIce: le chiamate ai contatti (Luca e Sebastian, 9/12/2026).
-- Per ogni azienda: chi risponde al telefono, com'è andata l'ultima chiamata, quando richiamare.
-- Ogni chiamata finisce anche nella storia del contatto (lead_events, tipo «chiamata»).
-- I numeri di telefono e i nomi stanno solo nel database, mai nel repository.

alter table leads add column if not exists contact_person text;          -- chi risponde o chi chiedere (es. «Reception, chiedere del direttore»)
alter table leads add column if not exists call_status text not null default 'da chiamare';
alter table leads add column if not exists call_back_at timestamptz;     -- quando richiamare
alter table leads add column if not exists last_call_at timestamptz;     -- ultima chiamata fatta
alter table leads add column if not exists calls integer not null default 0;

alter table leads drop constraint if exists leads_call_status_check;
alter table leads add constraint leads_call_status_check
  check (call_status in ('da chiamare', 'non risponde', 'da ricontattare', 'interessata', 'appuntamento', 'non interessata', 'numero sbagliato'));
create index if not exists leads_call on leads (call_status, call_back_at);

-- la storia del contatto accetta anche le chiamate
alter table lead_events drop constraint if exists lead_events_kind_check;
alter table lead_events add constraint lead_events_kind_check
  check (kind in ('email', 'richiamo', 'risposta', 'stato', 'nota', 'analisi', 'chiamata'));
