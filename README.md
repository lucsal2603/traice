# TrAIce — sito web

Sito statico (HTML, CSS, JavaScript), nessuna build necessaria.

## Avvio in locale
```bash
cd traice
python3 -m http.server 8000
```
Poi apri http://localhost:8000.

## Struttura
- `index.html`: tutte le sezioni (hero con loghi AI che si alternano, fascia curva, chi siamo, servizi con la striscia, settori, numeri, FAQ in stile chat, contatti nel footer)
- `assets/css/style.css`: token di colore, tipografia, layout e responsive
- `assets/js/main.js`: animazioni (GSAP + ScrollTrigger + SplitText + Lenis). La striscia blu viene disegnata in JavaScript sulle posizioni reali degli elementi, quindi si adatta da sola se cambiano i testi
- `assets/img/ai/`: loghi ufficiali degli assistenti AI
- `assets/vendor/`: librerie salvate in locale (nessuna dipendenza da CDN)
- `assets/fonts/`: Archivo variabile (Google Fonts, licenza OFL)
- `DA-VERIFICARE.md`: dati segnaposto da confermare prima di andare online

## Pubblicazione
Basta caricare la cartella su qualsiasi hosting statico (Netlify, Vercel, Cloudflare Pages, un FTP).

## Accessibilità
Con "riduci movimento" attivo nel sistema operativo le animazioni si spengono e la pagina resta completa e leggibile.

## TrAIce GEO
Il tag da installare sui siti dei clienti (con plugin WordPress e worker Cloudflare) è in `tag/` e `integrations/`. Guida completa: `TRAICE-GEO.md`.

La GEO quotidiana dei clienti con Grok, senza API (prompt, importazione dei resoconti, modifiche con controlli): `GROK.md` e `monitor/grok.mjs`.

## Dopo ogni modifica a CSS o JavaScript

Aggiornare il numero `?v=` dei file in `index.html` e nelle pagine interne (per esempio `?v=20261203`), così i browser scaricano subito la versione nuova invece di usare quella salvata.
