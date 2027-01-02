# Converts Rocketbox avatars (MIT) into the game's skinned format.
# python humans.py <rocketbox dir>
import sys, os, glob, subprocess, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from pack import *
from tear import tear

SRC = sys.argv[1]
CAST = {  # name: (avatar, female, girth, look)
    'master': ('Male_Adult_03', 0, 0.2, 'master'),
    'washburn': ('Business_Male_04', 0, 1.8, 'washburn'),
    'wonk': ('Female_Adult_08', 1, -0.2, 'wonk'),
    'hengis': ('Female_Adult_04', 1, 0.0, 'clan'),
    'yoder': ('Male_Adult_20', 0, 0.4, 'clan'),
    'clan': ('Male_Adult_04', 0, -0.3, 'clan'),
    'birdbot': ('Business_Male_03', 0, 0.0, 'birdbot'),
}
DT = np.dtype([('p', '<i2', 4), ('n', 'i1', 4), ('uv', '<u2', 2), ('j', 'u1', 4), ('w', 'u1', 4)])

def noise(shape, seed, scale=8):
    r = np.random.default_rng(seed); h, w = shape
    acc = np.zeros(shape)
    for o, a in ((scale, 0.5), (scale * 3, 0.3), (scale * 9, 0.2)):
        s = Image.fromarray((r.random((o, o)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
        acc += np.asarray(s) / 255 * a
    return acc

def skinmask(c):
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    return np.clip(((r - g) - 0.06) * 12, 0, 1) * np.clip((g - b + 0.01) * 15, 0, 1) * (r > 0.3)

def posmap(P, tri, uv, S):
    """Rasterise bind position into texture space."""
    im = Image.new('RGB', (S, S)); d = ImageDraw.Draw(im)
    cov = Image.new('L', (S, S)); dc = ImageDraw.Draw(cov)
    for t, u in zip(tri, uv):
        c = P[t].mean(0); col = (int(np.clip(c[0] + 1, 0, 2) * 127), int(np.clip(c[1], 0, 2) * 127), int(np.clip(c[2] + 0.5, 0, 1) * 255))
        pts = [(a * S, (1 - b) * S) for a, b in u]
        d.polygon(pts, fill=col); dc.polygon(pts, fill=255)
    a = np.asarray(im.filter(ImageFilter.MaxFilter(5))).astype(float)
    return np.stack([a[..., 0] / 127 - 1, a[..., 1] / 127, a[..., 2] / 255 - 0.5], -1)

def finepos(P, tri, uv, S):
    """An exact position for every texel, spread a little past the seams."""
    from scipy import ndimage
    out = np.zeros((S, S, 3)); hit = np.zeros((S, S), bool)
    for t, u in zip(tri, uv):
        q = np.stack([u[:, 0] * S, (1 - u[:, 1]) * S], 1)
        lo = np.maximum(np.floor(q.min(0)).astype(int), 0); hi = np.minimum(np.ceil(q.max(0)).astype(int) + 1, S)
        if (hi <= lo).any(): continue
        yy, xx = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]] + .5
        a, b, c = q; den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        w0 = ((b[1] - c[1]) * (xx - c[0]) + (c[0] - b[0]) * (yy - c[1])) / den
        w1 = ((c[1] - a[1]) * (xx - c[0]) + (a[0] - c[0]) * (yy - c[1])) / den; w2 = 1 - w0 - w1
        ins = (w0 >= -.01) & (w1 >= -.01) & (w2 >= -.01)
        val = w0[..., None] * P[t[0]] + w1[..., None] * P[t[1]] + w2[..., None] * P[t[2]]
        out[lo[1]:hi[1], lo[0]:hi[0]][ins] = val[ins]; hit[lo[1]:hi[1], lo[0]:hi[0]][ins] = True
    ii = ndimage.distance_transform_edt(~hit, return_distances=False, return_indices=True)
    return out[ii[0], ii[1]]

def blur(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(float) / 255

def dress(look, body, head, hair, pm, hm, eye):
    S = body.shape[0]
    L = body.mean(-1, keepdims=True); sk = skinmask(body)[..., None]
    y = pm[..., 1:2]; x = np.abs(pm[..., 0:1]); z = pm[..., 2:3]
    n = noise((S, S), 3)[..., None]; n2 = noise((S, S), 9, 20)[..., None]
    def tint(col, mask, k=1.0, gain=1.6):
        nonlocal body
        body = body * (1 - mask * k) + np.clip(L * gain, 0, 1.2) * np.array(col) * mask * k
    cloth = 1 - sk
    hl = head.mean(-1, keepdims=True)
    hy = hm[..., 1:2]; hx = np.abs(hm[..., 0:1]); hz = hm[..., 2:3]
    def beard(col, amt, wide):
        nonlocal head
        m = ((hy < eye[1] - 0.045) & (hy > eye[1] - 0.17) & (hz > eye[2] - 0.09) & (hx < wide)).astype(float)
        m *= 1 - ((np.abs(hy - (eye[1] - 0.083)) < 0.008) & (hx < 0.022))
        m = np.asarray(Image.fromarray((m[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(S / 160))) / 255
        m = m[..., None] * amt * (0.75 + 0.5 * n2)
        head = head * (1 - m) + np.array(col) * (0.6 + hl) * m
    rel = L / max(float(np.median(L[sk[..., 0] < 0.5])), 0.05)
    def dye(col, mask, k=1.0):
        nonlocal body
        body = body * (1 - mask * k) + np.clip(0.55 + 0.45 * rel, 0, 1.5) * np.array(col) * mask * k
    hands = np.clip((x - 0.6) * 20, 0, 1)
    cloth = np.where(hands > 0, 1 - sk, 1.0) * np.ones_like(L)
    cloth = cloth * (1 - sk * (y > 1.38) * (x < 0.12))
    if look == 'master':
        dye((0.36, 0.12, 0.13), cloth * (y > 0.8), 0.85)
    elif look == 'washburn':
        shirt = ((L > 0.55) & (z > 0.0) & (x < 0.1)).astype(float)
        dye((0.42, 0.29, 0.18), cloth * (1 - shirt), 0.9)
        body = body * (1 - shirt) + body * np.array([0.75, 0.88, 1.05]) * shirt
        head = head * np.array([1.04, 0.97, 0.95]) + (n2 - 0.5) * np.array([0.1, -0.02, -0.02])
        beard((0.2, 0.14, 0.1), 0.8, 0.05)
    elif look == 'wonk':
        cloth = 1 - sk
        grime = np.clip((n - 0.45) * 1.2, 0, 0.5)
        dye((0.5, 0.49, 0.46), cloth * (y > 0.98), 0.95)
        dye((0.24, 0.23, 0.21), cloth * (y <= 0.98), 0.9)
        body = body * (1 - grime * cloth) * (0.9 + 0.2 * n2)
        head = head * np.array([1.03, 0.96, 0.95]) * (0.92 + 0.12 * n2)
        if hair is not None: hair[..., :3] *= np.array([0.75, 0.65, 0.6])
    elif look == 'birdbot':
        # a brown suit, a shirt gone ivory, a maroon tie and waxy, too-even skin
        light = np.clip((L - 0.3) * 6, 0, 1) * (1 - hands) * (x < 0.09) * (z > 0.02)
        tie = np.clip((body[..., 1:2] - body[..., 0:1] - 0.03) * 15, 0, 1)
        shoes = (y < 0.09).astype(float)
        dye((0.40, 0.27, 0.17), cloth * (1 - light) * (1 - hands) * (1 - shoes), 1.0)
        body = body * (1 - light) + L * np.array([0.95, 0.9, 0.8]) * light
        body = body * (1 - tie) + np.clip(L * 1.6, 0, 1) * np.array([0.5, 0.1, 0.1]) * tie
        body = body * (0.9 + 0.2 * n)
        wax = np.array([0.80, 0.63, 0.55])
        body = body * (1 - hands * sk) + wax * (0.75 + 0.4 * L) * hands * sk
        sm = blur(head, S / 200)
        hs = np.clip((head[..., 0:1] - head[..., 2:3] - 0.08) * 8, 0, 1) * np.clip((hl - 0.25) * 6, 0, 1)
        rubber = wax * (0.55 + 0.75 * sm.mean(-1, keepdims=True))
        head = head * (1 - hs * 0.75) + (rubber * 0.8 + head * 0.2) * hs * 0.75
        # a scorched lip around the tear
        d = tear(hm)[..., None]
        lip = np.clip(1 + d / 0.008, 0, 1) ** 2
        head = head * (1 - lip * 0.7) + np.array([0.42, 0.3, 0.26]) * lip * 0.7
        hair = None
    elif look == 'clan':
        dye((0.42, 0.36, 0.28), cloth, 0.9)
        patch = np.clip((noise((S, S), 21, 4)[..., None] - 0.55) * 8, 0, 1) * cloth
        dye((0.3, 0.32, 0.3), patch, 0.8)
        body = body * (0.75 + 0.45 * n) * (0.9 + 0.2 * n2)
        head = head * (0.8 + 0.28 * n) * np.array([1.0, 0.95, 0.9])
        if hair is not None: hair[..., :3] *= 0.7
    return np.clip(body, 0, 1), np.clip(head, 0, 1), hair

def load(f, S, mode='RGB'):
    return np.asarray(Image.open(f).convert(mode).resize((S, S), Image.LANCZOS)).astype(float) / 255

for name, (av, fem, girth, look) in CAST.items():
    if len(sys.argv) > 2 and name not in sys.argv[2:]: continue
    d = os.path.join(SRC, av); npz = os.path.join(WORK, name + '.npz')
    if not os.path.exists(npz):
        subprocess.run(['blender', '-b', '--python', os.path.join(HERE, 'human_bl.py'), '--', f'{d}/{av}.fbx', npz, str(girth)], check=True, capture_output=True)
    D = np.load(npz); P, N, W, tri, uv, mi, J, eye = (D[k] for k in ('P', 'N', 'W', 'tri', 'uv', 'mi', 'J', 'eye'))
    mats = [str(m) for m in D['mats']]
    kind = np.array([0 if 'body' in m else 1 if 'head' in m else 2 for m in mats])[mi]
    S = 768; H = 384
    f = lambda k: (glob.glob(f'{d}/*_{k}.tga') or [None])[0]
    body, head = load(f('body_color'), S), load(f('head_color'), S)
    hair = load(f('opacity_color'), H, 'RGBA') if f('opacity_color') else None
    hm = (finepos if look == 'birdbot' else posmap)(P, tri[kind == 1], uv[kind == 1], S)
    body, head, hair = dress(look, body, head, hair, posmap(P, tri[kind == 0], uv[kind == 0], S), hm, eye)
    if hair is None and look == 'birdbot':
        keep = kind != 2; tri, uv, kind = tri[keep], uv[keep], kind[keep]
    to8 = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    atlas = Image.new('RGBA', (S, S + H), (0, 0, 0, 255))
    atlas.paste(to8(body), (0, 0))
    if look == 'birdbot':  # the face is seen close, so it gets more of the sheet and a hole
        H2 = S; atlas = Image.new('RGBA', (S, S * 2), (0, 0, 0, 255)); atlas.paste(to8(body), (0, 0))
        face = np.dstack([head, np.clip(0.5 - tear(hm) / 0.002, 0, 1)]); atlas.paste(to8(face), (0, S))
    else: atlas.paste(to8(head).resize((H, H), Image.LANCZOS), (0, S))
    if hair is not None: atlas.paste(to8(hair), (H, S))
    def nrm(k, rough):
        a = load(f(k), S); a[..., 2] = rough; return to8(a)
    TH = atlas.height; HS = S if look == 'birdbot' else H
    na = Image.new('RGB', (S, TH), (128, 128, 190))
    na.paste(nrm('body_normal', 0.78), (0, 0)); na.paste(nrm('head_normal', 0.36 if look == 'birdbot' else 0.55).resize((HS, HS)), (0, S))
    atlas.save(f'{ASSETS}/cast/{name}.webp', quality=82, method=5)
    na.resize((S // 2, TH // 2), Image.LANCZOS).save(f'{ASSETS}/cast/{name}_n.webp', quality=80)

    # atlas uvs
    A = uv.copy(); A = np.clip(A, 0.002, 0.998)
    off = np.array([[0, 0, S], [0, S, HS], [H, S, H]])[kind]
    au = (off[:, None, 0] + A[..., 0] * off[:, None, 2]) / S
    avv = (off[:, None, 1] + (1 - A[..., 1]) * off[:, None, 2]) / TH
    order = np.argsort(kind == 2, kind='stable')
    key = np.stack([tri[order].ravel(), (au[order].ravel() * 65535).astype(int), (avv[order].ravel() * 65535).astype(int)], 1)
    u, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    vi = u[:, 0]
    v = np.zeros(len(u), DT)
    v['p'][:, :3] = np.round(P[vi] / 2 * 32767); v['n'][:, :3] = np.round(N[vi] * 127); v['uv'] = u[:, 1:]
    top = np.argsort(-W[vi], 1)[:, :4]; w = np.take_along_axis(W[vi], top, 1); w /= w.sum(1, keepdims=True)
    q = np.floor(w * 255).astype(int); q[:, 0] += 255 - q.sum(1)
    v['j'] = top; v['w'] = q
    n1 = int((kind == 2).sum()) * 3; n0 = len(inv) - n1
    idx = np.concatenate([inv, inv]).astype('<u2')
    pk = Pack()
    meta = dict(sc=2, n=len(v), v=pk.add(v.view('u1')), i=pk.add(idx), r=[n0, n1, n0, n1], eye=[round(float(e), 3) for e in eye], f=fem, J=[round(float(e), 4) for e in J.ravel()])
    print(name, len(v), pk.write(f'{ASSETS}/cast/{name}.bin', meta), J[1], J[8], J[19], J[21])
