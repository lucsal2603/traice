# Gestionale TrAIce

Il gestionale serve a voi due per seguire tutti i clienti in un posto solo:

- **Panoramica**: clienti, canoni, presenza di ognuno nelle risposte delle AI e andamento.
- **Scheda cliente**: presenza per assistente (ChatGPT, Perplexity, Gemini), grafico nel tempo, confronto con i concorrenti, siti da cui le AI prendono le informazioni, esito di ogni domanda monitorata, diario degli interventi, ultime risposte complete, tag da installare.
- **Monitoraggio automatico**: ogni mattina un programma fa le domande di ogni cliente agli assistenti e salva le risposte.

Indirizzo: `https://traice.it/app/` (finché il dominio non è attivo: `https://lucsal2603.github.io/traice/app/`).

Finché Supabase non è collegato, il gestionale si apre in **modalità demo** con tre clienti di esempio: si può provare tutto, ma niente viene salvato.

## Come metterlo in funzione (una volta sola)

### 1. Supabase (database e accessi)
1. Su [supabase.com](https://supabase.com) create un progetto chiamato `traice`, regione **Frankfurt (eu-central-1)**: i dati restano in Europa.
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

### 3. Monitoraggio automatico (GitHub Actions)
Nel repository: *Settings > Secrets and variables > Actions > New repository secret*, e aggiungete:

- `SUPABASE_URL`: il Project URL di Supabase
- `SUPABASE_SERVICE_ROLE_KEY`: la chiave **service_role** di Supabase
- `OPENAI_API_KEY`, `PERPLEXITY_API_KEY`, `GEMINI_API_KEY`: quelle che avete

Il giro parte da solo ogni mattina (file `.github/workflows/monitoraggio.yml`). Per provarlo subito: scheda *Actions > Monitoraggio AI > Run workflow*.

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

- `app/`: il gestionale (HTML, CSS, JavaScript, nessuna compilazione)
- `monitor/`: il programma di monitoraggio (`run.mjs`), l'analisi delle risposte (`analyze.mjs`) e i collegamenti agli assistenti (`providers.mjs`)
- `supabase/migrations/001_gestionale.sql`: il database, con le regole di accesso
- `.github/workflows/monitoraggio.yml`: il giro automatico ogni mattina

Prova senza rete e senza chiavi: `node monitor/run.mjs --demo`.

## Prossimi passi
- Report mensile in PDF per cliente, generato dai dati del gestionale.
- Editor delle configurazioni GEO (titoli, FAQ, dati strutturati) dentro il gestionale, al posto dei file JSON.
- Raccolta delle visite arrivate dalle AI (la tabella `ai_visits` è pronta; serve una piccola funzione su Supabase che riceva i dati dal tag).
