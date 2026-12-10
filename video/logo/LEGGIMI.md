# Intro del logo TrAIce (Reels 1080x1920, 60 fps, 4,8 secondi)

Richiesta di Luca (10/12/2026), su un video di Instagram preso come esempio: primi piani del logo da angolazioni diverse, stacchi veloci col mosso, poi lo zoom che si apre e mostra il logo intero. Per TrAIce: prima si costruisce «AI» in blu, poi escono «Tr» e «ce» (con la C), e c'è la nostra linea blu con il ricciolo.

Le inquadrature, in ordine:
1. Primissimo piano della punta della linea blu che disegna il ricciolo.
2. La gamba sinistra della A che sale, vista storta.
3. La punta della A e la barra inclinata, dall'altro lato; intanto scende la gamba destra.
4. La I che cresce dal basso.
5. Lo zoom che si apre di colpo e mostra «AI» intera, con la linea sotto.
6. «Tr» e «ce» escono da dietro AI, la linea corre fino al bordo destro; poi il ricciolo continua a muoversi sotto il logo.

- Il logo è `logo-vettoriale.json`, ricavato dal logo vero (`social/post-ai-milano/logo-traice.png`): T, A e I sono forme geometriche misurate sul logo, «r», «c» ed «e» sono ricalcate e levigate. Così i primi piani non sgranano.
- Niente sta mai fermo (Luca, 10/12/2026): la linea entra già in movimento, e quando il logo è intero il ricciolo continua a scivolare verso destra e le curve ondeggiano; anche il logo si avvicina piano fino alla fine.
- La linea è fatta con `video/src/penna.js` e passa da `controllaAngoli`: se c'è un angolo il video non si crea. Non passa mai sopra le lettere.
- Il mosso: ogni fotogramma è la media di 4 istanti.
- I suoni (fruscii agli stacchi, due colpi morbidi quando escono le lettere) sono sintetizzati da `suoni.py`.

Come si rifà (uscita in `video/out/logo/`, fuori da git):
1. `node render.mjs ../out/logo/immagini.mp4` (per controllare dei fotogrammi: `node render.mjs <cartella> --still=0.5,1.2,3`)
2. `python3 suoni.py ../out/logo/suoni.wav`
3. `ffmpeg -i ../out/logo/immagini.mp4 -i ../out/logo/suoni.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart ../out/logo/traice-intro-logo.mp4`
