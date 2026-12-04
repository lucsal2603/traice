"""Suoni d'interfaccia e musica originali, sintetizzati qui (niente campioni di altri).
Uso: python3 audio.py <info.json> <cartella-uscita>
Scrive suoni.wav (i tocchi alle ore dei cue) e musica.wav (tappeto morbido)."""
import json, sys, wave, numpy as np

SR = 48000
info = json.load(open(sys.argv[1]))
OUT = sys.argv[2]
DUR = info['durata'] + 0.5
N = int(DUR * SR)
rng = np.random.default_rng(7)

def t_(d): return np.arange(int(d * SR)) / SR
def env(d, a, r):
    t = t_(d); return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / r)
def onepole_lp(x, fc):
    fc = np.broadcast_to(fc, x.shape)
    a = np.exp(-2 * np.pi * fc / SR); y = np.zeros_like(x); s = 0.0
    for i in range(len(x)):
        s = (1 - a[i]) * x[i] + a[i] * s; y[i] = s
    return y
def bandnoise(d, f0, f1, q=0.35):
    n = rng.standard_normal(int(d * SR))
    fc = np.geomspace(f0, f1, len(n))
    lo = onepole_lp(n, fc * (1 + q)); lo2 = onepole_lp(n, fc * (1 - q))
    return lo - lo2

def tap(v):
    t = t_(0.09)
    x = np.sin(2 * np.pi * 2300 * t) * np.exp(-t / 0.010) * 0.6 + np.sin(2 * np.pi * 1150 * t) * np.exp(-t / 0.022) * 0.5
    return x * v * 0.5
def type_(v):
    t = t_(0.04)
    n = rng.standard_normal(len(t)); n = n - onepole_lp(n, 2500)
    return (n * np.exp(-t / 0.004) * 0.25 + np.sin(2 * np.pi * 3200 * t) * np.exp(-t / 0.006) * 0.15) * v * 0.6
def pop(v):
    t = t_(0.16)
    f = 520 + 420 * (1 - np.exp(-t / 0.03))
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * env(0.16, 0.004, 0.045) * v * 0.5
def swoosh(v, d=0.45, f0=500, f1=5000):
    x = bandnoise(d, f0, f1)
    t = t_(d); e = np.sin(np.pi * t / d) ** 2
    return x * e * v * 1.6
def send(v):
    return swoosh(v * 0.7, 0.26, 900, 6000) + np.pad(pop(v * 0.5), (int(0.18 * SR), 0))[:int(0.26 * SR)]
def whoosh(v):
    x = bandnoise(0.75, 180, 2600, 0.5)
    t = t_(0.75); e = (t / 0.75) ** 1.6 * np.exp(-((t - 0.62) / 0.12) ** 2 * (t > 0.62))
    return x * e * v * 2.2
def ding(v):
    d = 1.6; t = t_(d)
    fc = 1318.5
    idx = 2.2 * np.exp(-t / 0.18)
    x = np.sin(2 * np.pi * fc * t + idx * np.sin(2 * np.pi * fc * 3.5 * t)) * env(d, 0.003, 0.42)
    x += 0.35 * np.sin(2 * np.pi * fc * 2 * t) * env(d, 0.003, 0.25)
    x += 0.25 * np.sin(2 * np.pi * fc / 2 * t) * env(d, 0.006, 0.6)
    return x * v * 0.32
def thud(v):
    # colpo basso e morbido per i momenti forti
    t = t_(0.5); f = 70 * (1 + 1.2 * np.exp(-t / 0.04))
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * env(0.5, 0.002, 0.14) * 0.9 + swoosh(0.25, 0.5, 2000, 300)[:len(t)]) * v * 0.6
F = {'thud': thud, 'tap': tap, 'type': type_, 'pop': pop, 'swoosh': swoosh, 'send': send, 'whoosh': whoosh, 'ding': ding}

sfx = np.zeros((N, 2))
for c in info['cues']:
    x = F[c['tipo']](c['v'])
    i = int(c['t'] * SR)
    if i >= N: continue
    x = x[:N - i]
    pan = 0.5 + 0.12 * np.sin(c['t'] * 3.1)  # un po' di spazio, sempre vicino al centro
    sfx[i:i + len(x), 0] += x * np.sqrt(1 - pan)
    sfx[i:i + len(x), 1] += x * np.sqrt(pan)

# ---------- musica: tappeto in Re, 96 bpm, accordi morbidi e arpeggio leggero ----------
BPM = 96; beat = 60 / BPM; bar = 4 * beat
def midi(n): return 440 * 2 ** ((n - 69) / 12)
prog = [[50, 57, 64, 66, 69, 73],  # Dmaj9
        [47, 54, 61, 62, 66, 69],  # Bm9 (B D F# A C#)
        [43, 50, 59, 62, 66, 69],  # Gmaj7(9)
        [45, 52, 59, 61, 64, 71]]  # A6/9 sus
mus = np.zeros((N, 2))
nbars = int(DUR / bar) + 2
for b in range(nbars):
    ch = prog[b % 4]; s = b * bar
    i0 = int(s * SR)
    d = bar + 1.2
    t = t_(d)
    a = np.minimum(1, t / 0.6) * np.exp(-np.maximum(0, t - bar) / 0.5)
    pad = sum(np.sin(2 * np.pi * midi(n) * t + 0.3 * np.sin(2 * np.pi * 0.2 * t + n)) * (0.5 if n < 55 else 0.22) for n in ch)
    pad *= a * 0.09
    L_ = pad * (1 + 0.15 * np.sin(2 * np.pi * 0.13 * t)); R_ = pad * (1 - 0.15 * np.sin(2 * np.pi * 0.13 * t))
    if i0 >= N: continue
    j = min(N, i0 + len(t)); mus[i0:j, 0] += L_[:j - i0]; mus[i0:j, 1] += R_[:j - i0]
    # arpeggio in ottavi, note alte dell'accordo
    arp = [ch[2] + 12, ch[3] + 12, ch[4] + 12, ch[5], ch[4] + 12, ch[3] + 12, ch[2] + 12, ch[5]]
    for k, n in enumerate(arp):
        ts = s + k * beat / 2
        if b == 0 and k < 2: continue
        tt = t_(0.9)
        f = midi(n)
        x = (np.sin(2 * np.pi * f * tt) + 0.25 * np.sin(2 * np.pi * 2 * f * tt) * np.exp(-tt / 0.08)) * env(0.9, 0.004, 0.22) * 0.05 * (1.0 if k % 2 == 0 else 0.7)
        i = int(ts * SR); j = min(N, i + len(x))
        if i >= N: continue
        pan = 0.5 + 0.25 * np.sin(k * 1.3)
        mus[i:j, 0] += x[:j - i] * np.sqrt(1 - pan); mus[i:j, 1] += x[:j - i] * np.sqrt(pan)
    # battito morbido sui tempi 1 e 3
    for k in (0, 2):
        tt = t_(0.35); f = 55 * (1 + 1.5 * np.exp(-tt / 0.03))
        x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(0.35, 0.002, 0.09) * 0.11
        i = int((s + k * beat) * SR); j = min(N, i + len(x))
        if i < N and b > 0: mus[i:j] += x[:j - i, None]
# eco semplice per dare aria
dl = int(beat * 0.75 * SR)
ec = np.zeros_like(mus); ec[dl:, 0] = mus[:-dl, 1] * 0.25; ec[dl:, 1] = mus[:-dl, 0] * 0.25
mus += ec
# entrata e chiusura morbide
fade = np.ones(N); fi = int(0.4 * SR); fade[:fi] = np.linspace(0, 1, fi)
fo = int(2.5 * SR); fade[-fo:] = np.linspace(1, 0, fo) ** 2
mus *= fade[:, None]

def save(x, p):
    x = x / max(1e-9, np.abs(x).max()) * 0.89
    with wave.open(p, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype(np.int16).tobytes())
save(sfx, f'{OUT}/suoni.wav'); save(mus, f'{OUT}/musica.wav')
print('ok', DUR)
