"""Suoni dell'intro, tutti sintetizzati qui (niente file di altri): un fruscio a ogni stacco,
un fruscio lungo sullo zoom che si apre e due colpi morbidi quando escono Tr e ce.
Uso: python3 suoni.py <uscita.wav> [durata]"""
import sys, wave, numpy as np
SR = 48000
dur = float(sys.argv[2]) if len(sys.argv) > 2 else 4.8
out = np.zeros((int(SR * dur), 2))
rng = np.random.default_rng(7)

def lowpass(x, a):
    y = np.empty_like(x); acc = 0.0
    for i, v in enumerate(x): acc += a[i] * (v - acc); y[i] = acc
    return y

def fruscio(t0, lung, forza, alto=0.35, basso=0.04, pan=0.0):
    n = int(SR * lung); x = rng.standard_normal(n)
    k = np.linspace(0, 1, n)
    a = basso + (alto - basso) * np.sin(np.pi * k) ** 2          # il filtro si apre e si richiude
    y = lowpass(x, a) - lowpass(lowpass(x, a), a * 0.15)
    env = np.sin(np.pi * k) ** 1.5 * forza
    y = y * env / (np.abs(y).max() + 1e-9) * forza
    i = int(SR * t0); j = min(len(out), i + n)
    out[i:j, 0] += y[:j - i] * (1 - pan) ; out[i:j, 1] += y[:j - i] * (1 + pan)

def colpo(t0, f0, forza):
    n = int(SR * 0.45); k = np.arange(n) / SR
    f = f0 * (1 + 1.4 * np.exp(-k * 38))                           # tonfo che scende
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-k * 9) * forza
    y += rng.standard_normal(n) * np.exp(-k * 90) * forza * 0.15    # un filo di attacco
    i = int(SR * t0); j = min(len(out), i + n)
    out[i:j] += y[:j - i, None]

for t0, pan in [(0.0, -0.3), (0.55, 0.3), (1.05, -0.2), (1.48, 0.25)]:
    fruscio(max(0, t0 - 0.08), 0.34, 0.35, pan=pan)
fruscio(1.78, 0.8, 0.55, alto=0.5, basso=0.02)
colpo(2.52, 70, 0.55)
colpo(2.60, 95, 0.35)
fruscio(2.48, 0.45, 0.18, alto=0.25, pan=-0.5)
fruscio(2.56, 0.45, 0.18, alto=0.25, pan=0.5)
coda = np.linspace(1, 0, int(SR * 0.6)); out[-len(coda):] *= coda[:, None]
out = out / (np.abs(out).max() + 1e-9) * 0.89
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((out * 32767).astype('<i2').tobytes())
print('ok', sys.argv[1])
