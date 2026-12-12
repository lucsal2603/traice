# Storie in evidenza (copertine e storie verticali 1080x1920)

Richiesta di Luca del 12/12/2026. Cinque cerchi sotto la bio, nomi brevi:
1. **Chi siamo** (copertina: il ricciolo): chi siamo, la GEO, i tre passi, i settori, l'analisi gratuita.
2. **Come funziona** (scintilla): come ragionano le AI, prima/adesso, pochi nomi, chiarezza/coerenza/fonti, un vero o falso.
3. **Consigli** (stella): i 5 consigli del carosello «5 cose che puoi fare oggi».
4. **Analisi** (barre): cosa facciamo (10 domande a 8 AI, 80 risposte), cosa ricevi, report in 48 ore, come chiederla.
5. **Video** (play): solo la copertina; dentro vanno i video del sito e della serie.

I testi sono in `storie.json` e vengono dai caroselli e dal sito. Copertine: fondo blu, disegno crema, nessuna scritta. Nelle storie niente testi nei primi 260 px e negli ultimi 380 px (lì Instagram mette nome e risposta). Nelle ultime storie di «Chi siamo» e «Analisi» il riquadro tratteggiato indica dove mettere l'adesivo «Link» (https://traice.it).

La linea segue la regola di CLAUDE.md: in ogni cerchio è una sola, passa da una storia all'altra alla stessa altezza alternando basso e alto; fatta con `video/src/penna.js` (mai angoli), controllata per non toccare testi e riquadri.

`node crea.mjs ../out/storie-evidenza` crea le immagini (non vanno su git).
