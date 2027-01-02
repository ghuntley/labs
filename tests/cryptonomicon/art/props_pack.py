# usage: props_pack.py <work dir from props.py> <assets dir>
import sys, os, json
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack

work, out = sys.argv[1:3]
meta = json.load(open(f'{work}/meta.json'))
U, G = 128, 16  # 2048 atlas
occ = np.zeros((G, G), bool)
atlas = Image.new('RGBA', (U * G, U * G), (80, 80, 80, 255))
# physically based companions: tangent normals, and occlusion / roughness / metalness
nrm = Image.new('RGB', (U * G, U * G), (128, 128, 255)); arm = Image.new('RGB', (U * G, U * G), (255, 180, 0))
def pbr(name, img):
    root = os.path.dirname(os.path.dirname(img)); g = json.load(open(f'{root}/{name}.gltf'))
    src = lambda t: os.path.join(root, g['images'][g['textures'][t['index']]['source']]['uri'])
    for m in g['materials']:
        p = m.get('pbrMetallicRoughness', {})
        if 'baseColorTexture' not in p or os.path.basename(src(p['baseColorTexture'])) != os.path.basename(img): continue
        n = Image.open(src(m['normalTexture'])).convert('RGB') if 'normalTexture' in m else Image.new('RGB', (8, 8), (128, 128, 255))
        if 'metallicRoughnessTexture' in p:
            a = np.asarray(Image.open(src(p['metallicRoughnessTexture'])).convert('RGB')).astype(np.float32)
            a[..., 0] = np.asarray(Image.open(src(m['occlusionTexture'])).convert('RGB').resize(a.shape[1::-1]))[..., 0] if 'occlusionTexture' in m else 255
            a[..., 1] *= p.get('roughnessFactor', 1); a[..., 2] *= p.get('metallicFactor', 1)
            return n, Image.fromarray(a.astype(np.uint8))
        return n, Image.new('RGB', (8, 8), (255, int(255 * p.get('roughnessFactor', 1)), int(255 * p.get('metallicFactor', 1))))
    raise SystemExit(f'no material for {name}')
pk = Pack(models={})
P, N, UV, I = [], [], [], []; vo = io = 0
for name in sorted(meta, key=lambda k: -meta[k]['cell']):
    c = meta[name]['cell']
    pos = next((x, y) for y in range(G - c + 1) for x in range(G - c + 1) if not occ[y:y + c, x:x + c].any())
    x, y = pos; occ[y:y + c, x:x + c] = True
    im = Image.open(meta[name]['img']).convert('RGBA')
    if name in ('fern', 'plant'):
        d = os.path.dirname(meta[name]['img'])
        al = [f for f in os.listdir(d) if 'alpha' in f.lower() or 'opacity' in f.lower()]
        if al: im.putalpha(Image.open(os.path.join(d, al[0])).convert('L').resize(im.size))
        else: print('no alpha', name, os.listdir(d))
    s = c * U; pad = 4
    atlas.paste(im.resize((s, s), Image.LANCZOS), (x * U, y * U))
    atlas.paste(im.resize((s - 2 * pad, s - 2 * pad), Image.LANCZOS), (x * U + pad, y * U + pad))
    for dst, t in zip((nrm, arm), pbr(name, meta[name]['img'])):
        dst.paste(t.resize((s, s), Image.LANCZOS), (x * U, y * U)); dst.paste(t.resize((s - 2 * pad, s - 2 * pad), Image.LANCZOS), (x * U + pad, y * U + pad))
    d = np.load(f'{work}/{name}.npz')
    uv = np.clip(d['uv'], 0, 1)
    uv = np.stack([(x * U + pad + uv[:, 0] * (s - 2 * pad)) / (U * G), (y * U + pad + (1 - uv[:, 1]) * (s - 2 * pad)) / (U * G)], 1)
    p = d['p']; lo, hi = p.min(0), p.max(0); ext = np.maximum(hi - lo, 1e-4)
    P.append(np.round((p - lo) / ext * 65535).astype(np.uint16)); N.append(np.round(d['n'] * 127).astype(np.int8))
    UV.append(np.round(uv * 65535).astype(np.uint16)); I.append(d['i'].astype(np.uint16))
    pk.meta['models'][name] = dict(v=[vo, len(p)], i=[io, len(d['i'])], lo=[round(float(v), 4) for v in lo], ext=[round(float(v), 4) for v in ext])
    vo += len(p); io += len(d['i'])
for k, a in (('p', P), ('n', N), ('uv', UV), ('i', I)): pk.add(k, np.concatenate(a))
pk.save(f'{out}/props.bin'); atlas.save(f'{out}/props.webp', quality=78, method=6)
nrm.save(f'{out}/props_n.webp', quality=75, method=6); arm.resize((1024, 1024), Image.LANCZOS).save(f'{out}/props_r.webp', quality=80, method=6)
print(vo, io // 3, os.path.getsize(f'{out}/props.bin') // 1024, os.path.getsize(f'{out}/props.webp') // 1024)
