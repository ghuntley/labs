"""Shared anatomy for humanoid machines. Limbs are built on the left and mirrored."""
from kit import *


def limb(a, b, prof, n=14, e=2.0, sub=2, hint=(0, 0, 1), arc=None, caps=True):
    """Shell from a to b. prof: (t, rx, rz[, cx, cz[, e]]) with t in 0..1.
    Local +z points toward hint; for arms local x is vertical."""
    a, b = V(a), V(b); L = np.linalg.norm(b - a)
    return loft([(p[0] * L, *p[1:]) for p in prof], n=n, e=e, sub=sub, arc=arc, caps=caps).along(a, b, hint)


def hinge(c, r, w, axis=(1, 0, 0), n=14):
    """A joint drum centred on c."""
    g = loft([(-w / 2, r * 0.8), (-w / 2 + w * 0.12, r), (w / 2 - w * 0.12, r), (w / 2, r * 0.8)], n=n)
    return g.xf(M4(frame(axis), c))


def cap(c, r, axis=(1, 0, 0), h=0.01, n=12):
    return lathe([(r, 0), (r, h * 0.5), (r * 0.7, h), (0.001, h)], n=n).xf(M4(frame(axis), c))


def hand(m, c, k='plastic', jc='#2a2b2e', jk='metal', s=1.0, glove=False):
    J = m.J; w = J['handL']; f1 = J['fingL']; f2 = J['fing2L']
    L = f1[0] - w[0]
    with m.on('handL'):
        m.add(limb(w - V(0.01, 0, 0), f1 + V(0.008, 0, 0), [(0, .016 * s, .026 * s), (.3, .019 * s, .036 * s), (.8, .016 * s, .043 * s), (1, .012 * s, .04 * s)], n=12, e=3), c, k, both=True)
        # thumb
        t0 = w + V(L * 0.3, -0.006, 0.03 * s); t1 = t0 + V(0.035 * s, -0.012, 0.03 * s); t2 = t1 + V(0.03 * s, -0.008, 0.012 * s)
        m.add(tube([t0, t1, t2], .012 * s, 8, .009 * s, sub=2), c, k, both=True)
    for i, (dz, ln) in enumerate(((.03, .95), (.01, 1.05), (-.011, 1.0), (-.031, .82))):
        a = f1 + V(0, 0, dz * s); seg = 0.04 * s * ln
        b = a + V(seg, 0, 0); e = b + V(seg * 0.95, 0, 0)
        r = .0095 * s * (0.9 if i == 3 else 1)
        m.add(limb(a, b, [(0, r * .8), (.15, r), (.85, r * .95), (1, r * .8)], n=8, sub=0), c, k, bone='fingL', both=True)
        m.add(limb(b, e, [(0, r * .8), (.15, r * .92), (.8, r * .8), (1, r * .4)], n=8, sub=0), c, k, bone='fing2L', both=True)
        if not glove: m.add(ball(r * .85, 6, 4, c=b), jc, jk, bone='fingL', both=True)


def foot(m, c, k='plastic', sole='#222222', s=1.0, boot=False):
    a = m.J['ftL']; x = a[0]
    g = loft([(-.1 * s, .03 * s, (.04, .03)), (-.085 * s, .042 * s, (.07, .035)), (-.03 * s, .046 * s, (.085, .035)), (.05 * s, .05 * s, (.06, .035)), (.13 * s, .05 * s, (.035, .03)), (.19 * s, .04 * s, (.022, .025)), (.215 * s, .02 * s, (.01, .015))], n=14, e=2.6, sub=1)
    # loft y -> z, loft z(front) -> y
    g.xf(M4(np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], float), (x, .035, a[2])))
    m.add(g, c, k, bone='ftL', both=True)
    sl = loft([(-.102 * s, .03 * s, .012), (-.085 * s, .044 * s, .014), (.05 * s, .052 * s, .012), (.13 * s, .052 * s, .012), (.19 * s, .042 * s, .012), (.218 * s, .02 * s, .01)], n=12, e=4)
    sl.xf(M4(np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], float), (x, .013, a[2])))
    m.add(sl, sole, 'rubber', bone='ftL', both=True)


def along_z(secs, c=(0, 0, 0), **kw):
    """Loft running along +z; section (z, halfwidth, (up, down), cx, cy)."""
    return loft(secs, **kw).xf(M4(np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], float), c))


def along_x(secs, c=(0, 0, 0), **kw):
    """Loft running along +x; section (x, halfheight, halfdepth)."""
    return loft(secs, **kw).xf(M4(np.array([[0, 1, 0], [-1, 0, 0], [0, 0, 1]], float), c))


def face_shell(c, w=0.078, h=0.118, d=0.1, n=28, m=22, feat=1.0, jaw=0.62, arc=(15, 165), lips=1.0):
    """A moulded faceplate: the suggestion of features on one convex shell."""
    R = []
    for i in range(m + 1):
        v = i / m; y = (v * 2 - 1)
        prof = math.sqrt(max(0.0, 1 - abs(y) ** 2.4))
        wid = w * prof * (jaw + (1 - jaw) * min(1, (y + 1) / 1.1)) if y < 0.1 else w * prof
        dep = d * math.sqrt(max(0.0, 1 - abs(y) ** 2.2))
        row = []
        for j in range(n + 1):
            a = math.radians(arc[0] + (arc[1] - arc[0]) * j / n)
            x = math.cos(a) * wid; z = math.sin(a) * dep
            X, Y = x / w, y
            g = lambda cx, cy, sx, sy: math.exp(-(((X - cx) / sx) ** 2 + ((Y - cy) / sy) ** 2))
            o = 0
            o += 0.020 * g(0, -0.12, 0.13, 0.28) + 0.012 * g(0, -0.3, 0.16, 0.1)          # nose
            for sx in (-1, 1):
                o -= 0.010 * g(sx * 0.42, 0.12, 0.2, 0.12)                                 # sockets
                o += 0.006 * g(sx * 0.42, 0.3, 0.26, 0.08)                                 # brow
                o += 0.006 * g(sx * 0.55, -0.15, 0.22, 0.16)                               # cheek
            o += 0.007 * lips * g(0, -0.56, 0.26, 0.05) + 0.006 * lips * g(0, -0.66, 0.22, 0.05)
            o -= 0.004 * lips * g(0, -0.61, 0.26, 0.02)
            o += 0.006 * g(0, -0.86, 0.25, 0.1)
            row.append((c[0] + x, c[1] + y * h, c[2] + z + o * feat))
        R.append(row)
    return grid(R, closed=False, flip=True)


def torso_skin(m): return chain(m.J, ['hips', 'spine', 'chest', 'chest2'])


def groups(m, *names):
    m.extra['groups'] = {n: i + 1 for i, n in enumerate(names)}
    return m.extra['groups']


def coat_skirt(m, top, bot, r0, r1, c, k='cloth', arc=(110, 430), n=24, rows=8, folds=0.012, nf=9, split=True, grp=None):
    """A hanging skirt or coat tail, weighted between the hips and each thigh."""
    hy = m.J['hips'][1]
    R = []
    for i in range(rows + 1):
        t = i / rows; y = top + (bot - top) * t
        rx = r0[0] + (r1[0] - r0[0]) * t ** 0.8; rz = r0[1] + (r1[1] - r0[1]) * t ** 0.8
        row = []
        for j in range(n + 1):
            a = math.radians(arc[0] + (arc[1] - arc[0]) * j / n)
            f = 1 + folds * t * 8 * math.sin(a * nf)
            row.append((math.cos(a) * rx * f, y, math.sin(a) * rz * f - 0.01))
        R.append(row)
    g = grid(R, closed=False, flip=False)
    def sk(p):
        t = np.clip((top - p[1]) / (top - bot), 0, 1)
        side = 'thL' if p[0] > 0 else 'thR'
        w = t * min(1, abs(p[0]) / 0.08) * (0.75 if split else 0.4)
        return ('hips', side, 1 - w)
    m.add(g, c, k, skin=sk, two=True, sharp=80, grp=grp)
    return g


class Form:
    """A vertical lofted body that can be sampled, so overlays hug its surface."""
    def __init__(s, secs, e=2.4):
        rows = []
        for q in secs:
            y, rx, rz = q[0], q[1], q[2]
            rf, rb = rz if isinstance(rz, (tuple, list)) else (rz, rz)
            rows.append((y, rx, rf, rb, q[3] if len(q) > 3 else 0, q[4] if len(q) > 4 else e))
        s.rows = spline(np.array(rows, float), (len(rows) - 1) * 8 + 1)

    def at(s, y):
        r = s.rows; return [np.interp(y, r[:, 0], r[:, k]) for k in range(1, 6)]

    def pt(s, y, a, off=0.0):
        """a in degrees: 90 front, 0 left, 270 back."""
        rx, rf, rb, cz, e = s.at(y); t = math.radians(a); c, n = math.cos(t), math.sin(t)
        x = math.copysign(abs(c) ** (2 / e), c) * (rx + off); z = math.copysign(abs(n) ** (2 / e), n) * ((rf if n > 0 else rb) + off)
        return V(x, y, cz + z)

    def front(s, x, y, off=0.0, back=False):
        rx, rf, rb, cz, e = s.at(y); u = min(abs(x) / rx, 0.999)
        z = (rb if back else rf) * (1 - u ** e) ** (1 / e)
        return V(x, y, cz + (-(z + off) if back else z + off))

    def shell(s, y0=None, y1=None, off=0.0, n=24, rows=12, arc=None, lip=0.0, caps=True):
        """arc may be (a0,a1) or a function of t -> (a0,a1)."""
        y0 = s.rows[0, 0] if y0 is None else y0; y1 = s.rows[-1, 0] if y1 is None else y1
        R = []
        ts = [(i / rows, off) for i in range(rows + 1)]
        if lip: ts = [(0, off - lip)] + ts + [(1, off - lip)]
        for t, o in ts:
            y = y0 + (y1 - y0) * t
            if arc is None: A = np.linspace(0, 360, n, endpoint=False)
            else:
                a0, a1 = arc(t) if callable(arc) else arc; A = np.linspace(a0, a1, n + 1)
            R.append([s.pt(y, a, o) for a in A])
        return grid(R, arc is None, caps and arc is None, caps and arc is None, flip=True)

    def line(s, pts, r=0.004, off=0.0, n=5, sub=3):
        return tube([s.pt(y, a, off) for y, a in pts], r, n, sub=sub)

    def patch(s, pts, off=0.004, back=False, depth=0.0, cuts=2):
        """A flat xy outline draped on the front (or back)."""
        bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, y, 0)) for x, y in pts])
        bmesh.ops.triangulate(bm, faces=[f])
        if cuts: bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        for v in bm.verts: v.co = s.front(v.co.x, v.co.y, off, back)
        bm.normal_update()
        for f in bm.faces:
            if (f.normal.z < 0) != back: f.normal_flip()
        g = from_bm(bm); bm.free()
        return mod(g, ('solid', depth, 1)) if depth else g


def trunk(w=1.0, d=1.0, waist=1.0, chest=1.0, hipw=1.0, J=None, e=2.4, belly=0.0):
    """Standard torso form scaled to a rig."""
    J = J or HUMAN; h0 = HUMAN['hips'][1]; h = J['hips'][1]; k = (J['neck'][1] - h) / (HUMAN['neck'][1] - h0)
    T = [(.84, .06, .05, .05, hipw), (.88, .125, .085, .095, hipw), (.95, .152, .1, .112, hipw), (1.02, .138, .095, .1, waist), (1.1, .125, .095, .09, waist),
         (1.18, .138, .105, .095, (waist + chest) / 2), (1.27, .162, .128, .11, chest), (1.35, .176, .134, .118, chest), (1.42, .172, .115, .11, chest), (1.465, .135, .088, .09, chest), (1.5, .07, .06, .062, 1)]
    secs = []
    for y, rx, rf, rb, s in T:
        bl = belly * math.exp(-((y - 1.12) / .12) ** 2)
        secs.append((h + (y - h0) * k, rx * w * s + bl * .3, (rf * d * (0.5 + s / 2) + bl, rb * d * (0.5 + s / 2)), -.015 * max(0, (y - 1.1) / .3)))
    F = Form(secs, e); F.y = lambda y: h + (y - h0) * k
    return F


class Biped:
    """Parametric humanoid machine on the shared rig."""
    def __init__(s, name, shell='#888888', k='paint', core='#2a2b2e', joint='#5a5d62', bulk=1.0, n=14, wear=0.5, grime=0.2, rust=0.0, **rk):
        s.J = rig(**rk); s.m = Model(name, s.J); s.m.extra.update(grime=grime, rust=rust)
        s.shell, s.k, s.core, s.joint, s.b, s.n, s.wear = shell, k, core, joint, bulk, n, wear
        s.sk = torso_skin(s.m); s.hc = s.J['head'] + V(0, .085, .005)

    def add(s, g, c=None, k=None, **kw):
        kw.setdefault('wear', s.wear); return s.m.add(g, c or s.shell, k or s.k, **kw)

    def body(s, F=None, split=True, c=None, k=None, **kw):
        s.F = F = F or trunk(J=s.J, **kw); m = s.m; y = F.y
        if split:
            m.add(F.shell(y(.86), y(1.46), -.02, 12, 6), s.core, 'rubber', skin=s.sk)
            s.add(F.shell(y(.84), y(1.0), 0, s.n + 6, 5), c, k, bone='hips')
            s.add(F.shell(y(1.01), y(1.17), -.012, s.n + 4, 4, lip=.01), s.core, 'rubber', skin=s.sk)
            s.add(F.shell(y(1.16), y(1.5), .004, s.n + 8, 8), c, k, bone='chest2')
        else:
            s.add(F.shell(n=s.n + 8, rows=14), c, k, skin=s.sk)
        return F

    def neck(s, r=.04, c=None, k='rubber'):
        a, b = s.J['neck'], s.J['head']
        s.m.add(rod(a - V(0, .06, 0), b + V(0, .04, 0), r * s.b, n=10), c or s.core, k, bone='neck')

    def arms(s, r=1.0, c=None, k=None, e=2.2, pad=1.0, hands=True, hc=None, hk=None, glove=False, sides='LR', soft=False):
        J, m, b = s.J, s.m, s.b * r; ua, fa, ha = J['uaL'], J['faL'], J['handL']; n = s.n
        both = sides == 'LR'
        start = len(m.parts)
        if soft:
            s.add(limb(ua - V(.05 * b, -.005, 0), fa, [(0, .03 * b), (.12, .062 * b), (.4, .052 * b), (1.03, .044 * b)], n=n, e=e), c, k, bone='uaL', both=both)
            s.add(ball(.045 * b, n, 8, c=fa), c, k, bone='faL', both=both)
            s.add(limb(fa, ha, [(0, .045 * b), (.3, .046 * b), (1, .032 * b)], n=n, e=e), c, k, bone='faL', both=both)
        else:
            m.add(ball(.048 * b, 10, 6, c=ua), s.core, 'rubber', bone='uaL', both=both)
            m.add(rod(ua, fa, .026 * b, n=8), s.core, 'rubber', bone='uaL', both=both)
            if pad: s.add(limb(ua + V(-.03, .01, 0), ua + V(.1 * b * pad, 0, 0), [(0, .03 * b * pad), (.25, .06 * b * pad), (.6, .06 * b * pad), (1, .042 * b * pad)], n=n, e=e), c, k, bone='uaL', both=both)
            s.add(limb(ua, fa, [(.3, .036 * b), (.38, .045 * b), (.85, .038 * b), (.9, .03 * b)], n=n, e=e), c, k, bone='uaL', both=both)
            m.add(hinge(fa, .032 * b, .06 * b, (0, 1, 0), 10), s.joint, 'metal', bone='faL', both=both)
            m.add(rod(fa, ha, .022 * b, n=8), s.core, 'rubber', bone='faL', both=both)
            s.add(limb(fa, ha, [(.1, .03 * b), (.18, .042 * b), (.4, .042 * b), (.9, .03 * b), (.96, .024 * b)], n=n, e=e), c, k, bone='faL', both=both)
        if hands:
            h0 = len(m.parts); hand(m, hc or c or s.shell, hk or k or s.k, s.joint, s=min(1.5, .6 + .4 * b), glove=glove or soft)
            if not both: del m.parts[h0 + 1::2]
        if sides == 'R': s._flip(start)

    def _flip(s, start):
        for p in s.m.parts[start:]:
            p['g'] = p['g'].mirror(); p['b'] = p['b'][:-1] + 'R'

    def legs(s, r=1.0, c=None, k=None, e=2.2, feet=True, fc=None, fk=None, sole='#222222', sides='LR', soft=False, knee=True):
        J, m, b = s.J, s.m, s.b * r; th, sh, ft = J['thL'], J['shL'], J['ftL']; n = s.n
        both = sides == 'LR'; start = len(m.parts)
        if soft:
            s.add(limb(th - V(0, -.04, 0), sh, [(0, .07 * b), (.15, .085 * b), (.6, .07 * b), (1.03, .058 * b)], n=n, e=e), c, k, bone='thL', both=both)
            s.add(ball(.059 * b, n, 8, c=sh), c, k, bone='shL', both=both)
            s.add(limb(sh, ft, [(0, .058 * b), (.3, .06 * b, (.058 * b, .068 * b)), (1.05, .046 * b)], n=n, e=e), c, k, bone='shL', both=both)
        else:
            m.add(ball(.058 * b, 10, 6, c=th), s.core, 'rubber', bone='thL', both=both)
            m.add(rod(th, sh, .034 * b, n=8), s.core, 'rubber', bone='thL', both=both)
            s.add(limb(th, sh, [(.08, .06 * b), (.16, .077 * b, .084 * b), (.45, .074 * b, .08 * b), (.86, .05 * b), (.92, .04 * b)], n=n, e=e), c, k, bone='thL', both=both)
            m.add(hinge(sh, .042 * b, .075 * b, n=10), s.joint, 'metal', bone='shL', both=both)
            if knee: s.add(limb(sh + V(0, .05 * b, .045 * b), sh + V(0, -.06 * b, .05 * b), [(0, .02 * b, .01), (.3, .042 * b, .025 * b), (.7, .036 * b, .022 * b), (1, .015 * b, .01)], n=10), c, k, bone='shL', both=both)
            m.add(rod(sh, ft, .028 * b, n=8), s.core, 'rubber', bone='shL', both=both)
            s.add(limb(sh, ft, [(.1, .04 * b), (.16, .052 * b, (.055 * b, .062 * b)), (.35, .055 * b, (.055 * b, .07 * b)), (.9, .036 * b), (.95, .03 * b)], n=n, e=e), c, k, bone='shL', both=both)
        if feet:
            f0 = len(m.parts); foot(m, fc or c or s.shell, fk or k or s.k, sole, s=min(1.6, .5 + .5 * b))
            if not both: del m.parts[f0 + 1::2]
        if sides == 'R': s._flip(start)

    def skull(s, c=None, k=None, w=.082, h=.118, d=.105, feat=1.0, jaw=.7, n=20):
        hc = s.hc
        s.add(ball(1, n, 12, (w, h, d), hc), c, k, bone='head')
        if feat: s.add(mod(face_shell(hc + V(0, -.004, d * .12), w * 1.01, h * 1.02, d * .95, n=n + 4, m=n, feat=feat, jaw=jaw), ('solid', .006)), c, k, bone='head', sharp=80)

    def eyes(s, c='#ffcc88', k='glow', r=.012, dx=.033, dy=.012, dz=.098, wear=.5):
        s.m.add(ball(r, 10, 6, (1.2, .8, .6), s.hc + V(dx, dy, dz)), c, k, wear, bone='head', both=True)

    def garment(s, F, c, k='cloth', y0=.93, y1=1.505, off=.018, arc=None, n=24):
        s.m.add(F.shell(F.y(y0), F.y(y1), off, n, 12, arc=arc, caps=False, lip=.008 if arc else 0), c, k, skin=s.sk, two=arc is None)
