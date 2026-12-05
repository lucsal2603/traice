"""Logo TrAIce dall'immagine di Luca (5/12/2026): stesse lettere, «AI» in blu.
Separa inchiostro nero e arancione dal fondo (trasparenza dai bordi sfumati)
e ricolora: nero -> #151515, arancione -> blu #2345FF. Uso: python3 logo.py originale.png"""
import sys, numpy as np
from PIL import Image
a = np.array(Image.open(sys.argv[1]).convert('RGB')).astype(float)
BG = np.array([249, 246, 240.]); K = np.array([11, 11, 11.]); O = np.array([205, 83, 22.])
def mix(C):
    d = C - BG; al = np.clip(((a - BG) @ d) / (d @ d), 0, 1)
    res = np.linalg.norm(a - (BG + al[..., None] * d), axis=2); return al, res
aK, rK = mix(K); aO, rO = mix(O)
isO = (rO < rK) & (aO > 0.02)
al = np.where(isO, aO, aK)
col = np.where(isO[..., None], np.array([0x23, 0x45, 0xFF]), np.array([0x15, 0x15, 0x15]))
y0, y1, x0, x1 = 497, 763, 116, 1148
out = np.dstack([col, al[..., None] * 255])[y0:y1, x0:x1]
Image.fromarray(out.round().astype(np.uint8), 'RGBA').save('logo-traice.png')
# dove sta l'inchiostro nel ritaglio: alto della T e sinistra, e altezza delle maiuscole
print({'ritaglio': [x0, y0], 'inchiostro_sx': 126 - x0, 'maiuscole_alto': 507 - y0, 'maiuscole_altezza': 747 - 507 + 1})
