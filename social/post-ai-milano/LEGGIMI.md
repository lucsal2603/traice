# Post «Le AI consigliano la tua azienda?» (5 immagini 1080x1350)

Rifatte identiche alle immagini di Luca del 4/12/2026: stesso carattere (Open Sans, licenza libera, in `fonts/`), stessi colori (fondo #F4F1E6 con grana leggera, testo #151515, blu #2345FF), stesse posizioni misurate al pixel.

- `testi.json`: i testi di ogni immagine.
- `misure.json`: dimensione, peso, interlinea e posizione di ogni riga, trovate da `adatta.mjs` confrontando con gli originali.
- `linea1.json` … `linea5.json`: la linea blu ricavata dagli originali da `traccia.py`. È fatta solo di curve raccordate (mai angoli) e prima di disegnarla passa da `controllaAngoli` di `video/src/penna.js`.
- `node crea.mjs ../out` crea le immagini in `social/out/` (non va su git). Con una cartella di originali come secondo argomento stampa anche la differenza pixel per pixel.

## Modifiche di Luca del 5/12/2026
- «il tuo locale» diventa «la tua azienda» (post 3, 4 e 5); nel post 4 il titolo, più lungo, è al 90% per non finire sotto la linea.
- Il logo in basso a sinistra è `logo-traice.png`, preso dall'immagine di Luca con `logo.py`: «TrAIce» con «AI» in blu #2345FF, maiuscole alte 46 px.
- Post 1: titolo al 94%, così «Milano» ha a destra lo stesso margine della sinistra. Le linee entrano ed escono dai bordi seguendo la loro direzione, senza pallini.
