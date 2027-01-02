"""The knights of Far Far Away: plate, helmets and the faces under them."""
from garb import *


def worn(col='#9c9a96', rough=0.36, extra=(), **kw):
    def f(t):
        n = fbm(t.P, 7, 3, 21); g = sstep(0.05, 0.5, fbm(t.P, 16, 3, 4))
        t.mul(1 + 0.10 * n); t.tone('#5a4a3c', g * 0.35); t.rough = t.rough + g * 0.18 + 0.06 * n
        d = worley(t.P, 28, 3); t.h = t.h - sstep(0.5, 0.0, d[:, 0]) * (d[:, 2] > 0.6) * 0.0012
    kw.setdefault('p1', 0.55)
    return M('metal', col, rough, [f, trim('#c8c8c4', 0.008, 0, 'edge', rough=0.25, d=3)] + list(extra), **kw)


def plate(o, captain=False):
    k = o.k; b = o.b
    gold = metal('#c8a048', 0.32)
    rib = lambda t: (lambda g: (setattr(t, 'h', t.h + g * 0.003), t.mul(1 + 0.12 * g)))(np.exp(-(t.x / 0.012) ** 2) * (t.z > 0))
    chev = lambda t: (lambda g: (setattr(t, 'h', t.h - g * 0.002), t.mul(1 - 0.3 * g)))(np.exp(-((t.y - (o.Y(0.80) + np.abs(t.x) * 0.35)) / 0.006) ** 2) * (t.z > 0))
    st = worn(extra=[rib, chev] + ([trim('#c8a048', 0.018, 0, 'edge', rough=0.3)] if captain else []))
    sp = worn(extra=[trim('#c8a048', 0.012, 0, 'edge', rough=0.3)] if captain else [])
    ml = mail_mat('#5c5a58')
    o.top(ml, 0.1, neck=o.neck(0.0), sleeves=o.sleeve(0.95, 0.004, rows=5))
    o.legs(ml, gap=0.004, fold=0, rows=8, n=10)
    cuirass(o, st, 0.98, 0.24, 0.03, 0.014, 0.05, trim_=gold if captain else None, belly=0.018)
    lames(o, sp, 0.27, o.hip - 0.17, 3, 0.032, 0.05, trim_=gold if captain else None)
    o.belt(leather('#4a3424', 0.5), 0.27, 0.035, 0.042, buckle_=BRASS if not captain else GOLD)
    gorget(o, sp, 0.024, 0.06)
    pauldron(o, sp, 1.4 if captain else 1.3, 3, trim_=gold if captain else None)
    limb_plate(o, sp, 'arm', 0.22, 0.46, 0.016); limb_plate(o, sp, 'arm', 0.58, 0.86, 0.016, flare=0.004)
    # flared gauntlet cuff, wide toward the elbow
    u, h = b['upperarm'], b['hand']; path = np.array([lerp(u, h, t) for t in (0.80, 0.9, 1.02)])
    Gc = limb_grid(b.clay, path, 12, 0.012, 0.12, up=(0, 1, 0), cap_r=0.07, rfun=lambda t, an, r: r + 0.03 * (1 - t) ** 1.3)
    cm = limb_mesh(Gc, 0.005, (True, False)); cm.meta['norebind'] = True; o.both(cm, sp, 'forearm_l', name='gauntlet')
    cop(o, sp, 'forearm', 0.055)
    limb_plate(o, sp, 'leg', 0.22, 0.46, 0.018, arc_=(0, 2.2)); limb_plate(o, sp, 'leg', 0.56, 0.95, 0.018, bulge=0.008)
    cop(o, sp, 'shin', 0.065, (0, 0, 1))
    o.boots(top=0.15, mat=worn('#8c8a88', 0.38, [folds(0.002, 150, (0, 0.3, 1), 0.5, 1, 0.2, sharp=True)]), point=0.4)
    o.gloves(M('leather', '#3a3430', 0.55, [vary(0.15, 20), folds(0.0015, 300, (1, 0, 0), 1, 1, 0.2)], dens=0.6))
    if captain:
        o.cape(drape_mat('#7a1a20', 'velvet', extra=[lining('#3a1014'), braid_trim(GOLD, w=0.03)]), 1.1, spread=1.3, gap=0.07, width=1.05, flare=0.14)
        o.clasp(gap=0.07, y=0.88, stone='#a01828')
    return dict(body=dict(armDown=min(o.c.down, 70)))


def slits(n=3, pitch=0.026, w=0.0045, v0=0.3, v1=0.75, span=1.4):
    def f(t):
        L = t['lp']; x = np.abs(L[:, 0]); g = t['g'][:, 1]
        q = (x - 0.022) / pitch; i = np.round(q); d = np.abs(q - i) * pitch
        m = sstep(w + 0.0015, w - 0.001, d) * (i >= 0) * (i < n) * sstep(v0, v0 + 0.05, g) * sstep(v1, v1 - 0.05, g)
        t.mix('#0c0c0e', m); t.mask = np.maximum(t.mask, m); t.h = t.h - m * 0.003
    return f


def visor(fp, cl, closed, span=84):
    """Pointed visor with a chevron lower edge."""
    zc = fp.I['zc']; n, rows = 19, 7; az = np.linspace(-span, span, n); f = 1 - np.abs(az) / span; G = []
    a = np.radians(az); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    for t in np.linspace(0, 1, rows):
        if closed: top, bot = lerp(0.035, 0.05, f), lerp(-0.015, -0.14, sstep(0, 0.8, f))
        else: top, bot = lerp(0.035, 0.125, sstep(0, 0.9, f)), lerp(0.0, 0.058, sstep(0, 0.7, f)) - 0.028 * f ** 5
        y = lerp(top, bot, t)
        o = np.stack([0 * a, y, np.full(n, zc)], 1)
        r = np.maximum(cl.cast(o, d, 0.5, mode=2), 0.04)
        bulge = math.sin(math.pi * (0.2 + 0.65 * t)) if closed else math.sin(math.pi * (0.1 + 0.8 * t))
        r = r + 0.007 + (0.03 if closed else 0.02) * f ** 2.2 * bulge
        G.append(o + d * r[:, None])
    return np.array(G)


def helmet(o, closed=False, captain=False):
    fp = o.fp; zc = fp.I['zc']
    G, cl = helm_shell(fp, 0.022, -0.125, 28, 10, open_=40, brow=-0.13, flare=0.015, fwd=0.012) if closed else helm_shell(fp, 0.022, -0.11, 28, 10, open_=52, brow=0.045, flare=0.015)
    st = worn('#a09e9a', 0.34, [trim('#c8a048', 0.012, 0, 'edge', rough=0.3)] if captain else [], dens=1.2)
    o.head(shell(G, True, 0.006, (False, True), A(0, 0, zc)), st, name='helm')
    V = visor(fp, cl, closed)
    vm = shell(V, False, 0.006, (True, True), A(0, 0, zc))
    ex = [slits(3, 0.024, 0.004, 0.35, 0.8)]
    if closed:
        ex = [slits(3, 0.022, 0.004, 0.5, 0.85), lambda t: (lambda m: (t.mix('#0c0c0e', m), setattr(t, 'mask', np.maximum(t.mask, m))))(sstep(0.012, 0.008, np.abs(t['lp'][:, 1] - 0.004)) * sstep(0.075, 0.068, np.abs(t['lp'][:, 0])) * sstep(0.008, 0.014, np.abs(t['lp'][:, 0])))]
    o.head(vm, worn('#a8a49c' if not closed else '#b09a78', 0.32, ex, dens=1.6), name='visor')
    # crest and pivots
    P = cl.hit(np.tile(A(0, 0.01, zc), (12, 1)), np.array([[0, math.sin(a), math.cos(a)] for a in np.linspace(0.9, 3.3, 12)]), 0.5, mode=2)
    crest = sweep(P, np.stack([np.full(12, 0.006), 0.012 * np.sin(np.linspace(0.3, 2.9, 12)) + 0.002], 1), 4, up=norm(P - A(0, 0.01, zc)), capn=1)
    piv = both(gem(V[3, -2] + A(0.006, 0, 0), (1, 0, 0), 0.015, (1, 0.5, 1)))
    o.head(merge([crest, piv]), metal('#c8a048', 0.3) if captain else st, name='crest')
    if captain:
        top = P[4]; path = curve([top, top + A(0, 0.08, -0.02), top + A(0, 0.10, -0.12), top + A(0, 0.02, -0.22), top + A(0, -0.10, -0.25)], 12)
        ms = [feather(path + A(dx, -abs(dx), 0), 0.035, 10, up=(1, 0, 0)) for dx in (-0.02, 0, 0.02)]
        m = to_world(fp, merge(ms)); dangle(o.c, m, fp.W(path[[0, 4, 8, 11]]), 'head', 'plume', 'plume', col=0)
        o.add(m, plume_mat('#a01c24'), name='plume')


c = man().pack('guards', 1024)
c.part('plate', plate)
c.part('captain', lambda o: plate(o, True))
c.wear('helm', helmet)
c.wear('closed', lambda o: helmet(o, True))
c.wear('crest', lambda o: helmet(o, False, True))
c.head('g1', FACES_M['round'], ears=0, line=None, skin=dict(blushA=0.45, noseA=1.0))
c.head('g2', FACES_M['long'], ears=0, line=None, extra=lambda fp, o: moustache(fp, 1.3, 0.007, 0.012, fat=1.2))
c.head('g3', FACES_M['brute'], ears=0, line=None, skin=dict(stubble=True, stubbleA=0.3), brows=dict(w=0.005))
c.head('g4', D(FACES_M['broad'], dict(nz=0.03, ntip=0.016)), ears=0, line=None, skin=dict(stubble=True, stubbleA=0.15))
c.head('cap', D(FACES_M['square'], dict(bags=0.8, fold=1.0, jowl=0.6)), ears=0, line=None, age=0.7, brows=dict(w=0.005, tilt=0.003), extra=lambda fp, o: moustache(fp, 1.5, 0.008, 0.006, curl_=0.01, fat=1.4, point=0.3))
c.emit()
