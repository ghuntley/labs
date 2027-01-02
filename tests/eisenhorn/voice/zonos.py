"""The cast's voices live as ZONOS3-Mini speaker embeddings (voices.json). This records each
character reading a short passage, which Fish Audio Drama 3 then takes as that character's voice.

  python zonos.py calibrate [who ...]   measure pitch, arousal and voiceprint into calibration.json
  python zonos.py refs [who ...]        record $WORK/refs/<who>.wav
"""
import base64, glob, io, json, os, sys, time, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests, soundfile as sf
from scipy.signal import resample_poly

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import CAST

HERE = os.path.dirname(os.path.abspath(__file__))
Z = os.environ.get('ZONOS', '/tmp/tts/ZONOS3-Mini')
WORK = os.environ.get('WORK', '/tmp/tts/work')
URL = os.environ.get('ZONOS_URL', 'http://127.0.0.1:1919')
SR = 44100


def read(name):
    p = os.path.join(HERE, name)
    return json.load(open(p)) if os.path.exists(p) else {}


# ------------------------------------------------------------------ voices
DIRS = {}
VOICES = read('voices.json')      # designed speaker embeddings
CAL = read('calibration.json')    # per character: f0, A, mos, spk


def load():
    for d in ['speaker_emotions_mect60k', 'speaker_attributes_mect60k_x10', 'pitch_mect60k_x10', 'voice_quality_mect60k_x10',
              'english_accents_mect60k_x10', 'channel_mect60k_x10', 'speaker_accents_mect60k_x10']:
        for f in glob.glob(f'{Z}/assets/steering/{d}/*.npy'):
            DIRS[os.path.basename(f)[:-4]] = np.load(f).astype(np.float32).ravel()


def unit(v): return v / np.linalg.norm(v)


def unpack(s): return np.frombuffer(base64.b64decode(s), '<f2').astype(np.float32)
def packed(v): return base64.b64encode(np.asarray(v, '<f2').tobytes()).decode()


def steer(e, d):
    n = np.linalg.norm(e); o = e.copy()
    for k, v in d.items(): o = o + v * DIRS[k]
    return (unit(o) * n).astype(np.float32)


_emb = {}
def voice(who):
    if who not in _emb:
        c = CAST[who]
        _emb[who] = steer(unpack(VOICES[c['v']]), {'clean': 1.0, **c['d']})
    return _emb[who]


def b64(e):
    b = io.BytesIO(); np.save(b, e.astype(np.float32)); return base64.b64encode(b.getvalue()).decode()


def gen(req):
    for i in range(3):
        try:
            r = requests.post(URL + '/v2/generate', json=req, timeout=900)
        except requests.ConnectionError:
            if i == 2: raise
            time.sleep(5); continue
        if r.status_code != 200: raise RuntimeError(r.text + ' ' + req['text'])
        return np.frombuffer(r.content, '<f4').copy()


def trim(a, sr=SR):
    h = sr // 100
    n = len(a) // h
    if n < 5: return a
    e = np.sqrt((a[:n * h].reshape(n, h) ** 2).mean(1))
    on = np.where(e > max(e.max() * 0.02, 1e-4))[0]
    if not len(on): return a
    return a[max(0, on[0] - 8) * h:min(len(a), (on[-1] + 25) * h)]



# ------------------------------------------------------------------ calibration
PLAIN = ['The road north is closed for the winter, so we will have to find another way across.',
         'Three ships came through the gate before dawn, and none of them answered our signal.',
         'I have read your report twice now. Tell me what happened in the lower halls.']


def request(emb, text, seed, rate=14.5, **o):
    return dict(text=text, language='en_gb', stream=False, format='pcm', laci=True, speaker_embedding_base64=b64(emb),
                speaker_mode='embedding', seed=seed, condition_values={'speaking_rate': round(rate, 1)}, **o)


def calibrate(who):
    import judge
    f0s, As, S, ms = [], [], [], []
    for i, t in enumerate(PLAIN):
        x = judge.to16(trim(gen(request(voice(who), t, 100 + i))), SR)
        f0s.append(judge.pitch(x)[0]); As.append(judge.emo(x)[0]); S.append(judge.spk(x)); ms.append(judge.mos(x))
    CAL[who] = cal = dict(f0=round(float(np.mean([f for f in f0s if f] or [0])), 1), A=round(float(np.mean(As)), 3), mos=round(float(np.mean(ms)), 2),
                          spk=packed(unit(np.sum(S, 0))))
    print(f"{who:12} f0 {cal['f0']:5.0f} A {cal['A']:.2f} mos {cal['mos']:.2f}", flush=True)
    return cal


# ------------------------------------------------------------------ reference clips
# A question, a statement and a turn of feeling, so the clone has some range to draw on.
REF = 'You want to know what happened that night? Very well. The storm came in off the sea, and by morning half the harbour was gone. I still remember every moment of it.'
FLAT = 'The system is ready. All records have been checked and filed. Please state your request and wait for confirmation.'


def ref_text(who): return FLAT if CAST[who]['v'] == 'x_machine' else REF
def ref_path(who): return os.path.join(WORK, 'refs', who.replace(' ', '_') + '.wav')


def reference(who, takes=3):
    import judge, fx
    out = ref_path(who)
    if os.path.exists(out): return out
    c, cal, text = CAST[who], CAL[who], ref_text(who)
    flat = text == FLAT
    want = unit(unpack(cal['spk']))
    best = None
    for t in range(takes + 3):
        # very deep voices can break up when pushed, so fall back to a plainer reading
        calm = t >= takes
        if calm and (flat or best[3] > cal['mos'] - 0.5): break
        emb = steer(voice(who), {'pitch_range': -1.5 if flat else 0.3 if calm else 1.4})
        ctl = {'expressive.expressive': -8} if flat else {'expressive.expressive': 1.0 if calm else 3.6, 'emotions.interested': 1.0}
        a = trim(gen(request(emb, text, (zlib.crc32(who.encode()) + t * 7919) % 2 ** 31, 14.5 * c['rate'], controls=ctl, max_tokens=400)))
        x = judge.to16(a, SR)
        sim, mos, ident, A = judge.match(text, judge.hear(x)), judge.mos(x), float(judge.spk(x) @ want), judge.emo(x)[0]
        s = min(sim, 0.97) * 8 + min(mos, 4.4) + min(ident, 0.85) * 3 - max(0, A - cal['A'] - 0.15) * 5 - (0 if 6 < len(a) / SR < 16 else 5)
        if best is None or s > best[0]: best = (s, a, sim, mos, ident, A)
    _, a, sim, mos, ident, A = best
    a = fx.norm(fx.trim(resample_poly(a, 80, 147).astype(np.float32)), -20)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    sf.write(out, a, 24000, subtype='PCM_16')
    print(f'{who:12} {len(a) / 24000:4.1f}s sim {sim:.2f} mos {mos:.2f} id {ident:.2f} dA {A - cal["A"]:+.2f}', flush=True)
    return out


if __name__ == '__main__':
    load()
    who = sys.argv[2:] or list(CAST)
    with ThreadPoolExecutor(int(os.environ.get('PAR', 8))) as ex:
        list(ex.map(calibrate if sys.argv[1] == 'calibrate' else reference, who))
    if sys.argv[1] == 'calibrate': json.dump(CAL, open(os.path.join(HERE, 'calibration.json'), 'w'), separators=(',', ':'))
