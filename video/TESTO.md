# Video TikTok e Reels: cosa fa TrAIce

Verticale 1080x1920, 30 fps, 46 secondi. Grafica del sito; voce Piper («Serena», italiano), sottotitoli parola per parola.

## Il parlato (42 secondi)

1. Se chiedi a ChatGPT un hotel a Milano, ti nomina?
2. Le persone non cercano più solo su Google. Chiedono all'AI.
3. E l'AI non ti dà dieci link: consiglia pochi nomi. Ci sei tu, o un concorrente?
4. Si chiama GEO: il lavoro per farti consigliare dalle AI.
5. Noi di TrAIce partiamo da un'analisi gratuita.
6. Facciamo le stesse domande a otto AI e contiamo quante volte ti nominano, e chi consigliano al posto tuo.
7. Poi interveniamo sul sito: dati strutturati, contenuti chiari, file per le AI.
8. Ogni mattina rifacciamo le domande.
9. E tu ricevi un report con i numeri veri.
10. Fatti trovare. Fatti scegliere. Fatti citare.
11. Analisi gratuita su traice.it.

Ogni frase è presa dal sito o da GESTIONALE.md: 8 AI, analisi gratuita, dati strutturati, llms.txt, monitoraggio ogni mattina, report. Nessun numero di risultati e nessun cliente.

## La voce
- **Piper, gratis (quella del video).** Ho provato le 4 voci italiane: Paola, Riccardo, Serena media e Serena alta. Serena alta è la più chiara: la trascrizione automatica la capisce quasi parola per parola. Resta comunque una voce sintetica.
- **La voce di Luca o di Sebastian (consigliata per TikTok).** Si legge il testo qui sopra col telefono, in un posto silenzioso, con una pausa breve fra le frasi. Io rifaccio i tempi dei sottotitoli e rimonto il video: la grafica resta la stessa.
- **La faccia.** Un video di 45 secondi girato in verticale, guardando il telefono. Lo metto in un riquadro sopra le animazioni o lo alterno con loro. Su TikTok di solito funziona meglio di tutto.
- **A pagamento (solo con il tuo ok).** ElevenLabs costa da circa 5 a 22 dollari al mese e ha voci italiane molto più naturali. HeyGen e gli altri avatar costano circa 30 dollari al mese. Un avatar finto però stona con «solo cose vere»: meglio la vostra faccia.

## Didascalia (TikTok e Instagram)
Se chiedi a ChatGPT un hotel a Milano, ti nomina? 🤔
Le AI non danno dieci link: consigliano pochi nomi. Noi di TrAIce lavoriamo perché ci sia il tuo.
Analisi gratuita su traice.it

#GEO #intelligenzaartificiale #ChatGPT #marketingdigitale #Milano

## Come si rifà
Lavoro in `video/src/`, l'uscita va in `video/out/` (non va su git).
1. `python3 voce.py <cartella-voci> it_IT-serena-high ../out`: fa la voce e scrive i tempi delle parole.
2. `node render.mjs ../out/timeline.json ../out/immagini.mp4`: rende `video.html` fotogramma per fotogramma.
3. `python3 audio.py ../out/immagini.info.json ../out`: crea i suoni e la musica, tutti sintetizzati qui.
4. `bash monta.sh ../out`: fa le due versioni, con e senza musica, a -14 LUFS.
