# Video per il sito (verticale 1080x1920, 60 fps, 42,5 secondi, muto)

Richiesta di Luca del 10/12/2026: video muto con scritte che spiegano cosa facciamo, per il sito, con il suo video del logo come apertura.

- Apertura: il video di Luca (4,8 s, il logo TrAIce che si forma con la linea). Non è nel repository: va messo in `video/sito/intro.mp4` per rifare il montaggio.
- `intro-ultimo.png` è il suo ultimo fotogramma: il racconto parte da lì (il logo sale e sfuma mentre entrano le prime parole), così non c'è stacco.
- `sito.html`: il racconto, preso dallo spot Instagram (`video/spot/spot.html`) con il fondo dell'apertura (#F4F0E6) e la chiusura «Analisi gratuita, il report in 48 ore» (niente indirizzo: si è già sul sito).

Il filo (Luca, 10/12/2026): è sempre lo stesso, blu e sottile, su fondo crema in tutte le scene. Fra una scena e l'altra non ci sono più i nastri colorati: la telecamera scorre a destra e il filo della scena dopo riparte esattamente dove esce quello di prima (funzione `dopo()`). «Fatti trovare / scegliere / citare» compaiono una alla volta, ognuna col suo effetto: le lettere che cadono, la fascia blu inclinata, le virgolette che arrivano dai lati.

La punta del filo è sempre in movimento (Luca, 10/12/2026): già mentre la telecamera arriva dall'apertura il filo si sta disegnando, e in ogni scena si disegna di continuo fino a uscire dal bordo proprio quando parte il passaggio. Un solo zoom (Luca, 10/12/2026: niente altri zoom): in «Misuriamo» la telecamera va molto vicina alla punta del filo e la segue mentre compaiono i loghi delle AI, poi torna normale e mostra tutto (funzione `insegui()`).

Movimento (Luca, 10/12/2026): tutti gli scorrimenti della telecamera hanno la stessa durata e lo stesso andamento (`MUOVI`, `EM`); il filo va a velocità costante (`V`, pixel al secondo) e può uscire dallo schermo prima del passaggio. Nella parte dei loghi prima si legge «Misuriamo», poi lo zoom, poi si vedono tutti e otto i loghi per un momento prima di scendere.

Come si rifà (uscita in `video/out/sito/`, fuori da git):
1. `node render.mjs vuoto.json ../out/sito/racconto.mkv --fps=60 --lossless` (senza perdita di colore, così il fondo combacia con l'apertura)
2. `ffmpeg -i intro.mp4 -i ../out/sito/racconto.mkv -filter_complex "[0:v]fps=60,format=rgb24,setsar=1[a];[1:v]fps=60,format=rgb24,setsar=1[b];[a][b]concat=n=2:v=1:a=0,format=yuv420p[v]" -map "[v]" -an -c:v libx264 -preset slow -crf 20 -movflags +faststart ../out/sito/traice-video-sito.mp4`
