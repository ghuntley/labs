"""Builds the crowds in games/dark-city/assets/crowd from the cast's kit and the performer's motion.
   sh setup.sh            once
   python build.py [ranks] [street] [prev]      prev writes contact sheets to $DC_WORK"""
import sys, os, json, subprocess, time
import numpy as np
from multiprocessing import get_context
from geo import *
from source import *
from bake import *
from figure import *
from out import Writer
from proxy import jat

KIT = json.load(open(f'{CAST}/kit.json'))
PREV = 'prev' in sys.argv


def extract(name, people):
    d = f'{WORK}/{name}'; os.makedirs(d, exist_ok=True)
    json.dump({'people': people}, open(f'{d}/job.json', 'w'))
    subprocess.run(['node', f'{HERE}/extract.mjs', f'{d}/job.json', d], check=True)
    return [f'{d}/{n}' for n in json.load(open(f'{d}/index.json'))]


def run(fn, jobs):
    n = min(len(jobs), int(os.environ.get('JOBS', os.cpu_count() or 2)))
    if n <= 1: return [fn(j) for j in jobs]
    with get_context('fork').Pool(n) as p: return p.map(fn, jobs, chunksize=1)


def sheet(f, path, M=None, gain=1.):
    rows = []
    for m in f.lods:
        if m is None: continue
        L = Look(m, f.maps); r = [shoot(L, [0, .95, 0], 1., y, gain=gain, W=200, H=400) for y in (.4, 2.5)]
        if M is not None:
            P, N = deform(m.V, m.N, m['W'], M); r.append(shoot(Look(m, f.maps, P, N), [0, .95, 0], 1., 1.1, gain=gain, W=200, H=400))
        hy = m.V[:, 1].max() - .17; r.append(shoot(L, [0, hy, .03], .22, .4, gain=gain, W=400, H=400))
        rows.append(np.concatenate(r, 1))
    save(np.concatenate(rows, 0), path)




# ---------------------------------------------------------------- the assembly
RANK_BONES = ['fixed', 'hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'upperArmL', 'foreArmL', 'upperArmR', 'foreArmR', 'thighL', 'thighR', 'skirt']
RANK_TO = {'shin.*|foot.*|toe.*': 'fixed', r'c\d': {'skirt': .6, 'hips': .4}, r'c\db': 'skirt'}
RANK_LODS = [
    dict(kind='cut', head=2000, body=3000, hands=300),
    dict(kind='cut', head=600, body=900, hands=80),
    dict(kind='proxy', robe=True, tex=.4, head=(12, 7), trunk=(12, 12), arm=(6, 5)),
    dict(kind='proxy', robe=True, tex=.25, head=(7, 4), trunk=(7, 6), arm=(3, 3)),
]


def rank_people():
    C, F = KIT['cast'], KIT['faces']
    adult = [i for i, d in C.items() if d.get('alien') and F[d['face']]['fr'] == 'm']
    folk = [i for i in adult if i.startswith('stranger')] or [i for i in adult if not C[i].get('hero')] or adult
    others = [i for i in adult if i not in folk and not C[i].get('hero')]
    coats = [w for w in KIT['wear'] if w.startswith('m_carapace')]
    ids = (folk + others)[:4]
    while len(ids) < 4: ids.append(ids[len(ids) % len(ids)])
    looks = [dict(girth=0., mood='cold'), dict(girth=.45, mood='stern', moodK=.6, t0=1.5, chin=.04), dict(girth=-.4, mood='cold', chin=-.06, t0=3.), dict(girth=.15, mood='stern', moodK=.8, stoop=.05, t0=5.)]
    out = []
    for i, (cid, L) in enumerate(zip(ids, looks)):
        L = dict(L); clip = dict(name='bow', clip='still', bow=dict(depth=.85), n=9, loop=False)
        for k in ('chin', 'stoop', 't0'):
            if k in L: clip[k] = L.pop(k)
        own = C[cid]['wear'][0][0]
        spec = dict(id=cid, name=f'r{i}', bare=True, clips=[clip], **L)
        if coats and i < 3: spec['coat'] = coats[(i + 1) % len(coats)] if own in coats else own
        out.append(spec)
    return out


def rank_grade(f, maps):
    c = maps.c; sk = c['skin'][..., None]; cloth = (1 - sk) * (1 - c['eye'][..., None])
    # black leather that still shows its cut in a dark hall
    c['col'] = c['col'] * (1 + cloth * 1.8)
    # worn leather: polished in patches, dull in the creases
    P = c['P']; wear = noise3(P * 9, 1) * .6 + noise3(P * 31, 2) * .4
    c['rough'] = np.where(c['skin'] > .5, c['rough'], np.clip(c['rough'] * .95 + wear * .07 + (1 - c['ao']) * .15, .25, .9))
    c['xy'] = c['xy'] * mix(.75, 1., c['skin'])[..., None]
    # the throat sinks into the shadow of the collar
    S = f.S; chin = (f.base[S.B['head']] @ np.array([*S.face['mouth'], 1.]))[1] - .045
    k = sstep(chin - .035, chin + .005, c['P'][..., 1])
    c['col'] = c['col'] * mix(1., mix(.06, 1., k), c['skin'])[..., None]
    c['ao'] = c['ao'] * mix(1., mix(.3, 1., k), c['skin'])
    c['skin'] = c['skin'] * sstep(.2, .7, k)


def rank_one(path):
    S = Source(path); rig = Rig(S, RANK_BONES, RANK_TO); F = S.frames('bow')
    # tall collars come down a little, so that faces stay in view
    mouth = S.face['mouth'][1]; y = S.P0[:S.nc, 1]; lim = mouth - .07
    S.P0[:S.nc, 1] = np.where(y > lim, lim + (y - lim) * .6, y)
    f = Figure(S, rig, F[0], [F[-1]], dict(headTex=3.2, grade=rank_grade, tex={'trousers|shoes': .6}))
    f.build(RANK_LODS, 1024)

    def skirt(F, inv):
        h = S.B['hips']; p = np.array([*S.meta['joints'][h], 1.]); out = np.tile(np.eye(4), (len(F), 1, 1))
        out[:, :3, 3] = ((F[:, h] @ p[:, None])[..., 0] - F[0, h] @ p)[:, :3]; return out
    M = rig.mats(F, F[0], {'skirt': skirt})
    if PREV: sheet(f, f'{WORK}/{S.meta["name"]}.jpg', M[-1], 1.3)
    meta = dict(neck=[round(float(x), 4) for x in jat(S, 'head', F[0])], top=round(float(f.lods[0].V[:, 1].max()), 3))
    print(S.meta['name'], S.meta['id'], [len(m.T) for m in f.lods], f'{f.density:.0f} px/m', flush=True)
    return Lite(f), M, meta


class Lite:
    """What the writer needs of a figure."""
    def __init__(self, f):
        self.lods, self.maps, self.S = f.lods, f.maps, Holder(f.S.meta)


class Holder:
    def __init__(self, meta): self.meta = meta


def ranks():
    res = run(rank_one, extract('ranks', rank_people()))
    w = Writer('ranks', RANK_BONES, 2, 2, 1024)
    for f, M, meta in res: w.figure(f, [('bow', M, dict(loop=0))], meta)
    w.save(q=(86, 84, 80), half=(1, 1, 1))


if __name__ == '__main__':
    todo = [a for a in sys.argv[1:] if a != 'prev'] or ['ranks']
    for t in todo:
        t0 = time.time(); globals()[t](); print(t, f'{time.time() - t0:.0f}s')
