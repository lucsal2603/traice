# TrAIce: regole per Claude

Scrivi a Luca in italiano semplice. Il repository è pubblico: niente dati personali, numeri di telefono o chiavi.

## La linea blu: MAI angoli (regola di Luca del 4/12/2026)

Vale ovunque: sito, gestionale, report, analisi, video, qualsiasi cosa futura. La linea blu con i riccioli è sempre e solo curve: mai un angolo, nemmeno piccolo, nemmeno dove gira o dove un tratto si attacca al successivo. Ogni tratto riparte esattamente nella direzione in cui finiva il precedente.
- Nei video si disegna solo con `video/src/penna.js`: niente curve libere, solo `go(x, y, gradi)`, `flow(x, y)` e `curl(lunghezza, altezza, lato)`, che raccordano i tratti da soli.
- Prima di consegnare si controlla con `controllaAngoli(d)` (in `penna.js`): sopra mezzo grado è un errore e il video non si crea.

**La linea cambia sempre e continua da un'immagine all'altra** (regola di Luca del 5/12/2026, importantissima). Nei caroselli e in ogni serie di immagini o slide la linea non è mai uguale e non sta sempre nello stesso posto: in un'immagine corre in basso, in un'altra in alto, in un'altra sale lungo un lato o fa un grande ricciolo in mezzo. È una linea sola: esce dal bordo destro di un'immagine e rientra dal bordo sinistro della successiva alla stessa altezza, così scorrendo sembra continua. Passa negli spazi vuoti, mai sopra un testo o un riquadro (il programma lo controlla).

**Il filo non si ferma mai dentro lo schermo e non si aggroviglia** (regola di Luca del 10/12/2026). Nei video il filo entra da un bordo ed esce da un altro: la punta non resta mai ferma a metà schermo (si disegna finché non è uscita dalla vista; nei programmi c'è `uscita()` in `video/sito/sito.html`). Fa giri ampi e riccioli singoli, mai tratti che tornano indietro su se stessi. Se un video comincia da un altro video (per esempio l'apertura col logo), il filo continua quello dell'apertura senza interruzioni: stessa altezza, stessa direzione, stesso spessore, con la telecamera che lo segue.

## Post social: frasi da non usare (Luca, 7/12/2026)
Mai «Dicci nei commenti com'è andata», né nelle immagini né nelle descrizioni dei post.

La chiusura dei post che invitano all'analisi gratuita è sempre la stessa: «Scrivimi ANALISI in DM» (Luca, 14/12/2026), così diventa riconoscibile.

## I report che mandiamo ai clienti (regola di Luca del 4/12/2026)

Ogni report che mandiamo a un cliente (quello settimanale del mese di prova e quello mensile) ha queste parti, in quest'ordine, e la grafica di TrAIce. Le parti vengono dal report di un'altra agenzia GEO che Luca ha visto; la grafica e la disposizione invece sono nostre, prese dal sito, per non copiare nulla (Luca, 4/12/2026). Il file di riferimento non va nel repository. Il programma è `monitor/report-slide.mjs`.

**Grafica**
- Pagine orizzontali 16:9, come slide, salvate in PDF.
- Colori e carattere del sito di TrAIce (`assets/css/style.css`): blu `#0046FD`, blu scuro `#00238A`, azzurro `#C9D7FF`, nero `#0A0B0B`, crema `#FAF6EE`, sabbia `#F1EADF` e `#EADFCC`, grigio `#5E5B54`; il carattere Archivo, il logo di TrAIce.
- Titoli come sul sito: maiuscolo, stretto e pesantissimo, in alto a sinistra. In alto a destra, accanto al titolo, «Come lo misuriamo» con una barretta blu, due o tre frasi in grigio.
- Niente testata in alto: in fondo a ogni pagina una riga con il logo piccolo, il nome del cliente, il periodo e il numero di pagina («03 / 17»).
- Il numero principale di ogni pagina è enorme, allineato a sinistra, spesso in blu; la spiegazione sopra in grigio, la riga che lo racconta sotto.
- La variazione è un adesivo inclinato, come sul sito: «↑ +3 punti rispetto alla settimana prima».
- La linea blu con i riccioli del sito (la stessa penna di `assets/js/main.js`): in qualche punto esce da una slide ed entra nella successiva, passando dietro i riquadri e mai sopra un testo. Sempre curve, mai angoli, nemmeno quando gira: ogni tratto riparte nella direzione in cui finiva il precedente.
- Mai i puntini «·» come separatori, in nessuna parte del report.

**Le pagine, in quest'ordine**
1. Copertina: crema, il nome del cliente enorme, «Come ti vedono le AI», il sito, «Dati al <data>», il logo e l'adesivo «Report settimanale». In basso la fascia blu del sito con la scritta «FATTI TROVARE / FATTI SCEGLIERE / FATTI CITARE», che continua nella pagina dopo.
2. Cosa abbiamo fatto: tre righe una sotto l'altra, col numero blu a sinistra. Risposte analizzate dall'inizio, con i loghi delle AI controllate. Interventi fatti, con le date, presi dal registro del cliente. Interventi suggeriti.
3. Visibilità sulle AI: la metà sinistra è blu, con la quota di risposte che nominano il cliente (media degli ultimi 7 giorni); a destra, su crema, la quota di risposte che usano il sito del cliente come fonte, dall'inizio.
4. Visite dalle AI: le visite al sito arrivate da un assistente AI, misurate dal tag o dal worker, con una barra per ogni AI. A destra le prenotazioni o i contatti: se non li misuriamo ancora, un riquadro tratteggiato con il lucchetto, senza numero.
5. Andamento: a sinistra il numero di oggi, a destra il grafico ad area della visibilità (media mobile a 7 giorni, dall'inizio del monitoraggio).
6. Le domande migliori: una classifica numerata con domanda, lingua, una barra della visibilità e la posizione rispetto ai concorrenti.
7. Una pagina per ogni domanda principale: la domanda è il titolo; sotto, «Da dove prendono le informazioni le AI (ultimi 14 giorni)» come barre, con i primi cinque siti e «Altre fonti»; a destra visibilità e posizione «su N nomi». Il sito del cliente è sempre in blu, gli altri in grigio.
8. Se il cliente è seguito in più lingue: prima di ogni lingua una pagina a tutto colore col nome della lingua.
9. Chiusura: nera, il logo di TrAIce grande, «Fatti trovare. Fatti scegliere. Fatti citare.» e la linea blu che arriva dalla pagina prima.

**Anche le analisi gratuite** (Luca, 4/12/2026: «non farla mai più così, falla come quella di prima che era il template per tutte»): l'analisi per un potenziale cliente si fa SOLO con questo modello a slide, mai con la vecchia pagina, che è stata tolta. La fa `monitor/prospect.mjs --resoconto=...` (funzione `slideAnalisi`, che usa `render` di `monitor/report-slide.mjs` con il tipo «analisi gratuita»): scrive `analisi/<nome>-<codice>.html` e il `.pdf` accanto. Le pagine: copertina con l'adesivo «Analisi gratuita», Cosa abbiamo fatto (domande, risposte analizzate con i loghi, nomi consigliati al posto suo), Visibilità sulle AI, Chi consigliano le AI (il cliente in blu, gli altri in grigio), Le domande migliori, una pagina per domanda, Cosa si può fare, chiusura nera. Andamento e visite non ci sono: con un solo controllo non esistono. Mai scrivere «non raggiunte» né elencare le AI che mancano, in nessun report o analisi (Luca, 4/12/2026): si mostrano solo le AI che hanno risposto.

**I messaggi per le AI dell'analisi** (Luca, 9/12/2026: «dammi sempre e solo i codici per ogni ai»): a Luca si danno solo i blocchi di codice da copiare, uno per ogni AI (ChatGPT, Gemini, Claude, Perplexity, Copilot, Grok, DeepSeek, Mistral), ognuno col suo nome già scritto in «fonte», senza altre spiegazioni.

**L'email che accompagna l'analisi** (Luca, 9/12/2026): si parla di «ottanta domande», mai di «dieci domande» (sono le dieci domande fatte a tutte le otto AI). Non si propone di sentirsi subito al telefono: si propone il mese di prova per vedere come lavoriamo, e la telefonata resta solo per chi ha domande. Una bozza sola per cliente, firmata a turno: un cliente ha come referente Luca, quello dopo Sebastian, e così via (Luca, 9/12/2026). Il referente si scrive in `analisi/index.json` (campo `referente`) e il prossimo è l'altro rispetto all'ultima analisi che ce l'ha. L'email comincia con una presentazione brevissima di chi firma («sono Luca, di TrAIce: aiutiamo le aziende a farsi consigliare da ChatGPT e dalle altre intelligenze artificiali»).

**Prima una mail corta, poi il PDF** (Luca, 22/12/2026: «fai da oggi questa mail la prima volta»). Per non finire nello spam, a chi ha chiesto l'analisi la prima mail è corta, senza allegato né link, senza «gratuita» nell'oggetto (per esempio «<Nome azienda>: la sua analisi»), e finisce con una domanda a cui viene naturale rispondere. Il tono è caldo, non freddo (Luca, 22/12/2026: «abbelliscila di più, troppo fredda»): ringrazia, dice che l'analisi è pronta, racconta in una frase cosa abbiamo fatto e promette spunti concreti, senza dire il risultato. Il modello: «Buongiorno <nome>, sono Luca, di TrAIce. Grazie per averci scritto dal sito: l'analisi per <azienda> è già pronta. Abbiamo fatto ottanta domande a otto intelligenze artificiali, come le farebbe chi cerca <cosa cercano i suoi clienti>, e abbiamo guardato con attenzione cosa rispondono. Ne è uscito un quadro molto chiaro, con diversi spunti concreti per far conoscere e consigliare di più <la vostra attività>: li trova tutti nel PDF, domanda per domanda. Glielo mando a questo indirizzo o preferisce riceverlo su un'altra email? Un caro saluto, Luca, TrAIce». Si mette in bozza in Outlook, senza etichetta, e la manda chi firma. Quando risponde, la mail lunga di sopra col PDF va in risposta alla sua mail; se non risponde entro un giorno, la mail lunga col PDF va in risposta alla prima. **Nelle mail il risultato non si dice mai** (Luca, 22/12/2026: «non dire mai il risultato della ricerca, ci pensa il file»): né la percentuale, né quante volte è nominata, né chi viene consigliato al posto suo, né «i risultati sono interessanti»; si dice che c'è da lavorarci, cosa contiene il PDF e quanti interventi proponiamo.

**Le note per Claude delle chiamate** (Seba, 9/12/2026: «io scrivo quello che deve fare lui direttamente dalle note»): quello che chi chiama scrive nel gestionale sotto «Da fare per Claude» si fa senza aspettare che qualcuno lo chieda. Il giro ogni ora lancia `monitor/da-fare.mjs`; regole in GESTIONALE.md, «Le note per Claude». La mail dopo una chiamata la firma chi ha chiamato.

**Ogni report porta le modifiche** (regola di Luca del 9/12/2026: «fai sempre le modifiche quando fai il report settimanale/mensile, ogni volta devi farlo»). Ogni volta che si fa il report settimanale o mensile di un cliente si fa anche il giro delle modifiche, senza aspettare che Luca le chieda: si leggono le risposte nuove, si decidono le modifiche (solo fatti di `fatti.md`, con `controlla` e `applica` di `monitor/grok.mjs`, vedi GROK.md), si pubblicano, e solo dopo si crea il report, così negli «Interventi fatti» ci sono anche quelle del giorno. Se una parte non è modificabile (meno di 7 giorni dall'ultima volta), si cambia quella che lo è; il registro dice sempre cosa è cambiato e perché, e a Luca si scrive cosa è stato fatto.

**I numeri**
- Solo dati veri, presi dal gestionale. Un numero che non abbiamo non si stima: o il riquadro col lucchetto, o la pagina non c'è.
- L'adesivo della variazione c'è solo se esiste davvero la settimana con cui confrontare.
