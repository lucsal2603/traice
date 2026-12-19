import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

// Lo schema del gestionale gira in un PostgreSQL vero (PGlite), con un finto "auth" di Supabase
const sql = readFileSync(new URL('../supabase/migrations/001_gestionale.sql', import.meta.url), 'utf8')
  .replace('create extension if not exists pgcrypto;', '')
  + readFileSync(new URL('../supabase/migrations/002_tutte_le_ai.sql', import.meta.url), 'utf8')
  + readFileSync(new URL('../supabase/migrations/003_contatti.sql', import.meta.url), 'utf8')
  + readFileSync(new URL('../supabase/migrations/004_zone_milano.sql', import.meta.url), 'utf8');

test('schema del gestionale: tabelle, vista e regole di accesso', async () => {
  const db = new PGlite();
  await db.exec(`
    create role authenticated; create role anon; create role service_role;
    create schema auth;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb $$;
    grant usage on schema auth to authenticated;
  `);
  await db.exec(sql);
  await db.exec(`grant select, insert, update, delete on all tables in schema public to authenticated; grant select on daily_presence to authenticated;`);

  // dati di prova come amministratore
  await db.exec(`insert into team_members (email, name) values ('socio@traice.it', 'Socio');`);
  const c = await db.query(`insert into clients (name, slug, brand_names) values ('Palazzo Vieri', 'palazzo-vieri', '{"Palazzo Vieri"}') returning id`);
  const id = c.rows[0].id;
  await db.query(`insert into results (client_id, engine, mentioned, position, asked_at) values ($1, 'chatgpt', true, 1, now()), ($1, 'chatgpt', false, null, now()), ($1, 'gemini', true, 2, now()), ($1, 'grok', false, null, now()), ($1, 'claude', true, 3, now())`, [id]);

  // vista giornaliera
  const v = await db.query(`select engine, answers, mentions, presence_pct::float as pct from daily_presence order by engine`);
  assert.deepEqual(v.rows.map((r) => [r.engine, r.answers, r.mentions, r.pct]), [['chatgpt', 2, 1, 50], ['claude', 1, 1, 100], ['gemini', 1, 1, 100], ['grok', 1, 0, 0]]);

  // slug non valido rifiutato
  await assert.rejects(db.query(`insert into clients (name, slug) values ('X', 'Non Valido!')`));

  // regole di accesso: un membro del team vede i dati, un estraneo no
  await db.exec(`set role authenticated; set test.jwt = '{"email":"socio@traice.it"}';`);
  assert.equal((await db.query('select count(*)::int as n from clients')).rows[0].n, 1);
  await db.exec(`set test.jwt = '{"email":"estraneo@gmail.com"}';`);
  assert.equal((await db.query('select count(*)::int as n from clients')).rows[0].n, 0);
  assert.equal((await db.query('select count(*)::int as n from results')).rows[0].n, 0);
  await assert.rejects(db.query(`insert into clients (name, slug) values ('Intruso', 'intruso')`));
  await db.exec('reset role;');

  // contatti: una sola riga per sito e per email (senza maiuscole), stati e settori controllati, diario, solo il team
  const l = await db.query(`insert into leads (name, sector, domain, email) values ('Studio Bianchi', 'dentisti', 'studiobianchi.it', 'info@studiobianchi.it') returning id, status`);
  assert.equal(l.rows[0].status, 'da contattare');
  await assert.rejects(db.query(`insert into leads (name, domain) values ('Doppione', 'StudioBianchi.it')`));
  await assert.rejects(db.query(`insert into leads (name, email) values ('Doppione', 'INFO@studiobianchi.it')`));
  await assert.rejects(db.query(`insert into leads (name, sector) values ('X', 'pizzerie')`));
  await assert.rejects(db.query(`insert into leads (name, status) values ('X', 'boh')`));
  await assert.rejects(db.query(`insert into leads (name, zone) values ('X', 10)`));
  await db.query(`update leads set zone = 9, address = 'Via Borsieri 12' where id = $1`, [l.rows[0].id]);
  await db.query(`insert into lead_events (lead_id, kind, description) values ($1, 'email', 'Prima email')`, [l.rows[0].id]);
  await db.exec(`set role authenticated; set test.jwt = '{"email":"estraneo@gmail.com"}';`);
  assert.equal((await db.query('select count(*)::int as n from leads')).rows[0].n, 0);
  await db.exec(`set test.jwt = '{"email":"socio@traice.it"}';`);
  assert.equal((await db.query('select count(*)::int as n from lead_events')).rows[0].n, 1);
  await db.query(`update leads set status = 'contattata' where id = $1`, [l.rows[0].id]);
  await db.exec('reset role;');
  await db.close();
});

test('visite al sito: gli anonimi scrivono solo con conta_visita, legge solo il team', async () => {
  const db = new PGlite();
  await db.exec(`
    create role authenticated; create role anon; create role service_role;
    create schema auth;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb $$;
    grant usage on schema auth to authenticated, anon;
  `);
  await db.exec(sql + readFileSync(new URL('../supabase/migrations/005_visite_sito.sql', import.meta.url), 'utf8'));
  await db.exec(`insert into team_members (email, name) values ('socio@traice.it', 'Socio');`);
  await db.exec('set role anon;');
  await db.query(`select conta_visita('/geo-hotel/', 'google', 'google.com', true, true)`);
  await db.query(`select conta_visita('/Analisi/X.html', 'email', null, true, false)`);
  await db.query(`select conta_visita('senza-barra', 'google')`); // scartata
  await db.query(`select conta_visita('/', '<script>')`); // scartata
  await db.query(`select conta_visita('/', 'linkedin', 'Strano Host!', false, false)`); // host scartato, visita tenuta
  await assert.rejects(db.query('select * from site_visits'));
  await assert.rejects(db.query(`insert into site_visits (path, source) values ('/', 'x')`));
  await db.exec(`reset role; set role authenticated; set test.jwt = '{"email":"socio@traice.it"}';`);
  const r = await db.query('select path, source, ref_host, new_visit, mobile from site_visits order by id');
  assert.deepEqual(r.rows, [
    { path: '/geo-hotel/', source: 'google', ref_host: 'google.com', new_visit: true, mobile: true },
    { path: '/analisi/x.html', source: 'email', ref_host: null, new_visit: true, mobile: false },
    { path: '/', source: 'linkedin', ref_host: null, new_visit: false, mobile: false },
  ]);
  await db.exec(`set test.jwt = '{"email":"estraneo@gmail.com"}';`);
  assert.equal((await db.query('select count(*)::int as n from site_visits')).rows[0].n, 0);
});

test('richieste dal sito: finiscono fra i contatti, gli anonimi non leggono niente', async () => {
  const db = new PGlite();
  await db.exec(`
    create role authenticated; create role anon; create role service_role;
    create schema auth;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb $$;
    grant usage on schema auth to authenticated, anon;
  `);
  await db.exec(sql + readFileSync(new URL('../supabase/migrations/006_richieste_sito.sql', import.meta.url), 'utf8'));
  await db.exec(`insert into team_members (email, name) values ('socio@traice.it', 'Socio');`);
  await db.exec(`insert into leads (name, sector, domain, email, status) values ('Hotel Già', 'hotel', 'hotelgia.it', 'info@hotelgia.it', 'contattata');`);
  await db.exec('set role anon;');
  const r1 = await db.query(`select richiesta_dal_sito('Mario Rossi', 'Mario@Studio.IT', 'https://www.studiorossi.it/chi-siamo', '/geo-dentisti/', 'chatgpt-ads') as ok`);
  assert.equal(r1.rows[0].ok, true);
  await db.query(`select richiesta_dal_sito('Anna', 'anna@hotelgia.it', 'hotelgia.it', '/', 'google')`); // stesso dominio: lo stesso contatto
  assert.equal((await db.query(`select richiesta_dal_sito('Bot', 'non-una-email', 'x', '/', null) as ok`)).rows[0].ok, false);
  await assert.rejects(db.query('select * from leads'));
  await db.exec(`reset role; set role authenticated; set test.jwt = '{"email":"socio@traice.it"}';`);
  const l = await db.query(`select name, sector, domain, email, status, added_by from leads order by created_at, name`);
  assert.deepEqual(l.rows, [
    { name: 'Hotel Già', sector: 'hotel', domain: 'hotelgia.it', email: 'info@hotelgia.it', status: 'interessata', added_by: null },
    { name: 'studiorossi.it', sector: 'dentisti', domain: 'studiorossi.it', email: 'mario@studio.it', status: 'interessata', added_by: 'sito' },
  ]);
  const e = await db.query(`select description from lead_events where author = 'sito' order by at`);
  assert.equal(e.rows.length, 2);
  assert.match(e.rows[0].description, /pagina \/geo-dentisti\/, arrivato da chatgpt-ads\)\. Nome: Mario Rossi/);
});

test('chiamate: esito, richiamo e storia della chiamata, solo per il team', async () => {
  const db = new PGlite();
  await db.exec(`
    create role authenticated; create role anon; create role service_role;
    create schema auth;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb $$;
    grant usage on schema auth to authenticated, anon;
  `);
  await db.exec(sql + readFileSync(new URL('../supabase/migrations/007_chiamate.sql', import.meta.url), 'utf8'));
  // la migrazione si può rilanciare senza errori
  await db.exec(readFileSync(new URL('../supabase/migrations/007_chiamate.sql', import.meta.url), 'utf8'));
  await db.exec(`insert into team_members (email, name) values ('socio@traice.it', 'Socio');`);
  const l = await db.query(`insert into leads (name, sector, domain, phone, status) values ('Hotel Prova', 'hotel', 'hotelprova.it', '+39 02 1234567', 'contattata') returning id, call_status, calls`);
  assert.equal(l.rows[0].call_status, 'da chiamare');
  assert.equal(l.rows[0].calls, 0);
  const id = l.rows[0].id;
  await db.exec(`set role authenticated; set test.jwt = '{"email":"socio@traice.it"}';`);
  await db.query(`update leads set call_status = 'da ricontattare', call_back_at = now() + interval '1 day', last_call_at = now(), calls = calls + 1, contact_person = 'Reception' where id = $1`, [id]);
  await db.query(`insert into lead_events (lead_id, kind, description, author) values ($1, 'chiamata', 'Da ricontattare domani', 'socio@traice.it')`, [id]);
  const r = await db.query(`select call_status, calls, contact_person from leads where id = $1`, [id]);
  assert.deepEqual(r.rows[0], { call_status: 'da ricontattare', calls: 1, contact_person: 'Reception' });
  await assert.rejects(db.query(`update leads set call_status = 'boh' where id = $1`, [id]));
  await db.exec(`reset role; set role anon;`);
  await assert.rejects(db.query('select phone from leads'));
});

test('partner: clic, richieste e pagina del partner, che vede solo i suoi numeri', async () => {
  const db = new PGlite();
  await db.exec(`
    create role authenticated; create role anon; create role service_role;
    create schema auth;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb $$;
    grant usage on schema auth to authenticated, anon;
  `);
  const p006 = readFileSync(new URL('../supabase/migrations/006_richieste_sito.sql', import.meta.url), 'utf8');
  const p008 = readFileSync(new URL('../supabase/migrations/008_partner.sql', import.meta.url), 'utf8');
  await db.exec(sql + p006 + p008);
  await db.exec(p008); // si può rilanciare
  await db.exec(`insert into partners (slug, name, token) values ('marco', 'Marco', 'chiave-di-marco-lunga-abbastanza'), ('altro', 'Altro', 'chiave-dell-altro-lunga-abbastanza');`);
  await db.exec(`insert into leads (name, sector, domain, email, status) values ('Hotel Già', 'hotel', 'hotelgia.it', 'info@hotelgia.it', 'cliente');`);
  await db.exec('set role anon;');
  assert.equal((await db.query(`select clic_partner('marco', true, true) as ok`)).rows[0].ok, true);
  await db.query(`select clic_partner('marco', false, false)`);
  await db.query(`select clic_partner('altro', true, false)`);
  assert.equal((await db.query(`select clic_partner('nessuno') as ok`)).rows[0].ok, false);
  assert.equal((await db.query(`select clic_partner('X; drop') as ok`)).rows[0].ok, false);
  assert.equal((await db.query(`select richiesta_dal_sito('Mario Rossi', 'mario@studiorossi.it', 'studiorossi.it', '/', 'partner-marco', 'marco') as ok`)).rows[0].ok, true);
  await db.query(`select richiesta_dal_sito('Anna', 'anna@hotelgia.it', 'https://www.hotelgia.it/', '/', 'partner-marco', 'marco')`);
  await db.query(`select richiesta_dal_sito('Luigi', 'luigi@senza.it', 'senza.it', '/', 'google')`); // senza partner
  await assert.rejects(db.query('select * from partners'));
  await assert.rejects(db.query('select * from partner_requests'));
  assert.equal((await db.query(`select pagina_partner('chiave-sbagliata-lunga-abbastanza') as p`)).rows[0].p, null);
  const p = (await db.query(`select pagina_partner('chiave-di-marco-lunga-abbastanza') as p`)).rows[0].p;
  assert.equal(p.nome, 'Marco');
  assert.equal(p.link, 'traice.it/marco');
  assert.equal(p.clic, 2);
  assert.equal(p.persone, 1);
  assert.equal(p.richieste.length, 2);
  assert.deepEqual(p.richieste.map((r) => [r.nome, r.sito, r.stato]).sort(), [['Anna', 'hotelgia.it', 'cliente'], ['Mario Rossi', 'studiorossi.it', 'richiesta ricevuta']]);
  assert.ok(!JSON.stringify(p).includes('@'), 'mai le email al partner');
  await db.exec(`reset role; insert into team_members (email, name) values ('socio@traice.it', 'Socio'); set role authenticated; set test.jwt = '{"email":"socio@traice.it"}';`);
  const l = await db.query(`select l.domain, p.slug from leads l left join partners p on p.id = l.partner_id order by l.domain`);
  assert.deepEqual(l.rows, [{ domain: 'hotelgia.it', slug: 'marco' }, { domain: 'senza.it', slug: null }, { domain: 'studiorossi.it', slug: 'marco' }]);
});

test('partner: il nome nel link e la pagina che porta al modulo', async () => {
  const { controllaSlug, paginaLink } = await import('../monitor/partner.mjs');
  assert.equal(controllaSlug('marco-rossi'), null);
  assert.match(controllaSlug('app'), /usa già/);
  assert.match(controllaSlug('geo-hotel'), /usa già/);
  assert.match(controllaSlug('Marco Rossi'), /minuscole/);
  const html = paginaLink('marco-rossi');
  assert.match(html, /location\.replace\("\/\?p=marco-rossi#contatti"\)/);
  assert.match(html, /noindex/);
});
