"""Ricava la linea blu da un'immagine: centro del tratto, percorso ordinato,
curva morbida (Catmull-Rom -> Bezier, quindi senza angoli) e spessore.
Uso: python3 traccia.py immagine.png [escludi: x0,y0,x1,y1 ...] > linea.json"""
import sys, json, numpy as np
from PIL import Image
from skimage.morphology import skeletonize
from scipy.ndimage import gaussian_filter1d

img = np.array(Image.open(sys.argv[1]).convert('RGB')).astype(int)
H, W, _ = img.shape
blu = (img[:, :, 2] > 180) & (img[:, :, 0] < 130) & (img[:, :, 1] < 150)
for r in sys.argv[2:]:
    x0, y0, x1, y1 = map(int, r.split(','))
    blu[y0:y1, x0:x1] = False
sk = skeletonize(blu)
# toglie i rametti corti dello scheletro (i bordi un po' irregolari del tratto)
def pota(sk, n=14):
    sk = sk.copy()
    for _ in range(n):
        ys, xs = np.nonzero(sk)
        rem = []
        for y, x in zip(ys, xs):
            c = sk[max(0, y - 1):y + 2, max(0, x - 1):x + 2].sum() - 1
            if c <= 1: rem.append((y, x))
        for y, x in rem: sk[y, x] = False
    return sk
sk = pota(sk)
from scipy.ndimage import label
N8 = [(dy, dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dy or dx]
def bord(p): return min(p[0], p[1], H - 1 - p[0], W - 1 - p[1])
def vicini(m, y, x): return [(y + dy, x + dx) for dy, dx in N8 if 0 <= y + dy < H and 0 <= x + dx < W and m[y + dy, x + dx]]
# 1. gli incroci dei riccioli: si tolgono, restano solo tratti semplici
ys, xs = np.nonzero(sk)
junc = np.zeros_like(sk)
for y, x in zip(ys, xs):
    if len(vicini(sk, y, x)) >= 3: junc[y, x] = True
jl, nj = label(junc, structure=np.ones((3, 3)))
cut = sk.copy(); YY, XX = np.mgrid[0:H, 0:W]
for k in range(1, nj + 1):
    cy, cx = np.argwhere(jl == k).mean(0)
    cut[(YY - cy) ** 2 + (XX - cx) ** 2 < 26 ** 2] = False
lab, nlab = label(cut, structure=np.ones((3, 3)))
# 2. ogni tratto in ordine, da un capo all'altro
segs = []
for k in range(1, nlab + 1):
    m = lab == k
    if m.sum() < 15: continue
    pts = [tuple(p) for p in np.argwhere(m)]
    ends = [p for p in pts if len(vicini(m, *p)) == 1] or [pts[0]]
    cur = ends[0]; seq = [cur]; vis = {cur}
    while True:
        nx = [q for q in vicini(m, *cur) if q not in vis]
        if not nx: break
        cur = nx[0]; seq.append(cur); vis.add(cur)
    segs.append(np.array(seq, float)[:, ::-1])  # x, y
# 3. i capi: posizione e direzione verso l'esterno
capi = []
for i, sg in enumerate(segs):
    for e in (0, 1):
        P = sg if e == 1 else sg[::-1]
        p = P[-1]; q = P[max(0, len(P) - 12)]
        dv = p - q; dv /= (np.linalg.norm(dv) + 1e-9)
        capi.append({'s': i, 'e': e, 'p': p, 'd': dv})
# 4. si uniscono i capi che si guardano attraverso un incrocio
# per ogni coppia di capi: una curva morbida che li unisce; vale se resta dentro il tratto blu
from scipy.ndimage import binary_dilation
blu_l = binary_dilation(blu, iterations=3)
from scipy.ndimage import distance_transform_edt
DT = distance_transform_edt(blu)
def ponte1(A, B, k, n=40):
    p0, p1 = A['p'], B['p']; dist = np.linalg.norm(p1 - p0)
    t0 = A['d'] * dist * k; t1 = -B['d'] * dist * k
    u = np.linspace(0, 1, n)[:, None]
    h00 = 2 * u**3 - 3 * u**2 + 1; h10 = u**3 - 2 * u**2 + u; h01 = -2 * u**3 + 3 * u**2; h11 = u**3 - u**2
    return h00 * p0 + h10 * t0 + h01 * p1 + h11 * t1
def ponte(A, B, n=40):
    best = None
    for k in (0.3, 0.45, 0.6, 0.8, 1.0, 1.25, 1.6):
        C = ponte1(A, B, k, n)
        xi = np.clip(C[:, 0].round().astype(int), 0, W - 1); yi = np.clip(C[:, 1].round().astype(int), 0, H - 1)
        v = DT[yi, xi].mean()
        if best is None or v > best[0]: best = (v, C)
    return best[1]
coppie = []
for a in range(len(capi)):
    for b in range(a + 1, len(capi)):
        A, B = capi[a], capi[b]
        dist = np.linalg.norm(B['p'] - A['p'])
        if dist > 220 or dist < 1: continue
        C = ponte(A, B)
        xi = np.clip(C[:, 0].round().astype(int), 0, W - 1); yi = np.clip(C[:, 1].round().astype(int), 0, H - 1)
        cov = blu_l[yi, xi].mean()
        # quanto gira il ponte: meno gira, meglio è
        dd = np.diff(C, axis=0); ang = np.arctan2(dd[:, 1], dd[:, 0]); turn = np.abs(np.angle(np.exp(1j * np.diff(ang)))).sum()
        coppie.append((cov - 0.15 * turn, a, b, cov))
coppie.sort(reverse=True)
# si sceglie l'insieme di unioni che percorre più linea possibile (poi quello che gira meno)
valide = [(sc, a, b) for sc, a, b, cov in coppie if cov >= 0.97]
def catene(link):
    usati = set(); tot = 0
    liberi = [i for i in range(len(capi)) if i not in link]
    for st in liberi:
        c = st
        while True:
            s_ = capi[c]['s']
            if s_ in usati: break
            usati.add(s_); tot += len(segs[s_])
            u = [i for i, k in enumerate(capi) if k['s'] == s_ and i != c][0]
            if u not in link: break
            c = link[u]
    return tot
best = (catene({}), 0, {})
def cerca(k, link, sc):
    global best
    if k == len(valide):
        v = (catene(link), sc)
        if v > best[:2]: best = (v[0], v[1], dict(link))
        return
    cerca(k + 1, link, sc)
    s0, a, b = valide[k]
    if a not in link and b not in link:
        link[a] = b; link[b] = a; cerca(k + 1, link, sc + s0); del link[a]; del link[b]
cerca(0, {}, 0)
link = best[2]
# 5. si percorrono i tratti da un capo libero vicino al bordo
usati = set(); paths = []
liberi = sorted([i for i in range(len(capi)) if i not in link], key=lambda i: bord((capi[i]['p'][1], capi[i]['p'][0])))
for st in liberi:
    if capi[st]['s'] in usati: continue
    pts = []; c = st
    while True:
        s_ = capi[c]['s']
        if s_ in usati: break
        usati.add(s_)
        sg = segs[s_]
        sg = sg[::-1] if capi[c]['e'] == 0 else sg  # entra dal capo c... se c e' la fine (e=1) si percorre al contrario
        sg = segs[s_] if capi[c]['e'] == 0 else segs[s_][::-1]
        pts.append(sg)
        uscita = [i for i, k in enumerate(capi) if k['s'] == s_ and i != c][0]
        if uscita not in link: break
        c = link[uscita]
        if capi[c]['s'] not in usati: pts.append(ponte(capi[uscita], capi[c])[1:-1])
    paths.append((np.vstack(pts), sum(len(x) for x in pts)))
tot = sum(n for _, n in paths)
d = ''
for path, n in paths:
    P = path.copy()
    P[:, 0] = gaussian_filter1d(P[:, 0], 3, mode='nearest'); P[:, 1] = gaussian_filter1d(P[:, 1], 3, mode='nearest')
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    s_ = np.arange(0, L[-1], 12.0); s_ = np.append(s_, L[-1])
    Q = np.stack([np.interp(s_, L, P[:, 0]), np.interp(s_, L, P[:, 1])], 1)
    def fuori(p):
        dists = [p[0], W - 1 - p[0], p[1], H - 1 - p[1]]; k = int(np.argmin(dists))
        return np.array([[-1, 0], [1, 0], [0, -1], [0, 1]][k], float), dists[k]
    def capo(Q, raw):
        n_, dd = fuori(Q[-1])
        if dd < 90:
            # fino al bordo e oltre, uscendo dritta
            # esce dal bordo seguendo la sua direzione (se va verso il bordo), altrimenti dritta
            v = Q[-1] - Q[-3]; v /= np.linalg.norm(v)
            if v @ n_ > 0.3: n_ = v; dd = dd / (v @ fuori(Q[-1])[0])
            return [Q[-1] + n_ * 12, Q[-1] + n_ * 24, Q[-1] + n_ * (dd + 60)]
        v = raw[-14] - raw[-34]; v /= np.linalg.norm(v)
        return [raw[-14] + v * 30, raw[-14] + v * 60]
    def taglia(Q, P):
        n_, dd = fuori(Q[-1])
        if dd < 90:
            # vicino al bordo lo scheletro è storto: si tolgono gli ultimi 30 px e si riparte dritti
            while len(Q) > 6 and fuori(Q[-1])[1] < 14: Q = Q[:-1]
            return Q
        k = np.linalg.norm(Q - P[-14], axis=1).argmin(); return Q[:k + 1]
    Q = taglia(Q, P); Q = taglia(Q[::-1], P[::-1])[::-1]
    Q = np.vstack([capo(Q[::-1], P[::-1])[::-1], Q, capo(Q, P)])
    E = np.vstack([Q[0] - (Q[1] - Q[0]), Q, Q[-1] + (Q[-1] - Q[-2])])
    d += f' M{Q[0][0]:.3f},{Q[0][1]:.3f}'
    for i in range(1, len(E) - 2):
        p0, p1, p2, p3 = E[i - 1], E[i], E[i + 1], E[i + 2]
        c1 = p1 + (p2 - p0) / 6; c2 = p2 - (p3 - p1) / 6
        d += f' C{c1[0]:.3f},{c1[1]:.3f} {c2[0]:.3f},{c2[1]:.3f} {p2[0]:.3f},{p2[1]:.3f}'
spess = blu.sum() / max(1, sk.sum())
print(json.dumps({'d': d.strip(), 'pezzi': len(paths), 'spessore': round(float(spess), 1), 'pixel_percorso': int(tot), 'pixel_scheletro': int(sk.sum())}))
