"""Builds every effect, held sound, ambience and band sample into games/spaceballs/assets/audio/.
python3 tests/spaceballs/audio/build_sfx.py        (SF2=... WORK=/tmp/sbsfx, recordings cached in $WORK/src)
Writes bank.json, which manifest.mjs turns into js/audio/bank.js."""
import os, sys, json, zlib, subprocess, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy.signal import resample_poly
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dsp, sfx, beds, score as S
from dsp import SR, N

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../../games/spaceballs/assets/audio'))
SF2 = os.environ.get('SF2', '/usr/share/sounds/sf2/FluidR3_GM.sf2')
WORK = os.environ.get('WORK', '/tmp/sbsfx')
SRC = json.load(open(os.path.join(HERE, 'sources.json')))
S.CHECK = False
os.makedirs(f'{WORK}/src', exist_ok=True)
cache, used = {}, set()


def REC(i):
    i = str(i); used.add(i)
    if i not in cache:
        f = f'{WORK}/src/{i}.mp3'
        if not os.path.exists(f):
            req = urllib.request.Request(f"https://cdn.freesound.org/previews/{SRC[i]['src']}-hq.mp3", headers={'User-Agent': 'Mozilla/5.0'})
            open(f, 'wb').write(urllib.request.urlopen(req).read())
        cache[i] = dsp.load(f)
    return cache[i]


count = [0]
def ORCH(build, secs, bpm=120):
    s = S.Score(bpm, int(secs * bpm / 60 / 4) + 2); build(s); count[0] += 1
    x = s.render(SF2, WORK, f'o{count[0]}', 1, 0, 1, .6).mean(1)
    x = resample_poly(x, 320, 441)[:N(secs)]
    return dsp.fade(dsp.trim(x, .002), .001, min(.4, secs / 4))
sfx.REC, sfx.ORCH = REC, ORCH


def enc(x, kbps):
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-id3v2_version', '0', '-f', 'mp3', '-'], input=np.asarray(x, np.float32).tobytes(), check=True, capture_output=True).stdout


class Pack:
    """Separately encoded clips laid end to end, so each can be decoded on its own."""
    def __init__(s, name, kbps=48): s.name, s.kbps, s.jobs, s.refs = name, kbps, [], []
    def add(s, x, loop=False):
        pad = N(.1) if loop else 0
        s.jobs.append(np.concatenate([x[-pad:], x, x[:pad]]) if loop else x); ref = [0, 0, round(len(x) / SR, 4)]; s.refs.append(ref); return ref
    def write(s):
        with ThreadPoolExecutor(8) as ex: blobs = list(ex.map(lambda x: enc(x, s.kbps), s.jobs))
        at = 0
        for r, b in zip(s.refs, blobs): r[0], r[1] = at, len(b); at += len(b)
        open(f'{OUT}/{s.name}.mp3', 'wb').write(b''.join(blobs)); print(s.name, len(blobs), 'clips', at // 1024, 'KB', flush=True)


CROWD = {'laugh', 'chuckle', 'applause', 'cheer', 'aww', 'gasp', 'boo', 'ooh', 'crickets'}
packs = {k: Pack(k, b) for k, b in (('fx', 48), ('crowd', 48), ('loops', 40), ('band', 48))}
meta = {'fx': {}, 'loops': {}, 'amb': {}, 'band': {}}

for name, F in sfx.FX.items():
    pk = packs['crowd' if name in CROWD else 'fx']; clips = []
    for v in range(F['n']):
        dsp.seed(zlib.crc32(name.encode()) + v)
        x = np.asarray(F['fn'](v), float)
        assert np.isfinite(x).all() and np.abs(x).max() > 1e-6, name
        x = dsp.trim(x, .004); x = dsp.fade(dsp.master(x, F['db']), .001, min(.05, len(x) / SR / 5))
        clips.append(pk.add(x))
    meta['fx'][name] = {'p': pk.name, 'c': clips, **{k: F[k] for k in ('vary', 'cap', 'gap', 'duck', 'pri')}}

for name, (fn, db) in beds.LOOPS.items():
    dsp.seed(zlib.crc32(name.encode())); meta['loops'][name] = packs['loops'].add(dsp.master(fn(), db), True)

# Drums and notes for the live band. Pitched instruments are sampled once an octave.
KIT = {'kick': 'k', 'snare': 's', 'hat': 'h', 'ohat': 'oh', 'ride': 'rd', 'crash': 'cr', 'clap': 'clap', 'tom': 'ft', 'tom2': 'mt', 'rim': 'rim', 'tamb': 'tamb', 'shaker': 'shk', 'block': 'wb', 'block2': 'wb2', 'conga': 'oc'}
for k, d in KIT.items():
    meta['band'][k] = packs['band'].add(dsp.master(ORCH(lambda s: s.hit(d, 0, 110), 1.2 if k == 'crash' else .5), -16))
for inst, notes, d in (('bass', (36, 48), .5), ('upright', (36, 48), .5), ('piano', (48, 60, 72), .9), ('pizz', (48, 60, 72), .5), ('marimba', (60, 72), .5), ('brass', (55, 67), .4),
                       ('strings', (48, 60, 72), 1.6), ('church', (48, 60, 72), 1.6), ('timp', (43,), 1.0), ('tuba', (36,), .5), ('synbass', (36, 48), .4), ('epiano', (60, 72), .8)):
    prog = {'bass': 'finger'}.get(inst, inst); meta['band'][inst] = []
    for m in notes:
        def b(s, m=m, prog=prog, d=d): s.inst('i', prog, 120, 0, 30); s.n('i', 0, d * 2 * .8, m, 100, 0)
        meta['band'][inst].append([m, packs['band'].add(dsp.master(ORCH(b, d), -16))])

for p in packs.values(): p.write()

for name, (fn, db) in beds.AMB.items():
    dsp.seed(zlib.crc32(name.encode())); x = dsp.master(fn(), db); pad = N(.25)
    dsp.mp3(f'{OUT}/amb/{name}.mp3', np.concatenate([x[-pad:], x, x[:pad]]), 40); meta['amb'][name] = round(len(x) / SR, 4)
    print('amb', name, flush=True)

json.dump(meta, open(os.path.join(HERE, 'bank.json'), 'w'), separators=(',', ':'))
missing = set(SRC) - used
if missing: print('unused sources:', sorted(missing))
