"""Turns the source big-cat head into a tiger's on a distance field: broader cheeks and ruff, a fuller jaw,
eye sockets and an open mouth. Coordinates are those of the source mesh."""
import numpy as np
from sculpt import *

EYE = V(.083, 1.270, .835)      # centre of the eyeball
EYEN = nrm([.42, .0, 1.])
EYER = .0225
TILT = .32
HINGE = V(0, 1.140, .745)
CORNER = .812                   # z of the corner of the mouth
GAPE = .20                      # radians the mouth stands open in the rest mesh
NOSE = V(0, 1.165, .945)
EAR = V(.165, 1.315, .70)


def lip(z, x=0.):
    """Height of the closed mouth line. The flews hang lower at the sides of the muzzle."""
    x = np.abs(x)
    return np.interp(z, [.70, .745, .80, .85, .89, .95], [1.15, 1.14, 1.118, 1.098, 1.087, 1.088]) + .008 * (1 - ss(0, .045, x)) * ss(.88, .92, z)


def eye_frame(sg): return look(EYEN * [sg, 1, 1]) @ rotZ(sg * TILT)


def jaw_half(z): return np.interp(z, [.74, .80, .86, .90, .94], [.088, .084, .078, .072, .05])


def shape(F):
    redistance(F, (-.4, .85, .55), (.4, 1.6, 1.1))
    s = Sculpt()
    for sg in (1, -1):
        s.ball((sg * .146, 1.190, .750), (.044, .085, .100), .07, rot=R3(0, sg * -12, sg * 8))     # cheek ruff
        s.ball((sg * .135, 1.130, .725), (.030, .050, .065), .06, rot=R3(0, 0, sg * 20))
        s.ball((sg * .110, 1.200, .805), (.034, .045, .060), .05)                            # cheekbone
        s.ball((sg * .048, 1.120, .895), (.044, .038, .036), .03)                           # whisker pad
    # fuller lower jaw
    s.loft([(.76, .078, 1.12, 1.030), (.82, .078, 1.11, 1.030), (.87, .074, 1.10, 1.016), (.90, .068, 1.10, 1.012), (.915, .056, 1.095, 1.018), (.925, .036, 1.085, 1.030), (.930, .005, 1.07, 1.05)], .02, n=2.8)
    s.ball((0, 1.098, .885), (.03, .02, .035), .012)                                         # close the old slit
    for sg in (1, -1):
        c = EYE * [sg, 1, 1]; d = EYEN * [sg, 1, 1]; R = eye_frame(sg)
        s.ball(c - d * .004, EYER * 1.22, .016)
        s.ball(c + R @ V(sg * .002, .022, .000), (.034, .012, .024), .016, rot=R)            # brow
        s.ball(c + R @ V(sg * .003, -.021, -.004), (.028, .009, .020), .014, rot=R)
    F.apply(s)
    # trim the thin skin beside the lower jaw so the jaw opens cleanly
    def trim(P, D):
        x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
        L = lip(z, x); out = x - jaw_half(z) - .006 - .06 * (1 - ss(CORNER - .01, CORNER + .04, z))
        c = np.maximum(-out, y - (L - .006 + np.maximum(out, 0) * .4))
        return -smin(-D, c, .012)
    F.edit(trim, (-.3, .95, .78), (.3, 1.15, 1.0))
    k = Sculpt()
    for sg in (1, -1):
        c = EYE * [sg, 1, 1]; d = EYEN * [sg, 1, 1]; R = eye_frame(sg)
        k.ball(c, EYER * 1.03, .003, sub=True)
        k.ball(c + d * .018 + R @ V(0, -.001, 0), (.031, .0155, .03), .005, rot=R, sub=True)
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
    return ss(.72, .80, z) * ss(.90, 1.0, y)


def closed(p, w):
    """Map rest-mesh points back to the closed-mouth head."""
    return swing(p, -GAPE * w)


def cut(P):
    """Mouth cavity, negative inside. A wedge about the hinge."""
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    L = lip(z, x); g = drop(z)
    top = L + .0015; bot = L - .0015 - g
    # in front of the corner the cut runs out through the lips; behind it stays inside the cheeks
    half = np.interp(z, [.76, .79, CORNER - .01, CORNER + .012], [.03, .055, .066, .3])
    d = np.maximum(np.maximum(np.maximum(y - top, bot - y), x - half), .765 - z)
    L0 = lip(z)
    inner = np.maximum(np.maximum(y - (L0 + .026 * ss(.90, .86, z) + .0), (L0 - .018 - g) - y), x - (jaw_half(z) - .020))
    inner = np.maximum(inner, np.maximum(z - .900, .77 - z))
    return smin(d, inner, .01)


def open_mouth(F):
    """Swing the lower jaw open in the field, then hollow the mouth."""
    lo, hi = (-.3, .88, .70), (.3, 1.2, 1.0)
    src = F.copy(); sl, P = F.region(lo, hi)
    z, y = P[..., 2], P[..., 1]
    w = hinge_w(z, y)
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
    soft = np.interp(z, [.76, .80, .83], [.03, .010, .003])
    w = ss(-soft, soft, mid - y) * hinge_w(z, y)
    side = 1 - ss(jaw_half(z) + .01, jaw_half(z) + .09, x)
    return w * np.maximum(side, ss(CORNER - .02, CORNER + .02, z))
