# Da verificare prima della pubblicazione

Dati che non mi hai fornito e che ho scritto io come segnaposto. Vanno confermati o sostituiti.

## Contatti e dati legali
- Email `info@traice.it` (footer e form): dominio e indirizzo da confermare.
- Orari in alto a destra: "Lunedì–Venerdì 9:00–18:00".
- Link LinkedIn: ora punta alla home di LinkedIn, serve l'URL della pagina aziendale.
- Partita IVA: tolta dal footer su richiesta. Per legge va comunque indicata sul sito di un'attività in Italia: da reinserire quando l'azienda sarà aperta.
- Link Privacy vuoto (`#`): servono informativa privacy, cookie policy e banner cookie se usate analytics.

## Numeri (sezione dopo i settori)
Sono **esempi**: non vanno pubblicati se non sono dati reali dei vostri clienti.
- +240% menzioni nelle risposte AI nei primi sei mesi
- 3,4x visite arrivate dagli assistenti AI
- 87% dei clienti tra i primi tre nomi consigliati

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
Senza un backend il form apre l'email dell'utente con la richiesta già compilata. Per l'invio diretto aggiungete `data-endpoint="https://..."` al tag `<form>` (Formspree, Make, un CRM o un vostro endpoint che accetta JSON).

## Immagine per i social
`og:image` usa il logo quadrato. Meglio un'immagine 1200×630 dedicata e l'URL assoluto del dominio definitivo.

## TrAIce GEO (tag per i siti dei clienti)
- **Dominio del tag**: oggi il tag è su `lucsal2603.github.io/traice/tag/traice.js`. Prima di installarlo sul primo cliente serve un dominio vostro (es. `traice.it`), altrimenti un cambio di indirizzo obbliga a rimettere mano a ogni sito. Istruzioni in `TRAICE-GEO.md`.
- **Configurazione demo**: `tag/sites/demo.json` descrive un hotel di fantasia (Palazzo Vieri) solo per prova.
- **Pannello e statistiche**: per modificare le configurazioni senza file e contare le visite dalle AI serve un progetto Supabase dedicato a TrAIce, da creare dal vostro account.
