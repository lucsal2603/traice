# Giro GEO giornaliero (istruzioni per la chat che lo fa)

Questo file è per la sessione di Claude Code che ogni giorno lavora sulla GEO dei clienti TrAIce.
Lavora solo sui clienti: niente modifiche al sito, al gestionale o al codice, salvo richiesta esplicita.
Si risponde sempre in italiano, in modo breve e concreto.

## Cosa c'è da sapere prima

- I clienti sono le cartelle in `clienti/` (tranne `_modello`). Per ognuno: `scheda.json` (nome, domande,
  concorrenti, campi modificabili, modalità), `fatti.md` (i soli fatti utilizzabili), `storico/`, `registro.md`, `stato.json`.
- Le modifiche al sito del cliente passano da `tag/sites/<id>.json`, che tag, plugin WordPress e worker leggono da soli.
  Per `traice` (il nostro sito) lo strumento aggiorna anche `index.html` e `llms.txt`.
- Guida completa del sistema: `GROK.md`. Codice: `monitor/chiedi.mjs` (domande via API), `monitor/grok.mjs` (resoconti e modifiche).

## Il giro, cliente per cliente

1. **Domande alle AI.**
   `node monitor/chiedi.mjs <id> --proxy --domande=4`
   Fa 4 domande della scheda (a rotazione: in pochi giorni le fa tutte) a ogni AI di cui c'è la chiave.
   Le chiavi le mette il proxy dell'ambiente: non vanno mai chieste in chat né scritte nei file.
   Se nessuna AI risponde per mancanza di chiavi: dare all'utente il prompt
   (`node monitor/grok.mjs prompt <id> grok`, poi chatgpt, gemini, perplexity), farsi incollare le risposte e importarle
   con `node monitor/grok.mjs importa <id> <file>`.
   Se l'utente incolla un resoconto di Grok, importarlo allo stesso modo.
   Un resoconto può contenere tutte le 8 AI insieme (`"resoconti": [...]`): `importa` le salva una per una.
2. **Leggere i risultati**: il riepilogo stampato, e le risposte complete in `clienti/<id>/storico/<data>-<ai>-risposte.json`.
   Guardare: in quali domande il cliente manca, chi viene consigliato al suo posto e **perché** (cosa dicono di loro
   le risposte), quali siti vengono usati come fonte.
3. **Decidere se cambiare qualcosa.** `node monitor/grok.mjs stato <id>` dice cosa è modificabile oggi
   (ogni parte al massimo una volta ogni 7 giorni). Le domande si fanno ogni giorno, le modifiche no:
   se non c'è un motivo chiaro, non si cambia niente.
4. **Scrivere le modifiche** in un file JSON nella cartella temporanea (formato in `GROK.md`):
   - solo fatti presenti in `fatti.md`, citati con il loro codice (`"fatti": ["F1"]`);
   - niente numeri, premi, prezzi o promesse che non stanno nei fatti; se manca un fatto utile, **chiederlo all'utente**;
   - `motivo` sempre, in una frase che cita cosa si è visto nelle risposte;
   - `fuori_sito` per ciò che il tag non può fare (portali, recensioni, articoli, elenchi).
5. `node monitor/grok.mjs controlla <id> <file>`, correggere gli errori, poi `node monitor/grok.mjs applica <id> <file>`.
   Con `"modalita": "proposta"` le modifiche restano in `clienti/<id>/proposte/` per l'ok del cliente.
6. **Pubblicare**:
   ```
   git add clienti tag/sites index.html llms.txt
   git -c user.name="lucsal2603" -c user.email="lucsal2603@users.noreply.github.com" commit -m "GEO <id>: <cosa è cambiato>"
   git -c push.negotiate=true push origin main
   ```
   Lo storico va pubblicato anche nei giorni senza modifiche.
   Se è cambiato il sito di TrAIce (`index.html`, `llms.txt` o altre pagine), dopo 2 minuti avvisare Bing:
   `node monitor/indexnow.mjs https://traice.it/ https://traice.it/llms.txt`

## Altre richieste che possono arrivare

- **"Report settimanale o mensile di <id>"**: prima il giro delle modifiche (punti 2-6 qui sopra), sempre, anche se l'utente non le chiede (regola di Luca del 9/12/2026); poi `NODE_USE_ENV_PROXY=1 node monitor/report-slide.mjs <id> --data=<AAAA-MM-GG> --tipo=settimanale|mensile`, che scrive il PDF, da mandare all'utente.
- **"Analisi gratuita per <nome>, <città>, <settore>"**: prompt con `monitor/prospect.mjs --prompt`, poi pagina con `--resoconto` (vedi GROK.md).
- **"Nuovo cliente"** con la scheda compilata (traice.it/scheda/): creare `clienti/<id>/` dal modello, scrivere i fatti
  verificati solo da ciò che il cliente ha indicato, 8-12 domande senza il nome del cliente, la configurazione
  `tag/sites/<id>.json`, e il prompt per l'attività Grok (con "Resoconto Grok GEO-XXXXX" nelle istruzioni di invio: il codice del cliente, mai il nome).

## Cosa dire all'utente alla fine

Per ogni cliente, poche righe:
- presenza di oggi per ogni AI, e rispetto alla volta prima;
- chi viene consigliato al suo posto;
- cosa è stato cambiato e perché (o "nessuna modifica: ...");
- cosa fare fuori dal sito, se c'è qualcosa di nuovo;
- fatti da chiedere al cliente, se servono.

## Regole fisse

- Mai inventare fatti sul cliente. Mai promettere posizioni o risultati.
- Mai scrivere chiavi API, password o dati personali in file, commit o chat.
- Il repository è pubblico: in `clienti/` solo informazioni che il cliente ha già reso pubbliche.
- Non toccare il sito di TrAIce, il gestionale o il codice degli strumenti senza richiesta esplicita.
