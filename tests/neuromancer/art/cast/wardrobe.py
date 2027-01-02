# What the leads wear.
from tailor import *
import tailor

def along(f, P): return (np.abs(P[:, 0]) - f.J[7, 0]) / (f.J[9, 0] - f.J[7, 0])
def Y(f, t): return f.hy + (f.nk - f.hy) * t
def upper(f, hem, sleeve=.97, vneck=0., vw=.07, vbot=.6, neck=.0):
    """Field for a jacket: from `hem` (fraction of the trunk) up, sleeves to `sleeve`."""
    def fld(P, W):
        d = P[:, 1] - Y(f, hem)
        d = np.minimum(d, (sleeve - along(f, P)) * .5)
        d = np.where(ws(W, LEGS + FEET) > .6, np.minimum(d, -.05), d) if hem > -.05 else d
        if vneck:
            t = np.clip((P[:, 1] - Y(f, vbot)) / (Y(f, 1.05) - Y(f, vbot)), 0, 1.5)
            cutd = np.abs(P[:, 0]) - (vw * t * vneck + .004)
            cutd = np.where((P[:, 2] > f.J[2, 2]) & (P[:, 1] > Y(f, vbot)), cutd, 1.)
            d = np.minimum(d, cutd)
        if neck: d = np.minimum(d, (f.nk + neck) - P[:, 1] + np.maximum(np.abs(P[:, 0]) - .08, 0))
        return d
    return fld

def fab(f, col, kind='cloth', weave=None, big=False, rough=None, amt=1.):
    """A small swatch of fabric for trims."""
    n = 256 if big else 128; yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n
    P = np.dstack([xx * .3, yy * .3, xx * 0]); c = Cloth(f, P, np.dstack([xx * 0, xx * 0, xx * 0 + 1]), xx * 0, xx * 0, col, kind, rough=rough, px=.3 / n)
    c.weave(weave or kind, amt); c.h += fbm3(P, 12, len(f.swatches), 2) * 2
    sw = dict(c=np.clip(c.c, 0, 1).astype(np.float32), n=c.normals(.7), r=np.clip(c.r, .1, 1), kind=kind, big=big, i=len(f.swatches))
    f.swatches.append(sw); return sw

def jeans(f, col='#23252c', wear=.6, thread='#6a5a40'):
    c = redress(f, f.legs, col, 'denim', keep=.8, fold=.7, wear=wear, region='legs', flatn=.8)
    # outseam and fly
    lx = c.ax - f.J[18, 0]; outer = (lx > .03) * c.leg
    c.seam(c.z - f.J[19, 2], c.y, outer, thread=thread)
    d, t = poly(c.xy, [(.0, f.hy + .08), (.0, f.hy - .08)]); c.seam(d, t, c.front)
    d, t = poly(c.xy, [(.035, f.hy + .08), (.035, f.hy - .04), (.005, f.hy - .075)]); c.stitch(d, t, c.front, thread)
    d, t = poly(c.axy, [(.06, f.hy + .08), (.1, f.hy + .02), (.17, f.hy)]); c.seam(d, t, c.front, thread=thread)
    c.panel(rrect(c.ax, c.y, .085, f.hy - .07, .11, .12, .02), c.back, 1., thread=thread)
    done(c); return c

def shoes(f, col='#1c1a1a', kind='leather', sole=None):
    f.cls_shoe = kind; f.paint(f.shoes, col, kind, 1., .3)
    if sole: f.paint(f.shoes * (1 - ss(.022, .03, f.y)), sole, 'rubber', .5, .8)

def tee(f, col='#8a867c', kind='cloth'):
    c = redress(f, np.maximum(f.top, (f.along > .8) * (f.along < 1.02) * (f.r_arm + f.r_hand > .5)), col, kind, keep=.3, fold=.5, flatn=.3); done(c)

# ------------------------------------------------------------------ Case
def windbreaker(f, col='#6e6648', trim='#4a4532', shirt='#7d7a70'):
    tee(f, shirt); jeans(f); shoes(f, '#2a2622', sole='#3a3834')
    hem = -.02
    g = shell(f, upper(f, hem, .95, vneck=1, vw=.075, vbot=.62), pad=.014, drape=.7, fold=.006, fscale=.7,
              ease=lambda P, W: .012 * ws(W, ARMS) * (1 - sstep(.8, .95, along(f, P))) + .014 * np.exp(-((P[:, 1] - Y(f, .15)) / .1) ** 2) * ws(W, TORSO) - .008 * sstep(Y(f, .08), Y(f, 0), P[:, 1]))
    c = g.canvas(col, 'nylon', rough=.68); c.weave('nylon', 1.); c.fold(1., 3.)
    fr = c.front * c.tor
    c.panel(c.Y(.78) - c.y, c.tor, 1.2, k=.93)                                  # yoke
    c.seam(c.z - f.J[1, 2], c.y, c.tor * (c.ax > .1))                           # side seams
    c.seam(np.sin(c.ang + 1.2) * .05, c.ax, c.arm * (np.cos(c.ang + 1.2) > 0))  # sleeve seams
    c.zip(c.x, c.y, fr * (c.y < c.Y(.63)), '#8a867a')
    d, t = poly(c.axy, [(.09, c.Y(.12)), (.13, c.Y(.36))]); c.zip(d, t, fr * (t < .13), '#77746a', .003)
    c.rib(c.m(c.y - c.Y(.07)) * c.tor, np.arctan2(c.x, c.z) * .16); c.tint(c.m(c.y - c.Y(.07)) * c.tor, trim, .6)
    cm = c.m(.88 - c.along) * c.arm; c.rib(cm, c.ang * .04); c.tint(cm, trim, .6)
    c.stain(.5); c.wear(.6, edge=1 - ss(0, .02, c.edge)); g.hem(.01)
    g.finish(.006)
    S = surf(g); tr = fab(f, col, 'nylon'); dk = fab(f, trim, 'knit')
    collar2(f, tr, .06, .55, .014, .02, thick=.007, fold=.0)
    cuff(f, S, dk, .84, .93, .004)
    # zip pull
    p = S.on(np.array([0.]), np.array([Y(f, .6)]), 1, .004)[0]; f.box(p - (0, .012, 0), (.01, .028, .005), f.swatch('#a0a098', 'metal'), 'chest2')
    return g

def leather_jacket(f, col='#2a2422', shirt='#3a3c40'):
    tee(f, shirt); jeans(f, '#1e2026', .4); shoes(f, '#141414')
    g = shell(f, upper(f, -.04, .96, vneck=1, vw=.07, vbot=.45), pad=.012, drape=.6, fold=.005, fscale=.7,
              ease=lambda P, W: .008 * ws(W, ARMS) + .006 * ws(W, TORSO))
    c = g.canvas(col, 'leather', rough=.45); c.weave('leather'); c.fold(.9, 3.)
    fr = c.front * c.tor; th = '#4a403a'
    c.panel(c.Y(.8) - c.y, c.tor, 1.5, thread=th)
    c.seam(c.ax - (.1 + (c.y - c.Y(.5)) * .08), c.y, c.tor * (c.y < c.Y(.8)), thread=th)
    c.seam(c.x, c.y, c.back * c.tor, thread=th)
    c.zip(c.x, c.y, fr * (c.y < c.Y(.46)), '#a8a8a8')
    d, t = poly(c.xy, [(.07, c.Y(.7)), (.14, c.Y(.66))]); c.zip(d, t, fr, '#a0a0a0', .003)
    d, t = poly(c.axy, [(.08, c.Y(.14)), (.14, c.Y(.3))]); c.zip(d, t, fr, '#a0a0a0', .003)
    c.panel(c.y - c.Y(.06), c.tor, 2., thread=th)
    c.panel(.9 - c.along, c.arm, 2., thread=th)
    c.wear(.35, edge=1 - ss(0, .015, c.edge)); g.hem(.012, th)
    g.finish(.007)
    S = surf(g); tr = fab(f, col, 'leather', rough=.45)
    collar2(f, tr, .075, .6, .016, .022, thick=.008)
    cuff(f, S, tr, .86, .95, .005)
    return g

# ------------------------------------------------------------------ Molly
def molly_jacket(f):
    """Bulky matte black jacket over a grey armoured pullover, and glove-leather jeans."""
    # the grey pullover in the opening of the jacket
    inner = ((f.ax < .075) & (f.z > 0) & (f.y > Y(f, .35)) & (f.r_arm < .3)).astype(np.float32)
    src = f.bimg0; reddish = ss(.1, .16, src[..., 0] - src[..., 1]) * (lum(src) > .2)
    inner = blur(np.maximum(inner * reddish, f.bskin * (f.r_arm + f.r_hand < .3) * (f.y < f.nk + .02)) , 1.5)
    inner = np.clip(inner + f.bskin * inner.clip(0, 1), 0, 1)
    c = redress(f, f.top * (1 - inner), '#1d1d20', 'canvas', keep=.9, fold=.6, wear=.15, flatn=1., rough=.92); done(c)
    c = redress(f, inner, '#4a4c50', 'knit', keep=.4, fold=.3); done(c)
    c = redress(f, f.legs, '#19191c', 'leather', keep=.8, fold=.5, region='legs', flatn=.8, rough=.36)
    c.seam(c.z - f.J[19, 2], c.y, ((c.ax - f.J[18, 0]) > .03) * c.leg, stitch=False); done(c)
    shoes(f, '#121214')
    # bulk the jacket out
    b = f.body; idx, inv = weld(b.P, 4000); V = b.P[idx]; F = inv[b.F]; A = adjacency(len(V), F); W = b.W[idx]
    px = np.clip((b.UV[:, 0] * f.S).astype(int), 0, f.S - 1); py = np.clip(((1 - b.UV[:, 1]) * f.S).astype(int), 0, f.S - 1)
    top = np.zeros(len(V)); top[inv] = f.top[py, px]
    amt = relax(top[:, None], A, 6, .5)[:, 0] * (1 - sstep(.85, 1, along(f, V))) * sstep(f.nk + .03, f.nk - .05, V[:, 1])
    N = norm(relax(vnormals(V, F), A, 3, .5))
    h = folds(f, V, np.clip(ws(W, ARMS), 0, 1), np.zeros(len(V)), 1, 3, .6)
    off = amt * (.016 + .012 * ws(W, ARMS) + .004 * h)
    b.P = b.P + (N * off[:, None])[inv]

# ------------------------------------------------------------------ Maelcum
def torn_vest(f, col='#3c5a36'):
    jeans(f, '#46505e', .5, '#8a7458')
    shoes(f, '#6a6456', 'canvas', sole='#a02a20')
    # bare arms and a worn vest beneath
    arm = ss(-.02, .02, f.along) * (f.r_arm + f.r_hand > .4)
    f.expose(np.maximum(arm, f.top * 0))
    c = redress(f, f.top, '#6e6a5c', 'knit', keep=.3, fold=.4, wear=.5, flatn=.2); done(c)
    sh = f.J[7]
    def fld(P, W):
        d = upper(f, -.06, .2, vneck=1, vw=.08, vbot=.55)(P, W)
        hole = np.hypot((np.abs(P[:, 0]) - sh[0] - .01) / .075, (P[:, 1] - sh[1] + .05) / .11) - 1   # armholes
        rag = n3(P, 60, 3) * .006
        return np.minimum(d, hole * .08 + rag)
    g = shell(f, fld, pad=.016, drape=.8, fold=.007, fscale=.7, bones=TORSO + side('ua', 'th') + ('neck',),
              ease=lambda P, W: .01 * np.ones(len(P)))
    c = g.canvas(col, 'nylon', rough=.6); c.weave('nylon', 1.2); c.fold(1., 3.5)
    fr = c.front * c.tor
    # quilted channels
    q = np.abs(((c.y - c.Y(0)) / .09) % 1 - .5); ch = (c.y < c.Y(.75)) * 1.
    c.h += (np.sqrt(np.clip((.5 - q) * 5, 0, 1)) * 3) * ch; c.seam((.5 - q) * .09, c.x, ch, stitch=False)
    c.panel(c.Y(.75) - c.y, 1., 1.5, k=.85)
    c.zip(c.x, c.y, fr * (c.y < c.Y(.56)), '#8a8a84')
    c.stain(.3); c.wear(.5, edge=1 - ss(0, .025, c.edge)); g.hem(.012)
    g.finish(.01)
    S = surf(g); tr = fab(f, col, 'nylon', rough=.6); dk = fab(f, '#2e4629', 'nylon', rough=.6)
    for sg in (1, -1): pocket(f, S, tr, sg * .1, Y(f, .2), .11, .12, flap=dk, lift=.01, puff=.01)
    pocket(f, S, tr, .09, Y(f, .6), .08, .08, flap=dk)
    collar2(f, tr, .06, .6, .016, .015, thick=.01)
    # frayed threads at the armholes
    r = f.rng; be = border(g.F); E = g.V[be].mean(1); E = E[(np.abs(E[:, 0]) > sh[0] - .08) & (E[:, 1] > sh[1] - .2)]
    for p in E[r.choice(len(E), min(40, len(E)), replace=False)] if len(E) else []:
        L = r.uniform(.01, .035); d = norm(np.array([np.sign(p[0]) * .5, -.6 + r.normal(0, .3), r.normal(0, .4)]))
        pts = np.array([p, p + d * L * .5, p + d * L + r.normal(0, .004, 3)]); f.tube(pts, [.0015, .0012, .0006], dk, S.w(pts), 3)
    return g

# ------------------------------------------------------------------ Ratz
def barman(f):
    """A strained white shirt, a loosened tie and a dark waistcoat."""
    c = redress(f, f.top, '#c9c4b4', 'cloth', keep=.9, fold=.7, wear=.3, flatn=1.)
    c.stain(.35, col=(.85, .75, .55))
    fr = c.front * c.tor
    c.panel(c.ax - .016, fr, 1.2)
    for t in (.2, .35, .5, .65, .8): c.button(c.x, c.y, 0, c.Y(t), .006, fr, '#e0dccf')
    c.panel(rrect(c.x, c.y, .1, c.Y(.68), .1, .11, .01), fr, 1.)
    done(c)
    c = redress(f, f.legs, '#2b2927', 'cloth', keep=.8, fold=.6, wear=.4, region='legs', flatn=.8); done(c)
    shoes(f)
    # the shirt's own painted tie is gone under the redress; model a new one
    sh = f.J[7]
    def fld(P, W):
        ax = np.abs(P[:, 0]); t = (P[:, 1] - f.hy) / (f.nk - f.hy)
        hem = Y(f, .02) - .05 * np.exp(-((ax - .07) / .06) ** 2) * (P[:, 2] > 0)
        d = P[:, 1] - hem
        hole = (np.hypot((ax - sh[0] - .02) / .1, (P[:, 1] - sh[1] + .06) / .14) - 1) * .1
        front = P[:, 2] > f.J[2, 2]
        v = np.where(front, ax - np.maximum(t - .5, 0) * .26 + (t < .5) * 1., 1.)
        v = np.where(front & (t < .12), np.minimum(v, ax - (.12 - t) * .3), v)
        return np.minimum(np.minimum(d, hole), v)
    g = shell(f, fld, pad=.012, smooth=10, fold=.003, fscale=.7, bones=TORSO + ('neck',) + side('ua'), hide=.06)
    c = g.canvas('#3b3230', 'cloth'); c.weave('tweed', .5); c.fold(.6, 2.)
    pin = ss(.85, 1, np.sin(c.x * 2 * PI / .018 + c.z * 20)) * c.front; c.shade(pin, 1.25)
    c.tint(c.back * c.tor, '#3a2a2a', .8); c.r = mix(c.r, .6, c.back * c.tor)   # satin back
    fr = c.front * c.tor
    c.seam(c.x, c.y, fr * (c.y < c.Y(.5)), stitch=False)
    for t in (.14, .23, .32, .41, .48): c.button(c.x, c.y, .012, c.Y(t), .008, fr, '#8a7a58')
    d, t = poly(c.axy, [(.07, c.Y(.2)), (.16, c.Y(.23))]); c.panel(d - .008, fr, 1.5, k=.8, stitch=False)
    c.wear(.3, edge=1 - ss(0, .015, c.edge)); g.hem(.008)
    g.finish(.006)
    S = surf(f.body); G = surf(g)
    tie(f, S, '#5a2a2c', '#8a7a58', Y(f, .9), Y(f, .47), .032)
    # a watch chain
    gold = f.swatch('#c0a050', 'metal'); u = np.linspace(0, 1, 16)
    piping(f, G, gold, np.c_[.012 + u * .13, Y(f, .32) - np.sin(u * PI) * .05 - u * .05], .0025, off=.004)

def tie(f, S, col, col2, top, bot, w=.04):
    n = 256; yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n
    st = ss(.8, .9, np.sin((xx * .5 + yy * 3) * 2 * PI * 3)) ; c = mix(np.ones((n, n, 3), np.float32) * hexc(col), np.ones((n, n, 3), np.float32) * hexc(col2), st * .5)
    sw = dict(c=c, n=h2n(noise(n, n, 1, 3), .2), r=.45, kind='silk', big=False, i=len(f.swatches)); f.swatches.append(sw)
    v, u = np.meshgrid(np.linspace(0, 1, 16), np.linspace(-1, 1, 5), indexing='ij')
    half = (.014 + (w - .014) * v ** .8) * np.where(v > .9, (1 - v) / .1 * .9 + .1, 1)
    x = u * half + .012 * v; y = top + (bot - top) * v
    G = S.on(x, y, 1, .008); G[..., 2] = ndimage.maximum_filter1d(G[..., 2], 3, axis=0); G[..., 2] += .004 * (1 - u ** 2)
    f.grid(G, sw, S.w(G), out=np.array([0, (top + bot) / 2, -1.]))
    k = S.on(np.array([0.]), np.array([top + .01]), 1, .012)[0]
    f.blob3(k, (.02, .022, .013), sw, 'chest2', shape=lambda th, ph: 1 - .3 * np.cos(th) * -1)

# ------------------------------------------------------------------ Linda
def fatigues(f, col='#5d7290', trim='#3e4c60'):
    m = np.clip(f.top + f.legs, 0, 1)
    f.r_low = ((f.y < f.hy) & (f.r_arm < .5)).astype(np.float32)
    c = redress(f, m, col, 'canvas', keep=.25, weave='ripstop', fold=.9, wear=.4, region='both', flatn=.9, depth=3)
    # the source's reflective bands become darker reinforcement
    src = f.bimg0; pale = blur(((src.min(-1) > .55) & (m > .5)).astype(np.float32), 1.5)
    darkp = blur(((lum(src) < .2) & (m > .5)).astype(np.float32), 1.5)
    c.tint(pale * .35, trim); c.h += pale * 1.; c.tint(darkp * .7, '#2c3038')
    fr = c.front * (1 - c.arm)
    c.zip(c.x, c.y, fr * (c.y > f.hy - .08), '#a0a4a8', .004, tape=trim)
    c.seam(c.Y(.8) - c.y, c.x, c.tor, thread='#a8b4c4')
    c.seam(c.z - f.J[19, 2], c.y, ((c.ax - f.J[18, 0]) > .03) * c.leg, thread='#a8b4c4')
    for sg in (1, -1):
        c.panel(rrect(c.x, c.y, sg * .085, c.Y(.62), .09, .1, .012), fr, 1.5, thread='#a8b4c4')
        c.panel(rrect(c.x, c.y, sg * .085, c.Y(.62) + .04, .096, .03, .006), fr, 2.5, k=.9, stitch=False)
    # a mission patch on the left sleeve and a tricolour tab
    u = (c.ax - (f.J[7, 0] + .13)); v = (c.ang - .9) * .05; L = (c.x > 0) * c.arm
    pm = c.panel(np.hypot(u, v) - .03, L, 1.5, col='#1e2a4a', stitch=False); c.tint(c.m(np.abs(np.hypot(u, v) - .024) - .002) * L, '#c8b070')
    c.tint(c.m(np.hypot(u, v) - .009) * L, '#c8b070')
    R = (c.x < 0) * c.arm; tm = c.panel(rrect(u, v, 0, 0, .05, .032, .003), R, 1., col='#d8d8d0', stitch=False)
    c.tint(tm * (u < -.008), '#2a3c8a'); c.tint(tm * (u > .008), '#a83a34')
    c.panel(rrect(c.ax, c.y, f.J[19, 0], f.J[19, 1], .11, .14, .03), c.front * c.leg, 1.5, k=.85)
    done(c)
    shoes(f, '#dcdcd6', 'canvas', sole='#f0f0ec')
    S = surf(f); tr = fab(f, trim, 'canvas'); web = fab(f, '#2e3238', 'canvas')
    band_on(f, S, web, Y(f, .2), .04, .006)
    p = S.on(np.array([0.]), np.array([Y(f, .2)]), 1, .012)[0]; f.box(p, (.055, .045, .012), f.swatch('#8a8e94', 'metal'), 'spine')
    cuff(f, S, tr, .86, .97, .005)
    for sd, sg in (('L', 1), ('R', -1)):
        pocket(f, S, fab(f, col, 'canvas', 'ripstop'), sg * (f.J[18, 0] + .02), f.hy - .24, .1, .13, flap=tr, lift=.008, puff=.008)

def scarf_band(f, col='#2c3a5c', col2='#c8b48a'):
    """A folded silk scarf knotted around the head, printed like a circuit."""
    k = f.fk; c, R = f.hc; n = 512
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n; r = np.random.default_rng(4)
    t = np.zeros((n, n), np.uint8); st = 16
    for _ in range(140):
        x, y = (r.integers(0, n // st, 2) * st).tolist(); pts = [(x, y)]
        for _ in range(4):
            L = int(r.integers(1, 5)) * st; d = r.integers(4)
            x, y = [(x + L, y), (x, y + L), (x + L, y + L), (x - L, y + L)][d]; pts.append((x, y))
        cv2.polylines(t, [np.array(pts, np.int32)], False, 255, 2, cv2.LINE_AA); cv2.circle(t, pts[-1], 4, 255, 2, cv2.LINE_AA); cv2.circle(t, pts[0], 3, 255, -1, cv2.LINE_AA)
    pat = t / 255.; wr = noise(n, n, (3, 30), 5)
    base = hexc(col) * (1 + wr * .12)[..., None]; cc = mix(base, hexc(col2) * (1 + wr * .1)[..., None], pat * .75)
    edge = np.maximum(1 - ss(.06, .08, yy), ss(.92, .94, yy)); cc = mix(cc, np.ones_like(cc) * hexc('#8a3a34'), edge * .8)
    sw = dict(c=cc.astype(np.float32), n=h2n(wr * 2 + pat * .3, 1.5), r=.5, kind='silk', big=True, i=len(f.swatches)); f.swatches.append(sw)
    # measure the head (and hair) around the line of the band
    P = f._dense(f.skull, 6); cz = c[2]
    a = np.linspace(-PI, PI, 73); rows = 9; G = np.zeros((rows, 73, 3))
    pa = np.arctan2(P[:, 0], P[:, 2] - cz); pr = np.hypot(P[:, 0], P[:, 2] - cz)
    yc = f.eye[1] + (.062 - .05 * (1 - np.cos(a)) / 2) * k
    rad = np.zeros((rows, 73))
    for i in range(rows):
        v = i / (rows - 1) - .5
        for j in range(73):
            m = (np.abs(np.angle(np.exp(1j * (pa - a[j])))) < .12) & (np.abs(P[:, 1] - (yc[j] + v * .034)) < .008)
            rad[i, j] = pr[m].max() if m.any() else .07
    rad = ndimage.gaussian_filter(ndimage.maximum_filter(rad, (3, 3), mode='wrap'), (1, 1.5), mode='wrap')
    for i in range(rows):
        v = i / (rows - 1); e = np.sin(v * PI)
        rr = rad[i] + .001 + .006 * e ** .6 + .0015 * np.sin(v * PI * 5 + a * 3) * e - .004 * (1 - e) ** 4
        G[i] = np.c_[np.sin(a) * rr, yc + (v - .5) * .036 * (1 - .25 * (np.cos(a) < -.8)), cz + np.cos(a) * rr]
    vv, uu = np.mgrid[0:rows, 0:73]; f.grid(G, sw, 'head', closed=True, uv=np.stack([uu / 72, vv / (rows - 1)], -1), out=c)
    back = G[rows // 2, 0]
    f.blob3(back + (0, 0, -.008), (.018, .015, .013), sw, shape=lambda th, ph: 1 + .12 * np.sin(ph * 3 + th * 4))
    from gear import hair_w
    for sg, L in ((1, .13), (-1, .1)):
        pts = spline([back + (0, 0, -.01), back + (sg * .02, -.03, -.03), back + (sg * .035, -L * .6, -.035), back + (sg * .03, -L, -.03)], 10)
        w = np.linspace(.008, .02, 10); w[-1] = .004
        sd = norm(np.array([1, 0, .3 * sg])); tw = np.linspace(0, 1, 10)[:, None]
        Gt = np.stack([pts - sd * w[:, None], pts + np.array([0, 0, -.005]) * (1 - tw * .5), pts + sd * w[:, None]], 1)
        f.grid(Gt, sw, hair_w(f, Gt), out=c)

# ------------------------------------------------------------------ robes
def shawl(f, S, sw, bot=.45, w=.05, lift=.012, spread=.075, wrapx=0.):
    """A rolled shawl collar running from behind the neck down both fronts."""
    c, rx, rz = neck_ring(f); yb = Y(f, bot); yt = f.nk - .01
    def side_(sg):
        t = np.linspace(0, 1, 14); x = sg * (spread * (1 - t) ** 1.3 + .004) + wrapx * t; y = yt + (yb - yt) * t
        P = S.on(x, y, 1, lift); P[:, 2] = ndimage.uniform_filter1d(P[:, 2], 3, mode='nearest'); return P
    L, R = side_(1)[::-1], side_(-1)
    a = np.linspace(1.3, 2 * PI - 1.3, 12); back = np.c_[np.sin(a) * (rx + .035), c[1] - .01 + .0 * a, c[2] + np.cos(a) * (rz + .035)]
    P = spline(np.vstack([L[:-2], back, R[2:]]), 60); P = ndimage.gaussian_filter1d(P, 2, axis=0, mode='nearest')
    t = np.linspace(-1, 1, 60); prof = np.clip(1 - np.abs(t) ** 3, .15, 1)
    # cross-section: a flattened roll lying on the chest
    out = norm(np.c_[P[:, 0] * .5, np.zeros(60) + .15, P[:, 2] - c[2]]); d = norm(np.gradient(P, axis=0)); sd = norm(np.cross(d, out)); out = norm(np.cross(sd, d))
    ang = np.linspace(-.3, PI + .3, 9)
    G = P[:, None] + sd[:, None] * (np.cos(ang)[None, :, None] * (w * prof)[:, None, None]) + out[:, None] * (np.sin(ang)[None, :, None] * (.01 * prof + .003)[:, None, None])
    W = S.w(G); return f.grid(G, sw, W, out=np.array([0, f.nk - .3, c[2] - .05]), reg=1)

def quilted(f, col, kind='silk'):
    n = 256; yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n
    P = np.dstack([xx * .25, yy * .25, xx * 0]); c = Cloth(f, P, np.dstack([xx * 0, xx * 0, xx * 0 + 1]), xx * 0, xx * 0, col, kind, px=.001)
    c.weave(kind); c.quilt(np.ones_like(xx), xx * .25, yy * .25, .035)
    sw = dict(c=np.clip(c.c * c.ao[..., None], 0, 1).astype(np.float32), n=c.normals(), r=c.r, kind=kind, big=True, i=len(f.swatches)); f.swatches.append(sw); return sw

def robe(f, col, kind='silk', weave=None, trim=None, sash=None, under='#2a2224', bot=.22, flare=.1, loose=.02, quilt=False, hood=False, follow=.9, pipe=None):
    trim = trim or col; sash = sash or trim; weave = weave or kind
    c = redress(f, np.clip(f.top + f.legs, 0, 1), under, 'cloth', keep=.1, fold=.5, region='both', flatn=.1); done(c)
    c = redress(f, f.legs, tuple(hexc(col) * .7), kind, keep=.4, fold=.5, region='legs'); done(c)
    g = shell(f, upper(f, .12, .93, vneck=1, vw=.06, vbot=.62), pad=loose, drape=1., fold=.008, fscale=.6, smooth=16,
              ease=lambda P, W: ws(W, ARMS) * (.012 + .03 * sstep(.3, .95, along(f, P))))
    # wide sleeves hang below the forearm
    hang = ws(g.W, ARMS) * sstep(.3, .95, along(f, g.V)); g.V = g.V + np.c_[0 * hang, -hang * .02, -hang * .025]
    c = g.canvas(col, kind); c.weave(weave); c.fold(1., 4., scale=.8)
    cm = c.m(.74 - c.along) * c.arm
    c.tint(cm, trim, .9)
    if quilt: c.quilt(cm, c.ax, c.ang * .06, .035)
    c.seam((c.along - .74) * .5, c.ang * .06, c.arm, stitch=False)
    if pipe: c.tint(c.m(np.abs(c.along - .74) * .5 - .004) * c.arm, pipe)
    d, t = poly(c.xy, [(0, c.Y(.62)), (.06, c.Y(.1))]); c.seam(d, t, c.front * c.tor, stitch=False)
    g.hem(.012); g.finish(.008)
    G, W = drape(f, Y(f, .24), bot * f.k, flare, .012, 0., 24, 72, 45, 4. if kind == 'silk' else 8., .4, .012, follow, over=[g], seed=f.seed)
    sk = grid_garment(f, G, W, True)
    c = sk.canvas(col, kind); c.weave(weave); c.fold(.5, 3., scale=.7)
    cz = G[..., 2].mean(); a = np.arctan2(c.x, c.z - cz)
    lap = (a - (.15 + (Y(f, .2) - c.y) * .25)) * .2; c.seam(lap, c.y, (c.z > cz) * 1., stitch=False); c.shade(c.m(np.abs(lap + .02) - .02) * (c.z > cz), .92)
    if pipe: c.tint(c.m(np.abs(lap) - .004) * (c.z > cz), pipe)
    hm = c.m(c.y - (bot * f.k + .07)); c.tint(hm * (c.y < Y(f, 0)), trim, .8)
    if quilt: c.quilt(hm, a * .25, c.y, .035)
    sk.hem(.015); sk.finish(.008)
    # hide the legs the robe covers down to the knee
    tc = f.body.P[f.body.F].mean(1); f.keep &= ~((tc[:, 1] < Y(f, .15)) & (tc[:, 1] > max(f.J[19, 1] - .1, bot * f.k + .15)) & (np.abs(tc[:, 0]) < .3))
    S = surf(g); K = surf(sk)
    tsw = quilted(f, trim, kind) if quilt else fab(f, trim, kind, weave, True)
    shawl(f, S, tsw, .5, .04, .012, .085)
    ssw = fab(f, sash, kind, weave)
    both = Surf(np.vstack([g.V, sk.V]), np.vstack([g.F, sk.F + len(g.V)]), np.vstack([g.W, sk.W]))
    yb = Y(f, .24); band_on(f, both, ssw, yb, .05, .012)
    p = both.on(np.array([.07]), np.array([yb]), 1, .025)[0]
    f.blob3(p, (.03, .028, .02), ssw, 'spine', shape=lambda th, ph: 1 + .1 * np.sin(ph * 4))
    for dx, L in ((-.01, .3), (.03, .24)):
        v, u = np.meshgrid(np.linspace(0, 1, 12), np.linspace(-1, 1, 4), indexing='ij')
        Q = K.on(p[0] + dx + u * .022 + v * dx, yb - v * L, 1, .012); Q[..., 2] = ndimage.maximum_filter1d(Q[..., 2], 5, axis=0) + .004
        Q[0, :, 2] = p[2]; f.grid(Q, ssw, K.w(Q), out=np.array([0, yb - .1, -1.]))
    if hood:
        hs = fab(f, col, kind, weave, True); c0, rx, rz = neck_ring(f)
        # a hood lying in folds on the upper back
        v, u = np.meshgrid(np.linspace(0, 1, 14), np.linspace(-1, 1, 21), indexing='ij')
        wdt = .13 * (1 - v ** 2 * .75); x = u * wdt; y = f.nk + .0 - v * .26
        Q = S.on(x, np.minimum(y, f.nk - .03), -1, 0); Q[..., 1] = y
        bulge = (.015 + .05 * np.sin(np.clip(v * 1.1, 0, 1) * PI) ** .8) * np.sqrt(np.clip(1 - u ** 2, 0, 1)) + .006 * np.sin(u * 9 + v * 3) * (1 - u ** 2)
        Q[..., 2] = ndimage.uniform_filter(Q[..., 2], 3, mode='nearest') - bulge
        Q[-1, :, 2] += .01
        W = np.zeros(Q.shape[:2] + (NB,)); W[..., 3] = 1
        f.grid(Q, hs, W, out=np.array([0, f.nk - .1, .5]), reg=1)
    return g

# ------------------------------------------------------------------ Ratz's arm, modelled in Blender
def _prim(kind, c, size, R=None, n=16):
    """Closed primitive for Blender to bevel. size: full extents; cylinders run along x."""
    c = np.asarray(c, float); R = np.eye(3) if R is None else R
    if kind == 'box':
        V = np.array([[x, y, z] for x in (-.5, .5) for y in (-.5, .5) for z in (-.5, .5)]) * size
        F = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]])
    else:
        L, r0, r1 = size; a = np.linspace(0, 2 * PI, n, endpoint=False); sq = 1.
        ring0 = np.c_[np.full(n, -L / 2), np.cos(a) * r0, np.sin(a) * r0]; ring1 = np.c_[np.full(n, L / 2), np.cos(a) * r1, np.sin(a) * r1]
        V = np.vstack([ring0, ring1, [[-L / 2, 0, 0], [L / 2, 0, 0]]]); i = np.arange(n); j = (i + 1) % n
        F = np.vstack([np.c_[i, j, j + n], np.c_[i, j + n, i + n], np.c_[j, i, np.full(n, 2 * n)], np.c_[i + n, j + n, np.full(n, 2 * n + 1)]])
    return V @ R.T + c, F

def hard(f, prims, sw, bone, bev=.003, cuts=(), seg=2):
    """Bevel a set of primitives in Blender and bind the result to one bone."""
    import bl
    def join(ps):
        V, F, o = [], [], 0
        for v, fc in ps: V.append(v); F.append(fc + o); o += len(v)
        return np.concatenate(V).astype(np.float32), np.concatenate(F).astype(np.int32)
    mods = [('bool', 'DIFFERENCE', join([c])) for c in cuts] + [('bevel', bev, seg)]
    V, F = bl.call('mods', mesh=join(prims), mods=mods); V = V.astype(float); F = F.astype(np.int64)
    # split normals at hard edges
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); area = np.linalg.norm(fn, axis=1); fn = fn / (area[:, None] + 1e-12)
    P, N, key = [], [], {}
    acc = {}
    for t in range(len(F)):
        for i in F[t]: acc.setdefault(i, []).append(t)
    out = np.zeros_like(F)
    for t in range(len(F)):
        for j in range(3):
            i = F[t, j]; nb = np.array(acc[i]); ok = nb[fn[nb] @ fn[t] > .7]; n = norm((fn[ok] * area[ok, None]).sum(0))
            kk = (i, *np.round(n * 20).astype(int))
            if kk not in key: key[kk] = len(P); P.append(V[i]); N.append(n)
            out[t, j] = key[kk]
    P, N = np.array(P), np.array(N)
    uv = np.c_[(P[:, 0] * 7 + P[:, 1] * 3) % 1, (P[:, 2] * 7 + P[:, 1] * 5) % 1]
    uv = .5 + .45 * np.sin(uv * PI)
    return f.add(Mesh(P, N, uv, onehot(bone, len(P)), out, w=np.arange(len(P))), sw)

def grubby(f, col, kind='gloss', rough=.4):
    n = 256; a = noise(n, n, 10, 3); b = noise(n, n, 2, 4); s = noise(n, n, (.6, 14), 5)
    c = hexc(col) * (1 + a * .05)[..., None]; c = mix(c, c * np.array([.6, .5, .42], np.float32), ss(.8, 2.2, a + b * .3) * .4)
    scr = ss(2., 2.6, s); c = c + scr[..., None] * .08
    sw = dict(c=np.clip(c, 0, 1).astype(np.float32), n=h2n(b * .1 - scr, .5), r=np.clip(rough + a * .08 + scr * .1, .1, 1), kind=kind, big=True, i=len(f.swatches)); f.swatches.append(sw); return sw

def prosthesis(f, s_='R'):
    """An old military manipulator cased in grubby pink plastic."""
    sg = -1 if s_ == 'R' else 1; A, H = f.J[B['fa' + s_]], f.J[B['hand' + s_]]
    pink = grubby(f, '#d09c96'); pink2 = grubby(f, '#bc8a85', rough=.5); dk = f.swatch('#34353a', 'metal', rough=.45); st = f.swatch('#9a9ea4', 'metal', rough=.3)
    rub = f.swatch('#1e1e20', 'rubber'); lamp = f.swatch('#ff4020', 'glow')
    bones = ('fa' + s_, 'twist' + s_) + tuple(b for b in HANDS if b.endswith(s_))
    tw = f.body.W[f.body.F].mean(1); tc = f.body.P[f.body.F].mean(1)
    f.keep &= ~((ws(tw, bones) > .5) & (np.abs(tc[:, 0]) > abs(A[0]) + .04))
    d = H - A; L = np.linalg.norm(d); d = d / L
    X = d; Z = norm(np.cross(X, (0, 1., 0))) * (1 if sg > 0 else -1); Z = norm(np.array([0, 0, 1.]) - X * X[2]); Yv = np.array([0, 1., 0]); Yv = norm(Yv - X * X[1])
    M = np.stack([X, Yv, Z], 1)   # local x along the arm, y up (back of hand), z forward (thumb side)
    flipw = np.linalg.det(M) < 0
    def at(x, y=0, z=0): return A + M @ np.array([x, y, z])
    def P_(kind, c, size, R=None, n=16):
        V, F = _prim(kind, c, size, R, n); V = V @ M.T + A
        return V, (F[:, ::-1] if flipw else F)
    box = lambda c, s, R=None: P_('box', c, s, R); cyl = lambda c, L_, r0, r1=None, R=None, n=16: P_('cyl', c, (L_, r0, r1 or r0), R, n)
    RZ = axis_rot([0, 1, 0], PI / 2); RY = axis_rot([0, 0, 1], PI / 2)
    fa, tw_, ha = 'fa' + s_, 'twist' + s_, 'hand' + s_
    # rolled shirt sleeve
    S = surf(f.body); cuff(f, S, fab(f, '#c4bfae', 'cloth'), -.2, .12, .012, sides=s_, bulge=.008, prof=((0, 0), (.1, .014), (.35, .02), (.5, .015), (.7, .021), (.95, .014), (1, -.01)))
    # elbow hinge
    hard(f, [cyl((.03, 0, 0), .1, .04, R=RZ, n=20)], dk, fa, .004)
    hard(f, [cyl((.03, 0, z), .012, .026, R=RZ) for z in (-.054, .054)], st, fa, .002)
    # upper casing with vents
    vents = [box((.1 + i * .016, .05, 0), (.007, .03, .05)) for i in range(4)]
    hard(f, [cyl((.115, 0, 0), .11, .056, .05, n=24)], pink, fa, .006, vents)
    hard(f, [cyl((.115, 0, 0), .1, .046, .044, n=12)], dk, fa, .001)
    hard(f, [cyl((.062, 0, 0), .014, .059, n=20), cyl((.172, 0, 0), .012, .052, n=20)], st, fa, .002)
    # exposed chassis: rods and pistons
    hard(f, [cyl((L * .78, 0, 0), L * .4, .022, n=12)], dk, tw_, .002)
    hard(f, [cyl((L * .78, y, z), L * .36, .007, n=8) for y, z in ((.03, .022), (.03, -.022), (-.03, 0))], st, tw_, .001)
    hard(f, [cyl((L * .7, y, z), .05, .012, n=10) for y, z in ((.03, .022), (.03, -.022), (-.03, 0))], dk, tw_, .002)
    # a partial lower shell
    hard(f, [cyl((L * .86, 0, 0), .06, .046, .04, n=24)], pink2, tw_, .005, [box((L * .86, -.04, 0), (.08, .05, .05))])
    for z in (-.03, .03):
        pts = spline([at(.16, -.03, z), at(L * .75, -.05, z * 1.2), at(L * .95, -.025, z * .6)], 10)
        f.tube(pts, .005, rub, np.vstack([onehot(fa)] * 3 + [onehot(tw_)] * 7), 6)
    f.box(at(.14, .0, .052), (.02, .01, .006), lamp, fa, M)
    # wrist and palm
    hard(f, [cyl((L, 0, 0), .03, .03, n=16)], rub, ha, .004)
    hard(f, [box((L + .055, 0, 0), (.075, .04, .092))], pink, ha, .01)
    hard(f, [box((L + .055, .021, 0), (.045, .006, .06))], st, ha, .002)
    hard(f, [cyl((L + .095, 0, 0), .1, .013, R=RZ, n=10)], dk, ha, .002)
    # three jointed fingers and an opposed thumb
    k1, k2 = L + .095, L + .15
    f.J[B['fing' + s_]] = at(k1); f.J[B['fing2' + s_]] = at(k2); f.J[B['idx' + s_]] = at(k1); f.J[B['idx2' + s_]] = at(k2)
    zs = (-.032, 0, .032)
    hard(f, [box(((k1 + k2) / 2, 0, z), (.05, .02, .022)) for z in zs], pink2, 'fing' + s_, .005)
    hard(f, [cyl((k2, 0, z), .026, .011, R=RZ, n=10) for z in zs], dk, 'fing' + s_, .001)
    hard(f, [box((k2 + .025, -.002, z), (.045, .016, .018)) for z in zs], st, 'fing2' + s_, .005)
    hard(f, [box((k2 + .03, -.011, z), (.03, .005, .014)) for z in zs], rub, 'fing2' + s_, .001)
    Rt = axis_rot([0, 1, 0], -.7) @ axis_rot([0, 0, 1], -.4)
    hard(f, [box((L + .06, -.02, .065), (.06, .02, .022), Rt)], pink2, ha, .005)
    hard(f, [box((L + .095, -.04, .085), (.04, .016, .018), axis_rot([0, 1, 0], -.3) @ axis_rot([0, 0, 1], -.4))], st, ha, .004)

# ------------------------------------------------------------------ clothes that keep their own cut
def enrich(f, mask=None, fold=.5, wear=.3, weave='cloth', depth=2., amt=.6, stain=0.):
    """Add folds, weave and wear to clothes already painted on the body."""
    mask = np.clip(f.top + f.legs, 0, 1) if mask is None else mask
    c = Cloth(f, f.bp, f.bnrm, np.clip(f.r_arm, 0, 1), np.clip(f.r_legs, 0, 1), np.median(f.bimg[mask > .5], 0), 'cloth', f.bcov, f.bimg)
    c.r = f.brough.copy(); c.mask = mask; c.flatn = 1.
    c.weave(weave, amt); c.fold(fold, depth)
    if wear: c.wear(wear)
    if stain: c.stain(stain)
    return c

def tweed(f):
    f.dress('#6a5a44', '#3a3630', '#2a2018', tk='canvas', k=1.1, wear=.6)
    c = enrich(f, f.top, .6, .8, 'tweed', 2.5, 1., .5)
    # leather elbow patches
    e = np.hypot((c.ax - f.J[8, 0]) / 1.3, (c.ang + 2.6 + (c.ang > 1) * -2 * PI) * .05) - .045
    c.panel(e, c.arm, 2., col='#3e2c20', rough=.5, thread='#8a7050'); done(c)
    done(enrich(f, f.legs, .7, .7))

def suiting(f, col, shirt, tie_, kind='cloth', pin=None):
    f.suit(col, shirt, tie_, kind)
    c = enrich(f, np.clip(f.top + f.legs, 0, 1) * f.dyeable, .4, .1, 'cloth', 1.8, .5)
    if pin: c.shade(ss(.9, 1, np.sin((c.x + c.z * .5) * 2 * PI / .014)) * (1 - c.arm) + ss(.9, 1, np.sin(c.ang * 22)) * c.arm, pin)
    done(c)

def shift(f, col='#1e1c20'):
    """Cath's loose black shift."""
    f.r_low = (f.r_low * 0)
    c = redress(f, np.clip(f.all, 0, 1), col, 'cloth', keep=.5, fold=.6, region='both'); done(c)
    shoes(f, '#3a2a20')
    g = shell(f, lambda P, W: np.minimum(upper(f, .1, .42)(P, W), np.where(P[:, 2] > f.J[2, 2], np.hypot(P[:, 0] / .09, (P[:, 1] - f.nk - .02) / .1) - 1, 1) * .08),
              pad=.014, drape=1., fold=.006, ease=lambda P, W: .012 * ws(W, ARMS), hide=.02)
    c = g.canvas(col, 'cloth', rough=.7); c.weave('silk'); c.fold(.8, 3.); g.hem(.01); g.finish(.005)
    G, W = drape(f, Y(f, .2), f.J[19, 1] + .1, .06, .012, 0., 18, 64, 40, 4., .3, .008, .9, over=[g], seed=3)
    sk = grid_garment(f, G, W, True); c = sk.canvas(col, 'cloth', rough=.7); c.weave('silk'); c.fold(.5, 3.); sk.hem(.012); sk.finish(.005)
    tc = f.body.P[f.body.F].mean(1); f.keep &= ~((tc[:, 1] < Y(f, .15)) & (tc[:, 1] > f.J[19, 1] + .2) & (np.abs(tc[:, 0]) < .3))
    # a small leather purse on a thong
    S = surf(g); lea = fab(f, '#5a3a26', 'leather'); c0, rx, rz = neck_ring(f)
    p = S.on(np.array([0.]), np.array([Y(f, .62)]), 1, .012)[0]
    for sg in (1, -1):
        pts = spline([p + (sg * .01, .03, 0), S.on(np.array([sg * .04]), np.array([Y(f, .85)]), 1, .006)[0], c0 + (sg * (rx + .008), .01, 0), c0 + (0, .015, -rz - .008)], 14)
        f.tube(pts, .002, lea, 'chest2', 4)
    f.box(p, (.045, .055, .014), lea, 'chest2', None, .4)

def seersucker(f, col='#d6d4cc', stripe='#8a9cb4', legs='#8c8e92', k=.45):
    c = redress(f, f.top, col, 'cloth', keep=.8, fold=.6, flatn=1.)
    st = ss(.2, .6, np.sin((c.x * (1 - c.arm) + c.ang * .05 * c.arm + c.z * .3) * 2 * PI / .012)); c.tint(st, stripe, k); c.h += st * .4; done(c)
    c = redress(f, f.legs, legs, 'cloth', keep=.8, fold=.6, region='legs'); done(c); shoes(f, '#d8d8d4', 'canvas')
