# Video TikTok e Reels: cosa fa TrAIce

Verticale 1080x1920, 30 fps, 40 secondi. Grafica del sito, voce maschile (Kokoro, «Nicola», gratis e libera anche per uso commerciale), sottotitoli parola per parola.

## Il parlato (37 secondi, pause brevi)

1. Chiedi a ChatGPT un hotel a Milano.
2. Ti nomina? O nomina un tuo concorrente?
3. Ogni giorno a ChatGPT arrivano miliardi di domande.
4. E la risposta non ha dieci link. Ha pochi nomi.
5. Se il tuo non c'è, per quel cliente non esisti.
6. Come ci entri? Si chiama GEO.
7. Uno: facciamo le tue domande a otto AI, e vediamo chi nominano al posto tuo. Gratis.
8. Due: sistemiamo il tuo sito, perché le AI lo capiscano. Dati strutturati, contenuti chiari, un file solo per loro.
9. Tre: ogni mattina ricontrolliamo. E tu ricevi un report con i numeri veri.
10. Fatti trovare. Fatti scegliere. Fatti citare.
11. Analisi gratuita su traice.it.

Il dato dei miliardi è quello del sito: ChatGPT, circa 2,5 miliardi di domande al giorno (OpenAI, luglio 2025). Nessun risultato di clienti.

## Perché è scritto così (psicologia dei video brevi)
- **Aggancio nei primi 2 secondi:** una scena che tutti riconoscono (la chat) e una domanda personale («ti nomina?»).
- **Il vuoto di curiosità:** si apre una domanda («come ci entri?») e la risposta arriva solo dopo; il cervello vuole chiuderla.
- **Una tensione chiara:** tu o il concorrente, «se non ci sei, non esisti».
- **Un cambio ogni 2-3 secondi:** scena, adesivo, suono o linea che si disegna. Mai fermi.
- **Uno, due, tre:** chi guarda sa a che punto è e aspetta la fine.
- **Parlare a «tu»**, frasi corte, nessuna pausa lunga.

## La voce
- **Kokoro «Nicola» (quella del video):** maschile, più naturale di Piper, gratis. Resta sintetica.
- **La voce di Luca o di Sebastian (consigliata):** si legge il testo qui sopra col telefono; io rifaccio i tempi e rimonto.
- **La faccia:** su TikTok di solito rende più di tutto.
- **A pagamento (solo con l'ok di Luca):** ElevenLabs, circa 5-22 dollari al mese, voci italiane molto realistiche.

## Versione senza voce
Stesse scene e stesse scritte, più lente del 22% (48 secondi): niente voce, le frasi brevi sono unite così ogni scritta resta almeno un secondo. Due file: con musica e suoni, oppure solo suoni (per mettere la musica di tendenza dall'app).
Si fa con `node render.mjs ../out/timeline-muto.json ../out/muto/immagini.mp4 --muto` (la timeline è quella della voce con i tempi per 1,22).

## La linea
Mai angoli: si disegna solo con `penna.js` e ogni linea passa da `controllaAngoli` prima del video.

## Didascalia (TikTok e Instagram)
Se chiedi a ChatGPT un hotel a Milano, ti nomina? 🤔
Le AI non danno dieci link: consigliano pochi nomi. Noi di TrAIce lavoriamo perché ci sia il tuo.
Analisi gratuita su traice.it

#GEO #intelligenzaartificiale #ChatGPT #marketingdigitale #Milano

## Come si rifà
Lavoro in `video/src/`, l'uscita va in `video/out/` (non va su git).
1. `python3 voce.py <cartella-voci> kokoro:im_nicola ../out` (cartella con kokoro-v1.0.onnx e voices-v1.0.bin): fa la voce e scrive i tempi delle parole.
2. `node render.mjs ../out/timeline.json ../out/immagini.mp4`: rende `video.html` fotogramma per fotogramma.
3. `python3 audio.py ../out/immagini.info.json ../out`: crea i suoni e la musica, tutti sintetizzati qui.
4. `bash monta.sh ../out`: fa le due versioni, con e senza musica, a -14 LUFS.
