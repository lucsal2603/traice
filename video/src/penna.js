// La penna di TrAIce per i video: la linea blu con i riccioli.
// Regola di Luca (4/12/2026): la linea non ha MAI angoli. Ogni tratto riparte
// esattamente nella direzione in cui finiva il precedente, anche nei riccioli.
// Per questo non esiste un comando "curve" libero: si va avanti solo con
//   go(x, y, gradi)  curva morbida fino a (x, y), arrivando con quella direzione
//   flow(x, y)       come go, arrivando in orizzontale
//   curl(lung, alt, lato)  ricciolo che parte e finisce nella direzione attuale
// e controllaAngoli(d) verifica ogni giunzione: sopra 0,5 gradi è un errore.
(function () {
  const R = Math.PI / 180;
  // il ricciolo del sito (assets/js/main.js), con due punti corretti perché i tratti
  // si raccordino in modo esatto: (0.80,-0.24) e (0.72,0)
  const CURL = [[0.55, 0, 0.80, -0.24, 0.74, -0.66], [0.68, -1.08, 0.26, -1.04, 0.3, -0.6], [0.34, -0.16, 0.72, 0, 1.25, 0]];
  const f = (v) => v.toFixed(2);
  class Pen {
    constructor(x, y, deg = 0) { this.x = x; this.y = y; this.a = deg; this.d = `M${f(x)},${f(y)}`; }
    _c(x1, y1, x2, y2, x, y) { this.d += ` C${f(x1)},${f(y1)} ${f(x2)},${f(y2)} ${f(x)},${f(y)}`; this.x = x; this.y = y; }
    go(x, y, deg = this.a, k = 0.42) {
      const dist = Math.hypot(x - this.x, y - this.y), a0 = this.a * R, a1 = deg * R;
      this._c(this.x + Math.cos(a0) * dist * k, this.y + Math.sin(a0) * dist * k, x - Math.cos(a1) * dist * k, y - Math.sin(a1) * dist * k, x, y);
      this.a = deg; return this;
    }
    flow(x, y) { return this.go(x, y, x >= this.x ? 0 : 180); }
    curl(len, tall, side = 1) {
      const a = this.a * R, t = [Math.cos(a), Math.sin(a)], n = [-Math.sin(a) * side, Math.cos(a) * side], o = [this.x, this.y];
      const P = (u, v) => [o[0] + u * len * t[0] + v * tall * n[0], o[1] + u * len * t[1] + v * tall * n[1]];
      CURL.forEach(([u1, v1, u2, v2, u3, v3]) => { const c1 = P(u1, v1), c2 = P(u2, v2), e = P(u3, v3); this._c(c1[0], c1[1], c2[0], c2[1], e[0], e[1]); });
      return this;
    }
  }
  // controlla che in un percorso (solo M e C) non ci sia nessun angolo
  function controllaAngoli(d, maxGradi = 0.5) {
    const tok = d.match(/[MC]|-?\d*\.?\d+/g); const segs = []; let cur = null, i = 0, start = null;
    while (i < tok.length) {
      const c = tok[i++];
      if (c === 'M') { cur = [+tok[i++], +tok[i++]]; start = true; }
      else if (c === 'C') { const v = tok.slice(i, i + 6).map(Number); i += 6; segs.push({ p0: cur, c1: [v[0], v[1]], c2: [v[2], v[3]], p1: [v[4], v[5]], nuovo: start }); cur = [v[4], v[5]]; start = false; }
    }
    const dir = (a, b) => [b[0] - a[0], b[1] - a[1]];
    const ang = (u, v) => { const l = Math.hypot(...u) * Math.hypot(...v); return l ? Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / l))) / R : 0; };
    const errori = [];
    segs.forEach((s, k) => {
      if (Math.hypot(...dir(s.p0, s.c1)) < 1e-6 || Math.hypot(...dir(s.c2, s.p1)) < 1e-6) errori.push(`tratto ${k}: direzione indefinita`);
      if (k && !s.nuovo) { const g = ang(dir(segs[k - 1].c2, segs[k - 1].p1), dir(s.p0, s.c1)); if (g > maxGradi) errori.push(`angolo di ${g.toFixed(1)} gradi al tratto ${k}`); }
    });
    return errori;
  }
  window.Pen = Pen; window.controllaAngoli = controllaAngoli;
})();
