# Da verificare prima della pubblicazione

Dati che non mi hai fornito e che ho scritto io come segnaposto. Vanno confermati o sostituiti.

## Contatti e dati legali
- Email `info@traice.it` (footer e form): dominio e indirizzo da confermare.
- Orari in alto a destra: "Lunedì–Venerdì 9:00–18:00".
- Link LinkedIn: ora punta alla home di LinkedIn, serve l'URL della pagina aziendale.
- Partita IVA: tolta dal footer su richiesta. Per legge va comunque indicata sul sito di un'attività in Italia: da reinserire quando l'azienda sarà aperta.
- Link Privacy vuoto (`#`): servono informativa privacy, cookie policy e banner cookie se usate analytics.

## Numeri (sezione dopo i settori)
I numeri di esempio sono stati tolti. Ora la sezione descrive il servizio ("1 riga", "3 AI", "1 report"). Quando avrete i primi clienti, si possono aggiungere risultati veri.

## Promesse di servizio
- Analisi gratuita **entro 48 ore**, "Caffè offerto", "Senza impegno" (etichette sulla frase finale).
- Primi risultati **tra 6 e 12 settimane** (FAQ).
- Referente dedicato e report mensile.
- Elenco degli assistenti monitorati e settori serviti.

## Loghi degli assistenti AI
I loghi (ChatGPT/OpenAI, Gemini, Google, Perplexity, Claude, Copilot, DeepSeek, Grok, Mistral) sono quelli ufficiali, presi dalla raccolta open source `@lobehub/icons` e salvati in `assets/img/ai/`. Sono marchi dei rispettivi proprietari e qui sono usati solo per indicare le piattaforme che monitorate, come fanno gli altri operatori del settore. Se volete stare tranquilli al 100%, fate verificare l'uso al vostro legale.

## Card dei settori
Le domande e le risposte nelle card sono esempi realistici, non conversazioni reali.

## Form contatti
Il form invia le richieste a `info@traice.it` tramite il servizio FormSubmit (formsubmit.co), senza account. **Alla prima richiesta** FormSubmit manda a info@traice.it un'email di attivazione: va confermata una volta, poi le richieste arrivano normalmente. I dati del form passano da FormSubmit: va citato nell'informativa privacy. Se in futuro preferite un altro servizio, basta cambiare `data-endpoint` nel tag `<form>` di `index.html`.

## Immagine per i social
`og:image` usa il logo quadrato. Meglio un'immagine 1200×630 dedicata e l'URL assoluto del dominio definitivo.

## TrAIce GEO (tag per i siti dei clienti)
- **Dominio**: `traice.it` acquistato. Tag, plugin e worker puntano già a `https://traice.it/`. Da verificare quando il dominio è collegato: sito raggiungibile, HTTPS attivo, email `info@traice.it` funzionante.
- **Configurazione demo**: `tag/sites/demo.json` descrive un hotel di fantasia (Palazzo Vieri) solo per prova.
- **Pannello e statistiche**: per modificare le configurazioni senza file e contare le visite dalle AI serve un progetto Supabase dedicato a TrAIce, da creare dal vostro account.

## Scheda cliente (traice.it/scheda/)
- Invia a info@traice.it tramite FormSubmit, come il form contatti: serve che FormSubmit sia attivato (primo invio dal sito e conferma via email).
- Raccoglie dati del referente: serve una privacy policy sul sito prima di mandarla ai clienti.

## Privacy (traice.it/privacy/)
- Il titolare è indicato come "TrAIce" con email info@traice.it: quando la società esiste vanno aggiunti ragione sociale, sede e P.IVA.
- Tempi di conservazione (24 mesi per le richieste non diventate clienti) da confermare.
- Farla rivedere da un professionista prima di avere clienti.

## Frequenza del monitoraggio
- Il sito ora dice "ogni settimana" (prima "ogni giorno"). Senza chiavi API il controllo settimanale lo fa Grok; ChatGPT, Gemini e Perplexity vanno interrogati a mano o con le chiavi API.
