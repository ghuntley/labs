# The cast that is not human: a heap of pizza, a robot gangster, Dinks, a dancing alien, a bear and apes.
import math
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
import geo
from wardrobe import *
from creature import *
from leads import suit, leather


def ridge(q): return 1 - np.abs(q)


# ------------------------------------------------------------------ Pizza the Hutt
CHEESE, TOAST, SAUCE, PEP = '#f0dcae', '#d89a48', '#c0301a', '#a8241a'


def cheese(p, n, k=1.):
    """Melted cheese over sauce, running downward."""
    run = n3(p * [4, .9, 4], 4.5 * k, 11, 3)
    blot = n3(p, 6 * k, 12, 3)
    fine = n3(p * [3, 1, 3], 24 * k, 13, 2)
    d, v = cells(p, 18 * k, 3)
    cover = sstep(-.1, .12, run * .9 + blot * .45 + fine * .15 + .1)
    toast = sstep(-.1, .7, blot + fine * .5) * .75 + sstep(.4, .1, d) * (v > .5) * .6
    ch = mixc(CHEESE, TOAST, np.clip(toast, 0, 1))
    ch = over(ch, '#8a4a1c', sstep(.28, .05, d) * (v > .78) * .8)
    ch = over(ch, '#e88a50', sstep(.25, -.05, run * .9 + blot * .45) * .5)
    sc = mixc(SAUCE, '#e8802e', sstep(-.5, .5, fine + blot * .5))
    sc = over(sc, '#7a1a0c', sstep(.2, .8, -blot) * .6)
    col = over(sc, ch, cover) * (1 + fine * .08)[:, None]
    d2, v2 = cells(p, 70 * k, 8); col = over(col, '#3a4a1c', sstep(.22, .15, d2) * (v2 > .88) * .8)
    return {'col': col, 'h': (cover * .012 + run * .006 + fine * .003 + sstep(.5, 0, d) * .004) / k, 'gloss': .9 - cover * .2 - toast * .3}


def pepperoni(f, c, n, r, W, S=None):
    R = geo.aim(n)
    prof = [(r * .9, -r * .15), (r, r * .14), (r * .9, r * .2), (r * .7, r * .08), (r * .35, r * .06), (0, r * .07)]
    m = geo.volume_out(geo.lathe(prof, 12, c, R))
    loc = (m[0] - c) @ R; rr = np.hypot(loc[:, 0], loc[:, 2]) / r
    sp = n3(m[0], 90, 5)
    C = over(mixc(PEP, '#d8583a', sstep(.2, .7, sp) * .7), '#5a120c', sstep(.8, 1, rr) * .8)
    f.mesh(m, ('#ffffff', 'wet'), W, col=C, S=S, rough=.35)


def drip(f, o, L, r, W, col=CHEESE, S=None, lean=(0, 0, 0), seg=6):
    """A hanging string of cheese with a bead at its end."""
    o = V(o); e = o + V(0, -L, 0) + lean
    P = [o + [0, r, 0], o + (e - o) * .3, o + (e - o) * .75, e, e + [0, -r * 1.1, 0]]
    m = geo.tube(P, [r * 1.6, r * 1., r * .7, r * 1.2, r * .3], seg, n=7)
    f.mesh(m, (col, 'wet'), W, S=S, sway=lambda Q: sstep(o[1], e[1], Q[:, 1]) * .5)


@role('pizza', .75, q=78, lod=.3)
def pizza():
    J = skeleton(hip=.6, torso=.72, neck=.06, sh=.56, ua=.24, fa=.22, hand=.1, legx=.2, drop=.36)
    J[7:12, 2] = .12; J[6, 2] = .08; J[4, 2] = J[5, 2] = .05
    f = Creature(J, seed=7, shapes=['aa', 'oo', 'ee', 'blink', 'smile', 'frown', 'sad', 'wide', 'squint', 'jaw', 'gaze', 'sneer', 'smirk']); f.aocell = .04
    rng = np.random.default_rng(5)
    sc = geo.Sculpt()
    # a slumping heap of rolls
    sc.ball((0, .22, -.08), (.92, .42, .72), .15)
    sc.ball((0, .58, -.04), (.78, .38, .62), .12)
    sc.ball((0, .92, 0), (.62, .34, .52), .12)
    sc.ball((0, 1.25, .03), (.5, .32, .44), .1)
    sc.ball((0, 1.56, .04), (.4, .3, .37), .1)
    sc.ball((0, 1.8, .0), (.26, .2, .25), .12)
    sc.ball((0, .2, -.6), (.6, .3, .5), .2)
    for i in range(30):
        y = rng.uniform(.2, 1.8); a = rng.uniform(0, 6.28); r = np.interp(y, [.2, .6, .95, 1.25, 1.56, 1.8], [.9, .76, .6, .49, .39, .25])
        if abs(math.atan2(math.sin(a), math.cos(a))) < .8 and y > 1.05: continue
        s = rng.uniform(.08, .15) * (.5 + r * .6)
        sc.ball((math.sin(a) * r * .93, y, math.cos(a) * r * .8), (s, s * .75, s), .07)
    sc.cut(lambda p: -p[..., 1], .05)
    # the face pushes out of the heap
    ey, my = 1.6, 1.33
    zf = front(sc, 0, my)[2]
    sc.ball((0, my + .02, zf - .1), (.28, .22, .2), .1)
    sc.ball((0, ey, front(sc, 0, ey)[2] - .12), (.26, .16, .18), .1)
    zf = front(sc, 0, my)[2]
    for sg in (1, -1):
        sc.ball((sg * .22, my - .07, zf - .13), (.12, .12, .12), .08)          # jowls
    sc.ball((0, my - .17, zf - .1), (.2, .09, .15), .06)                      # chin
    sc.ball((0, my - .3, zf - .1), (.3, .1, .16), .06)                        # and another
    ze = front(sc, .13, ey)[2]
    for sg in (1, -1):
        sc.limb((sg * .04, ey + .06, ze + .03), (sg * .22, ey + .1, ze - .06), .045, .04, .04)   # heavy scowling brows
    nose = front(sc, 0, ey - .1)
    sc.ball(nose + [0, .0, .0], (.065, .055, .065), .04)
    sc.limb(nose + [0, .1, -.05], nose, .03, .04, .03)
    er = .05; eye = V(.13, ey, ze - .01)
    for sg in (1, -1):
        sc.ball(eye * [sg, 1, 1] + [0, 0, .03], (.075, .06, .07), .02, sub=True)
        sc.ball(nose + [sg * .028, -.035, .05], (.015, .013, .02), .01, sub=True)
    lip = [front(sc, x, my - .01 + .045 * (x / .2) ** 2) for x in (0, .07, .14, .2)]
    # thick lips
    for q in lip:
        for sg in (1, -1):
            sc.ball(V(q) * [sg, 1, 1] + [0, .035, -.01], (.06, .03, .04), .03); sc.ball(V(q) * [sg, 1, 1] + [0, -.04, -.01], (.06, .035, .04), .03)
    lip = [front(sc, x, my - .01 + .045 * (x / .2) ** 2) for x in (0, .07, .14, .2)]
    face = Maw(f, lip, (0, my + .08, zf - .42), eye, er, (0, my - .2, zf - .05), deep=.24, gap=.03, cav=.1, under=.25, reach=.2, open_=.42, k=1.1,
               brow=(.13, ey + .08, ze))
    face.carve(sc)
    f.set_eye(eye, 3.)
    f.cran = (V(0, 1.56, .04), V(.4, .44, .37))

    def W(P):
        ys = [.3, .75, 1.0, 1.15, 1.25, 1.38]; w = np.zeros((len(P), nbones()))
        for i in range(6): w[:, i] = np.interp(P[:, 1], ys, np.eye(6)[i])
        # the head turns only in part, so the heap stretches rather than twists
        h = w[:, 4:].sum(1); w[:, 3] += h * .5; w[:, 4:] *= .5
        return w

    def bare(p):
        """Where the man inside shows through."""
        m = np.maximum.reduce([face.g(p, eye, [.1, .07, .12]), face.g(p, V(0, my, zf + .03), [.3, .11, .25], False), face.g(p, nose, [.08, .08, .1], False)])
        return sstep(.45, .7, m + n3(p * [2, .7, 2], 12, 4) * .4)

    def disp(p):
        return (n3(p * [3, .8, 3], 4.5, 21, 2) * .03 + n3(p, 10, 22, 2) * .014) * (1 - .8 * bare(p))

    def paint(p, n):
        o = cheese(p, n)
        ins = face.inside(p); skin = bare(p)
        flesh = mixc('#c08060', '#c86040', sstep(-.3, .5, n3(p, 20, 9, 2)))
        o['col'] = over(o['col'], flesh, skin * .9); o['gloss'] = o['gloss'] - skin * .2; o['h'] = o['h'] * (1 - skin * .7)
        o['col'] = over(o['col'], '#5a100c', ins); o['h'] = o['h'] * (1 - ins)
        return o
    P, F, Wt = f.clay(sc, .02, 10000, paint, 'wet', W, S=face.shapes, disp=disp, amp=.06, rough=.32)
    BW = follow_w(P, Wt)
    face.eyes('#4a2a14', '#f0e4c8', '#a8604a', ir=.62, pupil=.5, open_=.45, low=-.55, W=BW, tilt=.5, lash='#4a2018')
    face.teeth('#d8c8a0', 9, .03, BW, fangs=.4, inset=.06, long=1.4, lower=False)
    face.tongue('#b04040', BW)

    N = geo.vnormals(P, F)
    def clear(p): return not (p[2] > .1 and abs(p[0]) < .33 and 1.15 < p[1] < 1.78)
    cand = [i for i in rng.permutation(len(P)) if P[i, 1] > .2 and clear(P[i])]
    placed = []
    for i in cand:
        if len(placed) >= 34: break
        p = P[i]
        if any(np.linalg.norm(p - q) < .2 for q in placed): continue
        placed.append(p); pepperoni(f, p + N[i] * .005, norm(N[i] + [0, .2, 0]), rng.uniform(.06, .1), BW, face.shapes)
    for i in cand[600:622]:   # pepper strips and olive rings
        p, n = P[i], N[i]; R = face_frame(n) @ rz(rng.uniform(0, 360)); L = rng.uniform(.08, .14)
        if rng.random() < .6:
            a = np.linspace(-1, 1, 6); Q = p + np.stack([a * L * .6, (1 - a * a) * .03, .012 - a * a * .02], 1) @ R.T
            f.mesh(geo.tube(Q, .014, 5, .6, n), ('#3f7a22', 'wet'), BW)
        else: f.mesh(geo.torus(p + n * .01, .025, .012, 10, 5, geo.aim(n)), ('#1c1a18', 'wet'), BW)
    # strings stretched across the mouth, and drips from brow and chin
    for x in (-.13, -.08, .1, .14):
        o = V(x, face.ly(x) + .035, face.lz(x) - .03); e = o - [0, .075, 0]
        m = geo.tube([o, (o + e) / 2, e], [.012, .006, .012], 6, n=6)
        f.mesh(m, ('#e8a070', 'wet'), BW, S=face.shapes(m[0], jaw=sstep(o[1], e[1], m[0][:, 1]), only=('aa', 'jaw', 'oo', 'ee')))
    for x in (-.24, -.2, -.03, .04, .21, .25):
        o = front(sc, x, ey + .1)
        drip(f, o, rng.uniform(.06, .14), .014, BW, S=face.shapes, lean=(0, 0, .04))
    for x in (-.12, -.03, .08, .15):
        o = front(sc, x, my - .1)
        drip(f, o, rng.uniform(.08, .16), .016, BW, S=face.shapes, lean=(0, 0, .05))
    # runs of cheese sliding down the slopes
    for i in cand[700:745]:
        p = P[i]; L = rng.uniform(.12, .3); r = rng.uniform(.014, .026)
        Q = np.array([p + [rng.normal(0, .01), -L * t, 0] for t in np.linspace(0, 1, 5)])
        Q = np.array([sc.surf(V(q[0] * 3, q[1], q[2] * 3), (-q[0], 0, -q[2]), 5) for q in Q])
        if np.ptp(Q[:, [0, 2]], 0).max() > .5 or Q[-1, 1] < .05: continue
        f.mesh(geo.tube(Q, [r * .6, r, r * .8, r * 1.3, r * .5], 6, n=7), (CHEESE if rng.random() < .7 else '#e8b060', 'wet'), BW)

    # stubby arms
    for sd, sg in (('L', 1), ('R', -1)):
        a, b, c = f.J[B['ua' + sd]], f.J[B['fa' + sd]], f.J[B['hand' + sd]]
        s2 = geo.Sculpt(); s2.ball(a - [sg * .1, 0, 0], .18, .05, 'ua' + sd)
        s2.limb(a, b, .15, .12, .05, 'ua' + sd); s2.limb(b, c, .12, .09, .05, 'fa' + sd)
        f.clay(s2, .02, 800, cheese, 'wet', soft=.06, reg='g0' if sd == 'L' else 'g1', disp=lambda p: n3(p, 12, 3, 2) * .015, amp=.03, rough=.32, res=256)
        f.hand(sd, ('#c8805a', 'wet'), k=1.4, fingers=3, thick=1.8, length=.9, seg=6)
        pepperoni(f, a + (b - a) * .7 + [0, .13, 0], (0, 1, .2), .06, 'ua' + sd)
    sockets(f, face, (0, 2.0, 0))
    f.sock['chest'] = ['chest2', *front(sc, 0, 1.0)]
    f.meta.update(style='blob', h=1.8, hs=3., wideK=1.3, deep=2.5)
    return f


# ------------------------------------------------------------------ Vinnie
def pinstripe(u, s=.03, w=.1): return stripes(u, s, w)


def fedora(f, col='#26262c', band='#0e0e10', k=1., tilt=0, roll=-4, dy=.05):
    """A gangster's fedora: pinched crown, brim snapped down in front."""
    c, R = f.cranium(); b0, a, b = f.brimline(dy, .01 * k); f.tuck(b0[1] + .01); sz = b / a
    H = max(.115 * k, c[1] + R[1] - b0[1] + .02)
    with f.hat(tilt, roll, at=b0):
        prof = [(a, 0), (a * .98, H * .5), (a * .86, H * .9), (a * .7, H), (a * .35, H * .93), (0, H * .86)]
        def mod(A, Rr, Y, t):
            q = np.abs(np.angle(np.exp(1j * A)))
            return Rr * (1 - .16 * t ** 2 * np.exp(-((q - .75) / .4) ** 2)), Y - .012 * k * np.exp(-(q / .5) ** 2) * t
        f.mesh(revolve(prof, b0, 1, sz, 36, mod, k=12), (col, 'cloth'))
        f.mesh(revolve([(a * 1.015, .004), (a * 1.0, .032 * k)], b0, 1, sz, 36), (band, 'silk'))
        t, u = np.meshgrid(np.linspace(0, 1, 6), np.linspace(0, 2 * math.pi, 41), indexing='ij')
        fr = np.cos(u); br = .075 * k
        y = (-.022 * np.maximum(fr, 0) + .02 * np.maximum(-fr, 0) + .012 * np.abs(np.sin(u))) * t ** 1.5 * k
        G = np.stack([np.sin(u) * (a + br * t), y, np.cos(u) * (b + br * t)], -1) + b0
        f.mesh(geo.outward(geo.grid(G), b0 - [0, 1, 0]), (col, 'cloth'), two=True)
        f.mesh(geo.tube(G[-1], .004, 5, closed=True), (col, 'cloth'))


@role('vinnie', .75, q=78)
def vinnie():
    f = behead(Person('Business_Male_01', 'Business_Male_04'), ['aa', 'oo', 'ee', 'jaw', 'smile', 'frown', 'sad', 'smirk', 'sneer', 'blink'])
    steel, dark = '#a8aeb6', '#4a4e54'
    e = f.e0.copy(); c = e + [0, .01, -.085]
    at = lambda x, y, z: e + V(x, y, z)
    sc = geo.Sculpt()
    sc.ball(c + [0, .01, 0], (.076, .09, .095), .02, 'head')
    sc.box(at(0, -.005, -.05), (.068, .06, .062), .03, .02, 'head')
    sc.box(at(0, -.075, -.04), (.06, .048, .056), .022, .025, 'head')                 # square jaw
    sc.box(at(0, .024, .008), (.058, .012, .018), .01, .015, 'head')                  # brow
    sc.limb(at(0, .01, .012), at(0, -.04, .04), .009, .012, .01, 'head')           # nose
    sc.ball(at(0, -.046, .03), (.018, .009, .012), .01, 'head')
    for sg in (1, -1):
        sc.box(at(sg * .045, -.025, .0), (.02, .014, .02), .008, .012, 'head', rot=ry(sg * 25))   # cheekbones
        sc.ball(at(sg * .064, -.065, .01), (.015, .022, .03), .015, sub=True)                       # hollow cheeks
        sc.ball(at(sg * .033, 0, .02), (.022, .014, .02), .008, sub=True)
        sc.ball(at(sg * .075, -.015, -.095), (.012, .03, .018), .008, 'head')                      # ears
    nk = f.J[4]
    sc.limb(nk + [0, -.04, .0], at(0, -.08, -.09), .05, .048, .02, 'neck')
    my = -.078; zm = front(sc, 0, e[1] + my)[2]
    # the jaw block is cut free along two slots
    for sg in (1, -1):
        sc.box((sg * .031, e[1] + my - .028, zm - .025), (.002, .028, .04), .001, .002, sub=True)
    lip = [V(x, e[1] + my, zm - (x / .028) ** 2 * .008) for x in (0, .015, .028)]
    face = Maw(f, lip, at(0, -.04, -.07), at(.033, 0, .0), .014, at(0, my - .05, .02), deep=.05, gap=.002, cav=.014, under=.02, reach=.03, open_=.32, k=.5, side=.2)
    face.carve(sc, .002)
    def jaw(P):
        q = P - e
        return sstep(.031, .028, np.abs(q[:, 0])) * sstep(my + .002, my - .002, q[:, 1]) * sstep(my - .075, my - .06, q[:, 1]) * sstep(-.06, -.03, q[:, 2])
    def S(P):
        jw = jaw(P); out = face.shapes(P, jaw=jw, only=('aa', 'jaw', 'oo', 'ee'))
        # moods show in how the jaw hangs and slides
        for n, d in (('smile', (0, .002, 0)), ('frown', (0, 0, .006)), ('sad', (0, -.006, 0)), ('smirk', (.006, 0, 0)), ('sneer', (0, .002, .004))):
            out[:, f.shapes.index(n)] = jw[:, None] * d
        return out
    def paint(p, n):
        q = p - e; x, y, z = q.T; ax = np.abs(x)
        col = np.tile(hexc(steel), (len(p), 1)) * (1 + n3(p, 60, 3, 2) * .06)[:, None]
        seams = np.maximum.reduce([line(x, .0012, .001) * (y > .03), line(y - .045 - ax * .2, .0012, .001) * (z > -.06),
                                   line(seg_d(ax, y, [(.018, -.012), (.03, -.045), (.03, my)]), .0013, .001) * (z > -.03),
                                   line(seg_d(ax, y, [(.04, -.04), (.075, -.03)]), .0012, .001), line(z + .06, .0012, .001) * (ax > .05)])
        col = over(col, '#80868e', sstep(.04, .045, ax) * (y < -.04) * .7)
        col = over(col, '#c0c6ce', (y > .045) * .5)
        col = over(col, '#202226', seams * .9)
        riv = sum(disc(ax, y, a, b, .0028, .001) for a, b in ((.01, .055), (.045, .06), (.05, -.05), (.02, my - .035), (.04, my - .02))) * (z > -.03)
        col = over(col, '#30343a', riv)
        lips = sstep(.008, .005, np.abs(y - my)) * (ax < .03) * (z > -.02)
        col = over(col, '#8a5c54', lips * .9)
        neck = sstep(-.125, -.135, y) + sstep(-.1, -.12, z) * (y < -.06)
        rib = np.sin(y * 500)
        col = over(col, dark, np.clip(neck, 0, 1))
        col = over(col, '#2a0c08', face.inside(p))
        return {'col': col, 'h': -seams * .0015 + riv * .001 + rib * .002 * np.clip(neck, 0, 1), 'gloss': .5 - seams * .4}
    W = wfun(lambda P: (lambda k: {'head': 1 - k, 'neck': k * .7, 'chest2': k * .3})(sstep(e[1] - .12, e[1] - .17, P[:, 1])))
    f.clay(sc, .0035, 5000, paint, 'vinyl', W, S=S, rough=.38)
    f.cran = (c + [0, .005, .005], V(.082, .1, .108))
    # a glow inside the mouth when he talks
    f.mesh(geo.ball((0, e[1] + my - .012, zm - .04), (.018, .007, .008), 8, 6), ('#ff4020', 'mouth'), 'head', noocc=True)
    # shutter shades
    zf = e[2] + .045
    for sg in (1, -1):
        g = V(sg * .036, e[1] + .002, zf); R = ry(sg * 12)
        out = [(a * sg, b) for a, b in [(-.031, .019), (.033, .019), (.031, -.008), (.02, -.021), (-.02, -.021), (-.029, -.01)]]
        f.mesh(geo.slab(out, .004, .001, g, R), ('#ff3020', 'lamp'), sharp=40)
        ring = np.array([[a, b, .003] for a, b in out]) @ R.T + g
        f.mesh(geo.tube(ring, .0035, 6, closed=True, up=(0, 0, 1)), ('#101012', 'lacquer'))
        for i in range(5):
            yy = .012 - i * .0078; hw = .031 if i < 3 else .027 - (i - 3) * .005
            f.mesh(geo.rbox(g + R @ V(0, yy, .005), (hw * 2, .0045, .004), .3, 1, R), ('#141416', 'lacquer'))
        o = g + R @ V(sg * .033, .012, 0)
        f.mesh(geo.tube([o, at(sg * .08, .012, -.02), at(sg * .08, .005, -.11)], .004, 5), ('#101012', 'lacquer'))
        o = at(sg * .06, -.07, -.06)
        f.mesh(geo.cyl(o - [sg * .01, 0, 0], o + [sg * .01, 0, 0], .014, .012, 10, .002), ('#50555c', 'metal'), sharp=40)
    f.mesh(geo.rbox((0, e[1] + .017, zf + .004), (.03, .008, .006), .3, 1), ('#101012', 'lacquer'))
    # pinstripes
    t = f.cloth(.5); col = mixc('#34343a', '#c0c0c8', pinstripe(t.pu, .035, .1) * .7)
    trousers(t, col, crease=False); shoes(t, '#0e0e10', .12, 'lacquer')
    t.put(t.feet * (t.z > .03) * (t.z < .1) * (t.y > .035), '#c8c8c8', 'leather')
    formal(t, col, '#141418', .3, buttons='#101010')
    t.put(t.sleeve(.95), '#141418')
    f.gloves('#121214', 'leather')
    f.shirt_collar('#141418', .15, .04, .03, pad=.004)
    f.necktie('#0a0a0c', .3, .04)
    t.put(rect(t.x, t.y, .11, t.sh_y - .1, .05, .02) * t.fr, '#e8e8e8')
    fedora(f)
    sockets(f, face)
    f.prop = dict(head=1.1)
    f.meta.update(style='vinnie', lamp=[1, .15, .08, 1.2], lampTalk=1)
    return f


# ------------------------------------------------------------------ Dinks
def lame(col, col2, s=.1, kind='silk', fn=None):
    """Crinkled metallic brocade."""
    def p(q):
        u, v = uv(q)
        b = np.maximum(brocade(u, v, s), scroll(u, v, s * 1.3) * .6)
        q.put(b * .7, col2, kind, h=.002, gl=.8)
        q.creases(.006, 8, (2, 1, 2))
        cr = n3(q.P, 35, 6, 2); q.h = q.h + cr * .003; q.col = q.col * (1 + cr * .2)[:, None]
        if fn: fn(q)
    return fabric(col, kind, .1, p)


def pointed_hood(f, paint, kind, H=.3, open_=.7, lean=.03, trim=None, rows=16, cols=28, pad=.035):
    """A tall pointed hood framing the face and falling to the shoulders."""
    c, R = f.cranium(); e = f.e0
    c = V(0, e[1] - .01, c[2]); a, b = R[0] + pad, R[2] + pad
    y0, y1 = f.nk - .07, e[1] + .12 + H
    t = np.linspace(0, 1, rows)[:, None] ** 1.0; Y = y1 + (y0 - y1) * t
    brow = e[1] + .075
    op = open_ * np.sqrt(sstep(brow + .04, brow - .05, Y)) * (1 - sstep(e[1] - .09, f.nk - .03, Y))
    u = np.linspace(0, 1, cols)[None]; A = op + (2 * math.pi - 2 * op) * u
    up_ = np.clip((Y - e[1]) / (y1 - e[1]), 0, 1); dn = np.clip((e[1] - Y) / (e[1] - y0), 0, 1)
    r = np.where(Y > e[1], (1 - up_ ** 1.8) ** .9, 1 + .05 * dn + .75 * sstep(.5, 1, dn) ** 1.3)
    r = r * (1 + .05 * np.sin(A * 6 + t * 6) * (.4 + dn))
    fr = np.maximum(np.cos(A), 0); bk = np.maximum(-np.cos(A), 0)
    edge = np.exp(-(np.minimum(u, 1 - u) / .1) ** 2) * (op > .05)
    # the peak leans forward over the brow, the back falls in a long fold
    z = c[2] + np.cos(A) * b * r * (1 + .35 * bk * up_) + lean * up_ ** 1.5 + .025 * edge * (1 - dn) + .02 * fr * (1 - up_) * (1 - dn)
    G = np.stack([np.sin(A) * a * r * (1 + .25 * sstep(.6, 1, dn)), Y + 0 * A - .04 * fr * dn ** 3, z], -1)
    W = wfun(lambda P: (lambda k: {'head': 1 - k, 'chest2': k})(sstep(e[1] - .1, f.nk - .02, P[:, 1])))
    f.baked(geo.outward(geo.grid(G), c - [0, .1, 0]), paint, kind, W, two=True, inner=.3)
    i = np.nonzero(op[:, 0] > .02)[0]; i = np.arange(max(i[0] - 1, 0), i[-1] + 1)
    rim = np.concatenate([G[i[::-1], 0], G[i[1:], -1]])
    f.mesh(geo.tube(rim, .011, 5), trim or ('#6a3a1c', kind), W)
    return G


def gnome_face(f, skin, shapes_k=1., tris=2000, old=False):
    """A small round weathered face with a bulb of a nose."""
    e = f.e0.copy(); at = lambda x, y, z: e + V(x, y, z)
    sc = geo.Sculpt()
    sc.ball(at(0, .01, -.08), (.075, .09, .09), .02)
    sc.ball(at(0, -.05, -.04), (.065, .065, .065), .03)
    for sg in (1, -1):
        sc.ball(at(sg * .038, -.038, -.002), (.026, .024, .024), .025)
        sc.limb(at(sg * .012, .022, .012), at(sg * .05, .02, -.005), .011, .01, .012)
    sc.ball(at(0, -.03, .03), (.019, .018, .02), .012)
    sc.limb(at(0, .0, .01), at(0, -.025, .03), .01, .014, .01)
    sc.ball(at(0, -.1, -.005), (.03, .022, .025), .02)
    sc.limb(f.J[4] - [0, .03, 0], at(0, -.07, -.08), .05, .05, .02)
    er = .014; eye = at(.032, 0, .002)
    for sg in (1, -1): sc.ball(eye * [sg, 1, 1] + [0, 0, .01], (.018, .015, .02), .008, sub=True)
    my = e[1] - .07
    lip = [front(sc, x, my + .008 * (x / .03) ** 2) for x in (0, .015, .03)]
    face = Maw(f, lip, at(0, -.04, -.07), eye, er, at(0, -.115, 0), deep=.04, gap=.0035, cav=.014, under=.03, reach=.03, open_=.4, k=1.1 * shapes_k, brow=at(.032, .024, .012))
    face.carve(sc)
    def paint(p, n):
        w = n3(p, 80, 3, 2); col = hexc(skin) * (1 + w * .12)[:, None]
        col = over(col, '#a04a30', face.g(p, at(0, -.03, .05), .03, False) * .5 + face.g(p, at(.045, -.04, .02), .025) * .4)
        col = over(col, '#2a0e08', face.inside(p))
        wr = np.sin((p[:, 1] - e[1]) * 600 + w * 3) * sstep(.03, .05, p[:, 1] - e[1])
        return {'col': col, 'h': w * .0008 + wr * .0008, 'gloss': .5}
    f.clay(sc, .005, tris, paint, 'flesh', 'head', S=face.shapes, ao=1.)
    face.eyes('#2a1a10', '#d8c8a8', shade(skin, .85), ir=.7, open_=.5, seg=12, lash='#2a140c')
    brows(f, face, sc, '#c8c0b0' if old else '#4a2c18', w=.006 if old else .0045)
    if old:
        o = at(0, -.11, .0)
        m = geo.tube([o + [0, .015, -.015], o + [0, -.03, .005], o + [0, -.08, .015]], [.03, .024, .004], 8, .6, (0, 0, 1), n=6)
        f.mesh(m, ('#b8b0a0', 'hair'), 'head', S=face.shapes(m[0], jaw=1., only=('aa', 'jaw', 'oo', 'ee')))
    f.cran = (at(0, .01, -.07), V(.078, .095, .1)); f.set_eye(eye)
    sockets(f, face)
    return face


def dink_(chief=False):
    f = behead(Person(MAN), ['aa', 'oo', 'ee', 'blink', 'smile', 'frown', 'sad', 'wide', 'jaw', 'gaze'])
    gnome_face(f, '#a07450' if not chief else '#96704e', old=chief)
    col, col2 = ('#5e2c14', '#b06a30') if not chief else ('#5a1a14', '#d09a40')
    kind = 'silk'
    t = f.cloth(.3)
    b = brocade(t.pu, t.pv, .1); t.put(t.all, mixc(col, col2, b * .7), kind, h=b * .002)
    t.put(t.hands, '#4a2c18', 'leather'); t.put(t.feet, '#3a2414', 'leather')
    f.inflate(.012, TORSO + ARMS)
    trim = (lambda q: q.put(np.maximum(sstep(.14, .13, q.y), line(q.x, .025) * (q.z > 0)), GOLD, 'gold', h=.003)) if chief else None
    f.gown(lame(col, col2, fn=trim), kind, f.hy + .22, .06, .17, .3, 9, .03, rows=10, cols=36, follow=.75, sway=.4)
    f.hide_legs(.25)
    f.girdle('#2e1a0e' if not chief else GOLD, f.hy + .2, .04, GOLD if chief else None, 'leather' if not chief else 'gold', .015)
    sw = f.swatch(col, kind, pattern='brocade')
    bell_sleeves(f, sw, 2.0, .015)
    if chief: cuffs(f, GOLD, 'gold', .06, .018, 2.0)
    f.mantle(lame(col, col2), kind, .12, 1.0, .02, .0, rows=6, cols=28, trim=((GOLD, 'gold'), .01) if chief else None)
    H = .32 if chief else .24
    G = pointed_hood(f, lame(col, col2), kind, H, .72, trim=(GOLD, 'gold') if chief else (shade(col, 1.3), kind))
    if chief:
        f.chain_of_office(GOLD, 7, .16, .018, .045)
        tip = G[0, 0]
        f.mesh(geo.ball(tip, .028, 10, 8), (GOLD, 'gold'))
        f.mesh(geo.tube([tip, tip + [0, .03, -.07], tip + [0, -.08, -.15]], [.01, .02, .035], 6, n=6), ('#c02030', 'silk'), sway=lambda P: sstep(tip[2], tip[2] - .15, P[:, 2]))
    f.prop = dict(head=1.4, legs=.62, torso=.8, arms=.75, width=.95, depth=1.1, thick=1.15, hands=1.2, neck=.7)
    f.meta.update(style='dink', hover=.1)
    return f


@role('dink', .5, lod=.25)
def dink(): return dink_()


@role('dink_chief', .625)
def dink_chief(): return dink_(True)


# ------------------------------------------------------------------ bodies from clay
def trunk_(f, sc, prof, k=.08, tag=None):
    """Masses along the spine. prof: [(share of the way from hips to neck, half width, half depth, forward shift)]."""
    for t, w, d, dz in prof:
        y = f.hy + (f.nk - f.hy) * t
        b = BONES[int(np.clip(np.searchsorted(f.J[1:4, 1], y), 0, 3))]
        sc.ball((0, y, f.J[0, 2] + dz), (w, max(w, d) * .75, d), k, b, tag=tag)


def limbs_(f, sc, arm, leg, k=.05, tag=None, claw=None):
    for sd, sg in (('L', 1), ('R', -1)):
        a = f.J[B['ua' + sd]]
        sc.limb(f.J[B['clav' + sd]], a, arm[0] * .9, arm[0], k, 'clav' + sd, tag=tag)
        f.arm_chain(sc, sd, arm, k, tag); f.leg_chain(sc, sd, leg, k, tag)


def paw(f, sd, w, L, h, mat, claws=None, n=4, kind='fur', fur=0.):
    ft, to = f.J[B['ft' + sd]], f.J[B['toe' + sd]]
    W = wfun(lambda P: (lambda k, u: {'toe' + sd: k, 'ft' + sd: (1 - k) * (1 - u), 'sh' + sd: (1 - k) * u})(sstep(to[2] - L * .3, to[2] + L * .1, P[:, 2]), sstep(ft[1], ft[1] + h, P[:, 1]) * .6))
    c = V(ft[0], h * .8, ft[2] + L * .3)
    m = geo.ball(c, (w, h, L * .62), 14, 8, mod=lambda G, D: np.concatenate([G[..., :1] * (1 + .15 * D[..., 2:]), np.maximum(G[..., 1:2], -h * .8), G[..., 2:]], -1))
    f.mesh(m, (mat, kind), W, fur=fur)
    if claws:
        ms = []
        for i in range(n):
            x = ((i + .5) / n * 2 - 1) * w * .8; o = c + [x, -h * .2, L * .55 - abs(x) * .3]
            ms.append(geo.tube([o, o + [0, -h * .1, L * .15], o + [0, -h * .5, L * .22]], [w * .13, w * .09, w * .02], 5))
        f.mesh(geo.merge(ms), (claws, 'plain'), 'toe' + sd)


def mitt(f, sd, mat, k=1., claws=None, fur=0., kind='fur'):
    """A broad paw in place of a hand."""
    sg = 1 if sd == 'L' else -1; w0, f0 = f.J[B['hand' + sd]], f.J[B['fing' + sd]]
    L = abs(f0[0] - w0[0]); X = V(sg, 0, 0)
    W = wfun(lambda P: (lambda t: {'hand' + sd: 1 - t, 'fing' + sd: t})(sstep(-.1, .3, (P[:, 0] - f0[0]) * sg / L)))
    f.mesh(geo.ball(w0 + X * L * .7, (L * 1.05, L * .5 * k, L * .75 * k), 14, 8), (mat, kind), W, fur=fur)
    if claws:
        ms = []
        for i in range(4):
            z = ((i + .5) / 4 * 2 - 1) * L * .6 * k; o = w0 + X * L * 1.6 + [0, 0, z]
            ms.append(geo.tube([o, o + X * L * .35 - [0, L * .05, 0], o + X * L * .5 - [0, L * .3, 0]], [L * .1, L * .07, L * .01], 5))
        f.mesh(geo.merge(ms), (claws, 'plain'), 'fing' + sd)


# ------------------------------------------------------------------ the bear
@role('bear', .625, lod=.25)
def bear():
    J = skeleton(hip=.78, torso=.74, neck=.06, sh=.28, ua=.32, fa=.3, hand=.11, legx=.16, ankle=.12, foot=.16, drop=.12, lean=.1)
    f = Creature(J, seed=11, shapes=['aa', 'oo', 'ee', 'blink', 'smile', 'frown', 'sad', 'wide', 'jaw', 'gaze', 'sneer', 'squint'])
    fur, fur2, pale = '#4e321e', '#6e4a2c', '#8a6644'
    sc = geo.Sculpt()
    trunk_(f, sc, [(0, .28, .24, 0), (.3, .33, .3, .07), (.6, .32, .27, .04), (.82, .3, .24, .0)], .12)
    sc.ball((0, f.nk - .06, -.1), (.24, .18, .18), .12, 'chest2')   # the hump
    limbs_(f, sc, (.15, .115, .09), (.17, .125, .1), .07)
    for sd in 'LR':
        a, b = f.J[B['th' + sd]], f.J[B['sh' + sd]]; sc.ball(a + (b - a) * .35, (.17, .2, .18), .07, 'th' + sd)
        a, b = f.J[B['ua' + sd]], f.J[B['fa' + sd]]; sc.ball(a + (b - a) * .4, (.16, .13, .13), .06, 'ua' + sd)
    h0 = f.J[5]; sc.limb(f.J[4] - [0, .08, .02], h0 + [0, .04, .02], .2, .15, .1, 'neck')
    f.clay(sc, .02, 5500, furpaint(fur, fur2, 30, (5, 1, 5), lambda q: q.tint(sstep(.15, .35, q.z) * sstep(.25, .05, q.ax) * .35, pale), 1.3), 'fur', soft=.07,
           keep=lambda p: p[:, 1] < f.nk + .14, disp=lambda p: n3(p * [2, 1, 2], 10, 3, 2) * .015, amp=.03, fur=1.)
    f.flesh()
    for sd in 'LR':
        paw(f, sd, .11, .28, .075, shade(fur, .8), '#cfc2a4', 5, fur=.5)
        mitt(f, sd, shade(fur, .8), 1.25, '#cfc2a4', .5)
    f.mesh(geo.ball((0, f.hy, -.27), .06, 8, 6), (fur, 'fur'), 'hips', fur=1.)

    # head
    c = h0 + [0, .08, .06]; at = lambda x, y, z: c + V(x, y, z)
    hs = geo.Sculpt()
    hs.ball(c, (.16, .14, .16), .04)
    for sg in (1, -1):
        hs.ball(at(sg * .1, -.05, .0), (.09, .1, .11), .06)
        hs.ball(at(sg * .06, .055, .11), (.05, .028, .045), .03)
    hs.limb(at(0, .0, .08), at(0, -.035, .26), (.085), .055, .06, squash=(1.05, .85, 1))
    hs.limb(at(0, -.1, .06), at(0, -.098, .25), .062, .042, .03)
    hs.limb(at(0, -.04, -.06), f.J[4] + [0, -.04, 0], .15, .18, .06)
    er = .019; eye = front(hs, .068, c[1] + .025) - [0, 0, .006]
    for sg in (1, -1): hs.ball(eye * [sg, 1, 1] + [0, 0, .012], .025, .012, sub=True)
    lip = [at(0, -.076, .3), at(.035, -.078, .28), at(.055, -.08, .22), at(.066, -.078, .15)]
    face = Maw(f, lip, at(0, -.06, .03), eye, er, at(0, -.14, .2), deep=.16, gap=.005, cav=.022, under=.08, reach=.06, open_=.55, k=1., u=.05, brow=eye + [0, .035, .01])
    face.carve(hs)
    def deco(q):
        q.tint(sstep(c[2] + .15, c[2] + .24, q.z) * .75, pale)
        q.tint(face.g(q.P, eye, .04) * .6, '#2a1a10')
        q.put(face.inside(q.P), '#5a1418', 'wet')
    W = wfun(lambda P: (lambda k: {'head': 1 - k, 'neck': k})(sstep(c[1] - .13, c[1] - .24, P[:, 1])))
    f.clay(hs, .006, 4000, furpaint(fur, fur2, 40, (5, 3, 1.5), deco, 1.2), 'fur', W, S=face.shapes,
           fur=lambda P: (1 - sstep(c[2] + .15, c[2] + .24, P[:, 2]) * .85) * (1 - face.inside(P)) * (1 - face.g(P, eye, .035)))
    face.eyes('#1a100a', '#4a3424', '#2e1e12', ir=.9, pupil=.6, open_=.6, seg=12)
    face.teeth('#eee6d0', 8, .011, fangs=1., inset=.02, long=2.2, span_=.85, lift=1.)
    face.tongue('#c05058')
    nose = front(hs, 0, c[1] - .025) - [0, 0, .012]
    f.mesh(geo.ball(nose, (.038, .027, .026), 12, 8), ('#141010', 'wet'), 'head', S=face.shapes)
    f.ear(at(.11, .09, -.04), at(.16, .17, -.05), .048, (fur, 'fur'), '#2e1e14', flat=.4, n=1, fur=.8, prof=lambda u: np.interp(u, [0, .3, .6, .85, 1], [.8, 1, .95, .6, .1]))
    f.set_eye(eye, 1.6); f.cran = (c, V(.16, .14, .16))
    sockets(f, face, c + [0, .16, 0])
    f.furcoat = [.04, 200, .5]
    f.prop = dict(head=1.2)
    f.meta.update(style='bear', h=float(h0[1] + (c[1] + .16 - h0[1]) * 1.2), wideK=1.25, deep=2., faceK=1.4)
    return f


# ------------------------------------------------------------------ the alien
def hide_(col, col2, k=1., fn=None, gloss=.7):
    """Slick, creased hide."""
    def p(q):
        w = q.n(5 * k, 3, 1); q.tint(sstep(-.4, .7, w) * .6, col2)
        cr = ridge(n3(q.P * [1, 2.5, 1], 10 * k, 4, 2)) ** 8
        q.h = q.h - cr * .003 / k; q.mul(cr, .88)
        d, v = cells(q.P, 50 * k, 2); q.h = q.h + sstep(.6, 0, d) * .0012 / k
        q.gl = q.gl * 0 + gloss + w * .15
        if fn: fn(q)
    return fabric(col, 'flesh', .05, p)


def boater(f, c, r, tilt=-12, roll=10):
    with f.hat(tilt, roll, at=c):
        straw = '#d8b878'
        f.mesh(revolve([(r, 0), (r, r * .75), (r * .95, r * .8), (0, r * .8)], c, 1, 1.1, 28), (straw, 'cloth'), sharp=50)
        f.mesh(revolve([(r * 1.03, r * .08), (r * 1.03, r * .4)], c, 1, 1.1, 28), ('#a02028', 'silk'))
        f.mesh(revolve([(r * 1.7, 0), (r * 1.7, r * .06), (r, r * .07)], c, 1, 1.1, 28), (straw, 'cloth'), two=True)


@role('alien', .625, lod=.3)
def alien():
    J = skeleton(hip=.8, torso=.55, neck=.06, sh=.14, ua=.27, fa=.27, hand=.1, legx=.085, ankle=.1, foot=.16, drop=.08, lean=.04)
    f = Creature(J, seed=21, shapes=['aa', 'oo', 'ee', 'blink', 'smile', 'grin', 'frown', 'sad', 'wide', 'jaw', 'gaze', 'squint'])
    skin, skin2 = '#c4a48c', '#94745e'
    sc = geo.Sculpt()
    trunk_(f, sc, [(0, .12, .11, 0), (.3, .11, .1, .01), (.6, .13, .115, .02), (.85, .13, .11, 0)], .07)
    limbs_(f, sc, (.05, .038, .03), (.075, .05, .036), .035)
    for sd in 'LR':
        a, b = f.J[B['th' + sd]], f.J[B['sh' + sd]]; sc.ball(a + (b - a) * .3, (.075, .13, .085), .04, 'th' + sd)
        sc.ball(b, .052, .03, 'sh' + sd); sc.ball(f.J[B['fa' + sd]], .042, .02, 'fa' + sd)
    for i in range(5): sc.ball((0, f.hy + .1 + i * .1, -.11), (.03, .03, .04), .03, BONES[min(3, i)])   # knobs down the spine
    sc.limb(f.J[4] - [0, .05, 0], f.J[5] + [0, .05, 0], .1, .1, .05, 'neck')
    def ribs(q):
        r = np.sin(q.y * 90) * span(q.y, f.hy + .05, f.nk, .05) * (q.ax < .17)
        q.h = q.h + r * .004; q.col = q.col * (1 + r * .08)[:, None]
        q.tint(sstep(.02, .1, q.z) * (q.ax < .1) * .4, '#dcc4ae')
    f.clay(sc, .01, 4500, hide_(skin, skin2, 1, ribs), 'flesh', soft=.035, keep=lambda p: p[:, 1] < f.nk + .08, rough=.35,
           disp=lambda p: np.sin(p[:, 1] * 90) * .003 * (np.abs(p[:, 0]) < .17) * (p[:, 1] > f.hy), amp=.01)
    f.flesh()
    f.hands((skin, 'flesh'), k=1.1, fingers=3, thick=.9, length=1.3, spread=1.3, seg=6)
    for sd in 'LR':
        paw(f, sd, .05, .23, .045, skin, '#5a4a40', 3, 'flesh')
    o = V(0, f.hy, -.08)
    f.tail([o, o + [0, -.25, -.25], o + [0, -.55, -.5], o + [0, -.62, -.85], o + [0, -.45, -1.1], o + [0, -.25, -1.2]], [.075, .055, .04, .026, .014, .003], hide_(skin, skin2), 5, fur=0, kind='flesh', seg=8)

    # a long domed head with a great toothy maw
    c = f.J[5] + [0, .13, .02]; at = lambda x, y, z: c + V(x, y, z)
    hs = geo.Sculpt()
    hs.ball(at(0, .06, -.06), (.13, .14, .2), .05, rot=rx(25))
    hs.ball(at(0, -.02, .06), (.125, .12, .13), .05)
    hs.ball(at(0, -.12, .06), (.105, .07, .12), .04)
    hs.limb(at(0, -.1, -.03), f.J[4] - [0, .03, 0], .1, .1, .05)
    er = .027; eye = front(hs, .095, c[1] + .045) - [.006, 0, .012]
    for sg in (1, -1):
        hs.limb(at(sg * .05, .09, .14), at(sg * .125, .09, .07), .022, .02, .02)
        hs.ball(eye * [sg, 1, 1] + [sg * .005, 0, .012], .031, .01, sub=True)
    lip = [front(hs, x, c[1] - .065 + .015 * (x / .085) ** 2) for x in (0, .035, .065, .085)]
    face = Maw(f, lip, at(0, -.04, -.07), eye, er, at(0, -.18, .1), deep=.1, gap=.032, cav=.055, under=.1, reach=.06, open_=.35, k=.7, u=.06, wide=.6, brow=eye + [0, .045, .01])
    face.carve(hs, .01)
    def deco(q):
        q.tint(sstep(.03, .0, np.abs(face.slit(q.P))) * (q.z > face.lip[-1, 2] - .02) * .7, '#8a4a40')
        q.put(face.inside(q.P), '#7a1418', 'wet')
    W = wfun(lambda P: (lambda k: {'head': 1 - k, 'neck': k})(sstep(c[1] - .17, c[1] - .24, P[:, 1])))
    f.clay(hs, .006, 4000, hide_(skin, skin2, 1.5, deco), 'flesh', W, S=face.shapes, rough=.35)
    face.eyes('#ff2010', '#ff6040', shade(skin, .8), glow=True, ir=.8, open_=.6, look=(.5, 0, 1), seg=12)
    face.teeth('#f4f0e4', 9, .017, fangs=1., inset=.025, long=2.2, span_=.9, lift=.4)
    face.tongue('#b03040')
    f.set_eye(eye, 1.5); f.cran = (at(0, .05, -.04), V(.13, .16, .18))
    sockets(f, face, at(0, .22, 0))
    top = hs.surf(at(0, 1, .02), (0, -1, 0), 2)
    boater(f, top - [0, .045, 0], .115)
    f.meta.update(style='alien', h=float(c[1] + .22), hs=1.5, wearHat=1, propS=.7)
    return f


# ------------------------------------------------------------------ apes
def ape_(head, skin, hair, cloth, vest, seed=1, heavy=0.):
    f = Person(MAN, head)
    f.hair = None; f.strip(); f.hairm = f.hairm * 0
    f.build(chest=1.1, waist=1.05, depth=1.1, limbs=1.1)
    t = f.cloth(.6)
    t.put(t.top, cloth, 'cloth', grain=.08); t.h = t.h + np.sin(t.pu * 400) * .0005
    trousers(t, shade(cloth, .8), crease=False); shoes(t, '#2a2018', .3)
    # a leather yoke laced up the front
    y0 = f.hy + .26; edge = lambda y: .06 + (y - y0) * .55
    yoke = sstep(.004, -.004, t.ax - edge(t.y)) * t.torso * t.above(y0)
    t.put(yoke, vest, 'leather', h=.004, gl=.75)
    t.seam(t.ax - edge(t.y), t.torso * t.above(y0), .003); t.seam(t.y - y0, t.torso * (t.ax < .06), .003)
    lace_ = line(np.abs(((t.y + t.ax * .8) / .05) % 1 - .5) * .05, .003) * (t.ax < .03) * t.fr * yoke
    t.put(lace_, '#1a120c', 'leather', h=.003); t.seam(t.x, t.fr * yoke, .003)
    waistband(t, '#2a1c12', '#8a7a60', f.hy + .1, .06)
    t.put(t.hands, shade(skin, .75), 'skin', grain=.04)
    t.put(t.sleeve(.85), vest, 'leather', h=.003)
    f.boot('#2a2018', .36, 'leather', .012)

    f.morph(snout=.9 + heavy * .3, muzzle=.5, brow=2.6, wide=1.8, nose=-.5, long=-1., mouth=.7, jaw=.8, cheek=.8, noears=1, chin=.8, lips=.2)
    x, y, z = f.fxyz(); ax = np.abs(x); Q = np.stack([x, y, z], -1)
    L = lum(f.himg); det = np.clip(L / (ndimage.gaussian_filter(L, 20) + .02), .5, 1.4)
    w = up(n3(Q[::4, ::4], 40, seed, 3), HS)
    wr = np.sin(ax * 900 + w * 5) * sstep(.0, .02, y) * sstep(.06, .04, y) * sstep(.04, .02, ax) + np.sin(y * 600 + w * 4) * sstep(-.045, -.06, y) * .5
    col = hexc(skin) * (det ** 1.2 * (1 + w * .1) * (1 - .15 * np.clip(wr, 0, 1)))[..., None]
    col = over(col, shade(skin, .55), np.exp(-(((ax - .033) / .024) ** 2 + (y / .014) ** 2)) * (z > -.03) * .6)
    fur = np.maximum.reduce([sstep(.95, 1.1, np.hypot(x / .064, (y + .045) / .105) + w * .1), sstep(-.05, -.07, z + w * .01), sstep(.045, .06, y + w * .008)])
    col = over(col, hair, fur)
    m = (~f.inner)[..., None]
    f.himg = np.where(m, col, f.himg).astype(np.float32); f.fbump(wr * .0012 * ~f.inner)
    f.skin = hexc(skin)

    e = f.e0; at = lambda a, b, c: e + V(a, b, c)
    c, R = f.cranium(); rng = np.random.default_rng(seed)
    chin = f.onface(0, f.rel('mouth')[1] - .04)
    sc = geo.Sculpt(); sc.ball(c + [0, .025, -.025], R + [.03, .03, .025], .02)
    sc.ball(c + [0, R[1] + .015, .0], (.065, .035, .06), .03)
    for sg in (1, -1):
        sc.ball(c + [sg * (R[0] + .02), -.07, -.02], (.04, .09, .065), .03)
        sc.limb(c + [sg * (R[0] + .01), -.1, .0], chin + [sg * .035, -.04, -.05], .03, .022, .03)
    sc.ball(c + [0, -.1, -.07], (.1, .1, .06), .03)
    sc.ball(chin + [0, -.045, -.04], (.05, .04, .045), .03)
    sc.ball(at(0, -.05, .05), (.07, .108, .13), .015, sub=True)
    MW = wfun(lambda P: (lambda k: {'head': 1 - k, 'chest2': k})(sstep(f.nk + .0, f.nk - .1, P[:, 1]) * .6))
    f.clay(sc, .008, 2200, furpaint(hair, shade(hair, 1.6), 50, (5, 1, 5), amt=1.4), 'fur', MW, disp=lambda p: n3(p * [2, 1, 2], 30, seed, 2) * .012, amp=.02, fur=1.)
    paths = []
    for i in range(80):
        a = rng.uniform(1.0, 2 * math.pi - 1.0); el = rng.uniform(-.4, 1.3)
        d = V(math.sin(a) * math.cos(el), math.sin(el), math.cos(a) * math.cos(el)); o = c + d * (R + .02)
        out = norm(d * [1, 0, 1]); Ln = rng.uniform(.08, .17)
        paths.append(spline([o - d * .02, o + d * .035, o + out * .065 - [0, Ln * .4, 0], o + out * .08 + rng.normal(0, .02, 3) - [0, Ln, 0]], 6))
    f.locks(paths, .05, shade(hair, 1.1), 6, .4, MW, .3, out=c, twist=.6, seed=seed, contrast=.6)
    f.furcoat = [.02, 380, .6]
    f.prop = dict(head=1.12, arms=1.08, legs=.95)
    f.meta['style'] = 'beast'
    return f


@role('ape', .625)
def ape(): return ape_('Male_Adult_07', '#a8704e', '#2e2824', '#4e4c2c', '#4a3428', 1)


@role('ape_b', .625)
def ape_b(): return ape_('Male_Adult_14', '#94624a', '#3e342c', '#454a2c', '#3a2a22', 2, 1.)
