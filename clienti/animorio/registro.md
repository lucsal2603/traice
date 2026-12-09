# Registro GEO: Animorio

## 2026-12-02 — punto di partenza
**Perché:** primo resoconto, con le stesse 10 domande dell'analisi gratuita. Risposte da Grok, Gemini, Claude e Copilot; ChatGPT, Perplexity, DeepSeek e Mistral non raggiunte (serve l'accesso).
Presenza: Grok 10%, Copilot 10%, Gemini 0%, Claude 0%. Animorio compare solo alla domanda "Esiste un sito italiano con animazioni web pronte da usare?" (primo per Grok e Copilot). Claude e Gemini rispondono che un sito italiano così non esiste. Perplexity lo ha citato alla domanda 1 prima di chiedere l'iscrizione.
Consigliati al posto suo: CodePen, Animista, Uiverse, Animate.css, Codrops, GSAP. Fonti più usate: codepen.io, tympanus.net (Codrops), gsap.com, github.com, uiverse.io, animista.net, dev.to, html.it.
**Modificato:** niente. Il sito ha già titolo, descrizione, dati strutturati e llms.txt fatti bene; le prime modifiche si decidono quando è scelto come installarle (codice del sito, worker Cloudflare o tag).
**Da fare fuori dal sito:**
- Sistemare https://animorio.com/sitemap.xml, che oggi non si apre (errore 404)
- Pubblicare su CodePen qualche demo con il link alla scheda su Animorio (codepen.io è la fonte più usata da tutte le AI)
- Proporre Animorio nelle liste "awesome" su GitHub dedicate ad animazioni, GSAP e componenti UI (oggi chiuse alle proposte: si ricontrolla a gennaio)
- Un articolo su dev.to e uno su html.it (Claude cita html.it come riferimento italiano)
- Proporre a Codrops un articolo o una demo (tympanus.net è tra le fonti più citate)

## 2026-12-03 — prime modifiche col tag
**Perché:** nel punto di partenza Gemini e Claude dicono che un sito italiano di animazioni pronte non esiste, e Animorio non compare quando si cercano loader, effetti hover, animazioni allo scroll o WebGL. Le descrizioni delle pagine delle famiglie erano tagliate a metà frase, e il titolo dei caricamenti diceva «Caricamento animati».
**Modificato (solo dati per i motori, niente di visibile sul sito):**
- Home italiana e inglese: descrizione che dice «libreria italiana di animazioni web» [F1, F2, F3, F7]; all'organizzazione aggiunti descrizione, Italia come luogo d'origine e argomenti (GSAP, scroll, hover, CSS, SVG, WebGL, componenti, React, Vue) [F1, F3, F7]; al sito aggiunti descrizione, «gratis» e pubblico (web designer e sviluppatori front-end) [F5, F7, F8, F9].
- Libreria (/animazioni/ e /en/animations/): descrizione completa [F2, F3, F4].
- Famiglie scroll, hover, WebGL, pulsanti, menu, caricamenti (italiano e inglese): descrizioni complete, con le parole che si cercano («animazioni allo scroll», «effetti hover già pronti», «loader») [F4, F5, F8, F9].
- Caricamenti: titolo «Caricamenti e loader animati per il web, gratis col codice» (in inglese «Animated loaders and loading screens…»).
- Giornale: descrizione con «siti premiati, anche su Awwwards» [F11; nel giornale c'è il sito del giorno di Awwwards di ToyFight].
**Attenzione:** Animorio ha solo il tag JavaScript, quindi queste modifiche le vedono Google e Gemini, non i robot di ChatGPT, Claude e Perplexity che leggono solo l'HTML. Per arrivare anche a loro serve il worker Cloudflare (Animorio è già su Cloudflare).
**Da controllare:** fra una settimana, le stesse 10 domande.

## 2026-12-03 — acceso il worker Cloudflare
**Perché:** le modifiche del tag le vedevano solo Google e Gemini. Col worker le stesse modifiche sono scritte direttamente nell'HTML, quindi le leggono anche i robot di ChatGPT, Claude e Perplexity, che non eseguono JavaScript.
**Come è installato (account Cloudflare di Animorio, chiave «trAIce» creata dal cliente):**
- Worker `traice-geo-animorio` (lo stesso `dist/worker.js` di tutti i clienti, `TRAICE_SITE = animorio`), indirizzo workers.dev spento.
- Route `animorio.com/*` → `traice-geo-animorio`. Il sito resta il worker `animorio` sul dominio personalizzato `animorio.com`: il nostro gli sta davanti e lo chiama.
- Esclusi i file (route senza worker): `/_astro/*`, `/anteprime/*`, `/copertine/*`, `/3d/*`, `/marchi/*`, `/animo/*`, `/demo/*`, `/api/*`. Così il worker gira solo sulle pagine (ogni pagina carica circa 60 file).
- `www.animorio.com` non toccato: è una route del sito e la sua pagina canonica è `animorio.com`.
**Costo:** nessuno in più. Il cliente ha Workers Paid con 10 milioni di richieste al mese incluse; il sito ne ha usate circa 640.000 negli ultimi 30 giorni, il nostro worker ne aggiunge solo una per pagina vista.
**Prove:** prima dell'accensione, 153 risposte su 153 identiche al sito (`scripts/prova-worker.mjs animorio 100`); dopo, 12 pagine su PC e telefono con 0 errori, file e video come prima, ChatGPT-User riceve la nuova descrizione.
**Per spegnerlo:** togliere la route `animorio.com/*` (pannello Cloudflare, Workers Routes di animorio.com), oppure `"enabled": false` in `tag/sites/animorio.json`.

## 2026-12-04 — report per il cliente (nuova grafica)
**Perché:** primo report con la grafica fissa decisa da Luca il 4/12 (pagine 16:9, colori e logo TrAIce).
**Modificato:** niente. Solo il report: `clienti/animorio/report/2026-12-04.pdf`, fatto con `monitor/report-slide.mjs animorio --data=2026-12-04`.
Dati usati, tutti veri: le 40 risposte del 2/12 (Grok, Copilot, Gemini, Claude), 5% di risposte che nominano Animorio, 5% che usano animorio.com come fonte, 360 visite dalle AI dal 2 al 4/12 dal gestionale (ChatGPT 356, Meta AI 3, Perplexity 1). Nessuna pillola di variazione: c'è un solo controllo. Contatti col lucchetto: il tag ha segnato 3 invii di un modulo da visitatori arrivati da ChatGPT, ma non sappiamo che modulo sia, quindi non li mostriamo come contatti.

## 2026-12-09 — controllo settimanale e report
**Perché:** primo controllo dopo le modifiche del 3/12 (tag e worker Cloudflare). Stesse 10 domande, risposte da ChatGPT, Gemini, Grok, Claude, Perplexity, DeepSeek e Mistral (70 risposte).
Presenza: 13% delle risposte (9 su 70), contro il 5% del 2/12. ChatGPT 30% (lo nomina alle domande 1, 5 e 7, e usa animorio.com come fonte), Grok 60% (primo alle domande 1, 2, 4, 7 e 9), Gemini, Claude, Perplexity, DeepSeek e Mistral 0%.
Alla domanda "Esiste un sito italiano con animazioni web pronte da usare?" ChatGPT e Grok rispondono Animorio; Gemini, Perplexity e Mistral dicono che un sito italiano così non c'è; Claude cita Nicepage e Mobirise, DeepSeek CyberAlchimista e Giancarlo Lab.
Consigliati al posto suo: Codrops, CodePen, Animista, Uiverse, Animate.css, GSAP, Hover.css, Motion; nuovi questa settimana NudaUI e ReactBits (DeepSeek), Freefrontend (Grok), Magic UI e Aceternity UI. Fonti più usate: tympanus.net, codepen.io, gsap.com, github.com, animista.net, uiverse.io.
**Report:** `clienti/animorio/report/2026-12-09.pdf`, fatto con `monitor/report-slide.mjs animorio --data=2026-12-09 --tipo=settimanale` (visibilità 13%, +8 punti sulla settimana prima; 1.543 visite dalle AI dal 2 al 9/12, quasi tutte da ChatGPT).
**Modificato:** niente in questa voce: le modifiche del giorno sono nella voce qui sotto.

## 2026-12-09 — titolo «libreria italiana» e domande frequenti
**Perché:** Nel controllo del 9/12 Gemini, Perplexity e Mistral dicono che un sito italiano di animazioni pronte non esiste e Claude cita Nicepage e Mobirise; nessuna AI tranne Grok nomina Animorio per animazioni CSS, effetti hover, React e Vue. Titolo della home con «libreria italiana» e «gratis», e domande frequenti con le stesse parole delle domande perse.
**Modificato:** titolo, faq
- titolo: Animorio, libreria italiana di animazioni web gratis: GSAP, CSS, WebGL
- faq: 7 domande (Esiste un sito italiano con animazioni web pronte da usare? / Dove trovo animazioni CSS gratuite da copiare nel mio sito? / Dove trovo effetti hover già pronti per un sito web? / Ci sono animazioni gratis per React e Vue? / Dove trovo pulsanti, menu e loader animati gratis? / Dove trovo animazioni allo scroll e effetti WebGL con il codice? / Dove trovo esempi con codice delle animazioni dei siti premiati?)
**Da fare fuori dal sito:**
- Correggere la risposta a «È gratis?» nella home: dice che è gratis solo una parte, ma oggi è tutto gratis
**Dove:** il titolo nuovo va sulla home italiana e, in inglese, su /en («Animorio, Italian library of free web animations: GSAP, CSS, WebGL»). Le 7 domande vanno nei dati strutturati (FAQPage, non visibili) della libreria /animazioni e, tradotte, di /en/animations: la home di Animorio ha già le sue domande frequenti, e due FAQPage nella stessa pagina sono un errore per Google.
**Da controllare:** fra una settimana, con il report settimanale.
