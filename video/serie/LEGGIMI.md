# Serie video «Come ragionano le AI» (verticale 1080x1920, 60 fps, muto)

Richiesta di Luca dell'11/12/2026: video nello stile di quello del sito (`video/sito/`), ma su altri argomenti, come una serie.

Com'è fatto (diverso dal video del sito, su richiesta di Luca dell'11/12/2026: «me l'hai fatto uguale a prima»):
- niente apertura col logo e niente passaggi da una scena all'altra: è un unico foglio lungo;
- il filo è uno solo, a velocità costante, e la telecamera non si muove da sola: segue la punta del filo. Quando il filo scende si scende, quando attraversa lo schermo la telecamera si ferma e si legge;
- i blocchi si alternano: uno allineato a sinistra col filo a destra, il successivo allineato a destra col filo a sinistra;
- nessuno zoom; il logo arriva solo alla fine.

Episodi:
1. `ep1.html`: «Le domande sono cambiate» (prima cercavi, adesso chiedi; l'AI legge le fonti e sceglie pochi nomi; cosa conta: chiarezza, coerenza, fonti).

Come si rifà (uscita in `video/out/serie/`, fuori da git):
`node render.mjs vuoto.json ../out/serie/traice-ep1-domande.mp4 --fps=60` (per un altro episodio: `PAGINA=ep2.html node render.mjs ...`)
