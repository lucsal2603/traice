# TrAIce — sito web

Sito statico (HTML, CSS, JavaScript), nessuna build necessaria.

## Avvio in locale
```bash
cd traice
python3 -m http.server 8000
```
Poi apri http://localhost:8000.

## Struttura
- `index.html`: tutte le sezioni (hero con demo chat, manifesto, metodo, settori, risultati, confronto SEO, FAQ, contatti, footer)
- `assets/css/style.css`: token di colore, tipografia, layout e responsive
- `assets/js/main.js`: animazioni (GSAP + ScrollTrigger + SplitText + Lenis), demo chat, form
- `assets/vendor/`: librerie salvate in locale (nessuna dipendenza da CDN)
- `assets/fonts/`: Archivo variabile (Google Fonts, licenza OFL)
- `DA-VERIFICARE.md`: dati segnaposto da confermare prima di andare online

## Pubblicazione
Basta caricare la cartella su qualsiasi hosting statico (Netlify, Vercel, Cloudflare Pages, un FTP).

## Accessibilità
Con "riduci movimento" attivo nel sistema operativo le animazioni si spengono e la pagina resta completa e leggibile.
