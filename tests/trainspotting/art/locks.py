"""Hair cut and combed lock by lock over a scalp, and moustaches grown hair by hair.
A cut is described as dict(style='crop'|'back'|'quiff'|'side'|'mop'|'spiky'|'perm'|'buzz', c=colour, root=colour, len=metres, vol=metres, ...).
Each style has its own defaults (STYLES); anything given overrides them."""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree
from rig import BI, norm
from paintkit import C, lum, ss, mix, noise, grain, normal_from
import groom

C0 = np.array([0, .02, -.07])
R4 = lambda top, front, side, back: dict(top=top, front=front, side=side, back=back)

STYLES = {
    'buzz': dict(flow='crop', n=0, thin=.15, soft=.012, own=.8, grain=1.3, under=.55),
    'crop': dict(flow='crop', len=.04, vol=.006, w=.03, n=.7, lens=R4(1.2, 1.0, .6, .65), vols=R4(1.3, 1.2, .4, .45), dens=R4(1, 1, .3, .3), mess=.25, lift=.1, clump=.3, over=.003, fringe=1.8, mix=(.3, .3, .15, .25)),
    'back': dict(flow='back', len=.08, vol=.009, w=.03, n=.8, lens=R4(1.2, 1.3, .7, .7), vols=R4(1.2, 1.5, .45, .5), dens=R4(1, 1, .4, .3), mess=.06, lift=.05, clump=.35, seg=5, over=.002, k=1.1, mix=(.3, .3, .2, .2)),
    'quiff': dict(flow='quiff', len=.06, vol=.012, w=.03, lens=R4(1.1, 1.4, .55, .6), vols=R4(1.2, 1.8, .4, .45), dens=R4(1, 1, .3, .3), mess=.15, lift=.35, clump=.45, seg=5, over=.003),
    'tousle': dict(flow='crop', len=.055, vol=.011, w=.03, lens=R4(1.15, 1.15, .7, .7), vols=R4(1.3, 1.3, .6, .6), dens=R4(1, 1, .6, .6), mess=.35, lift=.25, clump=.6, seg=5, over=.005, fringe=3.5, k=1.2, mix=(.25, .35, .25, .15)),
    'spiky': dict(flow='spiky', len=.04, vol=.008, w=.024, lens=R4(1.2, 1.2, .5, .55), vols=R4(1.2, 1.3, .4, .45), dens=R4(1, 1, .25, .3), mess=.3, lift=.7, clump=.9, over=.003, mix=(.15, .35, .4, .1)),
    'side': dict(flow='side', len=.065, vol=.009, w=.03, n=.8, lens=R4(1.2, 1.2, .6, .7), vols=R4(1.3, 1.3, .45, .5), dens=R4(1, 1, .4, .4), mess=.1, lift=.08, clump=.35, seg=5, over=.004, fringe=2.5),
    'centre': dict(flow='centre', len=.1, vol=.012, w=.03, lens=R4(1.2, 1.2, .9, .9), vols=R4(1.1, 1.2, .8, .8), mess=.15, lift=.08, clump=.4, seg=6, over=.012, fringe=1.8),
    'mop': dict(flow='crop', len=.085, vol=.016, w=.032, lens=R4(1.1, 1.0, .9, 1.0), vols=R4(1.2, 1.2, .9, 1.0), mess=.35, lift=.2, clump=.55, seg=6, over=.018, fringe=1.6, wave=.5, grav=.3, mix=(.3, .35, .2, .15)),
    'perm': dict(flow='crop', len=.05, vol=.022, w=.034, lens=R4(1, 1, 1, 1), vols=R4(1.1, 1.1, 1, 1), mess=.6, lift=.35, clump=.5, seg=5, over=.012, wave=1., curl=.006),
}


def spec(g):
    s = g.get('style', 'crop')
    return {**STYLES[s], **g}


def B(): return groom.B


def scatter(v, t, n, seed=0):
    """Points spread evenly over a mesh: positions, the triangle each lies on and its weights there."""
    A, Bq, Cq = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    area = np.linalg.norm(np.cross(Bq - A, Cq - A), axis=1)
    r = np.random.default_rng(seed); i = r.choice(len(t), n, p=area / area.sum())
    u, w = r.random(n), r.random(n); f = u + w > 1; u[f], w[f] = 1 - u[f], 1 - w[f]
    W = np.stack([1 - u - w, u, w], 1)
    return (v[t[i]] * W[..., None]).sum(1), i, W


def sph(D):
    return np.arctan2(D[..., 0], D[..., 2]), np.arcsin(np.clip(D[..., 1], -1, 1))


def dirs(az, el): return np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], -1)


def look(A, D):
    """Samples a map laid out by azimuth (across) and elevation (down the rows, from below)."""
    NE, NA = A.shape; az, el = sph(D)
    a = (az + np.pi) / (2 * np.pi) * NA - .5; e = np.clip((el + np.pi / 2) / np.pi * NE - .5, 0, NE - 1)
    P = np.concatenate([A[:, -2:], A, A[:, :2]], 1)
    return ndimage.map_coordinates(P, [np.atleast_1d(e).ravel(), np.atleast_1d(a).ravel() + 2], order=1, mode='nearest').reshape(np.shape(az))


def hairline(x, y, z, line=0., soft=.01):
    """Where short hair grows, from positions relative to the eyes."""
    ang = np.abs(np.arctan2(x, z + .07))
    edge = np.interp(ang, [0, .3, .55, .9, 1.15, 1.3, 1.4, 1.5, 1.65, 1.85, 2.05, 2.3, 2.6, 3.15], [.064, .064, .066, .052, .03, .0, -.012, .012, .022, .018, -.01, -.05, -.068, -.072]) + line
    return ss(edge - .004, edge + soft, y) * (np.hypot(x, z + .07) < .2)


def smooth(a, k): return ndimage.gaussian_filter(a, k, mode=('nearest', 'wrap'))


class Scalp:
    """The outside of a head as a radius for every direction from its middle, how hairy it is there and how far inside the hairline."""
    NA, NE = 160, 80

    def __init__(s, head, d, mask, g):
        s.F = groom.frame(d); s.c = s.F + C0; s.g = g
        keep = (head.mouth[head.t].max(1) < .5) & (head.face[head.t, 0].max(1) < .5)
        s.t = t = head.t[keep]
        _, s.i, s.W = scatter(head.v, t, 120000)
        uv = (head.uv[t[s.i]] * s.W[..., None]).sum(1); S = mask.shape[0]
        h = mask[np.clip(((1 - uv[:, 1]) * S).astype(int), 0, S - 1), np.clip((uv[:, 0] * S).astype(int), 0, S - 1)]
        R, H = s.measure(head, h)
        sm = smooth
        az_, el_ = np.meshgrid((np.arange(s.NA) + .5) / s.NA * 2 * np.pi - np.pi, (np.arange(s.NE) + .5) / s.NE * np.pi - np.pi / 2)
        s.az, s.el = az_, el_; s.D = dirs(az_, el_)
        # one clean outline: pinholes filled, specks dropped
        Q = s.D * s.R[..., None] + C0
        hl = lambda l: hairline(Q[..., 0], Q[..., 1], Q[..., 2], l) > .5
        if g.get('shape') == 'line': inside = hl(g.get('line', 0.))
        else:
            inside = sm(H, 1.6) > g.get('th', .45)
            if not g.get('bald'): inside |= hl(.025) | (hl(.004) & (np.abs(az_) > 1.7))
            inside &= hl(g.get('line', -.012))
        inside &= el_ > -1.05
        big = np.concatenate([inside] * 3, 1)
        big = ndimage.binary_closing(big, iterations=2); big = ndimage.binary_opening(big, iterations=1)
        lab, n = ndimage.label(big)
        if n > 1:
            cnt = np.bincount(lab.ravel()); cnt[0] = 0; big = cnt[lab] > cnt.max() * .15
        inside = big[:, s.NA:2 * s.NA]
        s.inside = inside
        pts = (s.D * s.R[..., None]).reshape(-1, 3); ins = inside.ravel()
        E = np.full(len(pts), -.1)
        if ins.any() and (~ins).any():
            E[ins] = cKDTree(pts[~ins]).query(pts[ins])[0]; E[~ins] = -cKDTree(pts[ins]).query(pts[~ins])[0]
        s.E = sm(np.clip(E, -.1, .15).reshape(inside.shape), 1.2)

    def measure(s, head, h=None):
        P = (head.v[s.t[s.i]] * s.W[..., None]).sum(1)
        q = P - s.c; r = np.linalg.norm(q, axis=1); D = q / r[:, None]
        az, el = sph(D)
        ia = ((az + np.pi) / (2 * np.pi) * s.NA).astype(int) % s.NA; ie = np.clip(((el + np.pi / 2) / np.pi * s.NE).astype(int), 0, s.NE - 1)
        R = np.zeros((s.NE, s.NA)); np.maximum.at(R, (ie, ia), r)
        ix = ndimage.distance_transform_edt(R == 0, return_distances=False, return_indices=True)
        H = np.zeros_like(R)
        if h is not None:
            N = np.zeros_like(R); out = r > R[ie, ia] - .008
            np.add.at(H, (ie[out], ia[out]), h[out]); np.add.at(N, (ie[out], ia[out]), 1)
            H = (H / np.maximum(N, 1))[ix[0], ix[1]]
        R = R[ix[0], ix[1]]
        s.R = smooth(R, 1.3); s.S = smooth(R, 4.)
        return R, H

    def rad(s, D): return look(s.R, D)
    def edge(s, D): return look(s.E, D)


# ------------------------------------------------------------------ combing
def tangent(f, D): return norm(f - D * (f * D).sum(-1, keepdims=True))


def flow(D, g):
    """Which way the hair lies at each direction D from the middle of the head."""
    style = g.get('flow', 'crop')
    az, el = sph(D); x, y, z = D[..., 0], D[..., 1], D[..., 2]
    up = ss(.2, .75, el)[..., None]; fr = ss(.2, .8, z)[..., None]
    down = np.array([0, -1., 0]); one = np.ones_like(D)
    whorl = norm(np.array(g.get('whorl', (.12, .82, -.55))))
    nat = tangent(D - whorl + 1e-3, D)
    sweep = g.get('sweep', 0.)
    if style in ('crop', 'spiky'):
        f = nat + down * (1 - up) * .8 + np.array([sweep, 0, 0]) * up
        if style == 'spiky': f = f * (1 - fr * up) + np.array([sweep, .4, -.5]) * fr * up
    elif style == 'back':
        f = np.array([sweep * .6, .25, -1.]) * one * up + np.array([0, -.5, -1.]) * (1 - up)
        f = f + down * ss(-.3, -.8, z)[..., None] * (1 - up) * 1.5
    elif style == 'quiff':
        f = np.array([sweep, .5, -.8]) * one * up + np.array([0, -.7, -.8]) * (1 - up)
        f = f + down * ss(-.3, -.8, z)[..., None] * (1 - up) * 1.5
    elif style in ('side', 'centre'):
        part = g.get('part', .35 if style == 'side' else 0.); sg = np.sign(x - part)[..., None]
        top = np.concatenate([sg * 1., np.zeros_like(sg), np.full_like(sg, g.get('fwd', .45 if style == 'side' else .3))], -1)
        bk = ss(-.2, -.6, z)[..., None]
        top = top * (1 - bk) + nat * bk
        f = top * up + np.array([0, -1., -.3]) * (1 - up)
    else: raise ValueError(style)
    return tangent(f + 1e-4, D)


def region(D, g, key, dflt=1.):
    """Blends a value given for the top, front, sides and back of the head."""
    az, el = sph(D); a = np.abs(az)
    k = g.get(key, {})
    if not isinstance(k, dict): return np.full(np.shape(el), k * dflt)
    base = np.interp(a, [0, .6, 1.5, 2.2, 3.15], [k.get('front', 1), k.get('front', 1), k.get('side', 1), k.get('back', 1), k.get('back', 1)])
    u = ss(.35, .9, el)
    top = k.get('top', 1.) * np.ones_like(el)
    top = top + (k.get('front', k.get('top', 1.)) - top) * ss(.3, .8, D[..., 2])
    return base * (1 - u) + top * u


# ------------------------------------------------------------------ colour
def colours(g):
    c = C(g['c']); r = C(g['root']) if g.get('root') is not None else c * .6
    tip = C(g['tip']) if g.get('tip') is not None else np.minimum(c * 1.12 + .015, 1)
    return r, c, tip


def ramp(t, g):
    """t 0 at the root, 1 at the tip."""
    r, c, tip = colours(g)
    rl = g.get('roots', .35)
    t = np.asarray(t)[..., None]
    return np.where(t < rl, r + (c - r) * ss(0, 1, t / rl), c + (tip - c) * np.clip((t - rl) / (1 - rl), 0, 1))


# ------------------------------------------------------------------ the texture of the locks
GREY = .82  # mean brightness of the lock texture
# The atlas is a 4 x 4 grid of cells, roots at the bottom of each.
# 0-3 wide fringes, 4-7 clumps, 8-11 locks, 12-15 wisps.
CELLS = ['fringe'] * 4 + ['clump'] * 4 + ['lock'] * 4 + ['wisp'] * 4


def peak(g): return np.maximum(np.max(colours(g), 0) * 1.12, .05)
def tint(c, g): return np.clip(c / (peak(g) * GREY), 0, 1)


def cell_uv(c, u, v, G=4):
    """u across the cell, v from root to tip."""
    cx, cy = c % G, c // G
    return np.stack([(cx + .03 + .94 * u) / G, (cy + .03 + .94 * v) / G], -1)


def atlas(g, S=512, cells=CELLS, G=4):
    """Tufts of hair in a grid, in the lightest colour of the cut. Vertices darken it."""
    r = np.random.default_rng(g.get('seed', 5)); K = 2; N = S * K; W = N // G
    A = Image.new('L', (N, N), 0); V = Image.new('L', (N, N), 200)
    da, dv = ImageDraw.Draw(A), ImageDraw.Draw(V)
    clump = g.get('clump', .35); wave = g.get('wave', .12); k = g.get('k', 1.)
    s_ = np.linspace(0, 1, 13); px = W / 256
    for i, kind in enumerate(cells):
        x0 = (i % G) * W; y1 = N - (i // G) * W
        n, ncl, pull0, wide, st0, lo = {
            'fringe': (300, 8, .25 + clump * .4, .42, .3, .4),
            'clump': (220, 4, .3 + clump * .55, .38, .3, .5),
            'lock': (130, 2, .4 + clump * .5, .3, .3, .55),
            'wisp': (46, 3, .2 + clump * .4, .36, .3, .5),
            'tuft': (70, 3, .3, .34, .3, .5)}[kind]
        tips = np.linspace(.5 - wide * .8, .5 + wide * .8, ncl) + r.normal(0, .03, ncl)
        tl = r.uniform(.8, 1., ncl); ph = r.uniform(0, 6.3, ncl); cvl = r.normal(0, .05, ncl)
        for j in range(n):
            root = np.clip(.5 + ((r.uniform(-1, 1) + r.uniform(-1, 1)) * .5 * wide * 1.15 if kind == 'fringe' else r.normal(0, wide * .5)), .08, .92)
            c = int(np.argmin(np.abs(tips - root) + r.normal(0, .03, ncl)))
            mid = 1 - min(1, abs(root - .5) / wide)
            L = tl[c] * r.uniform(lo, 1.0) * (.6 + .4 * mid)
            st = r.uniform(0, st0) ** 1.2 / st0 ** .2 + (1 - mid) * .2
            pull = min(pull0 * r.uniform(.6, 1.2), .95); jit = r.normal(0, .015 if kind != 'wisp' else .05)
            u = s_ * L
            xx = root + (tips[c] - root) * pull * s_ ** 1.3 + jit * s_
            xx = xx + wave * .06 * np.sin(ph[c] + u * (13 if wave > .8 else 5.5) + r.normal(0, .15)) * np.minimum(s_ * 2, 1)
            xx = x0 + (.03 + .94 * (.5 + .48 * np.tanh((xx - .5) / .48))) * W; yy = y1 - (.03 + .94 * (st + u * (1 - st))) * W
            val = .74 + .1 * j / n + cvl[c] * k + r.normal(0, .08 * k)
            wd = r.uniform(2., 3.4) * px * (1.15 if kind in ('fringe', 'clump') else 1)
            for q in range(0, 12, 3):
                pts = list(zip(xx[q:q + 4].tolist(), yy[q:q + 4].tolist()))
                w_ = max(1, int(round(wd * (1 - .5 * s_[q]))))
                da.line(pts, fill=255, width=w_); dv.line(pts, fill=int(np.clip(val * 255, 20, 255)), width=w_)
    f = lambda im: np.asarray(im.resize((S, S), Image.LANCZOS), np.float32) / 255
    a, v = f(A), f(V)
    on = a > .3
    ix = ndimage.distance_transform_edt(~on, return_distances=False, return_indices=True)
    v = v[ix[0], ix[1]]
    v = np.clip(v / v[on].mean() * GREY, 0, 1)
    return np.dstack([np.clip(v[..., None] * peak(g), 0, 1), np.clip(a * 1.5, 0, 1)]).astype(np.float32)


# ------------------------------------------------------------------ the scalp beneath
def strands(g, NA=2048, NE=1024, seed=2):
    """Maps over the head of combed hair: fine strands, and the broader clumps they gather in."""
    r = np.random.default_rng(seed)
    L = g.get('len', .03) if g.get('n', 1) else .015
    mess = .1 + g.get('mess', .2) * .5

    def draw(n, NA, NE, length, width, blur, steps=6, spread=50):
        D = norm(r.normal(size=(n * 2, 3))); D = D[D[:, 1] > -.9][:n]
        im = Image.new('L', (NA, NE), 128); d = ImageDraw.Draw(im); P = [D]
        jit = r.normal(0, mess, D.shape); ln = length * r.uniform(.6, 1.3, (len(D), 1)) * 10 / steps
        for _ in range(steps):
            f = tangent(flow(D, g) + jit, D); D = norm(D + f * ln); P.append(D)
        az, el = sph(np.stack(P, 1))
        X = (az + np.pi) / (2 * np.pi) * NA; Y = (el + np.pi / 2) / np.pi * NE
        for i in range(len(D)):
            xs = X[i]
            if np.ptp(xs) > NA / 2: xs = np.where(xs < NA / 2, xs + NA, xs)
            val = int(np.clip(r.normal(128, spread), 0, 255)); pts = list(zip(xs.tolist(), Y[i].tolist()))
            w = int(width * r.uniform(.6, 1.4)) or 1
            d.line(pts, fill=val, width=w, joint='curve' if w > 2 else None)
            if xs.max() > NA: d.line([(a - NA, b) for a, b in pts], fill=val, width=w)
        a = smooth(np.asarray(im, np.float32) / 255, blur)
        return (a - a.mean()) / max(float(a[NE // 3:].std()), .01)
    fine = draw(14000, NA, NE, min(L, .06) * .6, 2, .8)
    broad = draw(2600, NA // 2, NE // 2, min(L, .08), 4, 1.8)
    return fine, broad


def under(D, E, g):
    """Where on the ramp the hair beneath the locks sits."""
    t = g.get('under', .6) + np.zeros(np.shape(E))
    if g.get('regrow'): t = t - g['regrow'] * (1 - ss(-.003, g.get('rw', .015), E))
    if g.get('sides'): t = t - g['sides'] * (1 - ss(.0, .7, np.arcsin(np.clip(D[..., 1], -1, 1))))
    return t


def paint_scalp(a, src, hm, x, y, z, hit, skin, g, head, d):
    """Colours the hair painted on the head. Returns colour, the softened mask and a height for the normal map."""
    g = spec(g); S = a.shape[0]
    sc = Scalp(head, d, hm, g); head.scalp = sc
    Q = np.stack([x, y, z], -1) - C0; D = norm(Q)
    E = sc.edge(D); near = np.linalg.norm(Q, axis=-1) < .2
    sel = (E > -.05) & near
    st = np.zeros((S, S), np.float32); cl = np.zeros((S, S), np.float32)
    M, Mb = strands(g, seed=g.get('seed', 5))
    st[sel] = look(M, D[sel]); cl[sel] = look(Mb, D[sel])
    st, cl = np.clip(st, -2.5, 2.5), np.clip(cl, -2.5, 2.5)
    L = lum(src); core = (E > .01) & hit
    med, sd = (float(np.median(L[core])), max(float(L[core].std()), .015)) if core.sum() > 20 else (.2, .05)
    det = np.clip((L - ndimage.gaussian_filter(L, S / 50)) / sd, -2.5, 2.5)
    broad = np.clip((ndimage.gaussian_filter(L, S / 200) - med) / sd, -2, 2)
    soft = g.get('soft', .012)
    # the hairline thins out hair by hair
    fine = grain(S, 3, .7 * S / 512)
    m = ss(-soft * .6, soft * .8, E + (st * .2 + cl * .15 + fine * .08) * soft) * sel
    if g.get('shape') != 'line':  # the source's own hair carries on past the outline, thinning
        own_ = np.clip(hm, 0, 1) * ss(-.05, -.01, E) * sel
        m = np.maximum(m, own_ * (.85 if g.get('line') is None else .3))
    m = m * (1 - g.get('thin', .03))
    k = g.get('k', 1.); own = g.get('own', .7)
    t = np.zeros((S, S), np.float32); t[sel] = under(D[sel], E[sel] + st[sel] * .003 + cl[sel] * .003, g)
    var = (.14 * det * own + .06 * broad * own + .12 * st * g.get('grain', 1.) + g.get('clumps', .1) * cl) * k
    col = ramp(np.clip(t + var, 0, 1), g) * (1 + .07 * var)[..., None] * g.get('dim', 1.)
    h = det * .35 * own + st * .35 + cl * .5
    return mix(a, col, m), m.astype(np.float32), (h * m).astype(np.float32)


# ------------------------------------------------------------------ locks
def spread(cand, n, gap, r):
    """Picks up to n of the candidates, no two closer than gap."""
    out = []; cell = {}
    for i in r.permutation(len(cand)):
        p = cand[i]; key = tuple((p // gap).astype(int)); ok = True
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    q = cell.get((key[0] + dx, key[1] + dy, key[2] + dz))
                    if q is not None and ((q - p) ** 2).sum() < gap * gap: ok = False
        if ok:
            cell[key] = p; out.append(i)
            if len(out) >= n: break
    return np.array(out, int)


def fill_out(head, g):
    """Gives the mass of hair some body by easing the scalp outward beneath the locks."""
    sc = head.scalp; amt = g.get('body', .6) * g.get('vol', .01)
    if amt <= 0: return
    q = head.v - sc.c; D = norm(q)
    k = amt * region(D, g, 'vols') * ss(0, .045, sc.edge(D)) * (head.mouth < .5) * (np.linalg.norm(q, axis=1) < .16)
    head.v = head.v + D * k[:, None]


def grow(head, d, g, res=512):
    g = spec(g); sc = head.scalp; r = np.random.default_rng(g.get('seed', 5)); fill_out(head, g); sc.measure(head)
    n = g.get('n', 300); L0 = g.get('len', .05); V0 = g.get('vol', .01); W0 = g.get('w', .03)
    lift = g.get('lift', .1); mess = g.get('mess', .2); inset = g.get('inset', .003)
    cand = norm(r.normal(size=(n * 40, 3)))
    e = sc.edge(cand); az, el = sph(cand)
    ok = (e > inset) & (cand[:, 1] > -.85)
    ok &= ~((np.abs(np.abs(az) - 1.45) < .4) & (el < g.get('burn', .1)))  # not on the sideburns
    if g.get('only'): ok &= region(cand, g, 'only') > .5
    cand, e = cand[ok], e[ok]
    if len(cand) < 20: return None
    # a row rooted along the front hairline, then the rest spread evenly
    rim = cand[(e < inset + .006) & (np.abs(sph(cand)[0]) < .9)]
    D1 = rim[spread(rim * .1, int(n * g.get('rim', .12)), .008, r)] if len(rim) else rim
    area = len(cand) / (n * 40) * 4 * np.pi * .01
    kd = region(cand, g, 'dens') * (.3 + .7 * ss(.005, .03, e))
    pool = cand[r.random(len(cand)) < np.clip(kd, 0, 1)]
    gap = np.sqrt(area * kd.mean() / (n - len(D1))) * .7
    D2 = pool[spread(pool * .1, n - len(D1), gap, r)]
    D0 = np.concatenate([D1, D2]); isrim = np.arange(len(D0)) < len(D1); n = len(D0)
    layer = r.random(n); layer[isrim] = r.uniform(.3, .9, isrim.sum())
    o_ = np.argsort(layer); D0, layer, isrim = D0[o_], layer[o_], isrim[o_]
    seg = g.get('seg', 4)
    kl = region(D0, g, 'lens')
    E0 = sc.edge(D0); taper = ss(0, .035, E0)
    front = ss(.3, .7, D0[:, 2])
    # which kind of tuft
    mixk = np.cumsum(g.get('mix', (.3, .3, .2, .2)))
    pick = np.where(r.random(n) < .5, layer, r.random(n)) * mixk[-1]
    kind = np.minimum(np.searchsorted(mixk, pick), 3)
    kind = np.where(isrim, np.where(r.random(n) < .5, 1, 3) if g.get('flow') not in ('back', 'quiff') else 0, kind)
    Wd0 = np.where(isrim, .8, 1.)
    L = L0 * kl * r.uniform(.75, 1.25, n) * (.55 + .45 * np.maximum(taper, front * .6)) * np.array([.8, 1, 1.1, 1.1])[kind]
    Wd = W0 * r.uniform(.8, 1.2, n) * np.clip(.6 + .4 * kl, .7, 1.25) * np.array([1.5, 1.1, .8, 1.])[kind] * Wd0
    cl = norm(r.normal(size=(40, 3))); cj = r.normal(0, 1, (40, 3)); cv = r.uniform(.7, 1.3, 40); ct = r.normal(0, 1, 40)
    _, ci = cKDTree(cl).query(D0)
    jit = (cj[ci] * .8 + r.normal(0, .45, (n, 3))) * mess
    _, el0 = sph(D0)
    lf = lift * (.15 + .85 * ss(.15, .7, el0)) * r.uniform(.6, 1.4, n) * cv[ci] * (.5 + .5 * np.maximum(taper, front))
    u = np.linspace(0, 1, seg + 1)
    grav = g.get('grav', .12)
    R = sc.rad(D0)
    over = g.get('over', .006); gone = np.zeros(n); reach = np.ones(n); Dt = D0.copy()
    lim0 = over * r.uniform(.2, 1.6, n) * cv[ci]
    for i in range(1, 13):
        Dt = norm(Dt + tangent(flow(Dt, g) + jit, Dt) * (L / 12 / R)[:, None])
        gone += (sc.edge(Dt) < .002) * L / 12
        lim = lim0 * (1 + (g.get('fringe', 1.) - 1) * ss(.3, .7, Dt[:, 2]))
        reach = np.where((gone > lim) & (reach == 1), max(i / 12, .25), reach)
    L = L * reach

    def env(D):
        """Thickness of the whole head of hair here."""
        return V0 * region(D, g, 'vols') * (.1 + .9 * ss(-.005, .035, sc.edge(D)))

    P = np.zeros((n, seg + 1, 3)); N = np.zeros_like(P)
    D = D0.copy(); P[:, 0] = D * (R - .0015)[:, None]; N[:, 0] = D
    dirn = tangent(flow(D, g) + jit, D)
    depth = (.3 + .8 * layer) * cv[ci]
    arch = g.get('arch', .5)
    for i in range(1, seg + 1):
        s = u[i]
        f = tangent(flow(D, g) + jit + np.array([0, -1., 0]) * grav * s, D)
        dirn = tangent(dirn * .5 + f * .5, D)
        step = L / seg
        D = norm(D + dirn * (step * (1 - .45 * np.minimum(lf, 1)))[:, None] / R[:, None])
        R = np.maximum(sc.rad(D), look(sc.S, D))
        rise = 1 - (1 - s) ** 3
        h = env(D) * depth * rise * (1 - .7 * s ** 2.5) + L * .6 * lf * (s ** 1.1) * (1 - arch * .5 * s ** 2)
        q = D * (R + h)[:, None]
        if g.get('hang'):
            free = P[:, i - 1] + norm(dirn + np.array([0, -1., 0]) * grav * 3) * step[:, None]
            k = ss(.2, .9, s) * g['hang']; q = q * (1 - k) + free * k
            rr = np.linalg.norm(q, axis=1); Dq = q / rr[:, None]; q = Dq * np.maximum(rr, sc.rad(Dq) + .003)[:, None]
        P[:, i] = q; N[:, i] = norm(q)
    if g.get('curl'):
        amp = g['curl']; ph = r.uniform(0, 6.3, n)
        side = norm(np.cross(N, dirn[:, None]))
        P += (side * np.sin(ph[:, None] + u * 8)[..., None] + N * np.cos(ph[:, None] + u * 8)[..., None] * .6) * (amp * u)[None, :, None]
    T = norm(np.gradient(P, axis=1))
    X = norm(np.cross(T, N))
    tilt = np.clip(r.normal(0, g.get('tilt', .1), n) + np.minimum(lf, 1) * r.normal(0, .5, n) * (kind > 0), -.7, .7)[:, None, None]
    X = norm(X * np.cos(tilt) + N * np.sin(tilt))
    w = (Wd[:, None] * (1 - .1 * u) * .5)[..., None]
    # three across, so that wide tufts bend round the head
    across = np.array([-1., 0, 1])
    V = P[:, :, None] + X[:, :, None] * w[:, :, None] * across[None, None, :, None]
    rr = np.linalg.norm(V, axis=-1); Dv = V / rr[..., None]
    mn = sc.rad(Dv) + np.where(u > 0, .0008, -.003)[None, :, None]
    # keep each edge at the same height over the scalp as the middle
    rc = rr[:, :, 1:2]; hc = rc - mn[:, :, 1:2]
    off = (rr - rc) * np.minimum(np.abs(tilt) * 2, 1)
    V = Dv * np.maximum(mn + hc + off, mn)[..., None]
    base = norm(Dv + np.array([0, .08, 0]))
    cell = kind * 4 + r.integers(0, 4, n)
    uu = np.array([0, .5, 1.]); uu = np.where((r.random(n) < .5)[:, None], 1 - uu, uu)
    U = cell_uv(cell[:, None, None], uu[:, None, :] * np.ones((1, seg + 1, 1)), u[None, :, None] * np.ones((1, 1, 3)))
    # colour along each lock, starting from the colour of the hair beneath
    b0 = under(D0, E0, g)
    t0 = g.get('from', .0); t1 = g.get('to', .2)
    tt = b0[:, None] + t0 + (t1 - t0) * u[None, :]
    if g.get('bleach'):  # dyed lengths over grown-out roots
        tt = g['bleach'] * (.25 + .75 * ss(0, .6, u))[None, :] + (b0[:, None] - g.get('under', .6)) * (1 - .6 * u)[None, :] + .1 * layer[:, None]
    tt = tt + (ct[ci] * .04 + r.normal(0, .04, n))[:, None] * g.get('k', 1.)
    lo = g.get('ao', .94)
    shade = (lo + (1 - lo) * layer) * r.uniform(.97, 1.03, n) * g.get('gain', 1.)
    vc = ramp(np.clip(tt, 0, 1), g) * shade[:, None, None]
    vc = tint(np.repeat(vc[:, :, None], 3, 2), g)
    idx = np.arange(n * (seg + 1) * 3).reshape(n, seg + 1, 3)
    a, b, c, dd = idx[:, :-1, :-1].ravel(), idx[:, :-1, 1:].ravel(), idx[:, 1:, 1:].ravel(), idx[:, 1:, :-1].ravel()
    t = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, dd], 1)])
    v = V.reshape(-1, 3) + sc.c
    p = B().Part(v, base.reshape(-1, 3), U.reshape(-1, 2), t, B().rigid(v, 'head'), atlas(g, res), None, 'hair')
    p.vc = vc.reshape(-1, 3); p.locks = True
    return p


def join(a, b):
    """Two hair parts in one, textures side by side."""
    if a is None: return b
    if b is None: return a
    H = max(a.col.shape[0], b.col.shape[0])
    def rs(c):
        if c.shape[0] == H: return c
        w = max(8, int(c.shape[1] * H / c.shape[0]))
        return np.asarray(Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).resize((w, H), Image.LANCZOS), np.float32) / 255
    ca, cb = rs(a.col), rs(b.col); wa = ca.shape[1] / (ca.shape[1] + cb.shape[1])
    ua = np.stack([np.clip(a.uv[:, 0], 0, 1) * wa, a.uv[:, 1]], 1); ub = np.stack([wa + np.clip(b.uv[:, 0], 0, 1) * (1 - wa), b.uv[:, 1]], 1)
    k = {m: np.concatenate([a.k.get(m, np.zeros_like(a.v)), b.k.get(m, np.zeros_like(b.v))]) for m in sorted({*a.k, *b.k})}
    p = B().Part(np.concatenate([a.v, b.v]), np.concatenate([a.n, b.n]), np.concatenate([ua, ub]), np.concatenate([a.t, b.t + len(a.v)]), np.concatenate([a.W, b.W]), np.concatenate([ca, cb], 1), None, 'hair', k)
    vc = lambda q: q.vc if getattr(q, 'vc', None) is not None else np.ones_like(q.v)
    p.vc = np.concatenate([vc(a), vc(b)]); p.locks = getattr(a, 'locks', False) or getattr(b, 'locks', False)
    return p


# ------------------------------------------------------------------ moustache
def tache_spec(o):
    t = o['tache']
    if isinstance(t, str): return dict(c=t, full=1.)
    if isinstance(t, dict): return {'full': 1., **t}
    return dict(c=t[0], full=t[1])


def tache_shape(mk, sp, x):
    """Lower and upper edge of a moustache at x."""
    seam, base, cw = mk['seam'], mk['sub'], mk['cw']
    full = sp['full']; w = cw * .98 + .003 * full * sp.get('wide', 1.)
    u = np.clip(np.abs(x) / w, 0, 1.3)
    gap = base - seam
    droop = sp.get('droop', .003) * u ** 3
    l0 = seam + sp.get('lo', .007)
    lo = l0 - droop
    thick = (gap - .009) * (.35 + .45 * min(full, 1.3)) * sp.get('tall', 1.)
    hi = l0 + thick * (1 - .7 * u ** 2.) - droop * .7
    hi = hi - .0008 * np.exp(-(x / .005) ** 2)  # parted a little under the nose
    return lo, np.maximum(hi, lo + .001), u, w


def tache_hairs(mk, sp, n=900, seed=4):
    r = np.random.default_rng(seed)
    _, _, _, w = tache_shape(mk, sp, 0.)
    x = r.uniform(-w * 1.05, w * 1.05, n * 3); lo, hi, u, _ = tache_shape(mk, sp, x)
    keep = r.random(len(x)) < ss(1.08, .75, u); x, lo, hi, u = x[keep][:n], lo[keep][:n], hi[keep][:n], u[keep][:n]
    y = lo + .0015 + (hi - lo) * r.random(len(x)) ** .8 + r.normal(0, .0007, len(x))
    L = r.uniform(.005, .008, len(x)) * (.75 + .35 * sp['full'])
    ang = np.clip(x / .006, -1, 1) * (.2 + .9 * u) + r.normal(0, .15, len(x))
    dx, dy = np.sin(ang) * L, -np.cos(ang) * L
    # trimmed along the lip
    end = np.maximum(y + dy, lo - r.uniform(0, .0015, len(x)))
    k = (y - end) / np.maximum(-dy, 1e-5)
    return np.stack([x, y], 1), np.stack([x + dx * k, end], 1), r.random(len(x))


def paint_tache(a, ctx, o):
    sp = tache_spec(o); mk = ctx['mk']; x, y, z = ctx['x'], ctx['y'], ctx['z']
    A, Bp, val = tache_hairs(mk, sp, int(1400 * sp['full']))
    X0, Y0, S = .05, mk['seam'] - .03, 400; sc = S / .1
    cov = Image.new('L', (S, S), 0); sh = Image.new('L', (S, S), 128); dc, ds = ImageDraw.Draw(cov), ImageDraw.Draw(sh)
    px = lambda p: ((p[0] + X0) * sc, S - (p[1] - Y0) * sc)
    for p, q, v in zip(A, Bp, val):
        dc.line([px(p), px(q)], fill=170, width=2); ds.line([px(p), px(q)], fill=int(30 + 225 * v), width=3)
    cov = ndimage.gaussian_filter(np.asarray(cov, np.float32) / 255, 2.); sh = ndimage.gaussian_filter(np.asarray(sh, np.float32) / 255, 1.)
    cc = [S - (y - Y0) * sc, (x + X0) * sc]
    k = ndimage.map_coordinates(cov, cc, order=1, mode='constant'); v = ndimage.map_coordinates(sh, cc, order=1, mode='nearest')
    k = np.clip(k * 1.1, 0, .78) * ss(.0, .012, z) * ~ctx['inner']
    col = C(sp['c']) * (.55 + .9 * v)[..., None]
    ctx['painted'] = np.maximum(ctx['painted'], k.astype(np.float32))
    return mix(a, col, k)


def grow_tache(head, d, o, res=128):
    """Small tufts standing off the lip, moving with it."""
    sp = tache_spec(o); mk = groom.marks(head, d); F = groom.frame(d)
    q = head.v - F
    sel = (q[:, 2] > .0) & (np.abs(q[:, 1] - mk['seam']) < .04) & (np.abs(q[:, 0]) < .055) & (head.mouth < .5)
    t = head.t[sel[head.t].all(1)]
    P, i, W = scatter(q, t, 12000, 3)
    # only the outer skin
    tree = cKDTree(P[:, :2])
    _, nb = tree.query(P[:, :2], 12); outer = P[:, 2] > P[nb, 2].max(1) - .004
    P, i, W = P[outer], i[outer], W[outer]
    tree = cKDTree(P[:, :2])
    def at(xy):
        dist, j = tree.query(xy, 8); w = 1 / (dist + .0005); w /= w.sum(1, keepdims=True)
        return (P[j] * w[..., None]).sum(1), j, w
    A, Bp, val = tache_hairs(mk, sp, int(sp.get('n', 100) * sp['full']), 9)
    r = np.random.default_rng(1)
    pts = np.stack([A, (A + Bp) / 2, Bp], 1)
    S3, j, w = at(pts.reshape(-1, 2)); S3 = S3.reshape(-1, 3, 3)
    lo, hi, u, _ = tache_shape(mk, sp, A[:, 0])
    th = (.0006 + .0012 * sp['full']) * sp.get('th', 1.) * (1 - .6 * np.clip(u, 0, 1) ** 2) * r.uniform(.5, 1.2, len(A))
    out = norm(S3 - np.array([0, mk['seam'], -.04]))
    S3 = S3 + out * (th[:, None] * np.array([-.2, .8, 1.]))[..., None]
    T = norm(S3[:, 2] - S3[:, 0]); X = norm(np.cross(T, out[:, 1]))
    X = norm(X + out[:, 1] * r.normal(0, .2, (len(A), 1)))
    n = len(A); wd = r.uniform(.0016, .0026, n)[:, None, None]
    V = np.stack([S3 - X[:, None] * wd, S3 + X[:, None] * wd], 2)
    idx = np.arange(n * 6).reshape(n, 3, 2)
    a, b, c, dd = idx[:, :-1, 0].ravel(), idx[:, :-1, 1].ravel(), idx[:, 1:, 1].ravel(), idx[:, 1:, 0].ravel()
    tri = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, dd], 1)])
    ci = r.integers(0, 4, n)
    U = cell_uv(ci[:, None, None], np.array([0., 1.])[None, None] * np.ones((n, 3, 1)), np.array([0, .5, 1.])[None, :, None] * np.ones((n, 1, 2)), 2)
    v = V.reshape(-1, 3) + F
    g = dict(c=sp['c'], root=sp.get('root'), roots=.45, clump=.3, wave=.15, seed=8, k=1.8)
    NN = np.repeat(norm(out + [0, .25, 0])[:, :, None], 2, 2).reshape(-1, 3)
    k = {}
    for m, dl in head.k.items():
        if m in ('lookL', 'lookD', 'blink'): continue
        per = (dl[t[i]] * W[..., None]).sum(1)
        mv = (per[j] * w[..., None]).sum(1)
        if np.abs(mv).max() > .0008: k[m] = np.repeat(mv, 2, 0)
    p = B().Part(v, NN, U.reshape(-1, 2), tri, B().rigid(v, 'head'), atlas(g, res, ['tuft'] * 4, 2), None, 'hair', k)
    vc = ramp(np.array([.3, .6, .9])[None] + (val[:, None] - .5) * .4, g) * (.88 + .2 * val)[:, None, None]
    p.vc = tint(np.repeat(vc.reshape(-1, 3), 2, 0), g); p.locks = True
    return p
