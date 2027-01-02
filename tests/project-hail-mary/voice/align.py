"""Finds when each word of a character's line is spoken, for lip sync (js/gfx/lips.js).

  STUDIO=dir python align.py        after `produce.py pack`; needs the recogniser from setup.sh and ffmpeg

Writes assets/cast/lips.bin: for every line spoken by a person, the start and length of each word
of the written text in 20 ms steps, and a hint for how the body should carry the line.
"""
import difflib, hashlib, json, os, re, subprocess, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '../art'))
import listen as L
from produce import plan, GAME
from lexicon import spoken
from pack import Pack

CACHE = os.environ.get('ALIGN_CACHE', '/tmp/hm/align'); os.makedirs(CACHE, exist_ok=True)
SILENT = {'narr', 'rocky', 'comp', 'kid', 'kids', 'think'}
# how the body carries a line: 1 laugh, 2 sigh, 3 whisper, 4 shout, 5 silent (thought), 6 gasp
HINTS = [(1, r'laugh|chuckl|giggl|cackl'), (2, r'\bsigh|exhal'), (6, r'gasp'), (3, r'whisper|hush|murmur|under (his|her) breath'), (4, r'shout|yell|bellow|scream|roar')]


def index():
    out = {}
    for m in re.finditer(r'^  (\w+): (\{.*\}),$', open(f'{GAME}/js/voice-index.js').read(), re.M):
        for k, e in json.loads(m[2]).items(): out[k] = (m[1], *e)
    return out


def pcm(b): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'quiet', '-i', 'pipe:0', '-f', 'f32le', '-ac', '1', '-ar', '16000', 'pipe:1'], input=b, capture_output=True).stdout, np.float32).copy()
def norm(w): return re.sub(r"[^a-z]", '', w.lower())


def written(text):
    """The words js/gfx/lips.js splits a line into."""
    return [w for w in text.split() if re.search(r'[A-Za-z0-9]', w)]


def align(text, heard, dur):
    W = written(text)
    # spoken pieces, each owned by a written word
    P, own = [], []
    for i, w in enumerate(W):
        for p in re.split(r'[\s\-—–/]+', spoken(w)):
            if norm(p): P.append(norm(p)); own.append(i)
    H = []
    for w, a, b in heard:
        ps = [norm(p) for p in re.split(r'[\s\-—–/]+', spoken(w)) if norm(p)]
        for j, p in enumerate(ps): H.append((p, a + (b - a) * j / len(ps), a + (b - a) * (j + 1) / len(ps)))
    T = [None] * len(P)
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, P, [h[0] for h in H], autojunk=False).get_opcodes():
        if op == 'equal':
            for k in range(i2 - i1): T[i1 + k] = H[j1 + k][1:]
        elif op == 'replace':
            a, b = H[j1][1], H[j2 - 1][2]; n = i2 - i1
            for k in range(n): T[i1 + k] = (a + (b - a) * k / n, a + (b - a) * (k + 1) / n)
    if not any(T): return None
    # fill gaps between known neighbours
    i = 0
    while i < len(T):
        if T[i]: i += 1; continue
        j = i
        while j < len(T) and not T[j]: j += 1
        a = T[i - 1][1] if i else max(0, T[j][0] - 0.3 * (j - i)); b = T[j][0] if j < len(T) else min(dur, a + 0.3 * (j - i))
        b = max(b, a + 0.06 * (j - i))
        for k in range(i, j): T[k] = (a + (b - a) * (k - i) / (j - i), a + (b - a) * (k - i + 1) / (j - i))
        i = j
    out = [None] * len(W)
    for (a, b), o in zip(T, own): out[o] = (min(a, out[o][0]), max(b, out[o][1])) if out[o] else (a, b)
    last = 0
    for i in range(len(W)):
        if not out[i]: out[i] = (last, last + 0.05)
        last = out[i][1]
    # a word runs on until the next unless there is a real pause
    for i in range(len(W) - 1):
        a, b = out[i]; n = out[i + 1][0]
        if n - b < 0.25: out[i] = (a, max(a + 0.04, n))
        else: out[i] = (a, b + 0.1)
    return out


def hear(x):
    """Words with their times; each end is pulled back to where the sound stops."""
    n = len(x) // 320; e = np.sqrt((x[:n * 320].reshape(n, 320) ** 2).mean(1)) if n else np.zeros(1)
    on = e > max(np.percentile(e, 95) * 0.08, 1e-4); out = []
    for w, a, b in L.hear(x, times=True)[1]:
        i, j = int(a * 50), min(n, int(b * 50))
        while j > i + 4 and not on[j - 1]: j -= 1
        out.append([w, round(a, 3), round(max(a + 0.06, j / 50), 3)])
    return out


def main():
    idx = index(); packs = {}; meta = {}; blob = bytearray(); miss = 0
    for l in plan():
        k = l['key']
        if l['who'] in SILENT or k not in idx: continue
        ch, off, n, ms, _ = idx[k]
        if ch not in packs: packs[ch] = open(f'{GAME}/assets/voice/{ch}.bin', 'rb').read()
        b = packs[ch][off:off + n]; cf = f"{CACHE}/{hashlib.sha1(b).hexdigest()}.json"
        if os.path.exists(cf): heard = json.load(open(cf))
        else:
            heard = hear(pcm(b)); json.dump(heard, open(cf, 'w'))
        d = ' '.join([l['dir'], l.get('cue') or ''] + [t for _, t in l['turns']]).lower()
        hint = 5 if 'thought' in l['flags'] else next((h for h, rx in HINTS if re.search(rx, d)), 0)
        if 'hush' in l['flags'] and not hint: hint = 3
        T = align(l['text'], heard, ms / 1000) if heard else None
        if not T: miss += 1; T = []
        meta[k] = [len(blob) // 4, len(T), hint]
        for a, e in T: blob += np.array([round(a * 50), max(1, round((e - a) * 50))], '<u2').tobytes()
    pk = Pack(lines=meta); pk.add('w', np.frombuffer(bytes(blob), '<u2'))
    print(len(meta), 'lines,', miss, 'unaligned'); pk.save(os.path.join(GAME, 'assets/cast/lips.bin'))


if __name__ == '__main__': main()
