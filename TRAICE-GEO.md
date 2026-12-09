# TrAIce GEO: il tag da installare sui siti dei clienti

Il cliente installa TrAIce **una volta sola**. Da quel momento la GEO del suo sito si gestisce da qui, modificando un file di configurazione, senza toccare più il suo sito.

## Cosa può cambiare TrAIce da remoto

Per ogni sito, e anche pagina per pagina:

| Cosa | A cosa serve per le AI |
|---|---|
| Titolo della pagina | È la prima cosa che un modello legge per capire di cosa parla la pagina |
| Meta description e Open Graph | Riassunto della pagina usato da motori e assistenti |
| Dati strutturati (JSON-LD schema.org) | Dicono in modo esplicito chi è l'azienda, dove si trova, cosa offre, prezzi, orari |
| FAQ | Diventano sia dati `FAQPage` sia un blocco di domande e risposte visibile nella pagina |
| Blocchi di testo | Paragrafi "in breve" inseriti dove serve, con le informazioni che le AI citano |
| Sostituzione di testi | Per esempio un titolo `h1` troppo generico ("Benvenuti") |
| `/llms.txt` | Scheda in Markdown pensata apposta per i modelli linguistici |
| Visite dalle AI | Persone arrivate dalle AI, i loro contatti e i robot delle AI che leggono il sito (vedi "Misurare") |

## I tre modi di installarlo

Le AI non leggono i siti tutte allo stesso modo. Il crawler di Google (che alimenta Gemini e AI Overview) esegue JavaScript. **I robot di ChatGPT, Perplexity e Claude invece leggono solo l'HTML** che arriva dal server. Per questo esistono tre modi di installazione, tutti con la stessa configurazione:

| Modo | Per chi | Cosa vedono le AI |
|---|---|---|
| **1. Tag JavaScript** | Qualsiasi sito: basta incollare una riga | Google/Gemini e i visitatori vedono tutto; ChatGPT, Perplexity e Claude **no** |
| **2. Plugin WordPress** | Siti WordPress | Tutte le AI vedono titolo, meta, dati strutturati, FAQ e `llms.txt` direttamente nell'HTML |
| **3. Worker Cloudflare** | Siti che usano (o possono usare) Cloudflare, qualsiasi tecnologia | Tutte le AI vedono tutto, direttamente nell'HTML |

Il modo 1 si può sempre aggiungere ai modi 2 e 3: il tag riconosce quello che il server ha già inserito e lo aggiorna invece di duplicarlo.

Le modifiche valgono per tutti: visitatori e robot vedono la stessa pagina. Non è *cloaking* (mostrare ai motori una pagina diversa da quella delle persone), che Google penalizza.

### 1. Tag JavaScript

Il cliente incolla questa riga prima di `</head>`:

```html
<script src="https://traice.it/tag/traice.js" data-site="ID-CLIENTE" async></script>
```

### 2. Plugin WordPress

1. Scarica lo zip pronto da https://traice.it/tag/traice-geo.zip (è la cartella `integrations/wordpress/traice-geo`; se cambia il plugin, rifai lo zip con `cd integrations/wordpress && zip -qr ../../tag/traice-geo.zip traice-geo`) e caricalo da *Plugin → Aggiungi nuovo → Carica plugin*.
2. Attivalo, poi vai su *Impostazioni → TrAIce GEO* e scrivi l'id del cliente.

Il plugin inserisce titolo, meta, dati strutturati, FAQ e blocchi nell'HTML della pagina e serve `/llms.txt`. Le sostituzioni di testo e i blocchi su selettori complessi li completa il tag JavaScript, che il plugin carica da solo (si può disattivare).

**Le istruzioni per il tecnico del cliente** non vanno nella mail ma in un PDF a parte, da allegare (Luca, 9/12/2026), **su misura per il suo sito**: una strada sola, mai «se avete questo fate così», perché il tecnico non sbagli (Luca: «deve essere uno così non sbaglia il tipo»). `NODE_USE_ENV_PROXY=1 node monitor/istruzioni-tag.mjs --site=<id> --nome="Nome cliente"` scrive `analisi/da-allegare/TrAIce istruzioni - <Nome>.pdf`, con la grafica dei report: guarda da solo il sito del cliente (WordPress: solo il plugin; altrimenti: solo la riga del tag) e si ferma se la configurazione non è ancora online. Prima di usare un sito nuovo con un CMS diverso, guarda com'è fatto e aggiungi la sua strada al programma.

**Siti con un plugin di cache** (dal plugin 1.1, 9/12/2026, primo caso Facility Service con WP Rocket): il tecnico non deve toccare niente. Il plugin esclude da solo `traice.js` da ritardo, differimento e minificazione di WP Rocket (altrimenti il tag partirebbe solo quando il visitatore tocca la pagina e Google non lo vedrebbe), controlla la configurazione ogni cinque minuti con WP-Cron e, quando cambia, svuota da solo la cache di WP Rocket, W3 Total Cache, WP Super Cache e LiteSpeed Cache; la svuota anche quando si collega e quando si disattiva. Lo prova `tests/php/plugin_test.php` (con `--vero` scarica la configurazione vera). Con la sola riga del tag la cache non si svuota da sola.

### 3. Worker Cloudflare

Nella cartella `integrations/cloudflare-worker`, lo stesso `dist/worker.js` per tutti i clienti:

1. Copia `wrangler.toml`, imposta l'id del cliente (`TRAICE_SITE`) e il suo dominio nelle `routes`.
2. Prova il worker davanti al sito vero del cliente, prima di accenderlo:
   `NODE_USE_ENV_PROXY=1 node scripts/prova-worker.mjs ID-CLIENTE 100`.
   Confronta pagine, file, video, redirect, 404 e HEAD con e senza worker: deve dire "0 diversi".
3. Esegui `npx wrangler deploy` con l'account Cloudflare che gestisce il dominio del cliente.
4. Controlla dal vivo: `curl -sI https://DOMINIO/ | grep x-traice-geo` e nel sorgente della pagina `<meta name="traice-geo">`.

**Il sito non salta mai.** Il worker è costruito per lasciar passare il sito com'è appena qualcosa non va:

| Cosa succede | Cosa fa il worker |
|---|---|
| traice.it non risponde, è lento o la configurazione è rotta | Usa l'ultima configurazione buona; se non ne ha mai avuta una, la pagina passa identica. Non aspetta mai più di 1,5 secondi, e solo la prima volta |
| Un selettore della configurazione è sbagliato o non supportato | Salta solo quella modifica, il resto va |
| Un errore qualunque mentre riscrive la pagina | La modifica si salta, la pagina arriva intera |
| File (immagini, CSS, JS, video, font), 404, redirect, errori del sito, codifiche rare | Passano identici, intestazioni comprese |
| Moduli inviati (POST) e altri metodi | Arrivano al sito come sono |
| Dominio non in elenco o id del cliente sbagliato | Nessuna modifica |

Tocca solo le pagine HTML con risposta 200; la configurazione e la pagina partono insieme, quindi non aggiunge attese. Cookie, cache e intestazioni del sito restano; sulle pagine cambiate toglie solo `ETag` e `Last-Modified`, che non valgono più.

**Spegnerlo subito:** `"enabled": false` nel file del cliente (vale entro un minuto anche per il tag), oppure la variabile `TRAICE_OFF = "1"` nel worker, oppure si toglie la route dal pannello Cloudflare.

**Se il sito del cliente è a sua volta un Worker:** se è collegato con un *dominio personalizzato* basta la route (la documentazione di Cloudflare prevede proprio un worker su route davanti a un dominio personalizzato). Se è collegato con una route, serve il collegamento diretto `ORIGIN` (vedi `wrangler.toml`).

**Costo:** il worker gira a ogni richiesta del dominio (pagine e file). Col piano Workers Paid del cliente sono incluse 10 milioni di richieste al mese, poi circa 0,30 dollari per milione. Sul piano gratuito il limite è 100.000 al giorno: in quel caso, nelle impostazioni della route, si sceglie che oltre il limite il sito passi senza worker ("fail open") invece di dare errore.

## Aggiungere un cliente

1. Copia `tag/sites/demo.json` in `tag/sites/ID-CLIENTE.json` (id: minuscole, numeri e trattini).
2. Compila `site` con lo stesso id e `domains` con i domini del cliente: il tag non funziona su domini non elencati, così nessuno può usare la configurazione su un altro sito.
3. Pubblica il file (commit e push). Le modifiche arrivano sui siti entro 5 minuti.

## Il file di configurazione

```json
{
  "version": 1,
  "site": "hotel-rossi",
  "updatedAt": "2026-12-01",
  "domains": ["hotelrossi.it"],
  "beacon": "",
  "global": {
    "meta": { "og:site_name": "Hotel Rossi" },
    "jsonld": [ { "@context": "https://schema.org", "@type": "Hotel", "name": "Hotel Rossi" } ],
    "llms": "# Hotel Rossi\n\n> Descrizione breve..."
  },
  "pages": [
    {
      "match": "/",
      "title": "Hotel Rossi | Hotel 3 stelle sul lago di Garda",
      "meta": { "description": "..." },
      "faq": [ { "q": "Domanda?", "a": "Risposta." } ],
      "faqBlock": { "target": "main", "position": "beforeend", "title": "Domande frequenti" },
      "blocks": [ { "id": "in-breve", "target": "#intro", "position": "beforeend", "html": "<p>...</p>" } ],
      "replace": [ { "selector": "h1", "text": "Nuovo titolo" } ]
    },
    { "match": "/camere/*", "meta": { "description": "..." } }
  ]
}
```

- **`global`**: vale per tutte le pagine. **`pages`**: regole per singole pagine, applicate sopra quelle globali.
- **`match`**: `"/"` è solo la home, `"/camere/*"` è tutto ciò che sta sotto `/camere`, `"*"` è ogni pagina. Si può dare anche un elenco.
- **`position`** dei blocchi: `beforebegin`, `afterbegin`, `beforeend` (predefinito), `afterend`, rispetto all'elemento `target`.
- **`html`** dei blocchi: ammessi solo tag di testo (`p`, `h2`–`h4`, liste, `strong`, `em`, `a`, `section`, `div`, `span`...). Script, stili, immagini ed eventi vengono rimossi automaticamente.

## Misurare le visite dalle AI

Tre numeri, tutti inviati all'indirizzo del campo `"beacon"` della configurazione (la funzione Supabase `ai-visit`, tabella `ai_visits`):

1. **Persone arrivate da una risposta AI** (`kind: "visita"`): chi clicca un link dentro ChatGPT, Perplexity, Gemini, Copilot, Claude, DeepSeek, Grok, Mistral o Meta AI.
   Si riconoscono dal referrer e, quando l'AI non lo passa, dal parametro `utm_source` che alcune aggiungono ai link (ChatGPT: `utm_source=chatgpt.com`).
   Con il worker Cloudflare le conta il server, quindi anche con JavaScript o blocco pubblicità attivi; con il solo tag le conta il browser.
2. **Contatti di quelle persone** (`kind: "contatto"`): nella stessa visita cliccano un numero di telefono, un'email, un link WhatsApp o inviano un modulo.
   È il dato che vale di più per il cliente. Il tag ricorda solo il nome dell'AI e solo per la sessione del browser: nessun dato personale.
3. **Robot delle AI che leggono il sito** (`kind: "utente" | "ricerca" | "addestramento"`): GPTBot, ChatGPT-User, OAI-SearchBot, ClaudeBot, Claude-User,
   PerplexityBot, Perplexity-User, MistralAI-User, i robot di Meta, Apple, ByteDance, Common Crawl e altri. Non eseguono JavaScript: li conta solo il worker.
   "utente" vuol dire che l'AI ha aperto la pagina mentre rispondeva a una persona: è il segnale più vicino a una citazione.

Il tag lancia anche gli eventi `traice:ai-referral` e `traice:ai-contact` nella pagina, utili per Google Analytics.
Cosa non si può vedere: le risposte di Google AI Overview (il referrer è google.com, come la ricerca normale) e chi torna sul sito giorni dopo scrivendo l'indirizzo a mano.

## Controllare che funzioni

- Aggiungi `?traice-debug` all'indirizzo di una pagina del cliente e apri la console del browser: compare cosa è stato applicato.
- Con plugin o worker, guarda il sorgente della pagina (Ctrl+U): ci sono `<meta name="traice-geo">` e gli script `data-traice`.
- Demo: `tag/demo/` mostra una pagina "vuota" di un hotel trasformata dalla configurazione `tag/sites/demo.json`.

## Prima di installarlo sui siti dei clienti

**Il tag sta su un dominio vostro: `traice.it`.** L'indirizzo del tag finisce nel codice dei clienti, quindi non deve più cambiare. Tag, plugin e worker puntano già a `https://traice.it/`. Prima del primo cliente controllate che `https://traice.it/tag/traice.js` si apra correttamente (dominio collegato e HTTPS attivo).

## Prossimo passo: il pannello

Oggi le configurazioni sono file JSON in questo repository: gratis, ogni modifica resta nello storico e si può annullare. Quando i clienti aumentano conviene un pannello web dove modificarle senza toccare file, con il conteggio delle visite dalle AI. La strada consigliata è un progetto Supabase dedicato a TrAIce: va creato dal vostro account Supabase, perché da qui non ho i permessi per farlo. Tag, plugin e worker leggono già la configurazione da un indirizzo, quindi il passaggio non richiede di reinstallare nulla sui siti dei clienti, a patto che il dominio sia vostro (vedi sopra).

## Sviluppo

```bash
npm install
```

```bash
npm run build
```

```bash
npm test
```

`npm run build` ricompila `tag/traice.js` e `integrations/cloudflare-worker/dist/worker.js` dai sorgenti in `tag/src/` e `integrations/cloudflare-worker/src/`. `npm test` prova la logica comune, il tag in un browser vero, il worker con Miniflare e il plugin con PHP.
