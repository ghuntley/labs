# Figures built from nothing: a skeleton of any proportion, sculpted or assembled bodies, and faces that act.
import math
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
import geo, cast
from garb import *
from garb import extend, Wear
from model import Kit

# A man's joints, the pattern other skeletons are scaled from.
J0 = np.array([[0, .895, 0], [0, 1.015, 0], [0, 1.168, -.009], [0, 1.321, -.02], [0, 1.521, -.012], [0, 1.587, .008],
               [.073, 1.459, -.024], [.21, 1.428, -.025], [.496, 1.428, -.025], [.767, 1.428, -.025], [.863, 1.428, -.025], [.901, 1.428, -.025]] + [[0, 0, 0]] * 6 +
              [[.088, .895, 0], [.088, .496, .016], [.088, .101, -.015], [.088, 0, .122]] + [[0, 0, 0]] * 4)


def sym(J):
    J = np.array(J, float); J[12:18] = J[6:12] * [-1, 1, 1]; J[22:26] = J[18:22] * [-1, 1, 1]; return J


def skeleton(hip=.9, torso=.62, neck=.07, sh=.2, shw=None, ua=.28, fa=.26, hand=.095, legx=.09, ankle=.1, foot=.13, drop=.09, lean=0.):
    """Joints from a few lengths. torso: hips to the base of the neck."""
    J = np.zeros((NB, 3)); shw = sh if shw is None else shw
    for i, t in enumerate((0, .19, .44, .68, 1.)): J[i] = (0, hip + torso * t, -lean * t * .3 - .02 * t * torso / .62)
    J[5] = J[4] + (0, neck, .02 * torso / .62 + lean)
    y = hip + torso - drop; z = J[3, 2] - .005
    J[6] = (shw * .35, y + drop * .33, z)
    x = shw
    for i, L in zip(range(7, 12), (0, ua, fa, hand, hand * .4)): x += L; J[i] = (x, y, z)
    J[18] = (legx, hip, 0); J[19] = (legx, ankle + (hip - ankle) * .5, .016 * hip / .9); J[20] = (legx, ankle, -.015 * hip / .9); J[21] = (legx, 0, J[20, 2] + foot)
    return sym(J)


CFACE = ['aa', 'oo', 'ee', 'blink', 'smile', 'frown', 'sad', 'wide', 'brow', 'squint', 'jaw', 'gaze', 'look', 'sneer', 'smirk']


class Creature(Tailor, Wear, cast.Fig):
    def __init__(s, J=None, female=False, seed=1, shapes=CFACE):
        s._blank(); s.J = sym(J0 if J is None else J); s.hy, s.nk = s.J[0, 1], s.J[4, 1]
        s.female = female; s.seed = seed; s.cz = s.J[0, 2]; s.hair = None; s.keep_hair = True
        s.bigs = ['head', 'body', 'g0', 'g1', 'extra']; s.shapes = list(shapes)
        s.bP = np.zeros((0, 3)); s.bW = np.zeros((0, NB)); s.tP = s.bP; s.tW = s.bW; s.keep = np.zeros(0, bool)
        s.eye = s.J[5] + [.03, .1, .09]; s.e0 = s.eye * [0, 1, 1]; s.fscale = 1.; s.rng = np.random.default_rng(seed)
        s.hP = np.zeros((0, 3)); s.skin = hexc('#c09070'); s.tex = None

    def region(s, big=False):
        if big == 'half' or (big is True and getattr(s, 'halves', False)):
            if not s.quads and len(s.bigs) and REG[s.bigs[0]][2] == 1024:
                x, y, w, h = REG[s.bigs.pop(0)]
                for i in range(4): n = f'h{len(REG)}'; REG[n] = (x + i % 2 * 512, y + i // 2 * 512, 512, 512); s.quads.append(n)
            if s.quads: return s.quads.pop(0)
        return Fig.region(s, bool(big))

    def set_eye(s, e, k=1.):
        s.eye = np.asarray(e, float); s.e0 = s.eye * [0, 1, 1]; s.fscale = k

    def flesh(s, P=None, W=None):
        """Adopt what has been built so far as the body that clothes are fitted to."""
        if P is None:
            ps = [p for p in s.parts if not p['alpha'] and not p.get('loose')]
            P = np.concatenate([p['P'] for p in ps]); W = np.concatenate([p['W'][:, :NB] for p in ps])
        s.bP, s.bW = np.asarray(P, float), np.asarray(W, float)[:, :NB]
        s.tP = s.bP.reshape(-1, 3, 3).mean(1); s.tW = s.bW.reshape(-1, 3, NB).mean(1)

    def save(s, name, scale=1.0, res=1.0, q=82, lod=.3, **k):
        dyed = bool(s.dyeA.max() > 0)
        if dyed: s.meta['dyeAll'] = 1
        J, eye = s.J.copy(), s.eye.copy()
        if s.prop: J, eye = s.reproportion(J, eye, **s.prop)
        s.finish(name, J, eye, scale, res, dyed, None, None, q, lod)

    # stand-ins so that the wardrobe fits creatures too
    def neck_fit(s, y):
        P = s.bP[(np.abs(s.bP[:, 1] - y) < .02) & (np.abs(s.bP[:, 0]) < .2)] if len(s.bP) else s.bP
        if hasattr(s, 'neckr'): a, b = s.neckr; return np.array([0, y, s.J[4, 2]]), a, b
        if len(P) < 8: return np.array([0, y, s.J[4, 2]]), .06, .06
        lo, hi = P.min(0), P.max(0); return np.array([0, y, (lo[2] + hi[2]) / 2]), hi[0], (hi[2] - lo[2]) / 2

    def cranium(s): return s.cran
    def skull(s): return s.cran
    def crown_top(s): return s.cran[0][1] + s.cran[1][1]
    def head_fit(s, y): c, R = s.cran; return np.array([0, y, c[2]]), R[0], R[2]
    def brimline(s, dy=.045, pad=.008):
        c, R = s.cran; y = s.e0[1] + dy; k = math.sqrt(max(1 - ((y - c[1]) / R[1]) ** 2, .2)); return np.array([0, y, c[2]]), R[0] * k + pad, R[2] * k + pad
    def tuck(s, y): pass
    def tuck_hair(s, y): pass

    # ---- limbs
    def arm_chain(s, sc, sd, r, k=.03, tag=None):
        """r: radii at shoulder, elbow, wrist."""
        a, b, c = s.J[B['ua' + sd]], s.J[B['fa' + sd]], s.J[B['hand' + sd]]
        sc.limb(a, b, r[0], r[1], k, 'ua' + sd, tag=tag); sc.limb(b, c, r[1], r[2], k, 'fa' + sd, tag=tag)

    def leg_chain(s, sc, sd, r, k=.03, tag=None):
        a, b, c = s.J[B['th' + sd]], s.J[B['sh' + sd]], s.J[B['ft' + sd]]
        sc.limb(a, b, r[0], r[1], k, 'th' + sd, tag=tag); sc.limb(b, c, r[1], r[2], k, 'sh' + sd, tag=tag)

    def hand(s, sd, mat, k=1., fingers=4, thick=1., length=1., spread=1., seg=8):
        """A simple hand in the T-pose, palm down, thumb forward."""
        sg = 1 if sd == 'L' else -1; w0, f0, f1 = s.J[B['hand' + sd]], s.J[B['fing' + sd]], s.J[B['fing2' + sd]]
        L = abs(f0[0] - w0[0]); X = V(sg, 0, 0); hw = L * .45 * k * thick ** .5; th = L * .17 * thick
        s.mesh(geo.ball(w0 + X * L * .55, (L * .62, th * 1.15, hw), 12, 8), mat, 'hand' + sd)
        s.mesh(geo.ball(w0 + X * L * .1, (L * .3, th * 1.3, hw * .75), 10, 6), mat, 'hand' + sd)
        fl = L * .85 * length; fr = hw / fingers * 1.05 * thick ** .5
        for i in range(fingers):
            z = ((i + .5) / fingers * 2 - 1) * hw * .78 * spread; z = -z   # index in front
            ln = fl * (1, 1.08, 1, .82)[min(i, 3)] if fingers == 4 else fl
            o = f0 + V(-sg * L * .08, 0, z)
            b1, b2 = 'fing' + sd, 'fing2' + sd
            if i == 0 and fingers >= 3:
                b1 = s.bone('idx' + sd, 'hand' + sd, f0); b2 = s.bone('idx2' + sd, b1, f1)
            mid = abs(f1[0] - f0[0])
            P = [o, o + X * (mid + L * .08), o + X * (ln * .8) + V(0, -fr * .3, z * .1), o + X * ln + V(0, -fr * .6, z * .12)]
            Wf = wfun(lambda Q, b1=b1, b2=b2: (lambda t, u: {'hand' + sd: 1 - u, b1: u * (1 - t), b2: u * t})(sstep(mid - fr, mid + fr, (Q[:, 0] - f0[0]) * sg), sstep(-fr * 1.5, fr * .5, (Q[:, 0] - f0[0]) * sg)))
            s.mesh(geo.tube(P, [fr, fr * .95, fr * .85, fr * .5], seg, n=7), mat, Wf)
        o = w0 + X * L * .3 + V(0, -th * .4, hw * .7)
        s.mesh(geo.tube([o, o + V(sg * L * .3, -th * .5, hw * .55), o + V(sg * L * .62, -th * .7, hw * .7)], [fr * 1.4, fr * 1.15, fr * .7], seg, n=6), mat, 'hand' + sd)

    def hands(s, mat, **k):
        for sd in 'LR': s.hand(sd, mat, **k)


class Face:
    """Expressions for a sculpted head, from a few landmarks.
    mouth: centre of the lips. mw: half width. hinge: jaw pivot. eyes: left eye centre. er: eye radius."""
    def __init__(s, f, mouth, mw, hinge, eye, er, k=1., open_=.42, chin=None, brow=None, depth=None):
        s.f, s.m, s.mw, s.hinge, s.eye, s.er, s.k, s.open = f, V(mouth), mw, V(hinge), V(eye), er, k, open_
        s.chin = V(chin) if chin is not None else s.m - [0, mw * .9, mw * .2]
        s.brow = V(brow) if brow is not None else s.eye + [0, er * 1.5, er * .6]
        s.u = mw   # the unit of expression

    def g(s, P, c, r, sym=True):
        Q = P.copy()
        if sym: Q[:, 0] = np.abs(Q[:, 0])
        return np.exp(-(((Q - c) / np.asarray(r)) ** 2).sum(1))

    def jaw_w(s, P):
        """How much of each point belongs to the lower jaw."""
        u = s.u; ax = np.abs(P[:, 0])
        below = sstep(s.m[1] + u * .04, s.m[1] - u * .08, P[:, 1])
        # beyond the corners the cheek stretches
        soft = sstep(s.m[1] + u * .5, s.m[1] - u * .6, P[:, 1])
        w = below + (soft - below) * sstep(u * .8, u * 1.5, ax)
        w = w * sstep(s.hinge[2] - u * .3, s.hinge[2] + u * .8, P[:, 2])
        w = w * sstep(s.chin[1] - u * 1.6, s.chin[1] - u * .5, P[:, 1])
        return w

    def rot(s, P, a, w):
        R = rx(math.degrees(a)); return ((P - s.hinge) @ R.T + s.hinge - P) * w[:, None]

    def shapes(s, P, jaw=None, only=None):
        P = np.asarray(P, float); u = s.u * s.k; er = s.er
        jw = s.jaw_w(P) if jaw is None else np.broadcast_to(np.asarray(jaw, float), (len(P),))
        sg = np.where(P[:, 0] < 0, -1., 1.)[:, None] * [1, 0, 0] + [0, 1, 1]
        corner = s.m + [s.mw, 0, -s.mw * .25]
        wc = s.g(P, corner, [s.mw * .55, s.mw * .45, s.mw * .7])[:, None]
        wl = s.g(P, s.m, [s.mw * 1.1, s.mw * .5, s.mw * .8], False)[:, None]
        wch = s.g(P, s.eye + [er * .3, -er * 2.2, 0], er * 1.8)[:, None]
        bi, bo = s.brow - [er * .8, 0, 0], s.brow + [er * .9, 0, -er * .3]
        wi, wo = s.g(P, bi, er * 1.1)[:, None], s.g(P, bo, er * 1.2)[:, None]
        wb = np.maximum(wi, wo)
        wup = s.g(P, s.m + [s.mw * .4, s.mw * .25, 0], [s.mw * .5, s.mw * .3, s.mw * .6])[:, None] * (1 - jw[:, None])
        left = (P[:, 0] > 0)[:, None]
        J = lambda a: s.rot(P, s.open * a, jw)
        inward = -(P - s.m) * [1, 0, 0] * wl
        D = {
            'aa': J(.6) + wc * sg * [.05 * u, 0, 0],
            'jaw': J(1.15),
            'oo': J(.3) + inward * .45 + wl * [0, 0, .25 * u],
            'ee': J(.22) + wc * sg * [.25 * u, .05 * u, -.1 * u],
            'smile': wc * sg * [.2 * u, .32 * u, -.12 * u] + wch * [0, .35 * er, .1 * er],
            'smirk': (wc * sg * [.2 * u, .38 * u, -.1 * u] + wo * [0, .5 * er, 0]) * left,
            'frown': wi * sg * [-.25 * er, -.5 * er, .15 * er] + wo * [0, .1 * er, 0] + wc * [0, -.22 * u, 0],
            'sad': wi * [0, .55 * er, 0] + wo * [0, -.3 * er, 0] + wc * [0, -.28 * u, 0],
            'wide': wb * [0, .6 * er, 0],
            'brow': wb * [0, .6 * er, 0],
            'squint': wch * [0, .4 * er, 0] + wb * [0, -.25 * er, 0],
            'sneer': wup * [0, .25 * u, 0] + wi * [0, -.35 * er, 0],
        }
        out = np.zeros((len(P), len(s.f.shapes), 3), np.float32)
        for i, n in enumerate(s.f.shapes):
            if n in D and (only is None or n in only): out[:, i] = D[n]
        return out

    def carve(s, sc, depth=None, h=None, k=None):
        """Cut the mouth into the clay."""
        depth = depth or s.mw * 1.1; h = h or s.mw * .09
        sc.ball(s.m - [0, 0, depth * .55], (s.mw, h, depth), k or s.mw * .08, sub=True)
        sc.ball(s.m - [0, s.mw * .1, depth * 1.0], (s.mw * .8, s.mw * .4, depth * .6), s.mw * .1, sub=True)

    def inside(s, P):
        """Mask of the mouth cavity, for painting."""
        q = (P - (s.m - [0, s.mw * .05, s.mw * .75])) / [s.mw * 1.02, s.mw * .5, s.mw * .78]
        return sstep(1.15, .95, np.linalg.norm(q, axis=-1))

    def teeth(s, col='#eee6d0', n=6, size=None, W='head', lower=True, fangs=0):
        size = size or s.mw * .16; z = s.m[2] - s.mw * .22
        for up_ in ((1, -1) if lower else (1,)):
            for i in range(n):
                t = (i + .5) / n * 2 - 1; x = t * s.mw * .75; L = size * (2.6 if fangs and abs(abs(t) - .6) < .2 else 1.3)
                o = V(x, s.m[1] + up_ * size * .9, z - (t * t) * s.mw * .35)
                m = geo.tube([o, o - [0, up_ * L, 0]], [size * .62, size * (.15 if fangs else .5)], 6, .6, (0, 0, 1))
                s.f.mesh(m, (col, 'plain'), W, S=s.shapes(m[0], jaw=0. if up_ > 0 else 1., only=('aa', 'jaw', 'oo', 'ee')), noocc=True, ao=.8)

    def tongue(s, col='#b04850', W='head'):
        m = geo.ball(s.m - [0, s.mw * .28, s.mw * .75], (s.mw * .55, s.mw * .14, s.mw * .5), 10, 6)
        s.f.mesh(m, (col, 'wet'), W, S=s.shapes(m[0], jaw=1., only=('aa', 'jaw', 'oo', 'ee')), noocc=True, ao=.7)

    def eyes(s, iris='#4a3020', white='#f2eee6', lid='#c09070', pupil=.45, ir=.55, lidk='skin', open_=.55, low=-.6, W='head', look=(0, 0, 1), tilt=0., glow=False, lash=None, seg=16, bulge=1.):
        """Eyeballs with lids that blink, widen and squint."""
        f = s.f; er = s.er; names = f.shapes
        for sg in (1, -1):
            c = s.eye * [sg, 1, 1]
            # eyeball, its pole looking forward so the iris is crisp
            R0 = geo.aim(norm(V(look) * [sg, 1, 1]), (0, 1, 0))
            rings = [(0, 0), (ir * pupil * .9, 0), (ir * pupil, 1), (ir * .8, 1), (ir, 1.5), (ir * 1.08, 2), (1.3, 2), (1.8, 2), (2.6, 2), (math.pi, 2)]
            a = np.linspace(0, 2 * math.pi, seg + 1)
            G = np.array([np.stack([np.sin(t) * np.cos(a), np.cos(a) * 0 + math.cos(t), np.sin(t) * np.sin(a)], 1) for t, _ in rings]) * er * [1, bulge, 1]
            ic = hexc(iris); cols = {0: hexc('#080808'), 1: ic * 1.25, 1.5: ic * .45, 2: hexc(white)}
            if glow: cols = {0: hexc(white), 1: ic, 1.5: ic * .8, 2: ic * .6}
            C = np.repeat(np.array([np.clip(cols[k], 0, 1) for _, k in rings]), seg + 1, 0)
            m = geo.outward(geo.xf(geo.grid(G), c, R0), c)
            S = np.zeros((len(m[0]), len(names), 3), np.float32)
            if 'gaze' in names: S[:, names.index('gaze')] = (m[0] - c) @ ry(22).T + c - m[0]
            if 'look' in names: S[:, names.index('look')] = (m[0] - c) @ rx(-16).T + c - m[0]
            f.mesh(m, ('#ffffff', 'glow' if glow else 'eye'), W, col=C, S=S, noocc=True)
            if lid is None: continue
            for upper in (1, -1):
                # a lid is a spherical cap hinged on the x axis; `edge` is its resting elevation
                rest = open_ if upper > 0 else low
                def cap(edge):
                    el, az = np.meshgrid(np.linspace(0, 1, 6), np.linspace(-1.75, 1.75, 11), indexing='ij')
                    e = edge + (upper * 2.2 - edge) * el ** 1.3
                    e = e + tilt * az * .3 * (1 - el) * upper
                    # rotate about x: the lid surface is parameterised around the hinge axis
                    rr = er * 1.1 * (1 + .04 * (el > 0))
                    ca = np.cos(az * .85)
                    return np.stack([np.sin(az * .85) * sg, np.sin(e) * ca, np.cos(e) * ca * bulge], -1).reshape(-1, 3) * rr + c
                P0 = cap(rest); _, F, UV = geo.grid(P0.reshape(6, 11, 3))
                mm = geo.outward((P0, F, UV), c)
                S = np.zeros((len(P0), len(names), 3), np.float32)
                meet = low + (open_ - low) * .25
                tgt = {'blink': meet - .03 * upper, 'wide': rest + .35 * upper, 'squint': rest + (meet - rest) * .55, 'smile': rest + (0 if upper > 0 else .25),
                       'frown': rest - (.22 if upper > 0 else -.1), 'sad': rest - (.2 if upper > 0 else 0), 'look': rest + .15}
                for n, e in tgt.items():
                    if n in names: S[:, names.index(n)] = cap(e) - P0
                C = np.tile(hexc(lid), (len(P0), 1))
                if lash and upper > 0: C[:11] = hexc(lash)
                f.mesh(mm, ('#ffffff', lidk), W, col=C, S=S, noocc=True, ao=.9)
