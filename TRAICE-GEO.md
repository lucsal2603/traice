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
| Visite dalle AI | Il tag riconosce chi arriva da ChatGPT, Perplexity, Gemini e gli altri (vedi "Misurare") |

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
<script src="https://lucsal2603.github.io/traice/tag/traice.js" data-site="ID-CLIENTE" async></script>
```

### 2. Plugin WordPress

1. Scarica la cartella `integrations/wordpress/traice-geo`, comprimila in zip e caricala da *Plugin → Aggiungi nuovo → Carica plugin*.
2. Attivalo, poi vai su *Impostazioni → TrAIce GEO* e scrivi l'id del cliente.

Il plugin inserisce titolo, meta, dati strutturati, FAQ e blocchi nell'HTML della pagina e serve `/llms.txt`. Le sostituzioni di testo e i blocchi su selettori complessi li completa il tag JavaScript, che il plugin carica da solo (si può disattivare).

### 3. Worker Cloudflare

Nella cartella `integrations/cloudflare-worker`:

1. In `wrangler.toml` imposta l'id del cliente (`TRAICE_SITE`) e il suo dominio nelle `routes`.
2. Esegui `npx wrangler deploy` con l'account Cloudflare che gestisce il dominio del cliente.

In alternativa si può copiare `dist/worker.js` nell'editor dei Worker sul pannello Cloudflare e aggiungere la variabile `TRAICE_SITE`.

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

Il tag riconosce le visite che arrivano da ChatGPT, Perplexity, Gemini, Copilot, Claude, DeepSeek, Grok e Mistral. Lancia l'evento `traice:ai-referral` nella pagina, utile per Google Analytics. Se nella configurazione c'è `"beacon": "https://..."`, invia anche il dato a quell'indirizzo, che per ora non esiste: è il prossimo passo (vedi sotto).

## Controllare che funzioni

- Aggiungi `?traice-debug` all'indirizzo di una pagina del cliente e apri la console del browser: compare cosa è stato applicato.
- Con plugin o worker, guarda il sorgente della pagina (Ctrl+U): ci sono `<meta name="traice-geo">` e gli script `data-traice`.
- Demo: `tag/demo/` mostra una pagina "vuota" di un hotel trasformata dalla configurazione `tag/sites/demo.json`.

## Prima di installarlo sui siti dei clienti

**Il tag deve stare su un dominio vostro, per sempre.** L'indirizzo del tag finisce nel codice dei clienti: se un giorno cambia, va cambiato a mano su ogni sito. Prima del primo cliente:

1. Comprate il dominio (es. `traice.it`) e collegatelo a GitHub Pages da *Settings → Pages → Custom domain* di questo repository.
2. Sostituite `https://lucsal2603.github.io/traice/` con il nuovo indirizzo nel tag, nel plugin (`traice-geo.php`), nel worker (`src/index.mjs`) e in questa guida, poi `npm run build`.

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
