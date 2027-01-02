"""Grows guide strands over each head of the cast, for js/gfx/cast-hair.js.
  python3 groom.py <cast dir> [ids...]
Strands are rooted where the head's texture shows hair, combed along the flow read from that
texture and from the style, and kept just off the surface the avatar's hair occupies.
Beards are grown the same way and tied to the vertices of the face so that they move with it.
Writes <cast dir>/groom.bin."""
import sys, os
import numpy as np, cv2
from PIL import Image
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import castfile
from pack import Pack

# style: flow ('back', 'side', 'down', 'crop', 'tie', 'sweep'), length m, lift m, guides, wave
# k: how strongly the strands show; paint: how closely they follow the flow painted in the texture
S = lambda flow, L, lift=0.006, n=700, **k: dict(flow=flow, L=L, lift=lift, n=n, **k)
GROOMS = {
    'grace': S('side', 0.075, 0.008, 1100, wave=0.4, part=0.03),
    'graceold': S('side', 0.07, 0.007, 1100, wave=0.4, part=0.03, k=0.8, inset=0.002, beard=dict(L=0.009, n=2200, col=(0.7, 0.68, 0.65))),
    'stratt': S('tie', 0.16, 0.004, 1000, wave=0.1, k=0.85),
    'dimitri': S('crop', 0.022, 0.003, 700, k=0.7, beard=dict(L=0.007, n=900, auto=1)),
    'lokken': S('down', 0.1, 0.003, 800, wave=0.1, part=0.02, k=0.5, paint=1.5),
    'yao': S('back', 0.05, 0.005, 800, wave=0.1, k=0.85),
    'ilyukhina': S('sweep', 0.1, 0.002, 800, wave=0.05, part=0.045, k=0.45, paint=2.0),
    'shapiro': S('down', 0.14, 0.004, 600, k=0.7, paint=1.2), 'marissa': S('tie', 0.12, 0.004, 600, k=0.7),
    'lamai': S('tie', 0.14, 0.004, 600, k=0.8), 'xi': S('down', 0.12, 0.004, 600, part=0.03, k=0.7, paint=1.2),
    'dubois': S('crop', 0.01, 0.002, 600, k=0.6),
}
K = 8  # points per guide


def nrm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def sample(X, N, UV, T, count, rng):
    A, B, C = X[T[:, 0]], X[T[:, 1]], X[T[:, 2]]; area = np.linalg.norm(np.cross(B - A, C - A), axis=1) / 2
    i = rng.choice(len(T), count, p=area / area.sum()); u, v = rng.random(count), rng.random(count); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]
    w = np.stack([1 - u - v, u, v], 1)[..., None]; g = lambda a: (a[T[i]] * w).sum(1)
    return g(X), nrm(g(N)), g(UV), T[i][np.arange(count), w[..., 0].argmax(1)]


def tex(img, uv):
    h, w = img.shape[:2]; return img[np.clip(((1 - uv[:, 1]) * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)]


def flowfield(img):
    """Direction of the strands painted in a texture, from its structure tensor."""
    g = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY); gx, gy = cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1)
    b = lambda a: cv2.GaussianBlur(a, (0, 0), 6); xx, yy, xy = b(gx * gx), b(gy * gy), b(gx * gy)
    return np.dstack([xx - yy, 2 * xy, xx + yy])


def tangents(X, UV, T):
    e1, e2 = X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]; d1, d2 = UV[T[:, 1]] - UV[T[:, 0]], UV[T[:, 2]] - UV[T[:, 0]]
    r = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; r = np.where(np.abs(r) < 1e-12, 1e-12, r)[:, None]
    t = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / r; b = (e2 * d1[:, :1] - e1 * d2[:, :1]) / r
    TT, BB = np.zeros_like(X), np.zeros_like(X)
    for k in range(3): np.add.at(TT, T[:, k], nrm(t)); np.add.at(BB, T[:, k], nrm(b))
    return nrm(TT), nrm(BB)


def groom(cid, D, spec):
    m = castfile.load(f'{D}/{cid}.bin'); X, N, UV = m['X'], m['N'], m['UV']; T = castfile.tris(m, 'head'); H = castfile.tris(m, 'hair')
    img = np.asarray(Image.open(f'{D}/{cid}_h.webp').convert('RGB').resize((1024, 1024), Image.LANCZOS), np.float32) / 255
    rng = np.random.default_rng(len(cid) * 7 + 1)
    eye = np.array(m['eyes'][0][:3]); E = np.array([0, eye[1], eye[2]]); lm = {k: np.array(v) - E for k, v in m['lm'].items()}
    P, Nn, U, V = sample(X, N, UV, T, 60000, rng); Q = P - E
    inner = (U[:, 0] < 0.25) & (U[:, 1] < 0.4)
    keep = ~inner; P, Nn, U, V, Q = P[keep], Nn[keep], U[keep], V[keep], Q[keep]
    col = tex(cv2.GaussianBlur(img, (0, 0), 2), U); lab = cv2.cvtColor(col[None], cv2.COLOR_RGB2Lab)[0]
    cheek = (np.abs(np.abs(Q[:, 0]) - 0.035) < 0.012) & (np.abs(Q[:, 1] + 0.03) < 0.012) & (Nn[:, 2] > 0.5)
    top = Q[:, 1] > Q[:, 1].max() - 0.03
    sk, hc = np.median(lab[cheek], 0), np.median(lab[top], 0); w = np.array([0.7, 1.6, 1.6])
    ds, dh = np.linalg.norm((lab - sk) * w, axis=1), np.linalg.norm((lab - hc) * w, axis=1)
    # where hair may grow: above the hairline in front, behind the ears at the sides
    ax = np.abs(Q[:, 0]); line = np.interp(Q[:, 2], [-0.2, -0.13, -0.09, -0.05, -0.02, 0.03], [-0.13, -0.1, -0.03, 0.0, 0.03, 0.045])
    if spec['flow'] in ('down', 'tie', 'sweep'): line = line - 0.06 * ss(-0.04, -0.1, Q[:, 2]) - 0.08 * ((ax > 0.06) & (spec['flow'] == 'down'))
    ear = (ax > 0.068) & (Q[:, 1] < 0.012) & (Q[:, 1] > -0.06) & (Q[:, 2] > -0.115) & (Q[:, 2] < -0.07) & (spec['flow'] != 'down')
    region = (Q[:, 1] > line) & ~ear & ~((Q[:, 2] > -0.03) & (ax < 0.05) & (Q[:, 1] < 0.04))
    hair = region & ((dh < ds) | (Q[:, 1] > line + 0.05) & (Q[:, 2] < -0.02))
    # tidy the mask
    tree = cKDTree(P); _, nb = tree.query(P, 24); frac = hair[nb].mean(1); hair = frac > 0.55
    # how far each point lies inside the hair
    edge = cKDTree(P[~hair]).query(P)[0] if (~hair).any() else np.ones(len(P))

    # the outer surface of the hair: the head plus its cards
    SP, SN = P, Nn
    if len(H):
        hp, hn, hu, _ = sample(X, N, UV, H, 20000, rng); hq = hp - E
        ok = ~((np.abs(hq[:, 0]) < 0.06) & (np.abs(hq[:, 1]) < 0.03) & (hq[:, 2] > -0.01)); hp = hp[ok]
        c0 = E + [0, 0.02, -0.09]; SP = np.vstack([P, hp]); SN = np.vstack([Nn, nrm(hp - c0)])
    stree = cKDTree(SP)
    # flow read from the paint
    F = flowfield(img); TT, BB = tangents(X, UV, T); f = tex(F, U)
    ang = 0.5 * np.arctan2(f[:, 1], f[:, 0]) + np.pi / 2; coh = np.hypot(f[:, 0], f[:, 1]) / (f[:, 2] + 1e-6)
    painted = nrm(TT[V] * np.cos(ang)[:, None] - BB[V] * np.sin(ang)[:, None])

    c0 = np.array([0, 0.02, -0.09]); tie = np.array([0, 0.0, -0.2]); part = spec.get('part', 0.0)
    if spec['flow'] == 'tie':
        back = Q[hair]; tie = np.array([0, np.median(back[back[:, 2] < np.percentile(back[:, 2], 8)][:, 1]), np.percentile(back[:, 2], 10)])
    def style(q):
        fl = spec['flow']; down = np.tile([0, -1.0, 0], (len(q), 1)); topness = ss(0.03, 0.09, q[:, 1])[:, None]
        if fl == 'tie': return nrm(tie - q) + down * (q[:, 2] < tie[2] + 0.01)[:, None] * 3
        if fl == 'down':
            s = np.sign(q[:, 0] - part)[:, None]; return nrm(np.hstack([s * 0.9, np.full_like(s, -0.5), np.full_like(s, -0.35)]) * topness + down * (1 - topness))
        if fl == 'sweep':
            s = np.sign(q[:, 0] - part)[:, None]; return nrm(np.hstack([s, np.full_like(s, -0.6), np.full_like(s, -0.2)]) * topness + down * (1 - topness))
        if fl == 'crop': return nrm(np.tile([0, -0.3, 1.0], (len(q), 1)) * topness + (down + [0, 0, 0.4]) * (1 - topness))
        if fl == 'back': return nrm(np.tile([0, 0.1, -1.0], (len(q), 1)) * (0.4 + topness) + down * (1 - topness) * 0.8)
        s = np.sign(q[:, 0] - part)[:, None]; d = np.hstack([s * 0.8, np.full_like(s, 0.1), np.full_like(s, 0.35)])
        return nrm(d * topness + (down + [0, 0, -0.35]) * (1 - topness))

    idx = np.where(hair & (edge > spec.get('inset', 0.006)))[0]; n = min(spec['n'], len(idx)); pick = rng.choice(idx, n, replace=False)
    L = spec['L'] * rng.uniform(0.7, 1.15, n)
    if spec['flow'] in ('side', 'back'): L *= 0.55 + 0.6 * ss(0.0, 0.1, Q[pick, 1])
    lift = spec['lift'] * rng.uniform(0.3, 1.3, n)
    G = np.zeros((n, K, 3)); p = P[pick].copy(); G[:, 0] = p; d = None; ph = rng.uniform(0, 6.3, n); alive = np.ones((n, 1))
    for k in range(1, K):
        _, j = stree.query(p); _, jh = tree.query(p); sn = nrm(SN[j] * 0.5 + Nn[jh] * 0.5)
        want = style(p - E); pf = painted[jh]; pf = pf * np.sign((pf * want).sum(1, keepdims=True) + 1e-9)
        want = nrm(want + pf * (spec.get('paint', 0.6) * coh[jh])[:, None])
        d = want if d is None else nrm(d * 0.6 + want * 0.4)
        d = nrm(d - sn * (d * sn).sum(1, keepdims=True))
        side = nrm(np.cross(sn, d)); t = k / (K - 1)
        p0 = p
        p = p + (d + side * (np.sin(ph + t * 7) * spec.get('wave', 0.15) * 0.5)[:, None]) * (L / (K - 1))[:, None]
        _, j = stree.query(p); _, jh = tree.query(p)
        # rest on the surface
        h = ((p - P[jh]) * Nn[jh]).sum(1, keepdims=True); target = (lift * np.sin(np.pi * min(t * 1.3, 1) * 0.8) + 0.001)[:, None]
        outer = ((SP[j] - P[jh]) * Nn[jh]).sum(1, keepdims=True).clip(0, 0.03)
        p = p + Nn[jh] * (np.maximum(target, outer * 0.8 + 0.002 * t) - h) * 0.8
        # strands end where the hair does, and never cross the face
        q = p - E; face = (np.abs(q[:, 0]) < 0.062) & (q[:, 1] < (0.0 if spec['flow'] == 'sweep' else 0.05)) & (q[:, 2] > -0.04)
        alive = alive * (~face & (frac[jh] > 0.25))[:, None]
        p = np.where(alive > 0, p, p0 + d * 0.0008)
        G[:, k] = p
    C = col[pick]; med = np.median(C, 0); C = med + (C - med) * 0.5
    grown = np.linalg.norm(G[:, -1] - G[:, 0], axis=1) > spec['L'] * 0.2; G, C, n = G[grown], C[grown], grown.sum()
    out = dict(G=G, C=C, anchor=np.full(n, -1))

    b = spec.get('beard')
    if b:
        my = lm['mouth'][1] + 0.006; cx = 0.027
        lips = (ax / (cx + 0.004)) ** 2 + ((Q[:, 1] - my) / 0.013) ** 2 < 1
        edge = my - 0.012 + np.maximum(ax - 0.02, 0) * 0.8
        mous = (ax < 0.031) & (Q[:, 1] > my + 0.009) & (Q[:, 1] < my + 0.019 - ax * 0.15)
        jaw = (Q[:, 1] < edge) & (Q[:, 1] > my - 0.062 + ax * 0.3) & (Q[:, 2] > -0.065) & ~((ax < cx) & (Q[:, 1] > my - 0.013))
        zone = (mous | jaw) & ~lips & (Q[:, 2] > -0.08)
        if b.get('auto'): zone &= (ds > 14) & (lab[:, 1] < sk[1] - 3)
        _, nb = tree.query(P, 120); dens = zone[nb].mean(1) * zone
        cand = np.where(dens > 0.5)[0]; cand = cand[rng.random(len(cand)) < ss(0.5, 1.0, dens[cand])]
        nb_ = min(b['n'], len(cand)); pk = rng.choice(cand, nb_, replace=False)
        q = Q[pk]; Lb = b['L'] * rng.uniform(0.6, 1.2, nb_) * (0.7 + 0.6 * ss(my, my - 0.05, q[:, 1]) * ss(0.05, 0.0, np.abs(q[:, 0]))) * (0.4 + 0.6 * ss(0.5, 1.0, dens[pk]))
        Lb = np.where(q[:, 1] > my, Lb * 0.8, Lb)
        B = np.zeros((nb_, K, 3)); p = P[pk].copy(); B[:, 0] = p
        g = nrm(np.stack([q[:, 0] * 8, -np.ones(nb_), np.full(nb_, 0.15)], 1) + rng.normal(0, 0.18, (nb_, 3)))
        d = nrm(Nn[pk] * 0.35 + g * 0.9)
        for k in range(1, K):
            d = nrm(d + g * 0.5); p = p + d * (Lb / (K - 1))[:, None]
            _, jh = tree.query(p); h = ((p - P[jh]) * Nn[jh]).sum(1, keepdims=True); p = p + Nn[jh] * (np.maximum(0.001 - h, 0) - np.maximum(h - 0.002 - Lb[:, None] * 0.2, 0))
            B[:, k] = p
        bc = col[pk] if 'col' not in b else np.tile(b['col'], (nb_, 1)) * rng.uniform(0.8, 1.15, (nb_, 1))
        out = dict(G=np.vstack([out['G'], B]), C=np.vstack([out['C'], bc]), anchor=np.r_[out['anchor'], V[pk]])
    return out, E


def main():
    D = sys.argv[1]; ids = sys.argv[2:] or list(GROOMS)
    pk = Pack(k=K, grooms={}); allG, allC, allA = [], [], []; off = 0
    for cid in ids:
        o, E = groom(cid, D, GROOMS[cid]); n = len(o['G'])
        # shuffle so that any prefix is an even thinning
        r = np.random.default_rng(0).permutation(n)
        G = o['G'][r] - E
        pk.meta['grooms'][cid] = dict(off=off, n=n, k=GROOMS[cid].get('k', 1.0)); off += n
        allG.append(np.round(G * 20000)); allC.append(np.round(np.clip(o['C'][r], 0, 1) * 255)); allA.append(o['anchor'][r] + 1)
        print(cid, n, np.median(o['C'], 0).round(2))
    pk.add('g', np.concatenate(allG), '<i2'); pk.add('c', np.concatenate(allC), 'u1'); pk.add('a', np.concatenate(allA), '<u2')
    print(pk.save(f'{D}/groom.bin') // 1000, 'K raw', os.path.getsize(f'{D}/groom.bin') // 1000, 'K')


main()
