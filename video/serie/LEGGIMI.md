# Serie video «Come ragionano le AI» (verticale 1080x1920, 60 fps, muto)

Richiesta di Luca dell'11/12/2026: video nello stile di quello del sito (`video/sito/`), ma su altri argomenti, come una serie.

Stile comune a ogni episodio:
- apertura col video del logo di Luca (`video/sito/intro.mp4`, non è nel repository) e la telecamera che scorre a destra seguendo il filo;
- fondo crema, filo blu sempre uguale, a velocità costante, che passa da una scena all'altra (`dopo()`), mai angoli (`controllaAngoli`);
- un solo zoom, sulla punta del filo, nella scena centrale;
- tre parole una alla volta con effetti diversi (lettere, fascia blu inclinata, virgolette);
- chiusura col logo e l'adesivo «Prossimo episodio».

Episodi:
1. `ep1.html`: «Le domande sono cambiate» (prima cercavi, adesso chiedi; l'AI legge le fonti e sceglie pochi nomi; cosa conta: chiarezza, coerenza, fonti).

Come si rifà (uscita in `video/out/serie/`, fuori da git):
1. `node render.mjs vuoto.json ../out/serie/ep1.mkv --fps=60 --lossless` (per un altro episodio: `PAGINA=ep2.html node render.mjs ...`)
2. `ffmpeg -i ../sito/intro.mp4 -i ../out/serie/ep1.mkv -filter_complex "[0:v]fps=60,format=rgb24,setsar=1[a];[1:v]fps=60,format=rgb24,setsar=1[b];[a][b]concat=n=2:v=1:a=0,format=yuv420p[v]" -map "[v]" -an -c:v libx264 -preset slow -crf 20 -movflags +faststart ../out/serie/traice-ep1-domande.mp4`
