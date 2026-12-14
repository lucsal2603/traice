# Video «veloce» (verticale 1080x1920, 60 fps, muto, circa 18 secondi)

Richiesta di Luca del 14/12/2026: un video come quello pubblicato, ma fatto tutto come l'apertura col logo, «tutto così veloce, MAI lento».

Com'è fatto (`veloce.html`, disegnato su canvas):
- la telecamera sta vicinissima al filo (8 volte), che corre a velocità costante e un po' mosso: ogni fotogramma è la media di 10 istanti, come la sfocatura dell'apertura;
- su ogni frase la telecamera si allarga di colpo, la frase si legge per un attimo, poi si richiude sul filo e riparte;
- le frasi: i tuoi clienti chiedono all'AI, ricevono pochi nomi, il tuo c'è?, misuriamo 8 AI, sistemiamo contenuti dati e fonti, ogni mese i numeri veri, fatti trovare/scegliere/citare, Scrivimi ANALISI in DM;
- alla fine il filo sale verso destra e si attacca l'apertura col logo (`video/sito/intro.mp4`, non è nel repository).
Il filo è uno solo, mai fermo, mai angoli (`controllaAngoli`).

Come si rifà (uscita in `video/out/veloce/`, fuori da git):
1. `node render.mjs vuoto.json ../out/veloce/corpo.mkv --fps=60 --lossless`
2. `ffmpeg -i ../out/veloce/corpo.mkv -i ../sito/intro.mp4 -filter_complex "[0:v]fps=60,format=rgb24,setsar=1[a];[1:v]fps=60,format=rgb24,setsar=1[b];[a][b]concat=n=2:v=1:a=0,format=yuv420p[v]" -map "[v]" -an -c:v libx264 -preset slow -crf 20 -movflags +faststart ../out/veloce/traice-veloce.mp4`
