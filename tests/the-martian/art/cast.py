"""python3 cast.py <work> <outdir>: packs characters, their texture atlases and the shared motion."""
import sys, os, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from scipy.spatial.transform import Rotation as Rot
from fetch import CACHE, CAST
from rig import BONES, PARENT, BI
from pack import Pack, weld

# Atlas layout: body 1024, head 512, hair 512.
AW, AH = 1536, 1024
RECT = {'body': (0, 0, 1024), 'head': (1024, 0, 512), 'opacity': (1024, 512, 512)}
CREW = {'watney': ((0.20, 0.25, 0.33), (0.85, 0.38, 0.12)), 'martinez': ((0.16, 0.22, 0.36), (0.8, 0.15, 0.12)), 'vogel': ((0.22, 0.27, 0.30), (0.9, 0.7, 0.15)),
        'beck': ((0.17, 0.24, 0.34), (0.2, 0.65, 0.6)), 'lewis': ((0.14, 0.19, 0.32), (0.85, 0.85, 0.85)), 'johanssen': ((0.19, 0.23, 0.35), (0.6, 0.4, 0.85))}


def region_map(d, n=1024):
    """Rasterise body position (x, y, z) and a hand flag into UV space."""
    bi = list(d['mats']).index('body')
    tv = d['tv'].reshape(-1, 3)[d['mi'] == bi]; uv = d['uv'].reshape(-1, 3, 2)[d['mi'] == bi]
    hand = np.array([('Hand' in b or 'Finger' in b) for b in BONES])
    foot = np.array([('Foot' in b or 'Toe' in b) for b in BONES])
    arm = np.array([('Arm' in b or 'Forearm' in b) for b in BONES])
    attr = np.column_stack([d['co'], d['W'][:, hand].sum(1), d['W'][:, foot].sum(1), d['W'][:, arm].sum(1)])
    out = np.zeros((n, n, 6), np.float32); hit = np.zeros((n, n), bool)
    P = np.stack([uv[..., 0] * n, (1 - uv[..., 1]) * n], -1)
    for t, q in zip(tv, P):
        x0, y0 = np.maximum(np.floor(q.min(0)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 1, n - 1)
        if x1 < x0 or y1 < y0: continue
        ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1] + .5
        (ax, ay), (bx, by), (cx, cy) = q; den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9: continue
        w0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / den; w1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / den; w2 = 1 - w0 - w1
        m = (w0 > -.08) & (w1 > -.08) & (w2 > -.08)
        val = w0[..., None] * attr[t[0]] + w1[..., None] * attr[t[1]] + w2[..., None] * attr[t[2]]
        out[y0:y1 + 1, x0:x1 + 1][m] = val[m]; hit[y0:y1 + 1, x0:x1 + 1] |= m
    _, (iy, ix) = ndimage.distance_transform_edt(~hit, return_indices=True)
    return out[iy, ix]


def recolor(img, d, base, accent):
    a = np.asarray(img, np.float32) / 255; R = region_map(d)
    x, y, z, hand, foot, arm = [R[..., i] for i in range(6)]
    L = a @ np.array([.3, .59, .11], np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    skin = (hand > .3) | ((r > g * 1.08) & (g > b * 1.05) & (r - b > .12) & (r > .45) & (g / np.maximum(r, 1e-3) > .6) & (y > 1.2) & (np.abs(x) < .12))
    cloth = (hand < .3) & (foot < .5) & (y > .11) & ~skin
    # flatten large-scale colour differences, keep folds
    w = cloth.astype(np.float32)
    mean = ndimage.gaussian_filter(L * w, 40) / np.maximum(ndimage.gaussian_filter(w, 40), 1e-3)
    det = np.clip(L / np.maximum(mean, .04), .45, 1.6) ** .8
    col = np.array(base, np.float32) * det[..., None] * 1.25
    sh = d['P'][BI['L UpperArm']]; el = d['P'][BI['L Forearm']]
    ax_ = np.abs(x); t = ((ax_ - sh[0]) * (el[0] - sh[0]) + (y - sh[1]) * (el[1] - sh[1])) / ((el[0] - sh[0]) ** 2 + (el[1] - sh[1]) ** 2)
    band = ((arm > .5) & (t > .45) & (t < .62))
    patch = (arm < .5) & (z > 0) & (np.hypot(x - .09, y - (sh[1] - .1)) < .035)
    zip_ = (arm < .5) & (z > 0) & (np.abs(x) < .006) & (y > .95)
    belt = (arm < .5) & (np.abs(y - 1.0) < .02)
    col = np.where(band[..., None], np.array(accent) * det[..., None], col)
    col = np.where(patch[..., None], np.array([.85, .85, .85]) * det[..., None] * np.where((np.hypot(x - .09, y - (sh[1] - .1)) < .022)[..., None], [.15, .3, .7], [1, 1, 1]), col)
    col = np.where((zip_ | belt)[..., None], col * .45, col)
    k = ndimage.gaussian_filter(w, 1.0)[..., None]
    shoe = ((foot >= .5) | (y <= .11))[..., None] & (hand < .5)[..., None]
    res = a * (1 - k) + col * k
    res = np.where(shoe, (L[..., None] * .5 + .03) * np.ones(3), res)
    return Image.fromarray((np.clip(res, 0, 1) * 255).astype(np.uint8))


def skinlike(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return ((r > g * 1.04) & (g > b * .98) & (r - b > .07) & (r > .22) & (g / np.maximum(r, 1e-3) > .5)).astype(np.float32)


def surface_mask(atlas, d):
    """R: skin, G: roughness, B: thin flesh that light passes through (ears, nose, fingers)."""
    a = np.asarray(atlas.convert('RGB'), np.float32) / 255; out = np.zeros((AH, AW, 3), np.float32); out[..., 1] = .8
    R = region_map(d); x, y, z, hand, foot, arm = [R[..., i] for i in range(6)]
    body = a[:1024, :1024]; L = body @ np.array([.3, .59, .11], np.float32)
    skin = np.maximum(np.clip((hand - .3) * 3, 0, 1), skinlike(body) * ((y > 1.25) & (np.abs(x) < .14) | (arm > .5) & (y < 1.2) & (np.abs(x) > .3)))
    skin = ndimage.gaussian_filter(ndimage.binary_opening(skin > .5, iterations=2).astype(np.float32), 2)
    cloth = .82 + (L - ndimage.gaussian_filter(L, 12)) * .8
    rough = np.where(foot > .5, .5, cloth); rough = rough * (1 - skin) + .48 * skin
    out[:1024, :1024] = np.dstack([skin, rough, skin * np.clip(hand, 0, 1) * .6])
    head = a[:512, 1024:]; L = head @ np.array([.3, .59, .11], np.float32)
    yy, xx = np.mgrid[0:512, 0:512] / 512.
    face = np.exp(-(((xx - .5) / .2) ** 2 + ((yy - .42) / .25) ** 2))
    ref = np.median(L[200:260, 200:310])
    hs = np.clip(skinlike(head) * .8 + face * 1.1 - (L < ref * .55) * .8, 0, 1) * (yy < .78) + (yy < .78) * 0
    hs = np.where((yy > .7) & (xx < .4), 0, hs)
    hs = ndimage.gaussian_filter(hs.astype(np.float32), 3)
    ears = np.exp(-(((np.abs(xx - .5) - .27) / .06) ** 2 + ((yy - .42) / .1) ** 2)); nose = np.exp(-(((xx - .5) / .05) ** 2 + ((yy - .43) / .06) ** 2))
    tzone = np.exp(-(((xx - .5) / .08) ** 2 + ((yy - .36) / .14) ** 2))
    hr = .62 * (1 - hs) + (.5 - .14 * tzone + (L - ndimage.gaussian_filter(L, 6)) * 1.5) * hs
    eye = ((yy > .8) & (xx > .18) & (xx < .36)).astype(np.float32)
    out[:512, 1024:] = np.dstack([hs, np.where(eye > 0, .12, hr), np.clip(ears + nose * .5, 0, 1) * hs])
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).resize((AW // 4, AH // 4), Image.LANCZOS)


def skin_attrs(W):
    idx = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, idx, 1); w = w / np.maximum(w.sum(1, keepdims=True), 1e-6)
    q = np.round(w * 255).astype(np.int32); q[:, 0] += 255 - q.sum(1)
    return {'j': (idx.astype(np.uint8), 'u1'), 'w': (q.astype(np.uint8), 'u1')}


def skel(P, Q): return {'P': np.round(P, 4).ravel().tolist(), 'Q': np.round(Q, 5).ravel().tolist()}


def character(who, work, out):
    d = np.load(f'{work}/{who}.npz'); src = f'{CACHE}/rb/{who}'
    load = lambda k: Image.open(glob.glob(f'{src}/*_{k}.tga')[0])
    atlas = Image.new('RGBA', (AW, AH), (0, 0, 0, 255)); nat = Image.new('RGB', (AW // 2, AH // 2), (128, 128, 255))
    mats = list(d['mats']); tv = d['tv'].reshape(-1, 3); uv = d['uv'].reshape(-1, 3, 2).copy(); n = d['n'].reshape(-1, 3, 3)
    keep = np.zeros(len(tv), bool)
    for i, m in enumerate(mats):
        if m not in RECT: continue
        x, y, s = RECT[m]
        im = load(f'{m}_color').convert('RGBA' if m == 'opacity' else 'RGB').resize((s, s), Image.LANCZOS)
        if m == 'body' and who in CREW: im = recolor(im, d, *CREW[who])
        if m == 'opacity':
            a = np.asarray(im).astype(np.float32); solid = a[..., 3] > 60
            if solid.any():
                _, (iy, ix) = ndimage.distance_transform_edt(~solid, return_indices=True); a[..., :3] = a[iy, ix, :3]
            im = Image.fromarray(a.astype(np.uint8))
        else:
            nat.paste(load(f'{m}_normal').convert('RGB').resize((s // 2, s // 2), Image.LANCZOS), (x // 2, y // 2))
        atlas.paste(im.convert('RGBA'), (x, y))
        sel = d['mi'] == i; keep |= sel
        q = np.clip(uv[sel], 0.002, 0.998)
        uv[sel] = np.stack([(x + q[..., 0] * s) / AW, 1 - (y + (1 - q[..., 1]) * s) / AH], -1)
    scale = 1 if who == 'watney' else 2 / 3
    size = (int(AW * scale), int(AH * scale))
    atlas.resize(size, Image.LANCZOS).save(f'{out}/{who}.webp', quality=80, method=5)
    nat.save(f'{out}/{who}_n.webp', quality=75, method=5)
    surface_mask(atlas, d).save(f'{out}/{who}_m.webp', quality=85, method=5)
    # opaque first, hair last
    oi = mats.index('opacity') if 'opacity' in mats else -1
    order = np.concatenate([np.nonzero(keep & (d['mi'] != oi))[0], np.nonzero(keep & (d['mi'] == oi))[0]])
    nsolid = int((keep & (d['mi'] != oi)).sum()) * 3
    vi = tv[order].ravel(); nr = n[order].reshape(-1, 3); t = uv[order].reshape(-1, 2)
    first, idx = weld(vi[:, None].astype(float), np.round(nr, 2), t)
    pk = Pack(**skel(d['P'], d['Q']), solid=nsolid, normal=os.path.exists(f'{out}/{who}_n.webp'))
    pk.meta['mesh'] = pk.mesh('m', d['co'][vi[first]], nr[first], t[first], idx, skin_attrs(d['W'][vi[first]]))
    pk.save(f'{out}/{who}.bin')


def anims(work, out):
    A = np.load(f'{work}/anim.npz'); names = sorted({k[:-2] for k in A if k.endswith('_q')})
    par = [BI[PARENT[b]] if PARENT[b] else -1 for b in BONES]
    pk = Pack(bones=BONES, parent=par, clips={})
    for nm in names:
        P, Q, fps = A[nm + '_p'].astype(float), A[nm + '_q'].astype(float), float(A[nm + '_fps'])
        kind = nm[2:]; F = len(P); loco = kind in ('walk', 'run', 'limp')
        root = P[:, 0].copy(); speed = 0
        if loco:
            # one cycle; strip forward travel
            trav = root[-1] - root[0]; speed = np.hypot(trav[0], trav[2]) / ((F - 1) / fps)
            root[:, [0, 2]] -= np.linspace(0, 1, F)[:, None] * trav[[0, 2]]
            root[:, [0, 2]] -= root[:, [0, 2]].mean(0)
            P, Q, root = P[:-1], Q[:-1], root[:-1]
        else:
            # keep the liveliest stretch of long takes
            W_ = 40 if kind in ('cheer', 'wave', 'work', 'table') else 60
            if F > W_:
                hands = P[:, [BI['L Hand'], BI['R Hand']]] - P[:, :1]
                act = np.linalg.norm(hands - hands[0], axis=2).sum(1) + 3 * np.r_[0, np.linalg.norm(np.diff(hands, axis=0), axis=2).sum(1)]
                i0 = int(np.convolve(act, np.ones(W_), 'valid').argmax()) if kind not in ('idle', 'sit', 'crouch', 'listen', 'look', 'sad') else min(10, F - W_)
                P, Q, root = P[i0:i0 + W_], Q[i0:i0 + W_].copy(), root[i0:i0 + W_].copy(); F = W_
            root[:, [0, 2]] -= root[:, [0, 2]].mean(0)
            k = min(10, F // 4)  # cross-fade the tail into the head for a loop
            for i in range(k):
                t = (i + 1) / (k + 1); j = F - k + i
                a, b = Q[j], Q[0].copy(); b[(a * b).sum(1) < 0] *= -1
                q = a * (1 - t) + b * t; Q[j] = q / np.linalg.norm(q, axis=1, keepdims=True); root[j] = root[j] * (1 - t) + root[0] * t
        L = np.zeros_like(Q)
        for b in range(len(BONES)):
            w = Rot.from_quat(Q[:, b])
            L[:, b] = (w if par[b] < 0 else Rot.from_quat(Q[:, par[b]]).inv() * w).as_quat()
            for f in range(1, len(L)):
                if L[f, b] @ L[f - 1, b] < 0: L[f, b] *= -1
        leg = np.linalg.norm(P[0, BI['L Thigh']] - P[0, BI['L Calf']]) + np.linalg.norm(P[0, BI['L Calf']] - P[0, BI['L Foot']])
        pk.add(nm + '.q', np.round(L * 4096).transpose(1, 2, 0), '<i2'); pk.add(nm + '.r', root, '<f4')
        pk.meta['clips'][nm] = {'n': len(L), 'fps': fps, 'speed': round(float(speed), 3), 'leg': round(float(leg), 4)}
        print(nm, len(L), round(float(speed), 2), root[0].round(2))
    pk.save(f'{out}/anim.bin')


if __name__ == '__main__':
    work, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
    for w in sys.argv[3:] or ['anim', *CAST]:
        anims(work, out) if w == 'anim' else character(w, work, out)
