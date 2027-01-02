"""Hats, spectacles and other things worn on the head."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from cut import *
from bake import folds
from form import hull_radius
from tailor import chain, edge_stitch, ribs, G_


class Skull:
    def __init__(s, f):
        from face import kit
        H = kit().H; F = f.F; s.e = F.eye; s.F = F
        v = F.v[H.weld]; s.v = v; s.n = F.n[H.weld]
        mk = H.measure(F.v, F.eye[1]); s.mk = mk; s.k = k = (F.eye[1] - mk['mC'][1]) / .0727
        sec = v[np.abs(v[:, 1] - (s.e[1] + .04 * k)) < .008 * k]
        s.rx = np.abs(sec[:, 0]).max(); s.z0, s.z1 = sec[:, 2].min(), sec[:, 2].max()
        s.c = np.array([0, s.e[1] + .04 * k, (s.z0 + s.z1) / 2]); s.rz = (s.z1 - s.z0) / 2; s.top = v[:, 1].max()
        s.tree = cKDTree(v)
        # a smooth dome for hair and close hats: radius about a centre inside the skull
        s.o = np.array([0, s.e[1] + .0 * k, s.c[2]])
        P, = dense(F.v[H.src], H.T[(H.part[H.T] == 0).all(1)], 3)
        q = P - s.o; s.P = P
        az = np.arctan2(q[:, 0], q[:, 2]); el = np.arctan2(q[:, 1], np.hypot(q[:, 0], q[:, 2])); r = np.linalg.norm(q, axis=1)
        s.na, s.ne = 72, 40; R = np.zeros((s.ne, s.na))
        ia = ((az % TAU) / TAU * s.na).astype(int) % s.na; ie = np.clip(((el + np.pi / 2) / np.pi * s.ne).astype(int), 0, s.ne - 1)
        np.maximum.at(R, (ie, ia), r)
        m = R > 0; R = fill(R, m)
        # ears are not part of the dome
        R = np.minimum(R, ndimage.median_filter(R, (9, 9), mode='wrap') + .004)
        s.R = ndimage.gaussian_filter(R, 1.2, mode=('nearest', 'wrap'))

    def rad(s, az, el):
        az, el = np.broadcast_arrays(az, el)
        i = np.clip((el + np.pi / 2) / np.pi * s.ne - .5, 0, s.ne - 1); j = (az % TAU) / TAU * s.na - .5
        return ndimage.map_coordinates(s.R, [np.ravel(i), np.ravel(j)], order=1, mode='grid-wrap').reshape(np.shape(i))

    def dir(s, az, el):
        az, el = np.broadcast_arrays(az, el); return np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], -1)

    def at(s, az, el, off=0.): return s.o + s.dir(az, el) * (s.rad(az, el) + off)[..., None]


def skull(f):
    if not hasattr(f, '_skull'): f._skull = Skull(f)
    return f._skull


class HatFrame:
    """Local frame of a hat: origin at the centre of the headband, tilted and scaled to the skull."""
    def __init__(s, g, lift=0., tilt=6., roll=0., room=.008, fwd=0.):
        s.g = g; s.S = S = skull(g.f); s.k = S.k
        s.R = rot([1, 0, 0], tilt) @ rot([0, 0, 1], roll)
        s.c = S.c + np.array([0, lift, fwd]) * s.k; s.rx = S.rx + room * s.k; s.rz = S.rz + room * s.k
        g.meta['hat'] = [round(float(x), 4) for x in (*s.c, *(s.R @ [0, 1, 0]), *(s.R @ [1, 0, 0]), s.rx, s.rz)]

    def ring(s, a, grow=0., y=0., sx=1., sz=1.):
        """Points round the head; grow and y in adult metres."""
        a, grow, y, sx, sz = np.broadcast_arrays(a, grow, y, sx, sz); k = s.k
        L = np.stack([np.sin(a) * (s.rx * sx + grow * k), y * k, np.cos(a) * (s.rz * sz + grow * k)], -1)
        return s.c + L @ s.R.T

    def w(s, p): return s.c + (np.asarray(p) * s.k) @ s.R.T


A_ = np.linspace(-np.pi, np.pi, 33)[None]


def clear(H, G, room=.008):
    """Keeps a crown outside the skull."""
    S = H.S; q = G - S.o; r = np.linalg.norm(q, axis=-1); d = q / r[..., None]
    need = S.rad(np.arctan2(d[..., 0], d[..., 2]), np.arcsin(d[..., 1])) + room * S.k
    push_ = ndimage.gaussian_filter(ndimage.maximum_filter(np.maximum(need - r, 0), 3, mode=('nearest', 'wrap')), 1, mode=('nearest', 'wrap'))
    return G + d * np.maximum(push_, need - r)[..., None]


def lathe(g, H, prof, zone, mat, mod=None, a=A_, **kw):
    """prof: [(scale, grow, y), ...] from the top centre outward and down."""
    pr = np.array(prof, float); sc, gr, y = pr[:, 0:1], pr[:, 1:2], pr[:, 2:3]
    G = H.ring(a, gr, y, sc, sc)
    if mod: G = mod(G, a, np.linspace(0, 1, len(pr))[:, None])
    return G


def brim(g, H, width, y=0., curl=.0, snap=0., zone=0, mat='felt', thick=.004, shape=None, n=6, paint=None, droop=0.):
    """shape(a) scales the width round the hat."""
    t = np.linspace(0, 1, n)[:, None]; a = A_
    w = width * (shape(a) if shape else 1.)
    side = np.abs(np.sin(a)); fr = np.maximum(np.cos(a), 0)
    yy = y + curl * side ** 2 * t ** 2 - snap * fr ** 2 * t ** 1.5 + snap * .4 * np.maximum(-np.cos(a), 0) * t - droop * t ** 1.3
    G = H.ring(a, w * t - .002, yy)
    up = g.grid(G, 'head', zone, mat, True, out=H.c - H.R[:, 1], paint=paint)
    dn = G - H.R[:, 1] * thick * H.k
    E = np.concatenate([G[-1:], G[-1:] + norm(G[-1:] - G[-2:-1]) * thick * .5 * H.k - H.R[:, 1] * thick * .5 * H.k, dn[::-1]])
    q = g.grid(E, 'head', zone, mat, True, out=H.c + H.R[:, 1] * .5, ao=.7, dens=.4); q.occ = False
    return up


def crown(g, H, h=.11, taper=.82, dent=.02, pinch=.02, zone=0, mat='felt', dome=.3, y0=0., paint=None, n=10, bulge=0.):
    t = np.linspace(0, 1, n)[:, None]; a = A_   # t 0 at the top centre
    # profile: across the top, over the edge, down the side
    wall = sstep(.35, .5, t)
    sc = np.where(t < .42, t / .42 * taper, mix(taper, 1., (t - .42) / .58)) + bulge * np.sin(np.clip((t - .42) / .58, 0, 1) * np.pi)
    yy = np.where(t < .42, h - dome * .03 * (t / .42) ** 2, mix(h - dome * .03, y0, ((t - .42) / .58).clip(0)))
    k = H.k; X = np.sin(a) * H.rx * sc; Z = np.cos(a) * H.rz * sc; Y = yy * k + 0 * a
    fr = np.maximum(np.cos(a), 0)
    # centre crease and front pinches
    Y = Y - dent * k * np.exp(-(X / (.03 * k)) ** 2) * (1 - wall) * (.6 + .4 * np.cos(a))
    pn = np.exp(-((np.abs(a) - .75) / .35) ** 2) * sstep(1., .5, t) * sstep(.1, .4, t)
    X = X * (1 - pinch * 12 * pn); X = X * (1 - .12 * fr * (pinch > 0))
    G = H.c + np.stack([X, Y, Z], -1) @ H.R.T
    G = clear(H, gsmooth(G, 2, .4, True))
    return g.grid(G, 'head', zone, mat, True, out=H.c, paint=paint)


def hatband(g, H, h=.03, zone=1, mat='satin', y0=.002, grow=.003, taper=.97, bow=True):
    t = np.linspace(0, 1, 4)[:, None]
    G = H.ring(A_, grow * np.array([[.3], [1], [1], [.3]]), y0 + h * (1 - t), mix(taper, 1, t), mix(taper, 1, t))
    g.grid(G, 'head', zone, mat, True, out=H.c, paint=ribs(.004, .5))
    if bow: g.blob(H.ring(np.pi / 2 + .2, grow + .003, y0 + h / 2), np.array([.004, h * .45, .02]) * H.k, 'head', zone, mat, 8, 4, sq=.6)


def felt(c):
    c.hgt += c.noise(.01, 3, 2) * .15; c.wear += .3 * sstep(1, 2, c.noise(.03, 4))


def fedora(g, width=.06, h=.108, curl=.016, snap=.018, dent=.022, pinch=.022, tilt=5, roll=0, taper=.84, mat='felt', band_=.032, lift=.006):
    H = HatFrame(g, lift, tilt, roll, .011)
    crown(g, H, h, taper, dent, pinch, 0, mat, paint=felt)
    brim(g, H, width, 0, curl, snap, 0, mat, paint=chain(felt, edge_stitch(.6, .008, 'b')))
    if band_: hatband(g, H, band_, taper=mix(1, taper, band_ / h * 1.1))
    return H


def homburg(g): return fedora(g, .055, .12, .022, -.004, .02, .006, 5, taper=.86)


def bowler(g):
    H = HatFrame(g, .004, 4, 0, .011)
    t = np.linspace(0, 1, 12)[:, None]; th = t * np.pi / 2
    G = H.ring(A_, .004 * np.sin(th), .125 * np.cos(th) ** .8, np.sin(th) ** .8 + .0, np.sin(th) ** .8)
    g.grid(G, 'head', 0, 'felt', True, out=H.c, paint=felt)
    brim(g, H, .04, 0, .02, .008, thick=.005); hatband(g, H, .025, grow=.007, taper=.99)


def wideawake(g, width=.085, h=.12):
    """The Strangers' hat: tall round crown, broad flat brim."""
    H = HatFrame(g, -.004, 7, 0, .013)
    t = np.linspace(0, 1, 12)[:, None]
    sc = np.interp(t, [0, .3, .42, .5, 1], [0, .7, .84, .88, 1.]); yy = np.interp(t, [0, .3, .42, .5, 1], [h, h * .97, h * .9, h * .78, 0])
    G = clear(H, gsmooth(H.ring(A_, 0, yy, sc, sc), 2, .4, True), .012)
    g.grid(G, 'head', 0, 'felt', True, out=H.c, paint=felt)
    brim(g, H, width, 0, .008, .012, thick=.005, paint=felt); hatband(g, H, .028, taper=.975, bow=False)


def tophat(g):
    H = HatFrame(g, 0, 5, 0, .011)
    t = np.linspace(0, 1, 12)[:, None]
    sc = np.interp(t, [0, .25, .3, .34, .7, 1], [0, .98, 1.04, 1.04, .96, 1.]); yy = np.interp(t, [0, .25, .3, .34, 1], [.16, .16, .158, .15, 0])
    g.grid(H.ring(A_, 0, yy, sc, sc), 'head', 0, 'satin', True, out=H.c)
    brim(g, H, .05, 0, .022, .006, mat='satin'); hatband(g, H, .035, taper=.985, bow=False)


def cap(g, kind='flat', mat='tweed', peak=1, badge=False):
    """Soft caps and uniform caps."""
    if kind in ('flat', 'newsboy'):
        H = HatFrame(g, .004, 6, 0, .014); big = 1.25 if kind == 'newsboy' else 1.1
        t = np.linspace(0, 1, 10)[:, None]; a = A_
        sc = np.interp(t, [0, .4, .6, .75, 1], [0, .8 * big, 1.08 * big, 1.1 * big, 1.]); yy = np.interp(t, [0, .4, .6, .75, 1], [.075, .068, .05, .03, 0])
        if kind == 'newsboy': sc = sc * (1 + .03 * np.cos(a * 8)); yy = yy * 1.15
        fr = np.cos(a); yy = yy * (1 - .45 * np.maximum(fr, 0) * (kind == 'flat')) + 0 * a
        G = H.ring(a, .0, yy, sc, sc) + (H.R[:, 2] * (.03 * H.k) * np.sin(t * np.pi)[..., None] * (1 if kind == 'flat' else .5))
        def pn(c):
            for i in range(8 if kind == 'newsboy' else 1): c.seam((c.u - (i / 8 if kind == 'newsboy' else .5)) * c.size[0], .8)
        g.grid(clear(H, gsmooth(G, 1, .4, True)), 'head', 0, mat, True, out=H.c, paint=pn)
        if kind == 'newsboy': g.stud(G[0, 0], H.R[:, 1], .01 * H.k, 'head', 0, mat)
        visor(g, H, .05, .0, .35, 0, mat)
    else:   # peaked uniform cap
        H = HatFrame(g, .012, 3, 0, .013); t = np.linspace(0, 1, 10)[:, None]; a = A_
        sc = np.interp(t, [0, .4, .5, .56, .8, 1], [0, 1.1, 1.32, 1.32, 1.02, 1.]); yy = np.interp(t, [0, .4, .5, .56, .8, 1], [.085, .082, .078, .07, .035, 0])
        yy = yy + .03 * np.maximum(np.cos(a), -.3) * sstep(.85, .5, t)
        G = H.ring(a, 0, yy, sc, sc * .97 + .03)
        g.grid(G, 'head', 0, mat, True, out=H.c, paint=lambda c: c.seam((c.v - .53) * c.size[1], 1))
        hatband(g, H, .036, 1, 'wool' if kind != 'police' else 'gloss', grow=.004, taper=1.02, bow=False)
        visor(g, H, .05, .002, .35, peak, 'gloss')
        aa = np.linspace(-1.3, 1.3, 12); g.tube(H.ring(aa, .008, .008), .004 * H.k, 'head', 3 if kind == 'police' else 2, 'metal' if kind == 'police' else 'leather', 5)
        if badge: g.blob(H.ring(0., .012, .062, 1.12, 1.12), np.array([.018, .022, .006]) * H.k, 'head', 3, 'metal', 8, 5, sq=.7)


def visor(g, H, L, y, drop, zone, mat, span=1.15):
    a = np.linspace(-span, span, 15)[None]; t = np.linspace(0, 1, 4)[:, None]
    w = L * np.cos(a / span * np.pi / 2) ** .6
    G = H.ring(a, w * t, y - w * t * drop)
    g.shell(G, 'head', zone, mat, .004 * H.k, edges='b', out=H.c - H.R[:, 1] * .3 + H.R[:, 2] * -.0 - [0, .2, 0], lip=L * H.k)


def cloche(g, tilt=-2, roll=7):
    H = HatFrame(g, .014, tilt, roll, .016); t = np.linspace(0, 1, 12)[:, None]; th = t * np.pi / 2
    G = H.ring(A_, .0, .11 * np.cos(th) - .004, np.sin(th) ** .7, np.sin(th) ** .7)
    g.grid(G, 'head', 0, 'felt', True, out=H.c, paint=felt)
    brim(g, H, .042, -.004, 0, .0, droop=.014, shape=lambda a: .55 + .6 * np.maximum(np.cos(a - .5), 0) + .2)
    hatband(g, H, .025, 1, y0=.0, grow=.004, taper=.97)


def ladyhat(g, width=.09, tilt=-3, roll=8, h=.1):
    H = HatFrame(g, .016, tilt, roll, .016)
    crown(g, H, h, .85, .006, .004, dome=.8, paint=felt); brim(g, H, width, 0, .01, .004, droop=.004, paint=felt, shape=lambda a: 1 + .15 * np.cos(a))
    hatband(g, H, .028, 1, taper=.95)
    for i in range(3): g.blob(H.ring(1.2 + i * .25, .012, .03 + .01 * (i % 2)), np.array([.012, .02, .02]) * H.k, 'head', 2, 'satin', 8, 5)


def pillbox(g, tilt=14, roll=12):
    H = HatFrame(g, .045, tilt, roll, -.004, .01)
    crown(g, H, .05, .95, 0, 0, dome=.3, paint=felt); hatband(g, H, .015, 1, taper=1., bow=False)
    g.blob(H.ring(.6, .01, .03), np.array([.02, .015, .01]) * H.k, 'head', 1, 'satin', 8, 4)


def beret(g):
    H = HatFrame(g, .0, 6, 14, .012); t = np.linspace(0, 1, 10)[:, None]
    sc = np.interp(t, [0, .4, .6, .7, 1], [0, 1.1, 1.4, 1.38, 1.]); yy = np.interp(t, [0, .4, .6, .7, 1], [.07, .062, .04, .028, 0])
    g.grid(clear(H, gsmooth(H.ring(A_, 0, yy, sc, sc * .95), 2, .4, True)), 'head', 0, 'felt', True, out=H.c, paint=felt)


def firehelmet(g):
    H = HatFrame(g, .006, 3, 0, .016); t = np.linspace(0, 1, 12)[:, None]; th = t * np.pi / 2
    G = H.ring(A_, .004 * (np.cos(A_ * 8) > .7), .12 * np.cos(th), np.sin(th) ** .8, np.sin(th) ** .8)
    g.grid(G, 'head', 0, 'gloss', True, out=H.c, paint=lambda c: c.seam(((c.u * 8) % 1 - .5) * .08, 1.5))
    brim(g, H, .06, 0, 0, 0, 0, 'gloss', .006, shape=lambda a: .7 + 1.3 * np.maximum(-np.cos(a), 0) ** 1.5, droop=.02)
    g.blob(H.ring(0., .012, .07, .85, .85), np.array([.035, .045, .008]) * H.k, 'head', 1, 'leather', 10, 6, R=rot([1, 0, 0], -15), sq=.6)
    g.blob(H.ring(0., .02, .07, .85, .85), np.array([.015, .018, .004]) * H.k, 'head', 3, 'metal', 8, 4)


def maidcap(g):
    S = skull(g.f); k = S.k; a = np.linspace(-1.3, 1.3, 15)[None]; t = np.linspace(0, 1, 4)[:, None]
    # a frilled band across the top of the head
    base = np.stack([np.sin(a) * .1 * k, S.o[1] + np.cos(a) * .1 * k, np.full_like(a, S.o[2] + .04 * k)], -1)
    d = norm(base - S.o); az = np.arctan2(d[..., 0], d[..., 2]); el = np.arcsin(d[..., 1])
    P = S.at(az, el, .012 * k); G = P + d * (.024 * k * (1 - t))[..., None] * (np.cos(a) ** .5)[..., None] + [0, 0, -.01 * k] * (1 - t)[..., None]
    g.shell(G, 'head', 0, 'cotton', .004, edges='t', out=S.o - [0, 0, .2], lip=.03, paint=ribs(.01))


# ------------------------------------------------------------------ spectacles
def glasses(g, kind='wire', zone=0, r=.021, th=.0012, mat='metal'):
    S = skull(g.f); k = S.k; mk = S.mk
    from face import kit
    K = kit(); K.place(S.F.f(S.F.raw)); (eL, er), (eR, _) = K.eyes
    zf = mk['nose'][2] - .012 * k; zf = max(eL[2] + er + .008 * k, min(zf, eL[2] + er + .016 * k))
    cx = eL[0] + .002 * k; cy = eL[1] - .002 * k; r = r * k
    a = np.linspace(0, TAU, 24, endpoint=False)
    for sg in (1, -1):
        c = np.array([sg * cx, cy, zf])
        sx, sy = (1.12, .9) if kind == 'wire' else (1, 1)
        ring = c + np.stack([np.cos(a) * r * sx, np.sin(a) * r * sy, -np.cos(a) * sg * .003 * k], 1)
        g.tube(ring, th * k, 'head', zone, mat, 5, closed=True)
        o = c + [sg * r * sx, .004 * k, -.003 * k]
        ear = np.array([sg * (S.rx + .004 * k), S.e[1] + .004 * k, S.e[2] - .085 * k])
        g.tube(spline([o, o + [sg * .012 * k, 0, -.012 * k], mix(o, ear, .5) * [0, 1, 1] + [ear[0], 0, 0], ear, ear + [0, -.02 * k, -.02 * k]], 10), min(th, .0018) * k * .9, 'head', zone, mat, 4)
    i = cx - r * (1.12 if kind == 'wire' else 1)
    g.tube(spline([[-i, cy + .003 * k, zf + .003 * k], [0, cy + .009 * k, zf + .006 * k], [i, cy + .003 * k, zf + .003 * k]], 6), th * k, 'head', zone, mat, 4)


def spectacles(g, who, rx=.0195, ry=.018, th=.00065, sq=2., drop=.003, mat='metal', zone=0, tilt=8.):
    """Wire spectacles made to sit on one scanned face: rims, saddle bridge, pads and temples that hook over the ears.
    The lenses are drawn by js/cast/lens.js from `lens`."""
    import gkit, gface, ghead as gnm
    M = gkit.mount(g.name[0]); P, J = map(M.to, gface.seated(who)); H = gnm.head()
    ext = H.g('skin_exterior'); ear = H.g('ears'); k = M.k; rx, ry, th = rx * k, ry * k, th * k
    e = J[2].copy(); e[0] = abs(e[0]); e[1:] = J[2:, 1:].mean(0)
    S = P[ext & ~ear]; S = np.c_[np.abs(S[:, 0]), S[:, 1:]]
    cx, cy = e[0] + .001 * k, e[1] - drop * k
    a = np.linspace(0, 2 * np.pi, 48, endpoint=False); ca, sa = np.cos(a), np.sin(a)
    ox, oy = np.sign(ca) * np.abs(ca) ** (2 / sq) * rx, np.sign(sa) * np.abs(sa) ** (2 / sq) * ry
    wrap_, lean = .12, np.tan(np.radians(tilt))
    dz = lambda x, y: -wrap_ * x + lean * y
    # far enough forward to clear brow and cheek
    near = S[(np.abs(S[:, 0] - cx) < rx) & (np.abs(S[:, 1] - cy) < ry) & (S[:, 0] > .012 * k)]
    zf = max(e[2] + gnm.EYE_R * k + .009 * k, (near[:, 2] - dz(near[:, 0] - cx, near[:, 1] - cy)).max() + .004 * k)
    c = np.array([cx, cy, zf]); ring = c + np.stack([ox, oy, dz(ox, oy)], 1)
    i0 = len(g.pieces); wire = lambda p, r=th, n=6, **kw: g.tube(p, r, 'head', zone, mat, n, **kw)
    wire(ring, closed=True)
    at = lambda deg: ring[int(round(deg / 360 * 48)) % 48]
    # hinge and temple
    o = at(8); hinge = o + [.004 * k, .0005, -.001]
    E = P[ear & (P[:, 0] > 0)]; top = E[E[:, 1] > E[:, 1].max() - .012 * k]; root = np.array([top[:, 0].min() + .003 * k, E[:, 1].max() - .004 * k, top[:, 2].max() - .006 * k])
    # a straight run from the hinge to the ear, swung out only as far as the temple of the head requires
    u = np.linspace(0, 1, 7)[1:]; zs = mix(hinge[2], root[2], u); ys = mix(hinge[1], root[1], u); end = root[0]
    for i in range(5):
        q = S[(np.abs(S[:, 2] - zs[i]) < .008) & (np.abs(S[:, 1] - ys[i]) < .008)]
        if len(q) and u[i] > .3: end = max(end, hinge[0] + (q[:, 0].max() + .003 * k - hinge[0]) / u[i])
    end = min(end, root[0] + .008 * k); xs = mix(hinge[0], end, u)
    path = np.concatenate([[o, hinge], np.c_[xs, ys, zs], [[end, root[1] - .008 * k, root[2] - .016 * k], [end - .003, root[1] - .024 * k, root[2] - .024 * k]]])
    g.blob(hinge, np.array([.0022, .0016, .002]) * k, 'head', zone, mat, 8, 4, sq=.6)
    sp = np.concatenate([path[:1], spline(path[1:], 23)]); wire(sp, th * np.linspace(1.15, 1.5, 24) * np.r_[np.ones(16), np.linspace(1, 1.3, 8)], 5, up=(0, 1, 0))
    # bridge and pad
    b = at(160); nose = S[(S[:, 0] < .004) & (np.abs(S[:, 1] - (b[1] + .004 * k)) < .004)][:, 2].max()
    bz = max(nose + .003 * k, b[2] - .002)
    wire(spline([b, [b[0] * .55, b[1] + .004 * k, mix(b[2], bz, .7)], [0, b[1] + .0055 * k, bz]], 8), th * 1.1, 5, caps=False)
    p0 = at(195); q = S[(np.abs(S[:, 1] - p0[1]) < .004) & (S[:, 0] < .02) & (S[:, 2] > e[2] + .008 * k) & (S[:, 2] < e[2] + .016 * k)]
    pad = (q[q[:, 0].argmax()] if len(q) else np.array([.01, p0[1], e[2] + .012])) + [.0015 * k, 0, .0005]
    wire(spline([p0, mix(p0, pad, .5) + [-.001, .002, 0], pad], 6), th * .7, 4, caps=False)
    g.blob(pad, np.array([.0009, .0045, .0028]) * k, 'head', 1, 'gloss', 8, 5, R=rot([0, 1, 0], -30))
    g.mirror_from(i0)
    for p in g.pieces[i0:]: p.occ = False; p.flat = True
    g.meta['lens'] = [round(float(v), 5) for v in (cx, cy, zf, rx, ry, sq, wrap_, lean)]


def sodahat(g):
    """The folded paper cap of a soda jerk or ice-cream seller."""
    H = HatFrame(g, .02, 4, 6, .012); t = np.linspace(0, 1, 8)[:, None]
    G = H.ring(A_, .0, .085 * (1 - t), mix(.08, 1, t ** .8), mix(1.05, 1, t))
    g.grid(clear(H, G, .012), 'head', 0, 'cotton', True, out=H.c, paint=lambda c: (c.seam((c.v - .55) * c.size[1], 1.2), setattr(c, 'z1', c.line((c.v - .7) * c.size[1], .008))))


def ribbonbow(g):
    S = skull(g.f); k = S.k; c = S.at(.7, .85, .02 * k); R = rot([0, 0, 1], -35)
    g.blob(c, np.array([.012, .012, .012]) * k, 'head', 0, 'satin', 8, 4, R=R)
    for sg in (1, -1): g.blob(c + R @ np.array([sg * .035, 0, 0]) * k, np.array([.032, .024, .01]) * k, 'head', 0, 'satin', 8, 5, R=R, sq=.7)


def earrings(g):
    S = skull(g.f); k = S.k
    for sg in (1, -1): g.blob(np.array([sg * (S.rx + .002 * k), S.e[1] - .05 * k, S.e[2] - .08 * k]), np.array([.006, .009, .006]) * k, 'head', 0, 'gloss', 8, 5)
