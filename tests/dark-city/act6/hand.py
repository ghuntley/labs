"""Sculpts the open hand that holds the pocket watch and writes games/dark-city/assets/act6/hand.bin.
python3 hand.py     needs numpy, scipy, scikit-image, fast-simplification.
Units are those of js/acts/act6/watch.js: the dial has radius 1 and faces +Z, the back of the case is near z = -0.5."""
import os, sys, math
import numpy as np
from skimage import measure
import fast_simplification

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../tools'))
from pack import Pack
OUT = os.path.normpath(os.path.join(HERE, '../../../games/dark-city/assets/act6/hand.bin'))

V = lambda *a: np.array(a, np.float32)


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)


def cone(P, a, b, ra, rb, flat=1.):
    """Tapered capsule, squashed along z by `flat`."""
    s = V(1, 1, 1 / flat); p = (P - a) * s; d = (b - a) * s
    t = np.clip((p @ d) / (d @ d), 0, 1)
    q = p - t[..., None] * d
    return (np.linalg.norm(q, axis=-1) - (ra + (rb - ra) * t)) * min(1, flat), t


def ell(P, c, r, rot=0.):
    q = P - c; cs, sn = math.cos(rot), math.sin(rot)
    q = np.stack([q[..., 0] * cs + q[..., 1] * sn, -q[..., 0] * sn + q[..., 1] * cs, q[..., 2]], -1) / r
    k = np.linalg.norm(q, axis=-1); return (k - 1) * r.min()


def chain(base, heading, lens, curls, r0, r1):
    """Joints of a finger leaving `base` along heading (radians in XY), each joint curling toward +Z."""
    pts = [base]; pitch = 0.; d0 = V(math.cos(heading), math.sin(heading), 0)
    for L, c in zip(lens, curls):
        pitch += c; d = d0 * math.cos(pitch) + V(0, 0, 1) * math.sin(pitch); pts.append(pts[-1] + d * L)
    tot = sum(lens); acc = np.concatenate([[0], np.cumsum(lens)]) / tot
    return pts, [r0 + (r1 - r0) * u for u in acc]


Z = -0.98
# index, middle, ring, little: base, heading, lengths, curls, radii
FINGERS = [
    chain(V(0.0, 1.25, Z + .04), .13, [1.8, 1.1, .75], [.0, .3, .3], .5, .37),
    chain(V(0.2, 0.36, Z - .04), .03, [2.0, 1.25, .8], [-.02, .26, .3], .51, .38),
    chain(V(0.05, -0.54, Z - .02), -.07, [1.85, 1.2, .78], [.03, .3, .32], .49, .36),
    chain(V(-0.35, -1.36, Z + .1), -.2, [1.45, .9, .7], [.1, .34, .35], .44, .32),
]
THUMB = ([V(-2.9, 0.7, Z + .1), V(-2.25, 1.7, Z + .5), V(-1.45, 2.2, Z + 1.0), V(-0.7, 2.3, Z + 1.4)], [.8, .62, .54, .44])


def finger(P, pts, rad):
    d = np.full(P.shape[:-1], 9, np.float32); crease = np.zeros_like(d); along = np.zeros_like(d)
    n = len(pts) - 1
    for i in range(n):
        a, b = pts[i], pts[i + 1]
        c, t = cone(P, a, b, rad[i], rad[i + 1], .86)
        # a pad swells on the palm side of each joint
        m = a + (b - a) * (.55 if i < n - 1 else .6); ax = (b - a) / np.linalg.norm(b - a)
        up = V(0, 0, 1) - ax * ax[2]; up /= np.linalg.norm(up)
        rr = (rad[i] + rad[i + 1]) / 2
        pad, _ = cone(P, m - ax * .2 + up * rr * .2, m + ax * .2 + up * rr * .2, rr * .8, rr * .76, .8)
        c = smin(c, pad, .25)
        near = c < d
        along = np.where(near, (i + t) / n, along)
        d = smin(d, c, .08)
        # creases across each joint, on the palm side
        q = P - a; s = q @ ax; side = q @ up
        w = np.exp(-(s / .06) ** 2) + .5 * np.exp(-((s - .16) / .05) ** 2) * (i == 1)
        crease = np.maximum(crease, w * np.clip((side - rr * .2) / (rr * .5), 0, 1) * (np.linalg.norm(q, axis=-1) < rr * 1.6))
    return d + crease * .025, crease, along


def palm(P):
    # the slab of the palm, cupped
    d, _ = cone(P, V(-3.6, -0.1, Z - .15), V(-0.3, -0.05, Z - .12), 1.35, 1.75, .42)
    d = smin(d, ell(P, V(-1.8, 0, Z - .2), V(2.3, 1.85, .62)), .4)
    # ball of the thumb and the heel of the hand
    d = smin(d, ell(P, V(-2.55, 0.95, Z + .12), V(1.35, .95, .72), .6), .45)
    d = smin(d, ell(P, V(-2.2, -1.15, Z + .02), V(1.6, .75, .62), .12), .4)
    # cushions under the fingers
    for pts, rad in FINGERS: d = smin(d, ell(P, pts[0] + V(-.35, 0, .12), V(.6, .5, .42)), .3)
    # hollow
    d = -smin(-d, ell(P, V(-1.3, -0.15, Z + .75), V(1.3, 1.0, .55)), .4)
    # wrist
    w, _ = cone(P, V(-3.4, -0.1, Z - .2), V(-7.5, -0.6, Z - 1.0), 1.3, 1.45, .62)
    return smin(d, w, .6)


def lines(P):
    """The three great creases of the palm."""
    x, y = P[..., 0], P[..., 1]
    r = np.hypot(x + 2.7, y - 1.1)
    life = np.exp(-((r - 1.75) / .05) ** 2) * ((y < 1.3) & (x > -3.2))
    head = np.exp(-((x - (-1.25 - .45 * (.6 - y))) / .05) ** 2) * ((y > -1.3) & (y < .7))
    heart = np.exp(-((x - (-0.7 - .1 * y * y)) / .05) ** 2) * ((y > -1.7) & (y < 1.0))
    return np.maximum(np.maximum(life, head * .8), heart) * np.clip((P[..., 2] - (Z - .1)) / .3, 0, 1)


def field(P, parts=False):
    pl = palm(P); ln = lines(P); d = pl + ln * .03
    cr = ln * .8; tip = np.zeros_like(d)
    for i, (pts, rad) in enumerate(FINGERS + [THUMB]):
        f, c, al = finger(P, pts, rad)
        if i == 4: c = c * (al > .3)
        w = np.clip(.5 + (d - f) * 4, 0, 1)
        cr = cr * (1 - w) + c * w; tip = tip * (1 - w) + al * w
        d = smin(d, f, .5 if i == 4 else .3)
    return (d, cr, tip) if parts else d


def main():
    lo, hi, h = V(-6.2, -3.4, -3.0), V(4.8, 3.4, 1.0), .05
    n = np.ceil((hi - lo) / h).astype(int)
    ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]
    vol = np.empty(n, np.float32)
    for i in range(0, n[0], 16):
        G = np.stack(np.meshgrid(ax[0][i:i + 16], ax[1], ax[2], indexing='ij'), -1).astype(np.float32)
        vol[i:i + 16] = field(G)
    vol[0] = 1  # close the wrist
    v, f, _, _ = measure.marching_cubes(vol, 0, spacing=(h, h, h))
    v = (v + lo).astype(np.float32)
    pk = Pack(scale=1 / 4000)
    for name, target in (('hi', 16000), ('lo', 4000)):
        p, t = fast_simplification.simplify(v, f.astype(np.int32), target_reduction=1 - target / len(f))
        p = p.astype(np.float32); t = t.astype(np.int32)
        e = .03; g = np.stack([field(p + o) - field(p - o) for o in np.eye(3, dtype=np.float32) * e], -1)
        nrm = g / (np.linalg.norm(g, axis=-1, keepdims=True) + 1e-9)
        # wind outward
        fn = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
        if (fn * nrm[t[:, 0]]).sum() < 0: t = t[:, ::-1]
        _, cr, tip = field(p, True)
        # occlusion from the field, and from the watch lying on the palm
        occ = np.zeros(len(p), np.float32)
        for k, s in enumerate((.1, .25, .5, .9)):
            q = p + nrm * s; dd = field(q)
            rr = np.hypot(q[:, 0], q[:, 1]); case = np.maximum(rr - 1.15, np.abs(q[:, 2] + .2) - .3)
            occ += np.clip((s - np.minimum(dd, case)) / s, 0, 1) * (.4, .3, .2, .1)[k]
        attr = np.stack([np.clip(1 - occ * 1.1, 0, 1), np.clip(cr, 0, 1), np.clip(tip, 0, 1)], -1)
        pk.add(name + '.p', np.round(p * 4000), np.int16); pk.add(name + '.n', np.round(nrm * 127), np.int8)
        pk.add(name + '.a', np.round(attr * 255), np.uint8); pk.add(name + '.i', t, np.uint16)
        print(name, len(p), 'verts', len(t), 'tris')
    pk.save(OUT)


if __name__ == '__main__': main()
