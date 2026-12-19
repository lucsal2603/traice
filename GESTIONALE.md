# Gestionale TrAIce

Il gestionale serve a voi due per seguire tutti i clienti in un posto solo:

- **Panoramica**: clienti, canoni, presenza di ognuno nelle risposte delle AI e andamento.
- **Scheda cliente**: presenza per assistente (ChatGPT, Perplexity, Gemini), grafico nel tempo, confronto con i concorrenti, siti da cui le AI prendono le informazioni, esito di ogni domanda monitorata, diario degli interventi, ultime risposte complete, tag da installare.
- **Monitoraggio automatico**: ogni mattina un programma fa le domande di ogni cliente agli assistenti e salva le risposte.
- **Report mensile**: dalla scheda cliente, "Report mensile". Due pagine A4 con presenza del mese rispetto al mese prima, andamento, domande, concorrenti, fonti, interventi e prossimi passi (proposti dai dati e modificabili). "Scarica PDF" lo salva pronto da mandare al cliente.
- **Configurazione GEO**: dalla scheda cliente, "Configurazione GEO". Un modulo al posto del file JSON: tipo di attività (proposto in base al settore), dati dell'azienda, titolo e descrizione della home con il conteggio dei caratteri, FAQ, testo "In breve" e scheda llms.txt. Genera il file `ID.json` da caricare in `tag/sites/` su GitHub; se il file esiste già lo carica e conserva le parti che il modulo non gestisce.
- **Grafica** (Luca, 4/12/2026): la stessa dei report ai clienti e del sito. Carta crema, riquadri bianchi, il numero principale nel blocco blu, titoli maiuscoli stretti, «Come lo misuriamo» con la barretta blu, le variazioni come adesivi inclinati, niente puntini come separatori. La linea blu con i riccioli (`app/linea.js`, la penna del sito) passa negli spazi fra i riquadri e gira fuori dallo schermo, mai sopra un testo; in fondo la fascia «FATTI TROVARE / FATTI SCEGLIERE / FATTI CITARE» e la pagina nera col logo grande. Prende il posto del tema scuro del 2/12/2026.
- **Visite dalle AI**: quante persone arrivano sul sito del cliente cliccando un link in una risposta di ChatGPT, Perplexity, Gemini e gli altri, divise per assistente.

Indirizzo: `https://traice.it/app/` (finché il dominio non è attivo: `https://lucsal2603.github.io/traice/app/`).

Finché Supabase non è collegato, il gestionale si apre in **modalità demo** con tre clienti di esempio: si può provare tutto, ma niente viene salvato.

## Come metterlo in funzione (una volta sola)

### 1. Supabase (database e accessi)
1. Su [supabase.com](https://supabase.com), con un **account solo di TrAIce** (per esempio info@traice.it, mai l'account di un cliente), create un progetto chiamato `traice`, regione **Frankfurt (eu-central-1)**: i dati restano in Europa.
2. *SQL Editor > New query*: incollate tutto il file `supabase/migrations/001_gestionale.sql` e premete **Run**.
3. Sempre nell'SQL Editor, autorizzate voi due (con le vostre email vere):
   ```sql
   insert into team_members (email, name) values ('tua@email.it', 'Il tuo nome'), ('email@diseba.it', 'Seba');
   ```
4. *Authentication > URL Configuration*: in **Site URL** e **Redirect URLs** mettete `https://traice.it/app/` (e, finché serve, anche `https://lucsal2603.github.io/traice/app/`).
5. *Project Settings > API*: copiate **Project URL** e la chiave **anon public** in `app/config.js`. La chiave **service_role** invece non va mai nel codice: serve solo al passo 3.

Da quel momento il gestionale chiede l'email, manda un link di accesso e fa entrare solo le email della tabella `team_members`.

### 2. Chiavi degli assistenti AI
Servono un account e una chiave API per ciascun assistente da monitorare:

| Assistente | Dove si crea la chiave | Variabile |
|---|---|---|
| ChatGPT | platform.openai.com > API keys | `OPENAI_API_KEY` |
| Perplexity | perplexity.ai > Settings > API | `PERPLEXITY_API_KEY` |
| Gemini | aistudio.google.com > Get API key | `GEMINI_API_KEY` |

Si può partire anche con uno solo: il programma usa solo gli assistenti di cui trova la chiave. Ogni domanda costa pochi centesimi o meno; il costo mensile dipende da quanti clienti e quante domande monitorate. Mettete un tetto di spesa nel pannello di ciascun fornitore.

I modelli predefiniti sono `gpt-5-mini`, `sonar` e `gemini-2.5-flash`. I nomi dei modelli cambiano spesso: si aggiornano senza toccare il codice, con le variabili `OPENAI_MODEL`, `PERPLEXITY_MODEL`, `GEMINI_MODEL` (vedi sotto).

### 3. Visite dalle AI (funzione Supabase)
Il tag riconosce le visite che arrivano dagli assistenti AI e le manda a una piccola funzione su Supabase, che le salva.

1. In Supabase: *Edge Functions > Deploy a new function > Via editor*, nome `ai-visit`.
2. Cancellate il codice di esempio e incollate tutto il file `supabase/functions/ai-visit/da-incollare.ts`, poi **Deploy**.
3. Nelle impostazioni della funzione disattivate **Verify JWT** (il tag la chiama dai siti dei clienti, senza accesso).
4. Dal momento in cui `app/config.js` è compilato, tag e worker mandano le visite alla funzione.

(In alternativa, con la Supabase CLI: `supabase functions deploy ai-visit --no-verify-jwt`.)

La funzione accetta solo dati validi e solo per siti che esistono tra i clienti; non salva dati personali dei visitatori (solo sito, assistente, tipo, pagina e ora).

### 4. Monitoraggio automatico (GitHub Actions)
Nel repository: *Settings > Secrets and variables > Actions > New repository secret*, e aggiungete:

- `SUPABASE_URL`: il Project URL di Supabase
- `SUPABASE_SERVICE_ROLE_KEY`: la chiave **service_role** di Supabase
- `OPENAI_API_KEY`, `PERPLEXITY_API_KEY`, `GEMINI_API_KEY`: quelle che avete

Il giro parte da solo ogni mattina (file `.github/workflows/monitoraggio.yml`). Per provarlo subito: scheda *Actions > Monitoraggio AI > Run workflow*.

## Analisi gratuite per i potenziali clienti

La pagina e il PDF hanno sempre la grafica a slide dei report ai clienti (`CLAUDE.md`, regola di Luca del 4/12/2026); la vecchia pagina non esiste più.

Lo strumento per vendere: per un'attività che non è ancora cliente, fa 10 domande tipiche del suo settore nella sua città a ogni assistente attivo, misura in quante risposte viene nominata e chi viene consigliato al posto suo, e crea una pagina da mandarle (`https://traice.it/analisi/...`, non indicizzata dai motori di ricerca).

1. Nel gestionale: *Analisi gratuite > Nuova analisi* (oppure su GitHub: *Actions > Analisi gratuita > Run workflow*).
2. Compilate nome, città e settore (hotel, ristorante, studio legale, commercialista, clinica, dentista, cantina, immobiliare, altro). Facoltativi: altri nomi con cui può essere citato e concorrenti noti.
3. Dopo 2-3 minuti il link compare nel riepilogo dell'esecuzione e nell'elenco del gestionale. Apritela e controllatela prima di mandarla.

Usa le stesse chiavi API del monitoraggio (Secrets di GitHub). Prova senza chiavi: `node monitor/prospect.mjs --demo --nome="Hotel di Esempio" --citta=Firenze --settore=hotel`.

## Tutto nel gestionale (regola di Luca del 2/12/2026: «metti tutto nel gestionale, sempre»)

Ogni analisi gratuita (`monitor/prospect.mjs --resoconto`) e ogni resoconto di un cliente (`monitor/grok.mjs importa`) si salvano da soli anche nel database del gestionale (`monitor/gestionale.mjs`):
- il cliente: ritrovato per id del sito o per nome; se manca viene creato con stato «prova» (i potenziali clienti delle analisi gratuite);
- le domande che mancano;
- un giro (`runs.kind` = `analisi` o `resoconto`) con la risposta di ogni AI: citato o no, posizione, chi c'era al posto suo, fonti;
- una riga negli Interventi con la presenza e, per le analisi, il link della pagina.

**Ogni controllo resta salvato** (Luca, 2/12/2026: «ogni volta che facciamo un controllo, il controllo di prima si salvi così da poter fare dei paragoni»): niente si sovrascrive. Se nello stesso giorno arrivano AI che quel controllo non aveva (es. ChatGPT fatto a parte), lo completano; se rispondono di nuovo AI già controllate, è un controllo nuovo e il precedente resta. Nella scheda del cliente il riquadro «Controlli a confronto» mette gli ultimi 8 uno accanto all'altro (AI per AI, totale, punti rispetto al precedente) e dice cosa è cambiato fra gli ultimi due: domande in cui ora vi nominano, in cui non vi nominano più, posizioni cambiate. Anche lo storico dei clienti (`clienti/<id>/storico/`) tiene tutto: un secondo resoconto della stessa AI nello stesso giorno va in `<data>-<ai>-2.json`. Per le analisi gratuite ogni controllo nuovo fa una pagina nuova che cita la precedente; per completare la stessa pagina (stesso link) si usa `--pagina=<file>.html`. La chiave segreta di Supabase la mette la rete della sessione di Claude (segreto dell'ambiente per `qpqiiqpkfgqnlagehfvc.supabase.co`, header `apikey`); altrove `SUPABASE_SERVICE_ROLE_KEY`. Nelle sessioni di Claude i comandi si lanciano con `NODE_USE_ENV_PROXY=1` davanti (es. `NODE_USE_ENV_PROXY=1 node monitor/grok.mjs importa animorio r.txt`): senza, il fetch di Node non passa dalla rete che aggiunge la chiave e il database risponde 401. `TRAICE_GESTIONALE=0` lo spegne (i test lo usano). Il database deve avere la migrazione `supabase/migrations/002_tutte_le_ai.sql` (risultati di tutte e 8 le AI). Il gestionale mostra per ogni cliente solo le AI che hanno risposte.

## Contatti: le aziende a cui scriviamo (dal 2/12/2026)

La pagina **Contatti** del gestionale (`#/contatti`) è il CRM: tutte le aziende a cui scriviamo, divise nei sei settori su cui lavoriamo (cliniche dentistiche, studi legali specializzati, cliniche estetiche, agenzie immobiliari premium, aziende industriali B2B, hotel boutique e resort; "Altro" per i primi contatti fuori da questi).

- **Gli stati, in fila:** da contattare, contattata, ha risposto, interessata, analisi fatta, cliente, non interessata. Si cambiano con un clic dalla tabella; ogni cambio va nel diario dell'azienda.
- **Per settore:** quante aziende, contattate, risposte, tasso di risposta, interessate, clienti. Dice su quale settore insistere.
- **Da richiamare:** contattate da almeno 5 giorni, senza risposta e senza richiamo.
- **Diventa cliente** (nella scheda dell'azienda) crea il cliente in prova, con settore, città e sito, e lo collega: da lì si lavora nella parte Clienti.
- Una sola riga per sito e per email: il database rifiuta i doppioni, così nessuna azienda riceve due volte la prima email.
- **Zone di Milano** (dal 2/12/2026, richiesta di Luca): le aziende di Milano città stanno nel loro Municipio, da 1 a 9, preso dall'indirizzo. Nove riquadri con aziende, contattate e risposte per zona; un clic filtra la tabella. Chi è di Milano ma non ha ancora la zona si vede con il pulsante "di Milano senza zona". Migrazione `004_zone_milano.sql`.

La chat che manda le email usa il comando `monitor/contatti.mjs` (sempre con `NODE_USE_ENV_PROXY=1` davanti):

```
node monitor/contatti.mjs cerca info@studio.it               # c'è già? prima di scrivere
node monitor/contatti.mjs inviata --email=info@studio.it --oggetto="..." --nome="Studio X" --settore=dentisti --citta=Torino --sito=https://studio.it
node monitor/contatti.mjs risposta --email=info@studio.it --testo="..." --stato=interessata
node monitor/contatti.mjs riepilogo                          # i numeri per settore
node monitor/contatti.mjs zona --email=info@studio.it --zona=9 --indirizzo="Via Borsieri 12"   # il Municipio di Milano
node monitor/contatti.mjs zone                               # i numeri per Municipio e chi non ha ancora la zona
```

Il database va aggiornato una volta con `supabase/migrations/003_contatti.sql` (SQL Editor > New query > incolla > Run). I dati delle aziende stanno solo nel database, mai nel repository (è pubblico).

## Il nostro sito: le visite a traice.it (dal 7/12/2026)

Pagina «Il nostro sito» del gestionale (`app/sito.js`). Lo script `assets/js/visite.js`, su tutte le pagine del sito e delle analisi gratuite, conta ogni pagina vista: niente cookie, niente indirizzo IP, solo la pagina, da dove arriva la visita (Google, LinkedIn, email, ChatGPT, diretto...), se è l'inizio della visita e se è un telefono. Scrive nella tabella `site_visits` solo attraverso la funzione `conta_visita` (migrazione `005_visite_sito.sql`, da eseguire una volta nell'editor SQL di Supabase); la legge solo il team.

**Richieste di analisi dal sito (9/12/2026).** Il modulo del sito manda la richiesta per due strade insieme: l'email con FormSubmit e il salvataggio fra i Contatti del gestionale con la funzione `richiesta_dal_sito` (migrazione `006_richieste_sito.sql`, da eseguire una volta nell'editor SQL di Supabase). Basta che una delle due confermi perché chi compila veda la conferma: FormSubmit a volte risponde con un errore anche quando la mail parte. Il contatto arriva come «interessata», col settore preso dalla pagina e, nel diario, la pagina e da dove era arrivata la persona (per esempio `chatgpt-ads`). Se l'azienda c'era già (stessa email o stesso dominio) si aggiorna quella. Quando la richiesta è confermata e la persona ha accettato i cookie, `assets/js/consenso.js` la segnala al pixel di OpenAI Ads come `lead_created`.
- **Visite** (persone che entrano) e **pagine viste**, giorno per giorno negli ultimi 30 giorni, con la variazione sulla settimana prima.
- **Da dove arrivano** e **pagine più viste**.
- **Analisi gratuite aperte**: quando un potenziale cliente apre la sua analisi, quante volte e quando l'ultima. È il momento giusto per richiamarlo.
- **Noi non contiamo**: basta aprire una volta `traice.it/?io` da ogni browser che usiamo (anche dal telefono). `traice.it/?io=no` riattiva il conteggio.
- Ogni pagina nuova del sito deve avere `<script src="/assets/js/visite.js" defer></script>` prima di `</body>`.

## Chiamate: le telefonate alle aziende (dal 9/12/2026)

Pagina «Chiamate» del gestionale (`app/chiamate.js`, testi in `app/copione.js`), chiesta da Luca per Seba. Le aziende sono quelle dei Contatti (senza i clienti), con il numero di telefono preso dal loro sito.

- **La coda**: prima chi va richiamato oggi (o era da richiamare prima), poi le aziende mai chiamate, poi chi non ha risposto (prima chi è stato chiamato da più tempo), poi i richiami dei giorni dopo. I filtri in alto per esito e settore, la ricerca per nome, città o referente. «Senza numero» mostra le aziende di cui manca il numero.
- **La telefonata**: si apre cliccando un'azienda. A sinistra il numero grande (sul telefono si chiama toccandolo), chi risponde e a chi chiedere, il sito, quando le abbiamo scritto; sotto «Com'è andata» e la storia. A destra la **bacheca**: l'obiettivo della chiamata, come presentarsi, le risposte pronte alle domande (con la ricerca) e perché conviene a quel settore. «Prossima» porta alla successiva della coda.
- **Gli esiti**: Non risponde, Da ricontattare (con giorno e ora), Interessata, Appuntamento, Non ha accettato, Numero sbagliato, più una nota. Ogni esito resta nella storia dell'azienda (`lead_events`, tipo `chiamata`) e porta avanti lo stato del contatto: interessata e appuntamento diventano «interessata», non ha accettato diventa «non interessata»; un'azienda già più avanti non torna indietro.
- **Il copione** dice solo cose vere, prese dal sito e dalle pagine per settore. Niente prezzi al telefono: non sono sul sito, la proposta arriva dopo l'analisi gratuita.
- Database: migrazione `007_chiamate.sql` (colonne `contact_person`, `call_status`, `call_back_at`, `last_call_at`, `calls` in `leads`), da eseguire una volta nell'editor SQL di Supabase. Senza, la pagina mostra numeri e copione ma salva l'esito solo come nota.
- Numeri e nomi delle persone stanno solo in Supabase, mai nel repository (è pubblico).

### Le note per Claude (Seba e Luca, 9/12/2026)

«Io scrivo quello che deve fare lui direttamente dalle note, così finisco di richiamare e scrivo subito» (Seba). Sotto «Com'è andata» c'è il campo **Da fare per Claude**: chi chiama scrive cosa va fatto dopo la telefonata, con parole sue. Nella storia la riga diventa «Chiamata (Seba). Da ricontattare. <nota>. Per Claude: <cosa fare>».

Vale anche per la **nota di un'azienda nuova** aggiunta a mano nei Contatti (per esempio «fare analisi e mandamela a me»).

Il giro di Claude (un'attività programmata nella sessione di Claude, ogni ora nei giorni feriali dalle 9 alle 19) lancia `NODE_USE_ENV_PROXY=1 node monitor/da-fare.mjs`, che elenca le richieste ancora aperte con i dati e la storia del contatto, e le fa una per una:
- **«Mandare il prospetto», «l'analisi», «la proposta»**: è l'analisi gratuita. Claude sceglie le dieci domande dal sito e dal settore e dà a Luca solo i blocchi di codice, uno per AI (regola in CLAUDE.md). Arrivate le risposte: analisi con `monitor/prospect.mjs --solo-pdf`, interventi presi dal sito, stato «analisi fatta», PDF a Luca.
- **Le mail**: una bozza sola in Outlook (info@traice.it), mai mandata da Claude. La firma chi ha fatto la chiamata, e quella persona diventa il referente del cliente. Se la chiamata c'è stata, la mail parte da lì («ho parlato poco fa con…») e non è quella solita: dice subito il dato più interessante dell'analisi. Valgono le regole delle mail di CLAUDE.md (ottanta domande, mese di prova, telefono solo per chi ha domande). Dopo una telefonata niente presentazione di cosa fa TrAIce («aiutiamo le aziende…»): ci conoscono già dalla chiamata (Luca, 9/12/2026). E se chi ha chiamato riscrive l'inizio della bozza, si correggono solo gli errori di battitura, le sue frasi restano.
- **Un'informazione da cercare o un dubbio** (con chi lavorano già, cosa fanno i concorrenti): Claude la cerca e la scrive nella storia.
- Un indirizzo email scritto male o che non è sul sito si segnala a Luca: la bozza usa quello più probabile e lo dice.
- Finito, Claude scrive nella storia cosa ha fatto (`node monitor/da-fare.mjs --fatto=<id contatto> --testo="…"`, o una riga «analisi» firmata Claude): da lì la richiesta conta come fatta. Se serve qualcosa da Luca (le risposte delle AI, un ok) lo scrive nella stessa riga e glielo chiede in chat.

## Uso quotidiano

1. **Nuovo cliente**: dalla panoramica. L'"id del sito" è lo stesso del tag (`data-site`) e del file di configurazione GEO (`tag/sites/ID.json`).
2. **Domande**: nella scheda del cliente aggiungete 5-15 domande che i suoi clienti fanno davvero agli assistenti ("Qual è il miglior hotel boutique a Firenze?"). Più sono vere, più i numeri contano.
3. **Concorrenti**: aggiungete 3-5 concorrenti diretti, così il gestionale mostra chi viene nominato al posto del cliente.
4. **Interventi**: registrate ogni modifica fatta (contenuti, dati strutturati, PR). Nel grafico si vede se la presenza cresce dopo ogni intervento: è la base del report mensile.

## Come leggere i numeri

- **Presenza**: quota di risposte in cui il cliente viene nominato. È il numero principale.
- **Posizione media**: tra le risposte in cui compare, in che posizione viene nominato rispetto agli altri (1 = primo).
- **Variazione**: ultimi 7 giorni rispetto ai 7 precedenti, in punti percentuali.
- Le risposte via API sono molto simili, ma non identiche, a quelle che vede una persona nell'app: usate l'andamento nel tempo più del singolo valore.

## File

- `app/`: il gestionale (`index.html`), il report mensile (`report.html`) e l'editor GEO (`geo.js`); HTML, CSS e JavaScript, nessuna compilazione
- `supabase/functions/ai-visit/`: la funzione che riceve le visite dalle AI
- `monitor/`: il programma di monitoraggio (`run.mjs`), le analisi gratuite (`prospect.mjs`), l'analisi delle risposte (`analyze.mjs`) e i collegamenti agli assistenti (`providers.mjs`)
- `analisi/`: le pagine delle analisi gratuite e il loro elenco (`index.json`)
- `supabase/migrations/001_gestionale.sql`: il database, con le regole di accesso; `002_tutte_le_ai.sql` (le 8 AI), `003_contatti.sql` (i contatti) `004_zone_milano.sql` (le zone di Milano), `005_visite_sito.sql`, `006_richieste_sito.sql` , `007_chiamate.sql` (le chiamate) e `008_partner.sql` (i partner)
- `app/leads.js` e `monitor/contatti.mjs`: i contatti (settori, stati, numeri) e il comando per segnarli
- `.github/workflows/monitoraggio.yml`: il giro automatico ogni mattina
- `.github/workflows/analisi.yml`: l'analisi gratuita, avviata a mano con i campi da compilare

Prova senza rete e senza chiavi: `node monitor/run.mjs --demo`.

## Prossimi passi
- Salvare le configurazioni GEO direttamente da gestionale (senza passare da GitHub), quando i clienti saranno tanti.
- Invio automatico del report mensile via email al cliente.

## I partner che ci portano clienti (19/12/2026)

Luca: «fai quello che serve per fargli mettere un link dove anche lui può vedere da una dashboard quante persone hanno cliccato quel link e quante altre hanno inviato la richiesta e chi sono queste ultime».
- **Il link** del partner è `traice.it/<nome>` (una cartella del sito che porta a `/?p=<nome>#contatti`, il modulo dell'analisi). Il sito (`assets/js/visite.js`) conta il clic con `clic_partner` e ricorda il partner per 60 giorni su quel browser; se in quel tempo la persona chiede l'analisi, anche tornando un altro giorno o da Google, il modulo (`assets/js/main.js`) manda il partner a `richiesta_dal_sito` e nell'email di FormSubmit c'è la riga «partner». Un nuovo link di un altro partner prende il posto del vecchio.
- **La pagina del partner** è `traice.it/partner/?k=<chiave>` (`partner/index.html`, funzione `pagina_partner`): persone che hanno aperto il link (una volta per browser ogni 60 giorni) e clic in tutto, il grafico degli ultimi 30 giorni, chi ha chiesto l'analisi con nome, sito e a che punto è (Richiesta ricevuta, Analisi fatta, Cliente, Non interessata, preso dallo stato del contatto). Mai email né telefono. La chiave è solo sua: chi la ha vede i suoi numeri.
- **Nel gestionale** il contatto arrivato da un partner ha `leads.partner_id` (il primo partner che l'ha portato) e nella storia la riga «Arrivato dal link del partner …».
- **Comandi** (con `NODE_USE_ENV_PROXY=1` davanti nelle sessioni di Claude): `node monitor/partner.mjs nuovo <nome-nel-link> --nome="Nome Cognome"` crea il partner e la cartella del link (poi commit e push su main: il link funziona quando la cartella è online); `node monitor/partner.mjs elenco` dà link, pagina e numeri di ognuno; `node monitor/partner.mjs richiesta <nome-nel-link> --nome="..." [--sito=...]` aggiunge chi è arrivato da lui senza passare dal link (DM, telefonata).
- **Database**: migrazione `supabase/migrations/008_partner.sql` (tabelle `partners`, `partner_clicks`, `partner_requests`, colonna `leads.partner_id`), da eseguire una volta nell'editor SQL di Supabase. Gli anonimi passano solo dalle funzioni; le tabelle le legge solo il team.
- La privacy (`privacy/index.html`) dice che il partner vede nome, sito e stato della richiesta.
