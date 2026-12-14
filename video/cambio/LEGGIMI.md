# Video «cambio» (verticale 1080x1920, 60 fps, muto, 19 secondi)

Richiesta di Luca del 14/12/2026: un video costruito come un reel che gli è piaciuto (domanda scritta a macchina su carta con scarabocchi di penna, lampo di luce a stella, buio con una figura luminosa e parole una alla volta, cerchio di icone in pixel, parole battute col cursore, lettere sparse che si uniscono). Non è una copia: icone, figura, testi e finale sono di TrAIce, disegnati qui (`cambio.html`, canvas).

Le scene: «Come ti fai consigliare da un'intelligenza artificiale?»; lampo; «Non lo dici. Lo dimostri.» con un fumetto di chat luminoso; «Le AI leggono tutto.» e il cerchio delle icone (lente, stella, segnaposto, chat, telefono, pagina, dente, letto); «fatti trovare.», «fatti scegliere.», «fatti citare.»; «E poi ti consigliano.»; le lettere sparse diventano «TrAIce» mentre il filo blu le cuce (penna.js, mai angoli); «Scrivimi ANALISI in DM.».

Ogni fotogramma è la media di 8 istanti (movimento mosso). Grana della carta disegnata dal programma.

`node render.mjs vuoto.json ../out/cambio/cambio.mkv --fps=60 --lossless`, poi `ffmpeg -i ../out/cambio/cambio.mkv -vf format=yuv420p -c:v libx264 -crf 19 -movflags +faststart ../out/cambio/traice-cambio.mp4`.
