"""Turns the source tiger head into one that can act, on a distance field: fills the old mouth and cuts a
wider one, deepens the chin, sets eye sockets and thickens the cheek ruff. Coordinates are those of the
source mesh."""
import numpy as np
from sculpt import *

EYE = V(.084, 1.110, .810)      # centre of the eyeball
EYEN = nrm([.36, .02, 1.])
EYER = .030
OPEN = (.0265, .0140)            # half width and height of the eye opening
TILT = .28
HINGE = V(0, 1.000, .715)
CORNER = .800                   # z of the corner of the mouth
GAPE = .22                      # radians the mouth stands open in the rest mesh
NOSE = V(0, 1.005, .945)
EAR = V(.165, 1.215, .685)
EARD = nrm([.55, 1, 0])


def lip(z, x=0.):
    """Height of the closed mouth line. The flews hang lower at the sides of the muzzle."""
    x = np.abs(x)
    return np.interp(z, [.70, .715, .76, .80, .84, .88, .95], [1.000, 1.000, .978, .962, .952, .948, .950]) + .008 * (1 - ss(0, .05, x)) * ss(.86, .91, z)


def eye_frame(sg): return look(EYEN * [sg, 1, 1]) @ rotZ(sg * TILT)


def jaw_half(z): return np.interp(z, [.72, .78, .82, .86, .89, .92], [.100, .094, .086, .078, .070, .045])


def almond(q, w, h):
    """Measure of an almond in the plane of the eye; 1 on the edge. +x points outward."""
    x, y = q[..., 0] / w, q[..., 1] / h
    # fuller toward the nose, pointed at the outer corner
    y = y / np.maximum(1 - .22 * np.clip(x, -1, 1.5), .3)
    return np.sqrt(x * x + y * y * (1 + .5 * np.clip(x, 0, 1.5) ** 2))


def shape(F):
    redistance(F, (-.4, .75, .5), (.4, 1.5, 1.1))
    # soften the facets of the source mesh
    F.blur((-.3, .85, .6), (.3, 1.4, 1.0), 1.2, lambda P: ss(.60, .66, P[..., 2]) * ss(.85, .9, P[..., 1]))
    s = Sculpt()
    s.ball((0, .972, .80), (.07, .058, .095), .01)                                           # fill the old mouth
    s.ball((0, .962, .865), (.055, .03, .04), .01)
    s.ball((0, .962, .895), (.042, .02, .022), .012)                                          # under the nose
    for sg in (1, -1):
        s.ball((sg * .066, .956, .835), (.024, .022, .045), .014)
        s.ball((sg * .178, 1.000, .700), (.050, .085, .070), .06, rot=R3(0, sg * -20, sg * 10))   # cheek ruff
        s.ball((sg * .155, .935, .710), (.040, .045, .055), .05, rot=R3(0, 0, sg * 25))
    # fuller, deeper lower jaw
    s.loft([(.73, .095, .99, .870), (.78, .090, .975, .878), (.82, .082, .962, .884), (.86, .074, .958, .886), (.880, .068, .960, .890), (.894, .058, .960, .900), (.904, .044, .958, .914), (.911, .026, .954, .928), (.915, .005, .946, .938)], .016, n=2.3)
    for sg in (1, -1):
        c = EYE * [sg, 1, 1]; d = EYEN * [sg, 1, 1]; R = eye_frame(sg)
        s.ball(c - d * .006, EYER * 1.2, .016)
        s.ball(c + R @ V(sg * .002, .024, .004), (.040, .013, .026), .018, rot=R)            # brow
        s.ball(c + R @ V(sg * .004, -.022, .000), (.034, .011, .023), .016, rot=R)
    F.apply(s)
    k = Sculpt()
    for sg in (1, -1):
        c = EYE * [sg, 1, 1]; R = eye_frame(sg)
        k.ball(c, EYER * 1.02, .003, sub=True)
        def hole(P, c=c, R=R, sg=sg):
            q = (P - c) @ R; q = np.stack([q[..., 0] * sg, q[..., 1], q[..., 2]], -1)
            grow = 1 + np.maximum(q[..., 2] - .016, 0) * 18
            a = (almond(q / grow[..., None], *OPEN) - 1) * OPEN[1]
            return np.maximum(a, -q[..., 2])
        k.fn(hole, c - .07, c + .07, .005, sub=True)
    F.apply(k)
    return F


def drop(z):
    """How far the lower jaw hangs below the mouth line in the rest mesh."""
    return np.maximum(np.asarray(z) - HINGE[2], 0) * GAPE


def swing(p, a):
    """Rotate points about the hinge; positive a opens."""
    p = np.asarray(p, float); y, z = p[..., 1] - HINGE[1], p[..., 2] - HINGE[2]; c, s = np.cos(a), np.sin(a)
    return np.stack([p[..., 0], HINGE[1] + y * c - z * s, HINGE[2] + y * s + z * c], -1)


def hinge_w(z, y):
    return ss(.71, .80, z) * ss(.78, .88, y + np.maximum(z - .80, 0) * 2.)


def side_w(x, z):
    """The lower cheek follows the jaw part of the way, so the mouth opens as a wedge."""
    return 1 - ss(jaw_half(z) + .005, jaw_half(z) + .10, x)


def closed(p, w):
    """Map rest-mesh points back to the closed-mouth head."""
    return swing(p, -GAPE * w)


def cut(P):
    """Mouth cavity, negative inside. A wedge about the hinge."""
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    L = lip(z, x); g = drop(z)
    top = L + .0015; bot = L - .0015 - g
    # in front of the corner the cut runs out through the lips; behind it stays inside the cheeks
    half = np.minimum(np.interp(z, [.74, .77, CORNER - .01, CORNER + .025], [.03, .06, .075, .3]), jaw_half(z) + .035 + .3 * ss(.83, .85, z))
    d = np.maximum(np.maximum(np.maximum(y - top, bot - y), x - half), .745 - z)
    L0 = lip(z)
    inner = np.maximum(np.maximum(y - (L0 + .028 * ss(.895, .85, z)), (L0 - .018 - g) - y), x - (jaw_half(z) - .022))
    inner = np.maximum(inner, np.maximum(z - (.888 - .5 * np.maximum(x - .03, 0)), .75 - z))
    return smin(d, inner, .01)


def open_mouth(F):
    """Swing the lower jaw open in the field, then hollow the mouth."""
    lo, hi = (-.3, .72, .68), (.3, 1.06, 1.0)
    src = F.copy(); sl, P = F.region(lo, hi)
    z, y = P[..., 2], P[..., 1]
    w = hinge_w(z, y) * side_w(np.abs(P[..., 0]), z)
    below = lip(z, P[..., 0]) - y
    # inside the wedge stretch the skin at the lip line
    k = np.clip(below / np.maximum(drop(z), 1e-4), 0, 1)
    Q = swing(P, -GAPE * w * k)
    D = src.at(Q)
    D = np.where(below > 0, D, F.D[sl])
    F.D[sl] = -smin(-D, cut(P), .004)
    return F


def jaw_w(p):
    """Share of the lower jaw at points p."""
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    mid = lip(z, x) - drop(z) * .5
    soft = np.interp(z, [.74, .79, .82], [.03, .012, .003]) + .04 * ss(jaw_half(z) + .03, jaw_half(z) + .06, x)
    w = ss(-soft, soft, mid - y) * hinge_w(z, y)
    return w * side_w(x, z)
