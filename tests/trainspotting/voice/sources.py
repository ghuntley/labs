"""Fetches a few sentences each from adult Scottish speakers in Mozilla Common Voice 17 (CC0).
Like the VCTK clips, they are only ingredients for blended timbres. Nothing from them ships.

  python sources.py OUT [shards]
"""
import collections, csv, io, json, os, subprocess, sys, tarfile, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf

OUT = sys.argv[1]; SHARDS = int(sys.argv[2]) if len(sys.argv) > 2 else 12
BASE = 'https://huggingface.co/datasets/fsicoli/common_voice_17_0/resolve/main'
AGE = {'twenties': 25, 'thirties': 35, 'fourties': 45, 'fifties': 55, 'sixties': 65, 'seventies': 75, 'eighties': 85}
SEX = {'male_masculine': 'M', 'female_feminine': 'F'}
SR, PER = 32000, 40000
os.makedirs(OUT, exist_ok=True)
csv.field_size_limit(10 ** 7)


def wanted(r):
    a, t = r['accents'].lower(), r['sentence']
    return r['age'] in AGE and r['gender'] in SEX and a.startswith('scottish english') and not any(k in a for k in ('united states', 'irish', 'india', 'england')) \
        and r['down_votes'] == '0' and 45 < len(t) < 110 and t.isascii() and not any(c.isdigit() for c in t)


by = collections.defaultdict(list)
with urllib.request.urlopen(f'{BASE}/transcript/en/train.tsv') as f:
    for i, r in enumerate(csv.DictReader(io.TextIOWrapper(f, 'utf8'), delimiter='\t', quoting=csv.QUOTE_NONE)):
        if i >= SHARDS * PER: break
        if wanted(r) and len(by[r['client_id']]) < 10: by[r['client_id']].append((i // PER, r))
want = collections.defaultdict(dict)
for c, L in by.items():
    if len(L) >= 6:
        for s, r in L: want[s][r['path']] = r
print(len(by), 'speakers in', len(want), 'shards', flush=True)


def decode(b): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', '-', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], input=b, capture_output=True).stdout, np.float32)


def pull(s):
    W, got = want[s], []
    try:
        with urllib.request.urlopen(f'{BASE}/audio/en/train/en_train_{s}.tar') as f, tarfile.open(fileobj=f, mode='r|', bufsize=1 << 20) as t:
            for m in t:
                r = W.get(os.path.basename(m.name))
                if r: got.append((r, decode(t.extractfile(m).read())))
                if len(got) == len(W): break
    except Exception as e: print('shard', s, e, flush=True)
    print('shard', s, len(got), '/', len(W), flush=True)
    return got


clips = collections.defaultdict(list)
with ThreadPoolExecutor(4) as ex:
    for L in ex.map(pull, sorted(want)):
        for r, a in L:
            if len(a) > SR: clips[r['client_id']].append((r, a))
book = {}
for n, c in enumerate(sorted(clips)):
    name = f'cv{n:02d}'; out, texts = [], []
    for r, a in clips[c]:
        h = SR // 100; e = np.sqrt((a[:len(a) // h * h].reshape(-1, h) ** 2).mean(1)); on = np.where(e > np.percentile(e, 98) * 0.06)[0]
        if not len(on): continue
        seg = a[max(0, on[0] - 8) * h:(on[-1] + 15) * h]
        out += [seg / (np.abs(seg).max() + 1e-9) * 0.7, np.zeros(SR // 4, np.float32)]; texts.append(r['sentence'].strip())
    if len(texts) < 5: continue
    sf.write(f'{OUT}/{name}.flac', np.concatenate(out), SR)
    book[name] = dict(age=AGE[r['age']], sex=SEX[r['gender']], accent='Scottish', region='Common Voice', text=' '.join(texts), n=len(texts))
json.dump(book, open(f'{OUT}/cv.json', 'w'), indent=0)
print(len(book), 'speakers')
