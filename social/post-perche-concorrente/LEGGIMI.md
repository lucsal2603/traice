# Carosello «Perché l'AI consiglia un tuo concorrente e non te?» (6 immagini 1080x1350)

Stessa grafica del post sulle AI a Milano: Open Sans, fondo crema, logo TrAIce con AI blu. I contenuti vengono dai servizi del sito (Digital PR, Contenuti AI-ready, Dati strutturati, Reverse engineering).
La linea blu è una sola per tutto il carosello: esce da una slide ed entra nella successiva, con un ricciolo al centro di ogni slide. È fatta con `video/src/penna.js` e passa da `controllaAngoli`: mai angoli. Il programma controlla anche che non tocchi il testo.

- `testi.json`: titoli e testi; «|» va a capo.
- `node crea.mjs ../out/perche-concorrente` crea le immagini (non vanno su git).
