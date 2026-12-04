"""Fa la voce con Piper, sceglie la ripresa più chiara di ogni frase
(la trascrive con Whisper) e scrive timeline.json con l'ora di ogni parola.
Uso: python3 voce.py <cartella-voci> <nome-voce> <cartella-uscita> [riprese]"""
import json, re, sys, wave, subprocess, difflib, warnings, numpy as np
warnings.filterwarnings('ignore')
from piper import PiperVoice
from faster_whisper import WhisperModel

VOCI, NOME, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
RIPRESE = int(sys.argv[4]) if len(sys.argv) > 4 else 6
frasi = json.load(open('testo.json'))
# pausa dopo ogni frase, in secondi
PAUSE = [0.55, 0.15, 0.45, 0.25, 0.6, 0.6, 0.3, 0.55, 0.55, 0.25, 0.7, 0.55, 0.0]
NUM = {'8': 'otto', '10': 'dieci', '3': 'tre', '1': 'un'}

def norm(t):
    t = t.lower().replace("'", ' ').replace('’', ' ')
    t = re.sub(r'[^\wàèéìòù ]', ' ', t)
    return [NUM.get(x, x) for x in t.split()]

def disp_norm(w):
    w = w.lower()
    w = {'chatgpt': 'chat gpt', 'traice': 'tre', 'traice.it': 'tre it'}.get(re.sub(r'[^\w.àèéìòù]', '', w).rstrip('.'), w)
    return norm(w)

def load(f):
    raw = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', f, '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.float32)

voice = PiperVoice.load(f'{VOCI}/{NOME}.onnx')
asr = WhisperModel('small', device='cpu', compute_type='int8')
sr = voice.config.sample_rate
subprocess.run(['mkdir', '-p', OUT])
righe, pezzi, t0 = [], [], 0.0
for i, f in enumerate(frasi):
    atteso = ' '.join(w for x in f['testo'].split() for w in disp_norm(x))
    migliore = None
    for r in range(RIPRESE):
        p = f'{OUT}/f{i:02d}-{r}.wav'
        with wave.open(p, 'wb') as w:
            voice.synthesize_wav(f['voce'], w)
        segs, _ = asr.transcribe(load(p), language='it', word_timestamps=True)
        parole = [(x.word.strip(), x.start, x.end) for s in segs for x in s.words]
        sentito = ' '.join(w for x in parole for w in norm(x[0]))
        score = difflib.SequenceMatcher(None, atteso, sentito).ratio()
        if not migliore or score > migliore[0]:
            migliore = (score, p, parole, sentito)
        if score > 0.97: break
    score, p, parole, sentito = migliore
    print(f'{i:02d} {score:.2f} | {sentito}')
    # togli il silenzio iniziale e finale della ripresa
    with wave.open(p) as w:
        a = np.frombuffer(w.readframes(w.getnframes()), np.int16)
    voce = np.nonzero(np.abs(a) > 300)[0]
    a0, a1 = max(0, voce[0] - int(0.03 * sr)), min(len(a), voce[-1] + int(0.08 * sr))
    a = a[a0:a1]
    off = a0 / sr
    # allinea le parole da mostrare a quelle sentite
    disp = f['testo'].split()
    dtok = [(k, t) for k, x in enumerate(disp) for t in disp_norm(x)]
    htok = [(k, t) for k, x in enumerate(parole) for t in norm(x[0])]
    sm = difflib.SequenceMatcher(None, [t for _, t in dtok], [t for _, t in htok], autojunk=False)
    tempi = [[None, None] for _ in disp]
    for blk in sm.get_matching_blocks():
        for j in range(blk.size):
            dk = dtok[blk.a + j][0]; hk = htok[blk.b + j][0]
            s, e = parole[hk][1] - off, parole[hk][2] - off
            tempi[dk][0] = s if tempi[dk][0] is None else min(tempi[dk][0], s)
            tempi[dk][1] = e if tempi[dk][1] is None else max(tempi[dk][1], e)
    # le parole non riconosciute: in mezzo alle vicine, in proporzione alle lettere
    dur = len(a) / sr
    k = 0
    while k < len(disp):
        if tempi[k][0] is not None: k += 1; continue
        j = k
        while j < len(disp) and tempi[j][0] is None: j += 1
        s = tempi[k - 1][1] if k > 0 else 0.0
        e = tempi[j][0] if j < len(disp) else dur
        tot = sum(len(disp[x]) for x in range(k, j))
        c = s
        for x in range(k, j):
            d = (e - s) * len(disp[x]) / tot
            tempi[x] = [c, c + d]; c += d
        k = j
    righe.append({'testo': f['testo'], 'inizio': round(t0, 3), 'fine': round(t0 + dur, 3),
                  'parole': [{'w': w, 'inizio': round(t0 + max(0, s), 3), 'fine': round(t0 + e, 3)} for w, (s, e) in zip(disp, tempi)]})
    pezzi.append(a); pezzi.append(np.zeros(int(PAUSE[i] * sr), np.int16))
    t0 += dur + PAUSE[i]
tutto = np.concatenate(pezzi)
with wave.open(f'{OUT}/voce.wav', 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(tutto.tobytes())
json.dump({'durata_voce': round(t0, 3), 'righe': righe}, open(f'{OUT}/timeline.json', 'w'), ensure_ascii=False, indent=1)
print('durata voce', round(t0, 2))
