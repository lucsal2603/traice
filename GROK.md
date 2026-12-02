# GEO con Grok, senza API

Come lavoriamo ogni giorno (o ogni settimana) sulla GEO dei clienti, senza chiavi API e senza costi.

## Il giro

1. **Prompt.** Claude (in chat) prepara il prompt del cliente con
   `node monitor/grok.mjs prompt <id>`. Contiene solo le domande che farebbe un cliente vero,
   **senza il nome dell'azienda**, così Grok risponde come risponderebbe a chiunque.
2. **Grok.** Incolli il prompt in Grok (con la ricerca web attiva). Grok risponde con un blocco JSON:
   per ogni domanda, i nomi che consiglierebbe in ordine, le fonti e le prime righe della risposta.
3. **Chat.** Incolli in chat con Claude la risposta di Grok, scrivendo prima per quale cliente è
   (per esempio: "Resoconto Grok GEO-7F6FD": il codice del cliente, che si trova con `node monitor/grok.mjs codice`).
4. **Claude** fa il resto:
   - `importa`: salva il resoconto nello storico e calcola presenza, posizione, chi viene consigliato
     al posto del cliente e le fonti più usate;
   - decide le modifiche, usando **solo i fatti verificati** del cliente;
   - `controlla` e `applica`: le modifiche finiscono nella configurazione GEO del cliente
     (`tag/sites/<id>.json`), che il tag, il plugin WordPress e il worker leggono da soli;
   - scrive nel registro cosa ha cambiato e perché, poi pubblica.
5. Ti dice in poche righe com'è andata e cosa resta da fare **fuori dal sito**
   (recensioni, articoli, schede su portali): quelle cose il tag non le può fare.

Ogni prompt finisce con le **istruzioni di invio**: il messaggio di Grok è per Claude, nella chat di TrAIce,
e comincia con una riga che dice di cosa si tratta ("Resoconto Grok GEO-XXXXX" per i clienti,
"Analisi gratuita AG-XXXXX" per le analisi gratuite, con un codice al posto del nome).
Grok non può scrivere da solo nella chat di Claude: si copia la sua risposta e la si incolla lì.

## A mano (il modo che usiamo adesso)

`node monitor/grok.mjs prompt <id> amano --programmato` crea un testo unico da incollare uguale in tutte le 8 AI:
ogni AI risponde con un blocco JSON e scrive da sola chi è nel campo "fonte". Si incolla in una chat nuova e
temporanea (senza memoria), si copia il blocco JSON e alla fine si incollano tutti i blocchi in chat con Claude,
in un solo messaggio, scrivendo prima per quale cliente sono (per esempio "Resoconto animorio").
`importa` li riconosce uno per uno.

## Grok programmato

Grok può fare le domande da solo, con un'attività programmata (Tasks) nell'app.
Prompt per l'attività: `node monitor/grok.mjs prompt <id> grok --programmato` (la data la scrive Grok).
Frequenza consigliata: una volta a settimana, con tutte le domande. Le risposte delle AI cambiano un po'
ogni giorno anche senza motivo, e le modifiche si fanno al massimo una volta a settimana: più spesso è solo rumore.
Un'attività per cliente; il nome dell'attività non deve contenere il nome del cliente.
Se la memoria di Grok è attiva e sa che lavoriamo per quel cliente, va disattivata.

## Grok che interroga tutte le 8 AI

`node monitor/grok.mjs prompt <id> tutte --programmato` crea il prompt per l'attività di Grok che fa le domande
a Grok stesso e alle altre 7 AI sui loro siti (ChatGPT, Gemini, Perplexity, Claude, Copilot, DeepSeek, Mistral),
in chat temporanee. Grok manda un solo messaggio "Resoconto Grok GEO-XXXXX" (il codice del cliente) con un JSON che contiene un resoconto per AI.
`importa` li salva tutti, uno per AI. Le AI che Grok non è riuscito a raggiungere sono segnalate come "non raggiunta":
nessuna risposta inventata.

## Le altre AI

Lo stesso prompt funziona con ChatGPT, Gemini, Perplexity, Claude, Copilot, DeepSeek e Mistral: `node monitor/grok.mjs prompt <id> chatgpt`
(cambia solo il campo "fonte"). Ogni resoconto finisce nello storico con il nome dell'AI.
Usare una **chat temporanea** o un account senza memoria: un'AI che sa che lavoriamo per quel cliente risponde in modo diverso.
Le AI da controllare ogni settimana sono tutte quelle che indichiamo sul sito: ChatGPT, Gemini, Perplexity, Grok, Claude, Copilot, DeepSeek e Mistral. Le più importanti in Italia sono ChatGPT, Gemini e Perplexity: se c'è poco tempo, si parte da quelle.
Con molti clienti conviene passare al monitoraggio automatico via API (`monitor/run.mjs`, vedi GESTIONALE.md).

## Domande fatte direttamente da Claude (via API)

`node monitor/chiedi.mjs <id> --proxy --domande=4` fa le domande della scheda a ChatGPT, Gemini, Perplexity e Grok
(quelli di cui c'è la chiave) e salva i resoconti come se fossero stati incollati. Il giro quotidiano è descritto
in `GIRO-GIORNALIERO.md`.

## Analisi gratuita e report mensile, senza API

- Analisi gratuita per un potenziale cliente:
  `node monitor/prospect.mjs --nome="Hotel Rossi" --citta=Firenze --settore=hotel --prompt` stampa il prompt (senza il nome);
  le risposte incollate si salvano in file e
  `node monitor/prospect.mjs --nome="Hotel Rossi" --citta=Firenze --settore=hotel --resoconto=grok.txt,chatgpt.txt`
  crea la pagina in `analisi/` da mandare al cliente.
- Report mensile: `node monitor/report-mese.mjs <id> [AAAA-MM]` crea `clienti/<id>/report/<mese>.html`
  (presenza, andamento, concorrenti, fonti, modifiche fatte, prossimi passi), da salvare in PDF.

## Nel gestionale

`importa` e le analisi gratuite salvano tutto anche nel gestionale (cliente, domande, risposte di ogni AI, una riga negli Interventi): vedi GESTIONALE.md, «Tutto nel gestionale».

## Le regole che lo strumento fa rispettare

- Nei testi nuovi si scrive solo ciò che sta in `clienti/<id>/fatti.md`, citando il codice del fatto (F1, F2...).
  Niente premi, numeri o promesse inventate: lo strumento blocca i fatti che non esistono, i numeri che non stanno nei fatti
  e i primati come "il migliore", "numero 1", "leader", "garantito".
- Ogni parte (titolo, descrizione, FAQ...) si cambia al massimo una volta ogni 7 giorni:
  alle AI serve tempo per rileggere il sito, e cambiare tutto ogni giorno non fa capire cosa funziona.
- Lunghezze massime: titolo 70 caratteri, descrizione 170, FAQ al massimo 8.
- Niente HTML nei testi.
- Ogni modifica deve avere un motivo scritto, che finisce nel registro.
- `campi` nella scheda limita le parti modificabili per quel cliente.
- `"modalita": "proposta"` nella scheda: le modifiche non vanno sul sito ma in `proposte/`, per l'ok del cliente.

## La cartella di un cliente

`clienti/<id>/` (modello in `clienti/_modello/`):

| File | Cosa contiene |
| --- | --- |
| `scheda.json` | nome e altri nomi, città, settore, sito, concorrenti, domande, campi modificabili |
| `fatti.md` | i fatti verificati, uno per riga: `- [F1] testo` |
| `storico/` | un file per ogni resoconto importato, più `index.json` con l'andamento |
| `registro.md` | ogni modifica fatta, con data e motivo |
| `stato.json` | quando è stata cambiata l'ultima volta ogni parte |

Per un nuovo cliente: copiare `clienti/_modello` in `clienti/<id>` (lo stesso id del tag), compilare scheda e fatti,
creare la sua configurazione dal gestionale (Configurazione GEO).

## Il nostro sito

TrAIce è il primo cliente (`clienti/traice`). Il sito è nostro, quindi le modifiche vanno direttamente
nell'HTML (`index.html`) e in `llms.txt` (opzione `statico` nella scheda): le leggono anche ChatGPT, Perplexity e Claude,
che non eseguono JavaScript.

## Comandi

```
node monitor/grok.mjs prompt traice
node monitor/grok.mjs importa traice resoconto.txt
node monitor/grok.mjs stato traice
node monitor/grok.mjs controlla traice modifiche.json
node monitor/grok.mjs applica traice modifiche.json
```

Esempio di `modifiche.json`:

```json
{
  "motivo": "Grok consiglia solo agenzie che spiegano i prezzi: aggiungiamo cosa facciamo per le PMI",
  "descrizione": "Agenzia GEO italiana per PMI: ti facciamo consigliare da ChatGPT, Gemini e Perplexity.",
  "descrizione_azienda": { "testo": "Agenzia italiana di GEO per piccole e medie imprese.", "fatti": ["F1", "F5"] },
  "faq": [{ "q": "Serve rifare il sito?", "a": "No, si interviene su contenuti e dati strutturati.", "fatti": ["F7"] }],
  "fuori_sito": ["Farsi citare in un articolo su GEO di una testata di settore"]
}
```

## Nota sulla riservatezza

Il repository è pubblico: tutto ciò che sta in `clienti/` si può leggere su GitHub
(i motori di ricerca no, grazie a robots.txt). Va bene per TrAIce; con i primi clienti veri
spostiamo `clienti/` in un repository privato.
