/* TrAIce Gestionale: il copione delle chiamate (Seba, 9/12/2026).
   Solo cose vere, prese dal sito (index.html e le pagine per settore in scripts/settori/dati.json).
   Niente prezzi al telefono: non sono sul sito, il preventivo arriva dopo l'analisi gratuita. */

/** Cosa vogliamo ottenere dalla chiamata. */
export const OBIETTIVO = "Avere l'ok per l'analisi gratuita e un'email a cui mandarla (o un appuntamento con chi decide).";

/** Come si apre la telefonata, per tutti i settori. {nome} e {domanda} li riempie la pagina. */
export const APERTURA = [
  'Buongiorno, sono {io} di TrAIce, un\'agenzia italiana che si occupa di GEO. Posso parlare con chi segue il sito o il marketing di {nome}?',
  'Oggi molte persone, invece di cercare su Google, chiedono a ChatGPT. Per esempio: «{domanda}». L\'AI non fa una lista di dieci: fa due o tre nomi.',
  'Noi guardiamo se {nome} è fra quei nomi e lavoriamo perché ci sia. Vi proponiamo un\'analisi gratuita: entro 48 ore vi mandiamo un report su come vi vedono oggi ChatGPT, Gemini, Perplexity, Grok, Claude e le altre AI, e chi consigliano al posto vostro.',
  'A che email ve la mando?',
];

/** Per settore: la domanda d'esempio, perché conviene a loro, cosa guarda l'AI. */
export const SETTORI = {
  hotel: {
    chi: 'Un ospite chiede a ChatGPT',
    domanda: 'Dove dormire a Firenze vicino al Duomo per un weekend romantico?',
    perche: [
      "Sempre più viaggiatori chiedono all'AI dove dormire: l'AI fa due o tre nomi, gli altri hotel per quell'ospite non esistono.",
      "Funziona anche se prendono quasi tutto dai portali: le AI leggono anche portali e recensioni, e noi rendiamo coerenti le informazioni fra sito, scheda Google e portali.",
    ],
    guarda: ['Informazioni uguali ovunque: nome, indirizzo, servizi, camere e prezzi coerenti fra sito, scheda Google e portali', 'Risposte alle domande vere degli ospiti: parcheggio, colazione, animali, distanza dal centro, camere per famiglie', 'Recensioni e fonti di cui si fida: portali di viaggio, guide, articoli', 'Dati strutturati (schema.org per gli hotel)'],
    chiedere: 'Alla reception: chiedere del direttore o di chi segue il marketing e il sito.',
  },
  dentisti: {
    chi: 'Un paziente chiede a ChatGPT',
    domanda: 'Mi consigli un dentista a Milano per un impianto, bravo ma senza prezzi folli?',
    perche: [
      "Chi cerca un dentista oggi lo chiede anche all'AI: ne nomina due o tre e spiega perché.",
      'Le domande dei pazienti sono quasi sempre locali («dentista a Lodi aperto il sabato»): uno studio piccolo ma descritto bene può essere consigliato quanto una grande clinica.',
    ],
    guarda: ['Recensioni su Google e profili sui portali come MioDottore', 'Dati identici ovunque: nome, indirizzo, orari e telefono', "Professionisti verificabili: titoli, specializzazioni, iscrizione all'albo", 'Una pagina per ogni cura: implantologia, ortodonzia, igiene, pedodonzia'],
    chiedere: 'In segreteria: chiedere del titolare (il dottore) o di chi segue il sito.',
  },
  legali: {
    chi: 'Un potenziale cliente chiede a Gemini',
    domanda: 'Mi consigli un avvocato del lavoro a Milano?',
    perche: [
      "Chi cerca un avvocato oggi lo chiede anche all'AI: fa pochi nomi e li motiva. Se lo studio non c'è, quel cliente non chiama.",
      'Funziona anche per uno studio piccolo: le domande sono locali e precise, uno studio descritto bene può essere consigliato quanto uno grande.',
    ],
    guarda: ['Competenze verificabili: una pagina per ogni area di attività, professionisti con titoli e albo', 'Dati identici su sito, scheda Google, albi e directory', 'Risposte alle domande dei clienti: tempi, documenti, come si svolge il primo incontro', 'Fonti autorevoli: articoli, interventi, portali di settore, recensioni'],
    chiedere: "In segreteria: chiedere dell'avvocato titolare o di chi segue la comunicazione dello studio.",
  },
  immobiliare: {
    chi: 'Un proprietario chiede a Perplexity',
    domanda: 'Devo vendere un trilocale in zona Isola a Milano: a quale agenzia mi conviene rivolgermi?',
    perche: [
      "L'AI fa pochi nomi, quartiere per quartiere. Se l'agenzia non c'è, quell'incarico lo prende qualcun altro.",
      "Funziona anche per un'agenzia indipendente contro i grandi franchising: un'agenzia che conosce bene una zona e lo racconta in modo chiaro può essere consigliata quanto un grande marchio.",
    ],
    guarda: ['Conoscenza della zona: pagine sui quartieri in cui lavorano', 'Recensioni su Google e sui portali: tempi, chiarezza, assistenza fino al rogito', 'Pagina agenzia e annunci su Immobiliare.it, Idealista e Casa.it coerenti col sito', "Dati pubblici sui prezzi, come le quotazioni OMI dell'Agenzia delle Entrate"],
    chiedere: "Chiedere del titolare dell'agenzia o di chi segue il sito e il marketing.",
  },
  estetica: {
    chi: 'Una persona chiede a ChatGPT',
    domanda: 'Una clinica di medicina estetica seria a Milano per un trattamento al viso?',
    perche: [
      "L'AI non elenca tutti i centri della città: ne sceglie pochi e spiega perché.",
      'Lavoriamo solo con informazioni vere e verificabili (trattamenti, medici, sede, orari), senza promesse di risultato, sconti o confronti con altri centri.',
    ],
    guarda: ['Recensioni su Google e sui portali', 'Dati identici ovunque: nome, indirizzo, orari, telefono', 'Medici e trattamenti verificabili: chi esegue cosa, con quali titoli', 'Una pagina chiara per ogni trattamento: come funziona, a chi è adatto'],
    chiedere: 'In reception: chiedere del direttore sanitario, del titolare o di chi segue il marketing.',
  },
  industria: {
    chi: 'Un buyer chiede a ChatGPT',
    domanda: 'Un fornitore in Lombardia per lavorazioni meccaniche su commessa?',
    perche: [
      "Anche nel B2B si chiede all'AI un primo elenco di fornitori: fa pochi nomi e li motiva.",
      "Lavoriamo perché le AI sappiano cosa fate davvero (lavorazioni, settori serviti, certificazioni, sede) e lo prendano da fonti di cui si fidano.",
    ],
    guarda: ['Competenze chiare: una pagina per ogni lavorazione o prodotto', 'Dati identici su sito, scheda Google e directory di settore', 'Certificazioni e settori serviti scritti come testo sul sito', 'Fonti autorevoli: portali di settore, fiere, articoli'],
    chiedere: "Al centralino: chiedere dell'ufficio marketing o commerciale, o del titolare.",
  },
  altro: {
    chi: 'Un cliente chiede a ChatGPT',
    domanda: 'Chi mi consigli in zona per questo servizio?',
    perche: ["L'AI non fa una lista di dieci risultati: fa due o tre nomi e spiega perché. Gli altri, per quel cliente, non esistono."],
    guarda: ['Informazioni chiare e uguali ovunque', 'Risposte alle domande vere dei clienti', 'Recensioni e fonti di cui si fida', 'Dati strutturati'],
    chiedere: 'Chiedere del titolare o di chi segue il sito e il marketing.',
  },
};

/** La bacheca: le domande che possono fare, con la risposta da leggere. «per» = solo per quei settori (in cima). */
export const DOMANDE = [
  { q: "Cos'è la GEO?", a: "È il lavoro che serve per farsi citare e consigliare dagli assistenti AI come ChatGPT, Gemini, Perplexity, Grok e Claude. La SEO lavora per una lista di risultati, la GEO per una risposta scritta: cosa sa l'AI di voi, da quali fonti lo impara e quanto si fida." },
  { q: 'Chi siete?', a: "TrAIce, un'agenzia GEO italiana. Il sito è traice.it. Misuriamo cosa rispondono le AI quando i vostri clienti chiedono un consiglio e lavoriamo perché vi nominino." },
  { q: "Cosa c'è nell'analisi gratuita? Quanto ci mettete?", a: "Entro 48 ore vi mandiamo un report su come vi vedono oggi ChatGPT, Gemini, Perplexity, Grok, Claude e le altre AI, e chi consigliano al posto vostro. È gratis e non vi impegna a nulla." },
  { q: 'Quanto costa? Che prezzi avete?', a: "Ve lo diciamo dopo l'analisi gratuita, che non vi impegna: così la proposta è su quello che serve davvero a voi. (Seba: niente cifre al telefono.)" },
  { q: 'Abbiamo già chi ci fa la SEO.', a: 'Benissimo, la GEO non sostituisce la SEO: una buona SEO resta la base, perché molti assistenti leggono anche i risultati dei motori di ricerca. Noi lavoriamo un livello sopra: informazioni, fonti e reputazione che portano un\'AI a scegliervi.' },
  { q: 'Dovete rifare il sito?', a: 'No. Si installa una volta sola il nostro tag (una riga di codice, oppure un plugin se il sito è su WordPress) e da lì aggiorniamo titoli, descrizioni, dati strutturati e domande frequenti, senza toccare la grafica. Ogni modifica la concordiamo con voi.' },
  { q: 'In quanto tempo si vedono i risultati?', a: 'I primi cambiamenti nelle risposte arrivano di solito tra le 6 e le 12 settimane. Dipende dal settore e dalla concorrenza. Il report mensile mostra l\'andamento fin dal primo mese.' },
  { q: 'Mi garantite che ChatGPT mi consiglierà?', a: "No, e diffidate di chi lo promette: nessuno controlla le risposte delle AI. Quello che facciamo è misurare, dare alle AI informazioni chiare e verificabili e farvi citare dalle fonti di cui si fidano." },
  { q: 'Con quali AI lavorate?', a: 'Con tutte le principali: ChatGPT, Gemini, Perplexity, Grok, Claude, Copilot, DeepSeek e Mistral. A ciascuna facciamo le domande dei vostri clienti e misuriamo chi consiglia. Il lavoro vale anche per Google AI Overview.' },
  { q: 'Come fate a sapere cosa dice ChatGPT di noi?', a: "Facciamo alle AI le domande che fanno i vostri clienti, nella vostra città, e vediamo chi consigliano, in che ordine e da quali siti prendono le informazioni." },
  { q: 'Cosa riceviamo ogni mese?', a: 'Un report semplice: quante volte vi citano le AI, chi vi sta davanti, cosa abbiamo cambiato.' },
  { q: 'Ci serve un tecnico interno?', a: 'No. Avete un referente dedicato che segue tutto. A voi chiediamo solo le informazioni sull\'azienda e l\'ok alle modifiche.' },
  { q: 'Scrivete recensioni?', a: 'No, mai: le recensioni finte vanno contro le regole di Google e dei portali. Lavoriamo su tutto quello che l\'AI legge oltre alle recensioni: sito, scheda Google, portali e fonti.' },
  { q: 'Mandatemi una email.', a: 'Certo: a che indirizzo? Vi scrivo subito con l\'analisi gratuita, così la guardate con calma. (Seba: scrivi l\'email nella nota.)' },
  { q: 'Adesso non ho tempo.', a: 'Nessun problema: quando la posso richiamare? (Seba: segna «Da ricontattare» con giorno e ora.)' },
  { q: 'Siete quelli che ci hanno scritto?', a: "Sì, vi abbiamo scritto per l'analisi gratuita. La chiamo per capire se vi interessa e a chi mandarla." },
  { q: 'Funziona anche se prendo quasi tutto dai portali?', per: ['hotel'], a: "Sì. Le AI leggono anche i portali e le recensioni: uno dei nostri lavori è rendere coerenti le informazioni dell'hotel su sito, scheda Google e portali, così l'AI si fida e vi consiglia." },
  { q: 'È compatibile con le regole sulla pubblicità sanitaria?', per: ['dentisti', 'estetica'], a: "Sì, se fatta bene. La comunicazione di uno studio sanitario deve essere informativa: noi lavoriamo su informazioni vere e verificabili (cure, professionisti, sede, orari) e non scriviamo promesse di risultato, sconti o confronti con altri studi." },
  { q: 'È compatibile con la deontologia?', per: ['legali'], a: 'Sì, se fatta bene. Lavoriamo solo su informazioni vere e verificabili (competenze, aree di attività, sede, professionisti) e non scriviamo confronti con altri studi né promesse di risultato.' },
  { q: 'Siamo uno studio piccolo, serve?', per: ['dentisti', 'legali', 'estetica'], a: 'Sì. Le domande all\'AI sono quasi sempre locali e precise: uno studio piccolo ma descritto bene può essere consigliato quanto uno grande.' },
  { q: 'Siamo indipendenti, contro i grandi franchising?', per: ['immobiliare'], a: "Sì. Le domande sono quasi sempre di quartiere: un'agenzia che conosce bene una zona e lo racconta in modo chiaro può essere consigliata quanto un grande marchio." },
  { q: 'Lavorate anche sugli annunci dei portali?', per: ['immobiliare'], a: "Gli annunci restano vostri. Vi diciamo cosa sistemare nella pagina dell'agenzia e negli annunci perché le informazioni coincidano con quelle del sito; sul sito lavoriamo noi, con il nostro tag." },
  { q: 'Abbiamo già la scheda Google.', a: "È un ottimo inizio, ma l'AI incrocia più fonti: sito, scheda, recensioni, portali e articoli. Se orari, servizi o prezzi non coincidono, si fida meno. Noi mettiamo tutto in ordine e controlliamo cosa risponde davvero." },
];
