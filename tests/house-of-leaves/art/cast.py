# Rebinds Rocketbox avatars (MIT) onto the shared 26-bone rig, reshapes and
# redresses them for this cast, and packs them with a texture atlas.
import os, sys, json, glob, re
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt, gaussian_filter
from pack import Pack, read, skin_verts, OUT, HERE

RB = os.environ.get('RB_CACHE', '/tmp/hol/rbsrc/Assets')
EX = os.environ.get('RB_EX', '/tmp/hol/ex')
REF = os.path.join(HERE, '../../../games/inception/assets')

BONES = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head'] + [b + s for s in 'LR' for b in ('clav', 'ua', 'fa', 'hand', 'fing', 'fing2')] + [b + s for s in 'LR' for b in ('th', 'sh', 'ft', 'toe')]
PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 9, 10, 3, 12, 13, 14, 15, 16, 0, 18, 19, 20, 0, 22, 23, 24]
B = {b: i for i, b in enumerate(BONES)}
SRC = {'hips': 'Pelvis', 'spine': 'Spine', 'chest': 'Spine1', 'chest2': 'Spine2', 'neck': 'Neck', 'head': 'Head'}
for s in 'LR':
    for a, b in (('clav', 'Clavicle'), ('ua', 'UpperArm'), ('fa', 'Forearm'), ('hand', 'Hand'), ('fing', 'Finger2'), ('fing2', 'Finger21'),
                 ('th', 'Thigh'), ('sh', 'Calf'), ('ft', 'Foot'), ('toe', 'Toe0')):
        SRC[a + s] = f'{s} {b}'
INV = {'Bip01 ' + v: B[k] for k, v in SRC.items()}

def target(name, par):
    while name:
        if name in INV: return INV[name]
        m = re.match(r'Bip01 ([LR]) Finger(\d)(\d?)', name)
        if m:
            s, f, k = m.groups()
            return B[('hand' if f == '0' else 'fing2' if k else 'fing') + s]
        name = par.get(name)
    return 0

def unit(v): return v / (np.linalg.norm(v) + 1e-12)
def frame(d, h):
    d = unit(d); s = unit(np.cross(d, h)); return np.stack([d, s, np.cross(s, d)], 1)
def swing(a, b):
    a, b = unit(a), unit(b); v = np.cross(a, b); c = a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)

def rebind(d, meta, ref):
    bones = meta['bones']
    for b in bones:
        b['n'] = b['n'].replace('Bip02', 'Bip01'); b['p'] = b['p'] and b['p'].replace('Bip02', 'Bip01')
    par = {b['n']: b['p'] for b in bones}; H = {b['n']: np.array(b['h']) for b in bones}
    S = np.array([H['Bip01 ' + SRC[b]] for b in BONES])
    W = np.zeros((len(d['P']), 26))
    for i, b in enumerate(bones): W[:, target(b['n'], par)] += d['W'][:, i]
    W[W.sum(1) == 0, 0] = 1; W /= W.sum(1, keepdims=True)
    R = [np.eye(3)] * 26; J = S.copy()
    for s, sg in (('L', 1), ('R', -1)):
        c, u, f, h, g, g2 = [B[k + s] for k in ('clav', 'ua', 'fa', 'hand', 'fing', 'fing2')]
        across = H[f'Bip01 {s} Finger1'] - H[f'Bip01 {s} Finger4']
        Rh = frame(ref[g] - ref[h], np.array([0, 0, 1.])) @ frame(S[g] - S[h], across).T
        # forearm carries part of the twist
        ax = unit(S[h] - S[f])
        Rf0 = swing(ax, ref[h] - ref[f])
        tw = Rh @ Rf0.T
        # measure twist about x
        q = tw @ np.array([0, 1., 0]); ang = np.arctan2(q[2], q[1]) * 0.5
        ca, sa = np.cos(ang), np.sin(ang); Rf = np.array([[1, 0, 0], [0, ca, -sa], [0, sa, ca]]) @ Rf0
        R[u] = swing(S[f] - S[u], ref[f] - ref[u]); R[f] = Rf; R[h] = Rh
        R[g] = swing(Rh @ (S[g2] - S[g]), ref[g2] - ref[g]) @ Rh; R[g2] = R[g]
        for a, b in ((u, f), (f, h), (h, g), (g, g2)): J[b] = J[a] + R[a] @ (S[b] - S[a])
        t, k, ft, to = [B[x + s] for x in ('th', 'sh', 'ft', 'toe')]
        R[t] = swing(S[k] - S[t], ref[k] - ref[t]); R[k] = swing(S[ft] - S[k], ref[ft] - ref[k])
        a0 = S[to] - S[ft]; a1 = ref[to] - ref[ft]
        ang = np.arctan2(a1[0], a1[2]) - np.arctan2(a0[0], a0[2]); ca, sa = np.cos(ang), np.sin(ang)
        R[ft] = R[to] = np.array([[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]])
        for a, b in ((t, k), (k, ft), (ft, to)): J[b] = J[a] + R[a] @ (S[b] - S[a])
    P = np.zeros_like(d['P']); N = np.zeros_like(d['N'])
    for i in range(26):
        w = W[:, i:i + 1]
        P += w * ((d['P'] - S[i]) @ R[i].T + J[i]); N += w * (d['N'] @ R[i].T)
    return P, N, W, J, H['Bip01 LEye']

def top4(W):
    idx = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, idx, 1); return idx, w

# ------------------------------------------------------------------ dressing
def region(P, W, J):
    """0 other, 1 upper body cloth, 2 legs"""
    up = W[:, [B[k] for k in ('spine', 'chest', 'chest2', 'clavL', 'clavR', 'uaL', 'uaR', 'faL', 'faR')]].sum(1)
    lo = W[:, [B[k + s] for s in 'LR' for k in ('th', 'sh')]].sum(1) + W[:, 0]
    r = np.zeros(len(P), int); r[up > 0.5] = 1; r[lo >= 0.5] = 2
    r[(P[:, 1] > J[0, 1] + 0.06) & (np.abs(P[:, 0]) < J[7, 0]) & (r == 2)] = 1
    return r

def bulk(P, N, W, J, k):
    """Broaden torso and limbs around their axes."""
    P = P.copy(); y0, y1 = J[0, 1], J[4, 1]
    t = np.clip((P[:, 1] - (y0 - 0.15)) / (y1 - y0 + 0.15), 0, 1)
    prof = np.sin(np.pi * np.clip(t * 1.05 + 0.1, 0, 1)) ** 0.8
    torso = W[:, [0, 1, 2, 3, 6, 12]].sum(1)
    belly = np.where(P[:, 2] > 0, 1.5, 0.8)
    P[:, 0] += P[:, 0] * k * 0.55 * prof * torso
    P[:, 2] += P[:, 2] * k * belly * prof * torso
    limb = W[:, [7, 8, 13, 14, 18, 19, 22, 23]].sum(1)
    P += N * (0.035 * k * 2.2 * limb)[:, None]
    return P

def raster(T, UV, vals, n):
    im = Image.new('L', (n, n), 0); dr = ImageDraw.Draw(im)
    for t in T:
        v = int(np.bincount(vals[t], minlength=3).argmax())
        if v: dr.polygon([tuple(UV[i] * n) for i in t], fill=v * 100)
    return np.asarray(im)

def dye(img, mask, col, amt=1.0, con=1.0):
    if mask.sum() < 10: return img
    l = img @ np.array([0.3, 0.59, 0.11])
    m = np.median(l[mask > 0.5]) if (mask > 0.5).any() else l.mean()
    rel = np.clip(1 + (l / max(m, 0.03) - 1) * con, 0.2, 2.2)
    out = np.array(col)[None, None] * rel[..., None]
    return img * (1 - mask[..., None] * amt) + out * mask[..., None] * amt

def hexc(h): return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]

CAST = {
    # name: (avatar, size, options)
    'navy': ('Adults/Male_Adult_05', 1024, dict(up='#8a7a5c', upk=0.0, lo='#3b3a36')),
    'johnny': ('Adults/Male_Adult_07', 1024, dict(up='#6b4a2e', upk=0.85, lo='#1e1e22')),
    'tom': ('Adults/Male_Adult_20', 768, dict(bulk=0.42, up='#5d6b4a', upk=0.8)),
    'karen': ('Adults/Female_Adult_04', 1024, dict(f=1, up='#9a4a2a', upk=0.85, lo='#2c2f38')),
    'reston': ('Adults/Male_Adult_12', 768, dict(up='#6a5a48', upk=0.7, lo='#3a3a3a')),
    'holloway': ('Professions/Delivery_Male_01', 768, dict(bulk=0.16, up='#6e2a1c', upk=0.6, lo='#3e3a30')),
    'jed': ('Adults/Male_Adult_11', 640, dict(up='#3f5a6a', upk=0.8, lo='#4a4438')),
    'wax': ('Adults/Male_Adult_06', 640, dict(up='#c0661e', upk=0.9)),
    'lude': ('Adults/Male_Adult_09', 768, dict(up='#d8d0bc', upk=0.9, con=0.35, lo='#2a2a2e')),
    'thumper': ('Adults/Female_Adult_12', 768, dict(f=1, up='#4d6a9a', upk=0.95, con=0.4, lo='#d8d8d8', hair='#b08a50')),
    'chad': ('Children/Male_Child_01', 512, dict(up='#7a3a30', upk=0.95, con=0.35)),
    'daisy': ('Children/Female_Child_01', 512, dict(f=1, up='#a8322a', upk=0.95, lo='#c9a040', hair='#8a4a28')),
    'woman': ('Adults/Female_Adult_14', 512, dict(f=1)),
    'woman2': ('Adults/Female_Adult_15', 512, dict(f=1, up='#6a5a78', upk=0.9)),
    'old': ('Adults/Male_Adult_03', 512, {}),
    'man': ('Adults/Male_Adult_14', 512, {}),
    'suit': ('Professions/Business_Male_02', 512, {}),
    'sheriff': ('Professions/Police_Male_01', 512, dict(up='#8a7a58', upk=0.9)),
    'doctor': ('Professions/Medical_Male_01', 512, {}),
    'robe': ('Adults/Male_Adult_21', 512, dict(up='#8f8778', upk=1.0, lo='#8f8778')),
    'pelafina': ('Adults/Female_Adult_11', 768, dict(f=1, up='#6e5a86', upk=0.85, lo='#5a4a6e')),
    'pilot': ('Professions/Pilot_Male_01', 768, {}),
    'man2': ('Adults/Male_Adult_02', 512, {}),
    'man3': ('Adults/Male_Adult_10', 512, dict(up='#4a5a48', upk=0.85)),
    'man4': ('Adults/Male_Adult_13', 512, {}),
    'brute': ('Adults/Male_Adult_18', 512, dict(bulk=0.3, up='#26262a', upk=0.9, lo='#22242a')),
    'woman3': ('Adults/Female_Adult_07', 512, dict(f=1)),
    'woman4': ('Adults/Female_Adult_09', 512, dict(f=1)),
    'woman5': ('Adults/Female_Adult_02', 512, dict(f=1)),
    'woman6': ('Adults/Female_Adult_05', 512, dict(f=1, up='#a8824a', upk=0.8)),
    'suit2': ('Professions/Business_Male_01', 512, {}),
    'settler': ('Professions/Gardener_Male_01', 640, dict(lo='#4a3c2c')),
    'settler2': ('Professions/Wood_Male_01', 512, dict(up='#7a6a50', upk=0.95, lo='#3e3428')),
}

def img(path, n, mode='RGB'):
    return np.asarray(Image.open(path).convert(mode).resize((n, n), Image.LANCZOS)).astype(np.float32) / 255

def build(name):
    av, n, o = CAST[name]
    d = np.load(f'{EX}/{name}.npz'); meta = json.loads(str(d['meta']))
    ref = np.array(read(f"{REF}/cast/{'ines' if o.get('f') else 'vale'}.bin")[0]['J']).reshape(-1, 3)
    P, N, W, J, eye = rebind(d, meta, ref)
    N = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9)
    T, M, UV = d['T'], d['M'], d['UV'].copy()
    tdir = f'{RB}/Avatars/{av}/Textures/'
    keep = np.ones(len(T), bool)
    slots = []  # (mat index, rect in units of n)
    h = n // 2
    for i, m in enumerate(meta['mats']):
        kind = m.split('_', 1)[1]
        if kind == 'body': slots.append((i, m, (0, 0, n)))
        elif kind == 'head': slots.append((i, m, (0, n, h)))
        elif kind == 'opacity': slots.append((i, m, (h, n, h)))
        else: keep &= M[T[:, 0]] != i
    T = T[keep]
    if o.get('bulk'): P = bulk(P, N, W, J, o['bulk'])
    reg = region(P, W, J)
    A = np.zeros((n + h, n, 4), np.float32); A[..., 3] = 1
    Nn = np.zeros((n + h, n, 3), np.float32); Nn[...] = (0.5, 0.5, 0.8)
    UV2 = UV.copy(); cut = np.zeros(len(P), bool)
    for i, m, (x, y, s) in slots:
        sel = M == i
        UV2[sel] = (np.clip(UV[sel], 0.002, 0.998) * s + [x, y]) / [n, n + h]
        if m.endswith('opacity'):
            c = img(tdir + m + '_color.tga', s, 'RGBA'); cut |= sel
            if o.get('hair'): c[..., :3] = dye(c[..., :3], (c[..., 3] > 0.3).astype(float), hexc(o['hair']), 0.8)
            # bleed colour into clear texels
            clear = c[..., 3] < 0.1
            if clear.any() and not clear.all():
                ix = distance_transform_edt(clear, return_distances=False, return_indices=True); c[..., :3] = c[ix[0], ix[1], :3]
            A[y:y + s, x:x + s] = c; continue
        c = img(tdir + m + '_color.tga', s)
        if m.endswith('body'):
            tt = T[sel[T[:, 0]]]
            r = raster(tt, UV, reg, s)
            clear = r == 0
            ix = distance_transform_edt(clear, return_distances=False, return_indices=True)
            r = np.where(clear & (distance_transform_edt(clear) < 8), r[ix[0], ix[1]], r)
            skin = ((c[..., 0] - c[..., 2] > 0.08) & (c[..., 0] > c[..., 1]) & (c[..., 1] > c[..., 2]) & (c[..., 1] / (c[..., 0] + 1e-3) > 0.55) & (c[..., 1] / (c[..., 0] + 1e-3) < 0.85)).astype(float)
            for v, key, amt in ((100, 'up', o.get('upk', 0.8)), (200, 'lo', 0.85)):
                if key in o and amt > 0:
                    mk = gaussian_filter((r == v).astype(float), 1.0)
                    if name in ('johnny', 'reston', 'karen', 'tom', 'navy'): mk = mk * (1 - skin * 0.0)
                    c = dye(c, mk, hexc(o[key]), amt, o.get('con', 0.9))
        A[y:y + s, x:x + s, :3] = np.clip(c, 0, 1)
        nm = img(tdir + m + '_normal.tga', s); sp = img(tdir + m + '_specular.tga', s)[..., 0]
        rough = np.clip(0.92 - sp * 0.75, 0.35, 0.92)
        Nn[y:y + s, x:x + s] = np.dstack([nm[..., 0], nm[..., 1], rough])
    used = np.unique(T); remap = -np.ones(len(P), int); remap[used] = np.arange(len(used))
    T = remap[T]; P, N, W, UV2, cut = P[used], N[used], W[used], UV2[used], cut[used]
    isc = cut[T[:, 0]]
    idx, w = top4(W)
    # tag: 1 on the head so the shader can keep dyes off faces
    tag = (W[:, B['head']] + W[:, B['neck']] * 0.5 + W[:, [B[k + s] for s in 'LR' for k in ('hand', 'fing', 'fing2')]].sum(1)).clip(0, 1)
    pk = Pack()
    pk.meta = {'J': [round(float(v), 4) for v in J.ravel()], 'sc': 2.0, 'n': len(P), 'f': o.get('f', 0), 'eye': [round(float(v), 3) for v in eye]}
    pk.meta['v'] = pk.add(skin_verts(P, N, UV2, idx, w, tag), None)
    pk.meta['i'] = pk.add(np.concatenate([T[~isc], T[isc]]).ravel(), '<u2')
    pk.meta['r'] = [int((~isc).sum() * 3), int(isc.sum() * 3)]
    pk.save(f'{OUT}/c/{name}.bin')
    im = Image.fromarray((np.clip(A, 0, 1) * 255).astype(np.uint8), 'RGBA')
    if not cut.any(): im = im.convert('RGB')
    im.save(f'{OUT}/c/{name}.webp', quality=80, method=5, exact=True)
    Image.fromarray((Nn * 255).astype(np.uint8)).resize((n // 2, (n + h) // 2), Image.LANCZOS).save(f'{OUT}/c/{name}_n.webp', quality=70, method=5)
    return name

# Quadrupeds: 0 hips, 1 chest, 2 neck, 3 head, 4 tail, then upper/lower for FL FR BL BR
QUAD = ['Pelvis', 'Spine1', 'Neck1', 'Head', 'Tail', 'L UpperArm', 'L Forearm', 'R UpperArm', 'R Forearm', 'L Thigh', 'L Calf', 'R Thigh', 'R Calf']
QPAR = [-1, 0, 1, 2, 0, 1, 5, 1, 7, 0, 9, 0, 11]
def quad(name, src, grade=None):
    d = np.load(f'{EX}/{src}.npz'); meta = json.loads(str(d['meta']))
    strip = lambda n: n.split(' ', 1)[1] if n else n
    par = {strip(b['n']): strip(b['p']) for b in meta['bones']}; H = {strip(b['n']): np.array(b['h']) for b in meta['bones']}
    alias = {'Spine': 'Pelvis', 'Spine2': 'Spine1', 'Neck': 'Spine1', 'L Clavicle': 'Spine1', 'R Clavicle': 'Spine1'}
    def tg(n):
        while n:
            n = alias.get(n, n)
            if n in QUAD: return QUAD.index(n)
            n = par[n]
        return 0
    W = np.zeros((len(d['P']), len(QUAD)))
    for i, b in enumerate(meta['bones']): W[:, tg(strip(b['n']))] += d['W'][:, i]
    W[W.sum(1) == 0, 0] = 1
    J = np.array([H.get(q, H['Pelvis']) for q in QUAD])
    idx, w = top4(W)
    pk = Pack(); pk.meta = {'J': [round(float(v), 4) for v in J.ravel()], 'par': QPAR, 'sc': 2.0, 'n': len(W), 'quad': 1}
    pk.meta['v'] = pk.add(skin_verts(d['P'], d['N'], d['UV'], idx, w), None)
    pk.meta['i'] = pk.add(d['T'].ravel(), '<u2'); pk.meta['r'] = [int(d['T'].size), 0]
    pk.save(f'{OUT}/c/{name}.bin')
    c = img(f"{RB}/Animals/{src}/Textures/{meta['mats'][0]}_color.tga", 512)
    if grade: c = grade(c)
    Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/c/{name}.webp', quality=80)

def husky(c):
    l = c @ np.array([0.3, 0.59, 0.11]); g = np.clip(0.18 + l * 1.5, 0, 0.95)
    return np.dstack([g * 0.97, g, g * 1.04])

def anims():
    m, b = read(f'{REF}/anim.bin')
    q = np.frombuffer(b, '<i2', m['q'][1], m['q'][0]).reshape(-1, 26, 4); h = np.frombuffer(b, '<i2', m['h'][1], m['h'][0]).reshape(-1, 3)
    drop = {'strut', 'kick', 'kick2', 'kick3', 'shield', 'shieldBreak', 'leap', 'leap2', 'slide', 'aimUp', 'aimDn', 'sprint', 'idle3', 'guard2', 'straight'}
    pk = Pack(); clips = {}; Q = []; Hh = []; o = 0
    for k, c in m['clips'].items():
        if k in drop: continue
        clips[k] = dict(c, o=o); Q.append(q[c['o']:c['o'] + c['n']]); Hh.append(h[c['o']:c['o'] + c['n']]); o += c['n']
    pk.meta = {'bones': m['bones'], 'par': m['par'], 'clips': clips}
    pk.meta['q'] = pk.add(np.concatenate(Q), '<i2'); pk.meta['h'] = pk.add(np.concatenate(Hh), '<i2')
    pk.save(f'{OUT}/c/anim.bin')

if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    os.makedirs(f'{OUT}/c', exist_ok=True)
    if len(sys.argv) < 2: anims(); quad('dog', 'Dog_GermanShepard_01', husky); quad('deer', 'Deer_Roe_Tabby_01')
    with ProcessPoolExecutor(4) as ex: print(list(ex.map(build, sys.argv[1:] or CAST)))
