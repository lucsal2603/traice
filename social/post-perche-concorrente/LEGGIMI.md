# Carosello «Perché l'AI consiglia un tuo concorrente e non te?» (6 immagini 1080x1350)

Ogni slide ha uno stile suo (Luca, 5/12/2026: «non farli tutti uguali»): copertina e invito blu, numero gigante con adesivi, scheda su sabbia, tabella su nero, barre delle fonti. Restano colori, carattere (Open Sans) e logo di TrAIce. I contenuti vengono dai servizi del sito (Digital PR, Contenuti AI-ready, Dati strutturati, Reverse engineering).
La linea è una sola (crema sul blu, blu sugli altri fondi) per tutto il carosello: esce da una slide ed entra nella successiva, con un ricciolo al centro di ogni slide. È fatta con `video/src/penna.js` e passa da `controllaAngoli`: mai angoli. Il programma controlla anche che non tocchi il testo.

- I testi e la disposizione di ogni slide sono in `crea.mjs`.
- `node crea.mjs ../out/perche-concorrente` crea le immagini (non vanno su git).
