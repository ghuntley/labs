"""Bakes irradiance volumes, lamp visibility and reflection probes for the interiors that keep generated geometry.
  node tests/blindsight/light/capture.mjs /tmp/bs/work/cap <ids...>
  python tests/blindsight/light/relight.py [/tmp/bs/work/cap] [ids...]
Writes games/blindsight/assets/light/ and js/gfx/light/places.js.
"""
import os, sys, json, glob, math, subprocess
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy import ndimage
import bake as BK, scene as SC, tracer as T
from scene import bsgeo, OUT, WORK, LUM, col, norm, r3

SHARE = {'theseus.ben': 'theseus.default', 'theseus.rorschach': 'theseus.default'}
IDS = ['theseus.default', 'theseus.wake', 'theseus.close', 'theseus.night', 'theseus.alarm', 'flat.day', 'flat.night', 'heaven.ward', 'home.default', 'lounge.default',
       'lounge.qubit', 'pens.default', 'pod.default', 'shuttle.default', 'studio.default', 'studio.night', 'tent.dark', 'tent.sarasti', 'tent.siri', 'cell.default']
# target: mean irradiance after exposure. focus: how much lamps throw downward. amb: floor of fill. sat: lamp saturation.
LOOK = {
    'theseus': dict(target=0.6, focus=0.65, amb=0.008, sat=0.75, emit=0.5, probes=14000, cell=0.7),
    'theseus.wake': dict(target=0.65, sat=0.8),
    'theseus.night': dict(target=0.45, sat=0.7, amb=0.012),
    'theseus.alarm': dict(target=0.5, sat=0.8, amb=0.012),
    'theseus.close': dict(),
    'flat.day': dict(target=1.2, focus=0.2, amb=0.06, emit=1.5),
    'flat.night': dict(target=0.55, focus=0.3, amb=0.02, emit=0.6),
    'heaven.ward': dict(target=1.8, focus=0.4, amb=0.08),
    'home': dict(target=1.1, focus=0.3, amb=0.03, emit=1.2),
    'lounge': dict(target=0.55, focus=0.5, amb=0.015, sat=0.8, emit=0.5),
    'pens': dict(target=0.55, focus=0.6, amb=0.015, emit=0.5),
    'pod': dict(target=1.1, focus=0.2, amb=0.03),
    'shuttle': dict(target=0.8, focus=0.4, amb=0.02),
    'studio': dict(target=1.3, focus=0.2, amb=0.06, emit=1.5),
    'studio.night': dict(target=0.55, amb=0.02, emit=0.6),
    'tent': dict(target=0.8, focus=0.3, amb=0.03),
    'tent.dark': dict(target=0.4, amb=0.015),
    'tent.sarasti': dict(target=0.5, face=1.8, amb=0.012, sat=0.9),
    'cell': dict(target=0.6, focus=0.8, amb=0.01),
}


def load(d, id):
    m = json.load(open(f'{d}/{id}.json')); raw = open(f'{d}/{id}.raw', 'rb').read(); o = 0; out = []
    def take(n, w, t='<f4'):
        nonlocal o; a = np.frombuffer(raw, t, n * w, o).reshape(n, w); o += n * w * 4; return a
    for g in m['groups']:
        P, N, UV, C = take(g['nv'], 3), take(g['nv'], 3), take(g['nv'], 2), take(g['nv'], 3); I = take(g['ni'] // 3, 3, '<u4')
        out.append((g['name'], bsgeo.Mesh(P, I, g['name'], nrm=N, uv=UV, col=np.c_[np.clip(C, 0, 1), np.ones(len(C))])))
    return m, out


def build(d, id):
    m, meshes = load(d, id); st, look = id.split('.'); K = {'target': 0.4, 'focus': 0.4, 'amb': 0.02, 'sat': 0.9, 'emit': 0.7, 'probes': 5000, 'cell': 0.45, **LOOK.get(st, {}), **LOOK.get(id, {})}
    env = SC.look_of(id); b = m['bounds']; S = bsgeo.Scene(id)
    for n, mesh in meshes:
        if n == 'glass': continue
        S.add(mesh, n, lit='volume')
    top = m.get('ceil') or 3
    box = [b['x0'], 0, b['z0'], b['x1'], top, b['z1']]
    if st == 'theseus': box = [-8, 0, -44.5, 8, 15, 46]
    if st == 'tent': box = [-3.1, 0, -3.1, 3.1, 3, 3.1]
    if st == 'pod': box = [-1.4, -0.1, -2.2, 1.4, 2.5, 1.9]
    for r in m.get('rooms') or []:
        box = [min(box[0], r['x0']), 0, min(box[2], r['z0']), max(box[3], r['x1']), max(box[4], r.get('h') or 0), max(box[5], r['z1'])]
    S.d['bounds'] = box
    lk = env.get('lightK', 1)
    for i, l in enumerate(m['lights']):
        c = col(l['color']); g = float(c @ LUM); c = np.maximum(g + (c - g) * K['sat'], 0)
        kw = dict(range=l['range'] * 1.15, radius=0.18, clear=0.35, near=0.6, id=f'l{i}')
        f = K['focus'] if l['y'] > 1.9 else 0; gain = 1.6
        if st == 'theseus' and l['y'] > 10: gain, f = 0.5, 0.3; kw.update(radius=1.5, near=4.0)
        elif st == 'theseus' and l['y'] > 4: kw.update(radius=0.4, near=1.2)
        if f: kw.update(dir=(0, -1, 0), focus=f)
        if l.get('flicker'): kw.update(group='flicker', flicker={'depth': 0.6, 'hz': 2.5})
        elif l.get('pulse'): kw.update(group='pulse', pulse={'depth': 0.55, 'hz': 0.8})
        S.light('point', (l['x'], l['y'], l['z']), list(map(float, c)), l['i'] * lk * gain, **kw)
    for e in m['extras']:
        if e['k'] == 'shaft' and st != 'theseus' and st != 'cell':
            a = np.array([e['x'], e['y'], e['z']]); t = np.array([e['tx'], e['ty'], e['tz']]); dd = norm(t - a)
            S.light('spot', a - dd * 0.0 + np.array([dd[0], 0, dd[2]]) * 0.3, list(map(float, col(e['color']))), 60 * e['a'] / 0.08 * (1 if K['target'] > 0.45 else 0.15), dir=list(dd), angle=0.35, penumbra=0.6, range=12, radius=0.3, clear=0.5, near=1.0, visible=False)
        if e['k'] == 'screen':
            dd = (math.sin(e['ry']), 0, math.cos(e['ry']))
            S.light('area', (e['x'], e['y'], e['z']), list(map(float, col(e['color']))), 1.2, dir=dd, size=(e['w'], e['h']), range=6, twoSided=True, visible=False)
    if st == 'theseus':
        ben = look in ('close', 'ben', 'rorschach')
        c = [1.0, 0.35, 0.3] if ben else [0.5, 0.6, 0.9]
        S.light('area', (0, 3.6, -41.5), c, 1.6 if ben else 0.8, dir=(0, -0.8, 0.6), size=(5, 5), range=10, visible=False, clear=0.5)
        S.sky(zenith=[x * 0.08 for x in c], horizon=[x * 0.06 for x in c], ground=[0.01, 0.01, 0.015])
        for p, bx in [((0, 1.6, -40), [-4.4, 0, -44.4, 4.4, 4.4, -35.6]), ((0, 1.6, -32.8), [-3.5, 0, -35.5, 3.5, 3.2, -30]), ((0, 1.6, -23), [-3.3, 0, -30, 3.3, 3.4, -16]),
                      ((1.5, 2.2, -6), [-8, 0, -14, 8, 15, 14]), ((-1, 2.2, 7), [-8, 0, -14, 8, 15, 14]), ((0, 1.5, 20), [-1.6, 0, 14, 1.6, 3.2, 34]), ((0.5, 1.8, 40), [-5.5, 0, 34, 5.5, 4.6, 46])]:
            S.probe(p, bx)
    elif st == 'pod':
        S.light('area', (0, 1.2, -2.1), [0.6, 0.75, 1.0], 2.0, dir=(0, 0, 1), size=(1.2, 1.2), range=6, visible=False); S.probe((0, 1.3, 0.3), [-1.5, -0.2, -2.3, 1.5, 2.6, 2])
    elif st == 'tent': S.probe((0, 1.4, 0.3), [-3, 0, -3, 3, 3, 3])
    else: S.probe(((b['x0'] + b['x1']) / 2 + 0.3, 1.6, (b['z0'] + b['z1']) / 2 + 0.3), box)
    hc = col(env.get('hemiC', 0x808080)); hc = hc / max(float(hc @ LUM), 1e-3)
    S.d['bake'] = dict(volumeOnly=True, cell=K['cell'], maxProbes=K['probes'], emit=K['emit'], exposure='auto', target=K['target'], exposureRange=(0.2, 12), knee=6,
                       ambient=list(map(float, hc * K['amb'])), bounce=1.1, reflectionSize=128, layout=id)
    return S, K


def run(d, id, Q):
    S, K = build(d, id); BK.prepare(S, Q); V = SC.variant(S, 'default')
    job = BK.Job(S, V, Q, OUT); job.volume(); job.exposure(); job.group_share()
    n = len(job.src); vis = job.B.vis(job.sp, list(range(n)), 16)
    # lamps share four visibility channels; neighbours take different ones
    P = np.array([l['pos'] for l in job.src]); R = np.array([r[7] for r in job.L[:n]]); ch = np.full(n, -1)
    for i in np.argsort([-l['intensity'] for l in job.src]):
        cost = np.zeros(4)
        for j in range(n):
            if ch[j] >= 0: cost[ch[j]] += max(0, (R[i] + R[j]) * 0.6 - np.linalg.norm(P[i] - P[j])) + 0.01
        ch[i] = int(cost.argmin())
    C = np.ones((len(vis), 4), np.float32); W = np.zeros((len(vis), 4))
    for i in range(n):
        w = np.where(vis[:, i] >= 0, job.src[i]['intensity'] / (1 + ((job.gp - P[i]) ** 2).sum(1)), 0)
        take = w > W[:, ch[i]]; C[take, ch[i]] = vis[take, i]; W[take, ch[i]] = w[take]
    C = BK.fix_invalid(job.gp, np.zeros_like(job.gp), C, job.bad)
    shp = (int(job.dims[2]), int(job.dims[1]), int(job.dims[0]))
    C = ndimage.gaussian_filter(C.reshape(*shp, 4), (0.5, 0.5, 0.5, 0)).reshape(-1, 4)
    lamps = []
    for i in range(n):
        r = list(job.L[i])
        if r[0] != 0: continue
        r[4:7] = [c * job.X for c in r[4:7]]; k = SC.key_record(r, job.src[i]); k['ch'] = int(ch[i]); lamps.append(k)
    job.o = {**job.o, 'runtime': {'faceGain': 1.5 * K['face']} if 'face' in K else {}}
    os.makedirs(f'{OUT}/light', exist_ok=True); base = f'{OUT}/light/{id}'
    orig = BK.Pack.save
    def save(pk, name):
        pk.meta['lamps'] = lamps; pk.meta['hybrid'] = 1; pk.add('vv', BK.delta8(BK.u8(C))); orig(pk, name)
    BK.Pack.save = save
    try: BK.write(job, {'vp': np.zeros((0, 3)), 'vmap': {}}, base, f'light/{id}')
    finally: BK.Pack.save = orig


def index():
    have = sorted(os.path.basename(f)[:-8] for f in glob.glob(f'{OUT}/light/*.lit.bin'))
    m = {i: i for i in have}; m.update({k: v for k, v in SHARE.items() if v in have})
    open(f'{SC.GAME}/js/gfx/light/places.js', 'w').write('// Written by tests/blindsight/light/relight.py: generated interiors with baked light.\nexport const PLACES = ' + json.dumps(m, indent=0).replace('\n', ' ') + ';\n')


if __name__ == '__main__':
    a = sys.argv[1:]; d = a[0] if a else f'{WORK}/cap'; ids = a[1:] or IDS
    miss = [i for i in ids if not os.path.exists(f'{d}/{i}.json')]
    if miss: subprocess.run(['node', os.path.join(SC.HERE, 'capture.mjs'), d, *miss], check=True)
    Q = {**BK.QUALITY['final'], 'vspp': 256, 'rspp': 16}
    for i in ids: run(d, i, Q)
    index()
