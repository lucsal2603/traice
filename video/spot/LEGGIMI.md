# Spot Instagram TrAIce (Reels 1080x1920, 30 fps, 37 secondi, senza voce)

Pubblicità del servizio (Luca, 7/12/2026): niente voce, scritte che cambiano spessore, larghezza, grandezza e posizione (Archivo variabile del sito), colori e logo di TrAIce, stile Apple con movimenti lisci.

- La linea guida l'occhio da un paragrafo all'altro: la telecamera scivola nel «mondo» seguendola.
- I cambi di colore (crema, blu, crema, blu, crema) li fa la striscia: entra, fa un grande giro girando su se stessa come un nastro (davanti un colore, dietro uno più scuro), poi si allarga fino a riempire lo schermo. Prima di ogni giro le scritte si dissolvono, così la striscia non passa mai sopra un testo.
- Tutte le linee sono fatte con `video/src/penna.js` e controllate con `controllaAngoli`: se c'è un angolo il video non si crea.

Come si rifà (uscita in `video/out/spot/`, fuori da git):
1. `node render.mjs vuoto.json ../out/spot/immagini.mp4 --fps=30`
2. `python3 ../src/audio.py ../out/spot/immagini.info.json ../out/spot` (suoni e musica originali, sintetizzati)
3. montaggio con ffmpeg: `traice-spot.mp4` (musica e suoni) e `traice-spot-senza-musica.mp4` (solo suoni).
