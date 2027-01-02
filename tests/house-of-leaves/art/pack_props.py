# Packs every prop into one quantised bundle plus a shared texture atlas.
import os, sys, json, glob
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from pack import Pack, OUT, HERE
from kitlist import PH, CELLS, ATLAS, RESCALE, PICS, PICS_Y
import foliage

SRC = os.environ.get('HOL_PROPS', '/tmp/hol/props'); PHD = os.environ.get('HOL_PH', '/tmp/hol/ph')
A = np.zeros((ATLAS, ATLAS, 4), np.float32); N = np.zeros((ATLAS, ATLAS, 3), np.float32); N[...] = (.5, .5, .8)
occ = np.zeros((ATLAS // 32, ATLAS // 32), bool); occ[:16] = True
occ[PICS_Y // 32:] = True
A[PICS_Y:, :, :3] = np.asarray(Image.open(os.path.join(HERE, 'pictures.webp')).convert('RGB'), np.float32) / 255; A[PICS_Y:, :, 3] = 1
for k, (x, y, w, h) in PICS.items(): N[PICS_Y + y:PICS_Y + y + h, x:x + w, 2] = {'p': 0.35, 'h': 0.3, 'n': 0.45, 'c': 0.15, 'l': 0.5}.get(k[0], 0.9)

def bleed(c):
    clear = c[..., 3] < 0.3
    if clear.any() and not clear.all():
        ix = distance_transform_edt(clear, return_distances=False, return_indices=True); c = c.copy(); c[..., :3] = c[ix[0], ix[1], :3]
    return c
for i, k in enumerate(CELLS):
    x, y = (i % 8) * 256, (i // 8) * 256; c = np.asarray(foliage.paint(k)).astype(np.float32) / 255
    c[..., 3] = np.clip(c[..., 3] * 1.3, 0, 1); A[y:y + 256, x:x + 256] = bleed(c)

def alloc(n):
    u = n // 32
    for y in range(16, 64 - u + 1):
        for x in range(64 - u + 1):
            if not occ[y:y + u, x:x + u].any(): occ[y:y + u, x:x + u] = True; return x * 32, y * 32
    raise SystemExit('atlas full')
def load(p, n, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((n, n), Image.LANCZOS)).astype(np.float32) / 255

props = {}
for f in sorted(glob.glob(SRC + '/*.npz')):
    d = dict(np.load(f)); d['meta'] = json.loads(str(d['meta'])); props[os.path.basename(f)[:-4]] = d

for name in sorted(PH, key=lambda k: -PH[k][2]):
    d = np.load(f'{PHD}/{name}.npz'); info = json.loads(str(d['info'])); alpha = str(d['alpha'])
    P = d['P'] * RESCALE.get(name, 1); UV = d['UV'].copy(); MI = d['MI']; I = d['I'].reshape(-1, 3)
    MT = np.zeros((len(P), 4), np.uint8); MT[:, 0] = 250; MT[:, 1] = 150
    C = np.full((len(P), 4), 180, np.uint8); C[:, 3] = 0; cut = np.zeros(len(P), bool)
    for mi, m in enumerate(info):
        sel = MI == mi; n = PH[name][2] if mi == 0 else max(64, PH[name][2] // 2 // 32 * 32)
        if not m['c']:
            MT[sel, 0] = 255; C[sel, :3] = np.sqrt(np.array(m['col'][:3])) * 255; MT[sel, 3] = 90 if 'lamp' in m['name'] else 0; continue
        x, y = alloc(n); c = np.ones((n, n, 4), np.float32); c[..., :3] = load(m['c'], n)
        if m['mode'] == 'MASK' and alpha: c[..., 3] = load(alpha, n, 'L'); c = bleed(c); cut |= sel; MT[sel, 0] = 251
        A[y:y + n, x:x + n] = c
        if m['n']: N[y:y + n, x:x + n, :2] = load(m['n'], n)[..., :2]
        if m['r']:
            r = load(m['r'], n); single = 'rough' in os.path.basename(m['r'])
            N[y:y + n, x:x + n, 2] = r[..., 1]
            if not single: MT[sel, 2] = int(np.clip(r[..., 2].mean() * m['metal'], 0, 1) * 200)
        else: N[y:y + n, x:x + n, 2] = m['rough']
        if 'bulb' in m['name']: MT[sel, 3] = 110
        u = UV[sel]; u = np.where((u < -0.01) | (u > 1.01), u % 1, u)
        UV[sel] = (np.clip(u, 0, 1) * (n - 4) + [x + 2, y + 2]) / ATLAS
    isc = cut[I[:, 0]]
    meta = {'wall': 1} if name in ('frame', 'frame2', 'lifebuoy') else {'hang': 1} if name == 'chandelier' else {}
    if name == 'chandelier': P = P - [0, P[:, 1].max(), 0]
    props[name] = dict(P=P, N=d['N'], UV=UV, C=C, MT=MT, AO=d['AO'], SW=np.where(cut, 0.2, 0), I=I[~isc].ravel(), IC=I[isc].ravel(), meta=meta)

pk = Pack(); index = {}; dims = {}
allP, allN, allUV, allC, allM, allI = [], [], [], [], [], []; vo = io = 0
for name, d in sorted(props.items()):
    P = d['P'].astype(np.float64); lo, hi = P.min(0), P.max(0); ext = np.maximum(hi - lo, 1e-4)
    q = np.round((P - lo) / ext * 65535).astype(np.uint16)
    nrm = np.zeros((len(P), 4), np.int8); nrm[:, :3] = np.round(np.clip(d['N'], -1, 1) * 127); nrm[:, 3] = np.round(np.clip(d['SW'], 0, 1) * 127)
    uv = d['UV'].astype(np.float64); ulo = uv.min(0); uext = np.maximum(uv.max(0) - ulo, 1e-4)
    allP.append(q); allN.append(nrm); allUV.append(np.round((uv - ulo) / uext * 65535).astype(np.uint16))
    allC.append(np.column_stack([d['C'], np.round(np.clip(d['AO'], 0, 1) * 255)]).astype(np.uint8)); allM.append(d['MT'])
    idx = np.concatenate([d['I'], d['IC']]).astype(np.uint16); assert len(P) < 65536; allI.append(idx)
    r = lambda a: [round(float(v), 4) for v in a]
    index[name] = [vo, len(P), io, len(d['I']), len(d['IC']), r(lo), r(ext), r(ulo), r(uext)]
    dims[name] = [round(float(v), 2) for v in (*lo, *hi)] + ([1] if d['meta'] else [])
    vo += len(P); io += len(idx)
pk.meta = {'props': index}
# byte-plane split compresses better
def planes(a): a = np.concatenate(a); return np.ascontiguousarray(a.view(np.uint8).reshape(len(a), -1).T)
pk.meta['p'] = pk.add(planes(allP).ravel(), 'u1'); pk.meta['n'] = pk.add(planes(allN).ravel(), 'u1'); pk.meta['uv'] = pk.add(planes(allUV).ravel(), 'u1')
pk.meta['c'] = pk.add(planes(allC).ravel(), 'u1'); pk.meta['m'] = pk.add(planes(allM).ravel(), 'u1')
I = np.concatenate(allI); D = (I.astype(np.int32) - np.concatenate([[0], I[:-1]])).astype(np.uint16)
pk.meta['i'] = pk.add(planes(D[:, None]).ravel(), 'u1'); pk.meta['nv'] = vo; pk.meta['ni'] = io
pk.save(f'{OUT}/p/props.bin')
Image.fromarray((np.clip(A, 0, 1) * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/p/atlas.webp', quality=82, method=5, exact=True)
Image.fromarray((np.clip(N, 0, 1) * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/p/atlas_n.webp', quality=75, method=5)
open(os.path.join(HERE, '../../../games/house-of-leaves/js/propdims.js'), 'w').write('// Generated by tests/house-of-leaves/art/pack_props.py: bounds of each prop [x0,y0,z0,x1,y1,z1, noCollide?]\nexport const DIMS = {\n' + ',\n'.join(f'{k}:{json.dumps(v, separators=(",", ":"))}' for k, v in dims.items()) + '\n};\n')
print(len(index), 'props', vo, 'verts', io // 3, 'tris')
