"""Garments modelled in Blender around the shared rig and skinned to it.
blender -b --python garb.py -- CASTDIR"""
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bmesh
from mathutils import Vector, kdtree, noise
from kit import *

W = sys.argv[sys.argv.index('--') + 1]
BN = 'hips spine chest chest2 neck head clavL uaL faL handL fingL fing2L clavR uaR faR handR fingR fing2R thL shL ftL toeL thR shR ftR toeR'.split()
B = {b: i for i, b in enumerate(BN)}

class Fit:
    def __init__(s, names):
        ds = [np.load(f'{W}/{n}.npz') for n in names]
        s.J = ds[0]['J']; s.eye = ds[0]['eye']
        P, Wt = [], []
        for d in ds:
            # densify by sampling triangle centroids and edge midpoints
            t = d['pos'][d['idx']]; w = np.zeros((len(d['pos']), 26))
            for k in range(4): np.add.at(w, (np.arange(len(w)), d['si'][:, k]), d['sw'][:, k])
            tw = w[d['idx']]
            for a, b, c in ((1, 0, 0), (.5, .5, 0), (0, .5, .5), (.5, 0, .5), (1 / 3, 1 / 3, 1 / 3)):
                P.append(t[:, 0] * a + t[:, 1] * b + t[:, 2] * c); Wt.append(tw[:, 0] * a + tw[:, 1] * b + tw[:, 2] * c)
        s.P = np.concatenate(P); s.W = np.concatenate(Wt)
        s.kd = kdtree.KDTree(len(s.P))
        for i, p in enumerate(s.P): s.kd.insert(p, i)
        s.kd.balance()
        s.arm = s.W[:, 7:12].sum(1) + s.W[:, 13:18].sum(1)
        s.top = s.P[:, 1].max()
    def j(s, n): return Vector(s.J[B[n]])
    def sect(s, y, h=.035):
        m = (abs(s.P[:, 1] - y) < h) & (s.arm < .5) & (abs(s.P[:, 0]) < .24); q = s.P[m]
        if len(q) < 5: return s.sect(y, h * 2)
        return np.percentile(abs(q[:, 0]), 98), np.percentile(q[:, 2], 2), np.percentile(q[:, 2], 98)
    def armr(s, x):
        m = (abs(s.P[:, 0] - x) < .03) & (s.arm > .5); q = s.P[m]; c = s.J[B['uaL']]
        return np.percentile(np.hypot(q[:, 1] - c[1], q[:, 2] - c[2]), 95)
    def near(s, p, k=12):
        w = np.zeros(26)
        for co, i, d in s.kd.find_n(p, k): w += s.W[i] / (d + .01)
        return w / w.sum()

class Garb:
    def __init__(s, name, fit, keep):
        s.name, s.f, s.keep = name, fit, keep; s.V, s.N, s.C, s.UV, s.Wt, s.I = [], [], [], [], [], []
    def add(s, bm, col, a=.99, w='near', sharp=70):
        """a: >=.5 cloth tint amount, <.5 metalness"""
        bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.verts.index_update(); bm.normal_update()
        base = len(s.V); c = hexc(col)
        for v in bm.verts:
            p = v.co; var = 1 + .08 * noise.noise(p * 9)
            s.V.append(tuple(p)); s.N.append(tuple(v.normal)); s.C.append((*[min(1, x * var) for x in c], a))
            s.UV.append(((p.x * .8 + p.z * .6 + 1) / 2, (p.y + p.z * .3 + .2) / 2.4))
            s.Wt.append(s.weight(p, w))
        for f in bm.faces: s.I.append([base + v.index for v in f.verts])
        bm.free()
    def weight(s, p, w):
        f = s.f; o = np.zeros(26)
        if w == 'near': return f.near(p)
        if w == 'torso':
            o = f.near(p); o[8:12] = 0; o[14:18] = 0; o[18:] *= .3; o[5] = 0
            return o / max(o.sum(), 1e-6) if o.sum() > 1e-4 else s.weight(p, 'chest2')
        if w == 'skirt':
            hip = f.J[0][1]; t = min(1, max(0, (hip + .05 - p.y) / (hip * .8)))
            side = min(1, max(-1, p.x / .09)); l = .5 + .5 * side
            legw = .15 + .75 * t ** .7; shin = max(0, (t - .4) / .6) * .8
            o[0] = 1 - legw
            o[B['thL']] = legw * l * (1 - shin); o[B['thR']] = legw * (1 - l) * (1 - shin)
            o[B['shL']] = legw * l * shin; o[B['shR']] = legw * (1 - l) * shin
            return o
        if w == 'cape':
            t = min(1, max(0, (f.J[3][1] - p.y) / .9)); o[3] = 1 - t; o[1] = t * .5; o[0] = t * .5; return o
        if w == 'veil':
            t = min(1, max(0, (f.J[5][1] - p.y) / .15)); o[5] = 1 - t; o[3] = t; return o
        if w == 'beard':
            t = min(1, max(0, (f.J[5][1] - .03 - p.y) / .15)) * .6; o[5] = 1 - t; o[3] = t; return o
        o[B[w]] = 1; return o

    # ---- pieces
    def shell(s, ys, pad, col, a=.99, w='torso', n=20, folds=0, flare=None, arc=None, sq=2.3, hang=True):
        """rings around the torso; below the hips the cloth hangs and flares"""
        f = s.f; hip = f.J[0][1]; R = []; prev = None
        sh = f.J[7][1]; nk = f.J[4][1]
        for y in ys:
            if hang and y < hip - .001:
                rx, z0, z1 = f.sect(hip); g = (flare or .12) * (hip - y); ext = (rx + g, z0 - g * .9, z1 + g * 1.1)
            else: ext = f.sect(y)
            rx, z0, z1 = ext; pd = pad(y) if callable(pad) else pad
            if y > sh - .02:  # slope the shoulders in toward the neck
                t = min(1, (y - sh + .02) / (nk - sh + .04)); t = t * t
                rx = rx + (min(rx, .085) - rx) * t; cz0 = (z0 + z1) / 2; hz = (z1 - z0) / 2; hz = hz + (min(hz, .08) - hz) * t; z0, z1 = cz0 - hz, cz0 + hz
            cz, rz = (z0 + z1) / 2, (z1 - z0) / 2 + pd; rx += pd; ring_ = []
            k = n if arc is None else n + 1
            for i in range(k):
                t = (2 * PI * i / n) if arc is None else arc[0] + (arc[1] - arc[0]) * i / n
                u, v = math.sin(t), math.cos(t); u = math.copysign(abs(u) ** (2 / sq), u); v = math.copysign(abs(v) ** (2 / sq), v)
                fo = 1 + (folds * (math.sin(t * 9 + y * 2) + .5 * math.sin(t * 5 + 1)) * min(1, max(0, (hip + .05 - y) / .6)) if folds else .012 * math.sin(t * 7 + y * 9))
                ring_.append((u * rx * fo, y, cz + v * rz * fo))
            R.append(ring_)
        bm = loft(R, cap=False, closed=arc is None)
        s.outward(bm); s.add(bm, col, a, w)
    def outward(s, bm, c=None):
        bm.normal_update(); bm.faces.ensure_lookup_table()
        if not bm.faces: return
        sc = 0
        for fc in bm.faces:
            m = fc.calc_center_median(); o = Vector(c) if c else Vector((0, m.y, 0)); sc += fc.normal.dot(m - o)
        if sc < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    def robe(s, hem, col, a=.99, pad=.025, flare=.16, folds=.06, top=None, w2='skirt'):
        f = s.f; hip = f.J[0][1]; sh = f.J[7][1]; top = top or f.J[4][1] + .01
        ys = list(np.linspace(top, sh, 5)) + list(np.linspace(sh, hip, 9))[1:]; s.shell(ys, pad, col, a, n=32)
        s.shell(list(np.linspace(hip, hem, 12)), pad, col, a, w2, n=32, folds=folds, flare=flare)
    def sleeves(s, col, a=.99, end=.95, pad=.02, bell=.03, start=.0):
        f = s.f; x0, x1 = f.J[7][0], f.J[9][0]; c = f.J[7]
        for sx in (1, -1):
            R = []
            for t in np.linspace(start, end, 8):
                x = x0 - .06 + (x1 - x0 + .06) * t; r = max(f.armr(max(x, x0 + .08)), .045) + pad + bell * max(0, t - .5) * 2
                R.append(ring((sx * x, c[1] - .005, c[2]), r, r, 12, 'x'))
            bm = loft(R, cap=False); s.outward(bm, (sx * (x0 + x1) / 2, c[1], c[2])); s.add(bm, col, a)
    def legs(s, col, a=.99, y0=.12, y1=None, pad=.015):
        f = s.f; y1 = y1 or f.J[0][1]; x = f.J[18][0]
        for sx in (1, -1):
            R = []
            for y in np.linspace(y1, y0, 8):
                m = (abs(f.P[:, 1] - y) < .04) & (f.P[:, 0] * sx > .01); q = f.P[m]
                cx, cz = q[:, 0].mean(), (q[:, 2].min() + q[:, 2].max()) / 2; r = min(.11, np.percentile(np.hypot(q[:, 0] - cx, q[:, 2] - cz), 95)) + pad
                R.append(ring((cx, y, cz), r, r, 10, 'y'))
            bm = loft(R, cap=False); s.outward(bm, (sx * x, .5, 0)); s.add(bm, col, a)
    def belt(s, col, a=.0, y=None, h=.05, pad=.04):
        y = y or s.f.J[0][1] + .1; s.shell([y + h / 2, y, y - h / 2], lambda q: pad + (.008 if q == y else 0), col, a, hang=False)
    def headc(s):
        f = s.f; e = f.eye; return Vector((0, e[1] + .01, e[2] - .1))
    def hood(s, col, a=.99, drop=.2, open_=.9, r=.125):
        """head cloth framing the face"""
        c = s.headc(); R = []
        for i in range(11):
            t = i / 10; el = 1.5 - t * 2.2; y = c.y + r * 1.15 * math.sin(max(el, -.2)) - max(0, -.2 - el) * drop * 1.6
            rr = r * math.cos(max(el, -.2)) + max(0, -.2 - el) * .12; op = open_ * min(1, max(0, (1.0 - el) / .5)) if el > -.9 else open_
            op = 0.02 if el > .62 else open_ * min(1, (.62 - el) / .25)
            R.append([(math.sin(op + (2 * PI - 2 * op) * k / 16) * rr * .95, y, c.z + math.cos(op + (2 * PI - 2 * op) * k / 16) * rr * 1.12) for k in range(17)])
        bm = loft(R, cap=False, closed=False); s.outward(bm, c); s.add(bm, col, a, 'veil')
    def band(s, col, a=0., dy=.07, r=.118, h=.015):
        c = s.headc(); s.add(xf(torus(r, h, 20, 6), M(c + Vector((0, dy, 0)), (-.15, 0, 0), (.95, 1, 1.12))), col, a, 'head')
    def beard(s, col, L=.16):
        e = s.f.eye; z = e[2]; y = e[1]
        parts = [blob((0, y - .125, z - .015), .05, (1.2, .75, .8)), limb([(0, y - .13, z - .005), (0, y - .13 - L * .5, z + .01), (0, y - .13 - L, z + .02)], [.05, .042, .02], flat=.6, up=(0, 0, 1)),
                 limb([(-.03, y - .075, z + .03), (0, y - .062, z + .042), (.03, y - .075, z + .03)], [.008, .01, .008])]
        for sx in (1, -1): parts.append(limb([(sx * .072, y - .03, z - .09), (sx * .066, y - .09, z - .06), (sx * .035, y - .125, z - .02)], [.012, .02, .028]))
        bm = fuse(parts, .007, 900, 3); displace(bm, .008, 70, 1, 2); s.add(bm, col, 0, 'beard')
    def cape(s, col, a=.99, hem=.25, trim=None):
        f = s.f; top = f.J[4][1] - .02
        def fn(u, v):
            ang = (u - .5) * 2.6; y = top + (hem - top) * v; r = .16 + .2 * v ** .7 + .03 * math.sin(u * 30) * v
            return (math.sin(ang) * r * 1.25, y - .03 * abs(u - .5), -math.cos(ang) * r * .9 - .06 - .05 * v)
        bm = grid(16, 10, fn); s.outward(bm, (0, 1, .2)); s.add(bm, col, a, 'cape')
        if trim: s.add(tube([fn(u / 16, 0) for u in range(17)], .03, 6), trim, 0, 'chest2')
    def mantle(s, col, a=.99):
        f = s.f; y = f.J[4][1]
        R = [ring((0, y + .03 - .2 * t, -.01), .09 + .2 * t ** .6, .09 + .1 * t ** .6, 20, 'y') for t in np.linspace(0, 1, 5)]
        bm = loft(R, cap=False); s.outward(bm); s.add(bm, col, a, 'torso')
    def sash(s, col, a=.99):
        f = s.f; hip = f.J[0][1]; sh = f.J[7][1]; pts = []
        for i in range(25):
            t = 2 * PI * i / 24; y = (hip + sh) / 2 + .04 + (sh - hip) * .42 * math.sin(t); rx, z0, z1 = f.sect(y)
            pts.append((math.sin(t) * (rx * .92 + .03), y, (z0 + z1) / 2 + math.cos(t) * ((z1 - z0) / 2 + .045)))
        s.add(tube(pts, .035, 6, cap=False, flat=.35, up=(0, 0, 1)), col, a, 'torso')
    def collar(s, col):
        y = s.f.J[4][1]; s.add(xf(torus(.13, .045, 20, 8), M((0, y - .03, -.01), (.15, 0, 0), (1.25, .8, 1))), col, 0, 'chest2')
    def helmet(s, col, kind='round', plume=None):
        c = s.headc() + Vector((0, .02, 0))
        prof = [(0, .16), (.05, .15), (.095, .105), (.115, .04), (.118, .0), (.112, -.01)] if kind == 'round' else [(0, .16), (.08, .14), (.125, .06), (.13, -.06), (.125, -.16), (.1, -.19)]
        bm = xf(lathe(prof[::-1], 18, cap=False), M(c, (0, 0, 0), (.95, 1, 1.12))); s.outward(bm, c); s.add(bm, col, .45, 'head')
        if kind == 'round':
            s.add(xf(box(.018, .08, .015, .004), M(c + Vector((0, -.03, .142)))), col, .45, 'head')
            for sx in (1, -1): s.add(xf(box(.015, .1, .07, .005), M(c + Vector((sx * .105, -.06, .04)), (0, sx * .3, 0))), col, .45, 'head')
        else: s.add(xf(box(.17, .018, .02), M(c + Vector((0, -.03, .142)))), '#050505', 0, 'head')
        if plume: s.add(sweep([c + Vector((0, .15, .08)), c + Vector((0, .24, 0)), c + Vector((0, .2, -.14)), c + Vector((0, .05, -.2))], [.02, .045, .04, .01], 8, flat=.5, up=(1, 0, 0)), plume, 0, 'head')
    def crown(s):
        c = s.headc() + Vector((0, .1, 0))
        s.add(xf(lathe([(.1, 0), (.105, .05), (.098, .05), (.095, 0)], 20, cap=False), M(c, s=(.95, 1, 1.1))), '#e8b84a', .48, 'head')
        for i in range(8):
            t = i * PI / 4; s.add(xf(cyl(.018, .06, 4, 0), M(c + Vector((math.sin(t) * .095, .075, math.cos(t) * .11)))), '#e8b84a', .48, 'head')
    def pauldrons(s, col):
        for sx, b in ((1, 'uaL'), (-1, 'uaR')):
            p = s.f.j(b); s.add(xf(ball(.095, 12, 8, (1.2, .7, 1)), M(p + Vector((sx * .04, .02, 0)))), col, .45, b)
    def save(s):
        Wt = np.array(s.Wt); si = np.argsort(-Wt, 1)[:, :4]; sw = np.take_along_axis(Wt, si, 1); sw /= sw.sum(1, keepdims=True)
        np.savez(f'{W}/g_{s.name}.npz', pos=np.array(s.V), nrm=np.array(s.N), col=np.array(s.C), uv=np.array(s.UV), si=si, sw=sw, idx=np.array(s.I), keep=json.dumps(s.keep))
        print(s.name, len(s.I))

M_ = Fit(['man1', 'man2', 'man3']); F_ = Fit(['woman1', 'woman2'])
LIN, ROPE, LEA, GLD, BRZ, STL = '#e6dcc6', '#8a6a40', '#5a3a22', '#e0b048', '#b07a40', '#a8aeb6'
FULL = {'hands': 1, 'head': 1, 'feet': 1}

def robe(name, f, beard=None):
    g = Garb(name, f, FULL); g.robe(.1, '#ffffff'); g.sleeves('#ffffff', bell=.035); g.belt(ROPE); g.sash('#b8b8b8')
    g.hood('#e8e8e8', r=.122 if f is M_ else .118); g.band(ROPE, dy=.075, r=.112 if f is M_ else .108, h=.012)
    if beard: g.beard(beard, .08)
    g.save()
robe('robe', M_, '#3a2a20'); robe('robeF', F_)

g = Garb('prophet', M_, FULL); g.robe(.08, LIN, 0); g.sleeves(LIN, 0, bell=.04); g.belt(LEA)
hip = M_.J[0][1]; top = M_.J[4][1]
g.shell(list(np.linspace(top - .02, hip, 10)), .05, '#ffffff', arc=(.45, 2 * PI - .45)); g.shell(list(np.linspace(hip, .16, 10)), .05, '#ffffff', w='skirt', n=24, folds=.07, flare=.2, arc=(.45, 2 * PI - .45))
g.beard('#d8d4cc', .2); g.hood('#e8e0d0', 0, .25, r=.124); g.band('#ffffff', .99, dy=.075, r=.115, h=.012); g.save()

g = Garb('priest', M_, FULL); g.robe(.06, '#ffffff'); g.sleeves('#ffffff'); g.belt(GLD, .45, h=.08)
g.shell(list(np.linspace(top - .08, hip - .0, 6)), .045, '#2c4a9a', 0, arc=(-.8, .8)); g.shell([hip, .8, .65, .5], .06, '#2c4a9a', 0, 'skirt', arc=(-.7, .7), flare=.2, folds=.06)
e = M_.sect(1.3); g.add(xf(box(.16, .16, .02, .005), M((0, 1.3, e[2] + .06))), GLD, .45, 'chest2')
for i in range(12): g.add(xf(box(.025, .025, .02), M((-.045 + (i % 3) * .045, 1.355 - (i // 3) * .037, e[2] + .072))), ['#c02020', '#20a040', '#2040c0', '#e0c020'][i % 4], .2, 'chest2')
c = g.headc(); g.add(xf(ball(.125, 16, 10, (1, .75, 1.1)), M(c + Vector((0, .09, -.01)))), '#f0ece0', 0, 'head'); g.add(xf(box(.06, .03, .01), M(c + Vector((0, .08, .128)))), GLD, .48, 'head'); g.beard('#4a3a30', .12); g.save()

g = Garb('warrior', M_, FULL); g.robe(.5, '#ffffff', flare=.14, folds=.05); g.legs('#4a3a2c', 0, .1, .7); g.sleeves('#d8d0c0', .7, .9, .012, .0)
g.shell(list(np.linspace(top - .06, hip + .12, 7)), .045, BRZ, .42); g.belt(LEA, 0, pad=.055); g.pauldrons(BRZ); g.helmet(BRZ); g.beard('#2a201a', .05); g.save()

g = Garb('knight', M_, {'hands': 1, 'feet': 1}); g.robe(.6, '#ffffff', flare=.14, folds=.03); g.legs(STL, .45, .1); g.sleeves(STL, .45, 1.0, .015, 0)
g.shell(list(np.linspace(top - .04, hip + .1, 7)), .05, STL, .45); g.shell(list(np.linspace(top - .1, hip, 6)), .065, '#ffffff', arc=(-.5, .5)); g.shell([hip, .8, .7, .6], .065, '#ffffff', w='skirt', arc=(-.5, .5), flare=.14)
g.belt(LEA, 0, pad=.075); g.pauldrons(STL); g.helmet(STL, 'great', '#c02828'); g.save()

g = Garb('king', M_, FULL); g.robe(.06, '#ffffff', flare=.2); g.sleeves('#ffffff', bell=.05); g.belt(GLD, .45, h=.07); g.cape('#a01828', 0, .12, '#f4f0e8')
g.collar('#f4f0e8'); g.crown(); g.beard('#6a4a2a', .1); g.save()
