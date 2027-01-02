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
        s.hP = np.zeros((0, 3)); s.skin = hexc('#c09070'); s.tex = None; s.cards = []
        s.cran = (s.e0 + [0, .02, -.08], V(.08, .1, .1))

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
        Person.post_save(s)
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
                    return np.stack([np.sin(az * .85) * sg, np.sin(e) * ca, np.cos(e) * ca * bulge], -1).reshape(-1, 3) * rr.reshape(-1, 1) + c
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


def behead(f, shapes=CFACE):
    """Take the avatar's head off a person, to fit a sculpted one. Frees the head's patch of the atlas."""
    f.nohead = True; f.hair = None; f.hairS = None; f.hS = None; f.shapes = list(shapes); f.bigs = ['head'] + f.bigs
    f.cran = f.cranium()
    f.cranium = f.skull = lambda: f.cran
    f.crown_top = lambda: f.cran[0][1] + f.cran[1][1]
    f.head_fit = lambda y: Creature.head_fit(f, y)
    f.brimline = lambda dy=.045, pad=.008: Creature.brimline(f, dy, pad)
    f.tuck = f.tuck_hair = lambda y: None
    f.set_eye = lambda e, k=1.: Creature.set_eye(f, e, k)
    return f


def front(sc, x, y, z0=3.):
    """Where a ray from in front meets the clay."""
    return sc.surf((x, y, z0), (0, 0, -1), 6.)


def onto(sc, P, c, off=0.):
    """Lay points onto the clay, seen from centre c."""
    P = np.asarray(P, float); c = np.asarray(c, float); out = []
    for p in P.reshape(-1, 3):
        d = norm(p - c); q = sc.surf(c + d * 3, -d, 3.2); out.append(q + d * off)
    return np.array(out).reshape(P.shape)


def sockets(f, face, top=None):
    f.sock['mouth'] = ['head', *face.m]
    f.sock['eyes'] = ['head', 0, face.eye[1], face.eye[2] + face.er]
    if top is not None: f.sock['head'] = ['head', *top]; f.sock['top'] = ['head', *(V(top) + [0, .1, 0])]


class Maw(Face):
    """A face whose lips follow a curve. lip: points from the middle of the lips out to the left corner.
    deep: how far the cavity reaches back. gap: half height of the opening at rest.
    under: how far below the chin the jaw's pull fades. reach: how far back of the corner the jaw runs."""
    def __init__(s, f, lip, hinge, eye, er, chin, deep=None, gap=None, cav=None, under=None, reach=None, k=1., open_=.4, brow=None, side=.6, u=None, wide=.75):
        lip = np.asarray(lip, float); s.lip = lip
        mw = lip[-1, 0]
        super().__init__(f, lip[0], mw, hinge, eye, er, k, open_, chin, brow)
        s.u = u or mw; s.wide = wide
        s.deep = deep or mw * 1.0; s.gap = gap or mw * .1; s.cav = cav or mw * .45
        s.under = under or s.u * 1.2; s.reach = reach or s.u * .8; s.side = side
        s.back = lip[-1, 2] - s.m[2]
        s.rear = min(s.m[2] - s.deep, lip[-1, 2] - s.deep * .3)

    def ly(s, x): return np.interp(np.abs(x), s.lip[:, 0], s.lip[:, 1])
    def lz(s, x): return np.interp(np.abs(x), s.lip[:, 0], s.lip[:, 2])

    def full(s, n=11):
        L = spline(s.lip, n // 2 + 1); return np.concatenate([(L[:0:-1]) * [-1, 1, 1], L])

    def slit(s, p):
        """Distance field of the opening between the lips, following their curve back into the head."""
        x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
        t = np.clip(x / s.mw, 0, 1); g = s.gap * (1 - .55 * t ** 2)
        dy = np.abs(y - s.ly(x)) - g
        dz = np.maximum(s.rear - z, s.lz(x) - s.deep - z)
        dx = x - s.mw
        return np.maximum.reduce([dy, dz, dx])

    def carve(s, sc, k=None):
        k = k or s.gap * .6
        lo = V(-s.mw, s.lip[:, 1].min() - s.gap, s.rear) - .01; hi = V(s.mw, s.lip[:, 1].max() + s.gap, s.m[2] + s.deep) + .01
        sc.fn(s.slit, lo, hi, k, sub=True)
        z1 = s.m[2] - max(s.cav, s.deep * .35); z0 = s.rear - s.cav * .5
        c = V(0, s.lip[:, 1].mean() - s.cav * .1, (z0 + z1) / 2)
        s.cave = (c, V(s.mw * s.wide, s.cav, max((z1 - z0) / 2, s.cav)))
        sc.ball(c, s.cave[1], s.cav * .3, sub=True)

    def inside(s, P):
        c, r = s.cave
        q = np.linalg.norm((P - c) / (r + s.gap), axis=-1)
        a = sstep(1.15, .95, q)
        behind = s.lz(P[..., 0]) - P[..., 2]
        b = sstep(s.gap * 1.5, s.gap * .3, s.slit(P)) * sstep(s.gap * .8, s.gap * 2.5, behind)
        return np.maximum(a, b)

    def jaw_w(s, P):
        u = s.u; ax = np.abs(P[:, 0]); dy = P[:, 1] - s.ly(P[:, 0])
        e = max(s.gap * .5, u * .03)
        hard = sstep(e, -e, dy); soft = sstep(u * .5, -u * .6, dy)
        w = hard + (soft - hard) * sstep(s.mw * .85, s.mw + u * s.side, ax)
        w = w * sstep(s.hinge[2] - u * .2, s.hinge[2] + s.reach, P[:, 2])
        w = w * sstep(s.chin[1] - s.under, s.chin[1] - s.under * .3, P[:, 1])
        return w

    def shapes(s, P, jaw=None, only=None, extra=None):
        P = np.asarray(P, float); u = s.u * s.k; er = s.er
        jw = s.jaw_w(P) if jaw is None else np.broadcast_to(np.asarray(jaw, float), (len(P),))
        sg = np.where(P[:, 0] < 0, -1., 1.)[:, None] * [1, 0, 0] + [0, 1, 1]
        corner = s.lip[-1]
        wc = s.g(P, corner, [s.u * .6, s.u * .5, s.u * .8])[:, None]
        # the lips as a band along their curve
        dy = P[:, 1] - s.ly(P[:, 0]); dz = P[:, 2] - s.lz(P[:, 0])
        band = np.exp(-(dy / (s.u * .5)) ** 2 - (np.minimum(dz, 0) / (s.u * .8)) ** 2) * sstep(s.mw + s.u * .5, s.mw * .8, np.abs(P[:, 0]))
        wl = band[:, None]
        wch = s.g(P, s.eye + [er * .3, -er * 2.2, 0], er * 1.8)[:, None]
        bi, bo = s.brow - [er * .8, 0, 0], s.brow + [er * .9, 0, -er * .3]
        wi, wo = s.g(P, bi, er * 1.2)[:, None], s.g(P, bo, er * 1.3)[:, None]
        wb = np.maximum(wi, wo)
        wup = (np.exp(-((dy - s.u * .2) / (s.u * .3)) ** 2 - (np.minimum(dz, 0) / (s.u * .7)) ** 2) * sstep(s.mw * 1.1, s.mw * .5, np.abs(P[:, 0])))[:, None] * (1 - jw[:, None])
        left = (P[:, 0] > 0)[:, None]
        J = lambda a: s.rot(P, s.open * a, jw)
        inward = -(P - s.m) * [1, 0, 0] * wl
        D = {
            'aa': J(.65) + wc * sg * [.05 * u, 0, 0],
            'jaw': J(1.15),
            'oo': J(.35) + inward * .35 + wl * [0, 0, .2 * u],
            'ee': J(.25) + wc * sg * [.22 * u, .05 * u, -.1 * u],
            'smile': wc * sg * [.18 * u, .32 * u, -.12 * u] + wch * [0, .35 * er, .1 * er],
            'grin': J(.18) + wc * sg * [.25 * u, .15 * u, -.1 * u] + wup * [0, .15 * u, 0],
            'smirk': (wc * sg * [.2 * u, .38 * u, -.1 * u] + wo * [0, .5 * er, 0]) * left,
            'frown': wi * sg * [-.25 * er, -.5 * er, .15 * er] + wo * [0, .1 * er, 0] + wc * [0, -.22 * u, 0],
            'sad': wi * [0, .55 * er, 0] + wo * [0, -.3 * er, 0] + wc * [0, -.28 * u, 0],
            'wide': wb * [0, .6 * er, 0],
            'brow': wb * [0, .6 * er, 0],
            'squint': wch * [0, .4 * er, 0] + wb * [0, -.25 * er, 0],
            'sneer': wup * [0, .25 * u, 0] + wi * [0, -.35 * er, 0],
        }
        if extra: D.update(extra)
        out = np.zeros((len(P), len(s.f.shapes), 3), np.float32)
        for i, n in enumerate(s.f.shapes):
            if n in D and (only is None or n in only): out[:, i] = D[n]
        return out

    def teeth(s, col='#eee6d0', n=8, size=None, W='head', lower=True, fangs=0., inset=None, span_=.85, long=1.4, seg=5, lift=.3):
        """Teeth along the lips. fangs 0 square .. 1 pointed."""
        size = size or s.mw * .14; inset = s.mw * .18 if inset is None else inset
        for up_ in ((1, -1) if lower else (1,)):
            ms = []
            for i in range(n):
                t = ((i + .5) / n * 2 - 1) * span_; x = t * s.mw
                L = size * long * (1.5 if fangs and abs(abs(t) - .6) < .15 else 1)
                g = s.gap * (1 - .55 * t * t)
                o = V(x, s.ly(x) + up_ * (g + size * lift), s.lz(x) - inset)
                ms.append(geo.tube([o, o - [0, up_ * L, 0]], [size * .6, size * (.6 - .5 * fangs)], seg, .7, (0, 0, 1)))
            m = geo.merge(ms)
            s.f.mesh(m, (col, 'plain'), W, S=s.shapes(m[0], jaw=0. if up_ > 0 else 1., only=('aa', 'jaw', 'oo', 'ee', 'grin')), noocc=True, ao=.85)

    def tongue(s, col='#b04850', W='head'):
        c, r = s.cave
        m = geo.ball(c + [0, -r[1] * .55, r[2] * .1], (r[0] * .65, r[1] * .35, r[2] * .8), 10, 6)
        s.f.mesh(m, (col, 'wet'), W, S=s.shapes(m[0], jaw=1., only=('aa', 'jaw', 'oo', 'ee', 'grin')), noocc=True, ao=.7)


def brows(f, face, sc, col, kind='hair', w=.01, L=None, arch=.3, W='head', off=None, droop=0.):
    """Brows laid on the clay, moving with the face."""
    L = L or face.er * 2.6; off = w * .5 if off is None else off
    for sg in (1, -1):
        t = np.linspace(-.5, .5, 6); b = face.brow
        P = np.array([front(sc, sg * (b[0] + q * L), b[1] + arch * face.er * (1 - 4 * q * q) - droop * q * face.er) for q in t]) + [0, 0, off]
        m = geo.tube(P, w * np.array([.8, 1.1, 1.1, 1, .8, .4]), 6, .7, (0, 0, 1), n=8)
        f.mesh(m, (col, kind), W, S=face.shapes(m[0]))


def follow_w(P0, W0, k=4):
    """Weights borrowed from the nearest points of a mesh."""
    tree = cKDTree(P0)
    return lambda P: W0[tree.query(P, k)[1]].mean(1)
