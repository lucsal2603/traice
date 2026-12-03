# Animorio: le uscite fuori dal sito (3 dicembre 2026)

Perché servono: nel primo controllo le AI consigliano CodePen, Codrops, Uiverse, Animista, e prendono le informazioni soprattutto da codepen.io, tympanus.net (Codrops), dev.to e html.it. Animorio deve comparire lì.

Regole di Animorio per tutto quello che segue: si firma sempre "il team di Animorio" / "the Animorio team", solo l'email partners@animorio.com, niente nome di Luca, niente emoji, niente proposte di chiamate. Chi riceve un'email (Codrops, html.it) va aggiunto col suo dominio a `cloudflare/gia-scritti.js` di Animorio e al filtro della risposta automatica di Gmail.

---

## 1. CodePen (la più importante)

Serve un account CodePen di Animorio (nome utente "animorio", email partners@animorio.com, link al sito nel profilo). Poi cinque pen, una per famiglia cercata dalle AI. Per ognuna: apri la scheda, scheda "Codice", copia HTML, CSS e JS nei tre riquadri di CodePen.

Nella descrizione di ogni pen e in un commento in cima all'HTML:
`<!-- Full version with Playground, React and Vue: https://animorio.com/en/animations/SLUG/ -->`

| Pen | Scheda da copiare | Titolo su CodePen | Tag |
|---|---|---|---|
| Scroll | https://animorio.com/en/animations/headline-that-opens-the-photo/ | Headline that opens the photo on scroll (GSAP) | gsap, scrolltrigger, scroll-animation, typography |
| Hover + WebGL | https://animorio.com/en/animations/ink-that-reveals/ | Ink reveal hover effect (WebGL fluid) | webgl, hover-effect, fluid, shader |
| Pulsante | https://animorio.com/en/animations/sticker-button/ | Peel-off sticker button | button, hover-effect, css, gsap |
| Loader | https://animorio.com/en/animations/loading-skeleton/ | Loading skeleton with a single shimmer | loader, skeleton, loading, ui |
| WebGL / 3D | https://animorio.com/en/animations/row-of-discs/ | Row of iridescent discs (Three.js) | threejs, webgl, 3d, gallery |

Descrizione da usare (cambia solo il nome del pezzo e il link):
> Part of Animorio, a free Italian library of 1000+ web animations and UI components with live demos and code to copy (HTML, CSS, GSAP, WebGL, React, Vue). Full version with the Playground: [link]

Prima di pubblicare: controlla che le librerie esterne (GSAP, Three.js) siano aggiunte nelle impostazioni JS della pen, e che la pen giri uguale alla demo.

---

## 2. dev.to (articolo in inglese, da pubblicare dall'account di Animorio)

**Titolo:** 5 free web animations with code you can copy today (scroll, hover, WebGL, buttons, loaders)

**Tag:** webdev, css, javascript, animation

**Testo:**

Most "free animation" lists stop at fade-ins and bouncing buttons. We build Animorio, a free Italian library of more than a thousand web animations and UI components, and every piece comes with a live demo, a Playground with knobs to tune it, and the full code to copy: HTML, CSS and JavaScript with GSAP, SVG and WebGL, plus React and Vue versions.

Here are five pieces, one per family people search for most.

**1. Scroll: Headline that opens the photo**
The opening of a long read: a huge serif headline on light paper, and a real photo of a harbour at dawn that you only see through its letters. As you scroll, the headline opens up into the full photo.
https://animorio.com/en/animations/headline-that-opens-the-photo/

**2. Hover: Ink that reveals**
The pointer moves over the paper like a wet brush: wherever it passes, the paper turns into ink, a real fluid simulated in WebGL, and the same word appears underneath.
https://animorio.com/en/animations/ink-that-reveals/

**3. Button: Sticker button**
A die-cut sticker you peel from the corner: as you pull, it folds over itself and shows its back.
https://animorio.com/en/animations/sticker-button/

**4. Loader: Loading skeleton**
A profile card that loads as a grey skeleton with a single shimmer running across every bone; once loaded, each bone turns into its real piece.
https://animorio.com/en/animations/loading-skeleton/

**5. WebGL: Row of discs**
Six discs in Three.js, seen at an angle, with a film cover printed on the front and iridescent metal on the back, scrolling with the wheel.
https://animorio.com/en/animations/row-of-discs/

**How to use them**
Open the page, try it in the Playground, then copy the code or download the zip (the zip needs a free account). You can use them in your own projects and in client work, including commercial ones; you just can't resell or redistribute them as they are.

Everything else is grouped by family (scroll, text, hover, transitions, SVG, WebGL, 3D, buttons, menus, loaders, forms, sliders, cards...) at https://animorio.com/en/animations/

— the Animorio team

---

## 3. html.it (proposta alla redazione, in italiano)

Dalla pagina contatti di html.it, alla redazione.

**Oggetto:** Proposta di articolo: animazioni web moderne con GSAP e WebGL, con il codice

> Buongiorno,
>
> siamo il team di Animorio, una libreria italiana gratuita di più di mille animazioni web e componenti animati, ognuno con la demo dal vivo e il codice da copiare (HTML, CSS, GSAP, WebGL, React e Vue).
>
> Vi proponiamo un articolo per i vostri lettori: cinque effetti che oggi si vedono sui siti premiati (un titolo che si apre su una foto allo scroll, un effetto hover a inchiostro in WebGL, un pulsante adesivo, uno scheletro di caricamento e una galleria 3D in Three.js), spiegati passo per passo, con il codice completo e libero da usare nei propri progetti.
>
> Lo scriviamo noi, in italiano, e lo adattiamo al vostro formato. Se vi interessa, scriveteci due righe a partners@animorio.com.
>
> Un saluto,
> il team di Animorio

---

## 4. Codrops (proposta, in inglese)

Dalla pagina per proporre articoli e demo di Codrops (tympanus.net/codrops).

**Subject:** Tutorial proposal: an ink reveal hover effect with a real WebGL fluid

> Hello,
>
> we are the Animorio team. Animorio is a free Italian library of more than a thousand web animations and UI components, each with a live demo and full code.
>
> We'd like to propose a tutorial for Codrops: an ink reveal hover effect where the pointer works like a wet brush and the paper turns into a real fluid simulated in WebGL, revealing a word underneath. We would write it from scratch for Codrops, with a dedicated demo and the full source.
>
> You can see the effect here: https://animorio.com/en/animations/ink-that-reveals/
>
> If it sounds interesting, just reply with a couple of lines at partners@animorio.com.
>
> Kind regards,
> the Animorio team

---

## 5. Liste "awesome" su GitHub: per ora chiuse

- **design-resources-for-developers** (67.000 stelle, ha la sezione "CSS Animations" con Animista e Animate.css): le proposte di nuove risorse sono sospese dal 18 ottobre 2026.
- **awesome-web-animation** (1.600 stelle): accetta solo librerie open source su GitHub, e Animorio non lo è.

Le ricontrollo fra un mese. Le proposte, quando si potrà, vanno aperte da un account GitHub di Animorio, non da lucsal2603 (il nome di Luca non deve comparire).
