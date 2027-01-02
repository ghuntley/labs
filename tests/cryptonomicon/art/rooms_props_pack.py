# Packs the output of rooms_props.py into the props.bin format, one atlas per pack.
#   python rooms_props_pack.py <work dir> <assets/ext/rooms dir> <js/gfx/rooms/scans.js>
import sys, os, json, glob
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack

work, out, man = sys.argv[1:4]
U, G = 128, 16
MASKS = {'r_plant': 'leaves', 'r_plant2': 'leaves', 'r_chand2': '', 'r_sofa2': '', 'r_stove': ''}
sizes = {}

def fit(cells):
    occ = np.zeros((G, G), bool); pos = {}
    for k, c in sorted(cells.items(), key=lambda x: -x[1]):
        p = next(((x, y) for y in range(G - c + 1) for x in range(G - c + 1) if not occ[y:y + c, x:x + c].any()), None)
        if not p: return None
        occ[p[1]:p[1] + c, p[0]:p[0] + c] = True; pos[k] = p
    return pos

for pack in ('furn', 'deco', 'works'):
    meta = json.load(open(f'{work}/{pack}.json'))
    want = {}
    for name, m in meta.items():
        top = max(m['use'])
        for i, u in enumerate(m['use']): want[(name, i)] = m['cell'] if u > top * .5 else max(1, m['cell'] - 1)
    k = 2.0
    while True:
        cells = {c: max(1, int(v * k + .3)) for c, v in want.items()}; pos = fit(cells)
        if pos: break
        k -= .05
    for c in sorted(cells, key=lambda c: -want[c]):  # fill what is left
        while cells[c] < 6:
            cells[c] += 1; q = fit(cells)
            if not q: cells[c] -= 1; break
            pos = q
    atlas = Image.new('RGBA', (U * G, U * G), (80, 80, 80, 255))
    nrm = Image.new('RGB', (U * G, U * G), (128, 128, 255)); arm = Image.new('RGB', (U * G, U * G), (255, 180, 0))
    pk = Pack(models={}); P, N, UV, I = [], [], [], []; vo = io = 0
    for name, m in meta.items():
        root = os.path.dirname(os.path.dirname(m['imgs'][0])); g = json.load(open(f'{root}/{m["asset"]}.gltf'))
        src = lambda t: os.path.join(root, g['images'][g['textures'][t['index']]['source']]['uri'])
        d = np.load(f'{work}/{name}.npz'); uv = np.clip(d['uv'], 0, 1); res = np.zeros_like(uv)
        for i, img in enumerate(m['imgs']):
            (x, y), s, pad = pos[(name, i)], cells[(name, i)] * U, 4
            im = Image.open(img).convert('RGBA')
            if name in MASKS and MASKS[name] in m['mats'][i]:
                mk = sorted(glob.glob(f'{root}/mask_*'))
                if mk: im.putalpha(Image.open(mk[0]).convert('L').resize(im.size))
            else: im.putalpha(255)
            mat = next((q for q in g['materials'] if q.get('name') == m['mats'][i]), None) or next(q for q in g['materials'] if 'baseColorTexture' in q.get('pbrMetallicRoughness', {}) and os.path.basename(src(q['pbrMetallicRoughness']['baseColorTexture'])) == os.path.basename(img))
            p = mat.get('pbrMetallicRoughness', {})
            n = Image.open(src(mat['normalTexture'])).convert('RGB') if 'normalTexture' in mat else Image.new('RGB', (8, 8), (128, 128, 255))
            if 'metallicRoughnessTexture' in p:
                a = np.asarray(Image.open(src(p['metallicRoughnessTexture'])).convert('RGB')).astype(np.float32)
                a[..., 0] = np.asarray(Image.open(src(mat['occlusionTexture'])).convert('RGB').resize(a.shape[1::-1]))[..., 0] if 'occlusionTexture' in mat else 255
                a[..., 1] *= p.get('roughnessFactor', 1); a[..., 2] *= p.get('metallicFactor', 1); a = Image.fromarray(a.astype(np.uint8))
            else: a = Image.new('RGB', (8, 8), (255, int(255 * p.get('roughnessFactor', 1)), int(255 * p.get('metallicFactor', 1))))
            for dst, t in ((atlas, im), (nrm, n), (arm, a)):
                dst.paste(t.resize((s, s), Image.LANCZOS), (x * U, y * U)); dst.paste(t.resize((s - 2 * pad, s - 2 * pad), Image.LANCZOS), (x * U + pad, y * U + pad))
            sel = d['s'] == i
            res[sel] = np.stack([(x * U + pad + uv[sel, 0] * (s - 2 * pad)) / (U * G), (y * U + pad + (1 - uv[sel, 1]) * (s - 2 * pad)) / (U * G)], 1)
        p = d['p']; lo, hi = p.min(0), p.max(0); ext = np.maximum(hi - lo, 1e-4)
        assert len(p) < 65536, name
        P.append(np.round((p - lo) / ext * 65535).astype(np.uint16)); N.append(np.round(d['n'] * 127).astype(np.int8))
        UV.append(np.round(res * 65535).astype(np.uint16)); I.append(d['i'].astype(np.uint16))
        pk.meta['models'][name] = dict(v=[vo, len(p)], i=[io, len(d['i'])], lo=[round(float(v), 4) for v in lo], ext=[round(float(v), 4) for v in ext])
        sizes[name] = [round(float(v), 2) for v in ext]
        vo += len(p); io += len(d['i'])
    for kk, a in (('p', P), ('n', N), ('uv', UV), ('i', I)): pk.add(kk, np.concatenate(a))
    b = f'{out}/{pack}'
    pk.save(f'{b}.bin')
    atlas.save(f'{b}.webp', quality=80, method=5)
    nrm.resize((1024, 1024), Image.LANCZOS).save(f'{b}_n.webp', quality=72, method=5); arm.resize((1024, 1024), Image.LANCZOS).save(f'{b}_r.webp', quality=75, method=5)
    print(pack, k, io // 3, [os.path.getsize(b + e) // 1024 for e in ('.bin', '.webp', '_n.webp', '_r.webp')])
with open(man, 'w') as f:
    f.write('// Generated by tests/cryptonomicon/art/rooms_props_pack.py: size in metres of each scanned piece.\nexport const SCANS = {\n' + ',\n'.join(f'  {k}: {json.dumps(v)}' for k, v in sizes.items()) + '\n};\n')
