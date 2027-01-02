"""Joins, levels and colours the chosen takes and packs them per chapter.
   python assemble.py WORKDIR OUTDIR [chapter ...]   (reads plan.json and takes.json)"""
import sys, os, json, struct, subprocess, collections
import numpy as np
from multiprocessing import Pool
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import finish as F, direct as D

KBPS = os.environ.get('KBPS', '16'); APP = os.environ.get('APP', 'voip')
MOODS = ['calm', 'smile', 'smirk', 'anger', 'stern', 'sorrow', 'worry', 'wonder', 'curious', 'fear', 'surprise', 'warm', 'pain', 'puzzled', 'weary']
FACE = {'warm': 'warm', 'joy': 'smile', 'excite': 'smile', 'triumph': 'smile', 'playful': 'smile', 'wry': 'smirk', 'smug': 'smirk', 'sly': 'smirk',
        'menace': 'anger', 'anger': 'anger', 'annoy': 'stern', 'disgust': 'anger', 'command': 'stern', 'resolve': 'stern', 'solemn': 'stern', 'awe': 'wonder',
        'surprise': 'surprise', 'curious': 'curious', 'think': 'calm', 'confuse': 'puzzled', 'nervous': 'worry', 'fear': 'fear', 'urgent': 'worry',
        'plead': 'sorrow', 'sad': 'sorrow', 'grief': 'sorrow', 'guilt': 'sorrow', 'bitter': 'stern', 'weary': 'weary', 'pain': 'pain', 'tender': 'warm',
        'relief': 'warm', 'hope': 'warm', 'tense': 'stern', 'dread': 'worry', 'cold': 'stern', 'flat': 'calm'}

def mood(segs, kind='say'):
    s = max(segs, key=lambda s: (not s['v'].startswith('Narrator'), sum(map(len, s['parts']))))
    d = s['d']; k = d['k']
    # A stage direction filed under a character is read by the narrator; the lips stay still.
    mute = 'thought' in d.get('m', []) or (s['v'].startswith('Narrator') and kind in ('say', 'opt', 'claim', 'retort'))
    if d['e'] in ('solemn', 'tense', 'cold', 'resolve'): k = max(1, k - 1)
    if d['e'] == 'grief': k = min(3, k + 1)
    return (MOODS.index(FACE[d['e']]) * 4 + k) | (128 if mute else 0)

def uid(cid, i, si, pi): return f'{cid}_{i}_{si}{pi}'

def load(p): return np.frombuffer(subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', p, '-f', 'f32le', '-ar', str(F.SR), '-ac', '1', '-'], capture_output=True, check=True).stdout, np.float32).copy()

def ogg_packets(b):
    i = 0; cur = b''; out = []
    while i < len(b):
        assert b[i:i + 4] == b'OggS'
        n = b[i + 26]; lace = b[i + 27:i + 27 + n]; o = i + 27 + n
        for l in lace:
            cur += b[o:o + l]; o += l
            if l < 255: out.append(cur); cur = b''
        i = o
    return out

def enc(x, kbps=KBPS, app=APP):
    r = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'f32le', '-ar', str(F.SR), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', kbps + 'k', '-vbr', 'on', '-compression_level', '10',
                        '-application', app, '-frame_duration', '60', '-f', 'ogg', '-'], input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
    pk = ogg_packets(r); skip = struct.unpack_from('<H', pk[0], 10)[0]; body = bytearray()
    for p in pk[2:]:
        n = len(p); assert n < 16384
        body += bytes([n]) if n < 128 else bytes([(n & 127) | 128, n >> 7]); body += p
    return bytes(body), skip, round((len(pk) - 2) * 2880 - skip) // 480

def limit(x, ceil=0.89):
    """Look-ahead peak limiter."""
    if np.abs(x).max() <= ceil: return x
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    g = np.minimum(1, ceil / (np.abs(x) + 1e-9)); w = 240
    g = uniform_filter1d(minimum_filter1d(g, 2 * w + 1), w)
    return np.clip(x * g, -ceil, ceil).astype(np.float32)

def finish(x, d, narr, fx=''):
    m = set(d.get('m', [])); t = D.target(d, narr)
    x = F.bp(F.trim(F.squeeze(F.trim(x), 1.1)), lo=60)
    x = F.compress(F.norm(x, -20), -22, 2.0)
    if fx: x = F.colour(x, fx)
    if 'thought' in m and not narr: x = F.colour(x, 'thought')
    x = limit(F.norm(x, -19 + float(np.clip(t['db'], -4, 3))))
    return F.trim(x) if fx or 'thought' in m else x

def gap(s): return np.zeros(int(s * F.SR), np.float32)

def build(cid, l, takes, fx):
    out = []
    for si, s in enumerate(l['segs']):
        ps = [takes.get(uid(cid, l['i'], si, pi)) for pi in range(len(s['parts']))]
        if not all(ps): return None
        x = []
        for p in ps: x += [F.trim(load(p)), gap(0.3)]
        out += [finish(np.concatenate(x[:-1]), s['d'], s['v'].startswith('Narrator'), fx.get(s['v'], '')), gap(0.25)]
    return np.concatenate(out[:-1])

def chapter(a):
    cid, rows, takes, fx, dst = a; head = []; data = []; skip = 312; miss = 0
    for l in rows:
        y = build(cid, l, takes, fx)
        if y is None: miss += 1; continue
        b, skip, cs = enc(y); head.append([l['key'], len(b), cs, mood(l['segs'], l['kind'])]); data.append(b)
    h = json.dumps({'s': skip, 'f': 2880, 'c': head}, separators=(',', ':')).encode()
    with open(os.path.join(dst, cid + '.slv'), 'wb') as f: f.write(b'SLV1' + struct.pack('<I', len(h)) + h + b''.join(data))
    return cid, len(head), miss, sum(map(len, data)), sum(c[2] for c in head) / 100

if __name__ == '__main__':
    W, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
    P = json.load(open(f'{W}/plan.json')); T = json.load(open(f'{W}/takes.json')); C = json.load(open(f'{HERE}/voices.json'))['roles']
    fx = {k: v['fx'] for k, v in C.items() if v.get('fx')}
    by = collections.defaultdict(dict)
    for k, v in T.items(): by[k.rsplit('_', 2)[0]][k] = v
    jobs = [(c, P[c], by[c], fx, dst) for c in (sys.argv[3:] or sorted(P))]
    with Pool() as p: res = p.map(chapter, jobs, chunksize=1)
    n, miss, B, S = (sum(r[i] for r in res) for i in (1, 2, 3, 4))
    print(f'{len(res)} chapters, {n} lines, {miss} missing, {B / 1e6:.1f} MB, {S / 3600:.2f} h, {B * 8 / max(S, 1) / 1000:.1f} kbps')
