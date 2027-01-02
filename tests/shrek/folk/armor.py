"""Guards, knights and the Captain: plate armour, helmets and heraldry."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *

STEEL, MAILC, BRASS = '#b4b8be', '#8a8e94', '#b8963e'


def steel(m, c=STEEL, seed=0, k=1.0):
    """Paint plate with grime, scuffs and brighter worn edges."""
    paint(m, c, 'metal')
    nz = noise(m.v / k * 7 + seed, 3); m.shade(0.95 + 0.08 * nz)
    m.tint('#6a5a48', sstep(0.15, 0.5, noise(m.v / k * 11 + seed + 5, 2)) * 0.25)
    o = m.meta.get('open')
    if o is not None:
        d = edge_dist(o); t = Mesh(m.v, m.f); src = Mesh(o.v, o.f, e=d); t.transfer(src, 1, what=('a',))
        m.tint('#d8dce0', sstep(0.015 * k, 0.0, t['e']) * 0.5)
    return m


def plate(f, m, c=STEEL, bone=None, share=0.7):
    steel(m, c, len(f.G.parts), f.k)
    if bone: m.blend(bone, share)
    return m


def cuirass(f, c=STEEL, off=0.03, ridge=0.012, lo=0.25):
    B, k, G = f.B, f.k, f.G
    # a smoothed, fuller torso for the breastplate
    s = Sculpt(B.h, k=0.06 * k)
    secs = B.torso_secs(off * k)
    s.loft(secs[1:6], per=5, cap=(0.3, 0.5))
    L = B.shoulder - B.hip
    s.ell((0, B.hip + 0.66 * L, B.chest[1] * 0.3), (B.chest[0] * 0.98 + off * k, L * 0.32, B.chest[1] * 0.72 + off * k + B.pec * 0.5), k=0.1 * k)
    if B.gut: s.ell((0, B.hip + 0.35 * L, B.belly[1] * 0.4), (B.belly[0] + off * k, L * 0.35, B.belly[1] * 0.65 + B.gut + off * k), k=0.08 * k)
    s.cone((0, B.hip + 0.9 * L, B.chest[1] * 0.8 + off * k), (0, B.hip + 0.3 * L, B.belly[1] + B.gut + off * k), ridge * k * 1.5, ridge * k, k=0.05 * k)
    f.cuirass = s
    y0, y1 = f.y(1.02), f.y(lo)
    m = G.drape(y0, y1, rows=int(16 * f.res) + 4, n=48, off=0.0, hang=False, sc=s, th=0.008 * k, shape=lambda T, t: -0.03 * k * sstep(0.15, 0, t))
    # cut armholes by lowering the sides
    a = np.abs(np.sin(np.arctan2(m.v[:, 0], m.v[:, 2])))
    for q in (m, m.meta['open']):
        a = np.abs(np.sin(np.arctan2(q.v[:, 0], q.v[:, 2])))
        q.v[:, 1] -= 0.13 * k * sstep(0.75, 1.0, a) * sstep(0.45, 0.0, q['t'])
    m.meta['grid'] = G.last['P']
    tmp = Mesh(m.v, m.f); src = G.skin.take(np.where(G.limb() < 0.2)[0], np.zeros((0, 3), int)); tmp.transfer(src, 8, what=('w',)); m.w = tmp.w
    m.blend('chest', 0.4)
    steel(m, c, 3, k)
    return m


def fauld(f, c=STEEL, n=3, top=0.3, drop=0.07, off=0.035, flare=0.012):
    k = f.k; y = f.y(top); out = []
    for i in range(n):
        y0 = y - i * drop * k * 0.85; y1 = y0 - drop * k * 1.15
        m = f.G.drape(y0, y1, rows=3, n=44, off=(off + i * 0.004) * k, flare=lambda t: flare * k * t, hang=0.6, th=0.007 * k)
        leg_skirt(m, f.B, f.B.hip + 0.1 * k, f.B.hip - 0.3 * k, 0.6)
        out.append(plate(f, m, c))
    return out


def pauldron(f, c=STEEL, s=1.0, lames=3):
    B, k = f.B, f.k * s; a = B.J['arm']; r = B.delt * 1.15 + 0.02 * k
    parts = []; T0, S0, R0 = a + A([0.025, 0.0, 0]) * k, A([1.25, 0.9, 1.15]), (0, 0, -40)
    dome = lathe([(r * math.cos(t), r * 0.85 * math.sin(t)) for t in np.linspace(-0.15, 1.5707, 7)], 18)
    dome.tf(R0, T0, S0); dome = hem(dome, 0.008 * k, 0.02 * k); dome.meta['open'] = dome
    dome.bind({'armL': 0.6, 'clavL': 0.4}); parts.append(dome)
    for i in range(lames):
        x0 = a[0] + r * 0.8 + i * 0.04 * k; rr = B.uar[0] + 0.03 * k - i * 0.005 * k
        th = np.linspace(-1.9, 1.9, 12); xs = np.array([0, 0.03, 0.06]) * k
        P = np.array([[np.array([x0 + x, a[1] + math.cos(t) * (rr + x * 0.25), a[2] + math.sin(t) * (rr + x * 0.25)]) for t in th] for x in xs])
        m = grid(P); m.outward(a + [x0 - a[0], 0, 0]); m = hem(m, 0.006 * k, 0.01 * k); m.bind('armL'); parts.append(m)
    rim = sweep(np.array([T0 + rot(*R0) @ (A([r * math.cos(-0.15) * math.sin(t), r * 0.85 * math.sin(-0.15), r * math.cos(-0.15) * math.cos(t)]) * S0) for t in np.arange(18) / 18 * TAU]), 0.006 * k, 5, closed=True)
    rim.bind({'armL': 0.6, 'clavL': 0.4}); parts.append(rim)
    m = join(parts); steel(m, c, 5, f.k)
    return f.add(m.both())


def limb_plate(f, u0, u1, c=STEEL, off=0.018, flare=0.008, bone='fore'):
    k = f.k; m = f.G.sleeve(f.x(u0), f.x(u1), rows=5, n=18, off=lambda t: (off + flare * (1 - t)) * k, th=0.006 * k)
    steel(m, c, int(u0 * 10), k); return rigid(m, bone)


def rigid(m, bone, share=0.75):
    L = (m.v[:, 0] > 0).astype(float)
    m.blend(bone + 'L', L * share); m.blend(bone + 'R', (1 - L) * share); return m


def leg_plate(f, y0, y1, c=STEEL, off=0.018, flare=0.006, bone='shin'):
    k, h = f.k, f.B.hip; m = f.G.sleeve(y0 * h, y1 * h, rows=6, n=18, off=lambda t: (off + flare * (1 - t)) * k, th=0.006 * k, limb='leg')
    steel(m, c, int(y0 * 10), k); return rigid(m, bone)


def cop(f, joint, c=STEEL, s=1.0):
    """Elbow or knee guard."""
    B, k = f.B, f.k * s
    if joint == 'elbow':
        p = B.J['fore']; r = B.far[0] * 1.1 + 0.012 * k
        m = lathe([(r * math.cos(t), r * 0.6 * math.sin(t)) for t in np.linspace(0, 1.5707, 5)], 14).tf(frame((0, 0.2, -1)), p + [0, 0, -r * 0.6])
        w = {'foreL': 0.6, 'armL': 0.4}
    else:
        p = B.J['shin']; r = B.shr[0] * 1.05 + 0.012 * k
        m = lathe([(r * math.cos(t), r * 0.5 * math.sin(t)) for t in np.linspace(0, 1.5707, 5)], 14).tf(frame((0, 0, 1)), p + [0, 0, r * 0.75], (1, 1, 1.25))
        w = {'shinL': 0.6, 'thighL': 0.4}
    m = hem(m, 0.006 * k, 0.01 * k); m.bind(w); steel(m, c, 8, f.k)
    return f.add(m.both())


def gorget(f, c=STEEL):
    B, k = f.B, f.k; r = B.neckr + 0.02 * k; z = B.J['neck'][2]
    m = rev([(r + 0.07 * k, -0.05 * k), (r + 0.03 * k, -0.02 * k), (r + 0.008 * k, 0.0), (r + 0.012 * k, 0.035 * k)], 24).move(0, B.neck - 0.005 * k, z)
    m = hem(m, 0.006 * k, 0.01 * k); steel(m, c, 2, k); m.bind({'chest2': 0.7, 'neck': 0.3})
    return f.add(m)


def gauntlets(f, c=STEEL):
    f.gloves('#4a4440', 'leather')
    limb_plate(f, 1.75, 2.05, c, 0.014, 0.022, 'fore')


# ------------------------------------------------------------------ helmets (head space)
def helm(kind, c=STEEL, plume=None, res=RES):
    s = Sculpt(0.4, k=0.02); tris = int(2400 * res) + 300; extra = []
    if kind == 'barbute':
        with s.group():
            with s.group(shell=0.006):
                s.ell((0, 0.02, -0.012), (0.1, 0.125, 0.128), low=0.16, e=2.2)
            s.cut((0, -0.13, 0), (0, -1, 0), k=0.005)
            s.box((0, 0.0, 0.12), (0.07, 0.016, 0.08), 0.008, op='sub', k=0.006)
            s.box((0, -0.07, 0.12), (0.03, 0.07, 0.08), 0.01, op='sub', k=0.01)
    elif kind == 'sallet':
        with s.group():
            with s.group(shell=0.006):
                s.ell((0, 0.03, -0.015), (0.102, 0.115, 0.13), low=0.2)
                s.cone((0, -0.02, -0.08), (0, -0.09, -0.2), 0.07, 0.02, sq=(1.2, 0.5), hint=(0, 1, 0), k=0.04)
            s.cut((0, -0.07, 0), unit([0, -1, 0.25]), k=0.005)
            s.box((0, 0.005, 0.13), (0.075, 0.009, 0.08), 0.004, op='sub', k=0.004)
    elif kind == 'great':
        with s.group():
            with s.group(shell=0.007):
                s.cyl((0, -0.16, -0.005), (0, 0.06, -0.005), 0.112, 0.108, rnd=0.01)
                s.ell((0, 0.06, -0.005), (0.108, 0.09, 0.108), k=0.03)
            s.cut((0, -0.14, 0), (0, -1, 0), k=0.004)
            s.sym(lambda _: s.box((0.045, 0.005, 0.11), (0.032, 0.008, 0.06), 0.003, op='sub', k=0.003))
            for i in range(2): s.sym(lambda _: s.box((0.035 + i * 0.02, -0.065, 0.1), (0.005, 0.02, 0.06), 0.003, op='sub', k=0.002))
        extra.append(paint(rbox((0, -0.075, 0.112), (0.01, 0.062, 0.007), 0.004), BRASS, 'gold'))
        extra.append(paint(lathe([(0.108, 0.025), (0.118, 0.027), (0.118, 0.045), (0.108, 0.047)], 28).move(0, 0, -0.005), BRASS, 'gold'))
    elif kind == 'bascinet':   # pointed skull with a snouted visor
        with s.group():
            with s.group(shell=0.006):
                s.ell((0, 0.02, -0.015), (0.1, 0.13, 0.125), low=0.16, taper=-0.25)
                s.cone((0, -0.03, 0.06), (0, -0.04, 0.19), 0.075, 0.015, k=0.03)
            s.cut((0, -0.13, 0), (0, -1, 0), k=0.005)
            s.sym(lambda _: s.box((0.042, 0.012, 0.13), (0.03, 0.008, 0.08), 0.003, R=(0, 0, 8), op='sub', k=0.003))
            for i in range(3): s.sym(lambda _: s.cyl((0.0, -0.05 - i * 0.0, 0.1 + i * 0.025), (0.2, -0.06, 0.1 + i * 0.025), 0.006, op='sub', k=0.002))
    else:   # armet: rounded skull, visor with slits
        with s.group():
            with s.group(shell=0.006):
                s.ell((0, 0.02, -0.012), (0.102, 0.125, 0.128), low=0.16, e=2.2)
                s.ell((0, -0.045, 0.07), (0.08, 0.08, 0.085), k=0.03)
                s.cone((0, -0.02, 0.15), (0, -0.11, 0.12), 0.012, 0.012, k=0.04)
            s.cut((0, -0.135, 0), (0, -1, 0), k=0.005)
            s.box((0, 0.008, 0.14), (0.068, 0.008, 0.08), 0.004, op='sub', k=0.004)
            for i in range(3): s.sym(lambda _: s.box((0.025 + i * 0.016, -0.055, 0.14), (0.004, 0.016, 0.08), 0.002, op='sub', k=0.002))
    m = s.mesh(0.0035, tris); m.a['n'] = s.n(m.v, 0.003)
    steel(m, c, 11, 1.0)
    inner = (s.d(m.v) > -1) & ((m['n'] * unit(m.v - [0, 0, -0.01])).sum(1) < -0.2)
    m.a['col'][inner] *= 0.35; m.a['ao'] = np.where(inner, 0.4, 0.5 + 0.5 * s.ao(m.v, m['n'], 0.05))
    parts = [m, *extra]
    if kind in ('armet', 'barbute', 'sallet'):
        an = np.linspace(0.5, 2.7, 12); N = np.stack([0 * an, np.sin(an), np.cos(an)], 1); C = s.hit(A([0, 0.02, -0.012]) + N * 0.4, -N, 0.4)
        parts.append(steel(sweep(C + N * 0.004, np.full(12, 0.006), 6, up=N, ry=np.interp(np.linspace(0, 1, 12), [0, 0.4, 1], [0.004, 0.016, 0.004])), c, 1))
    if kind != 'barbute':   # shadow inside the visor
        sh = ball((0, -0.02, 0.01), (0.09, 0.115, 0.118 if kind != 'great' else 0.1), 14).paint('#1a1614', 'plain'); sh['ao'] = 0.3; parts.append(sh)
    if kind != 'barbute':
        for sg in (1, -1): parts.append(paint(ball((sg * 0.106, -0.01, 0.0), (0.008, 0.016, 0.016), 8), BRASS, 'gold'))
    if plume is not None:
        for i in range(7):
            a = (i - 3) * 0.12; t = np.linspace(0, 1, 9)
            C = np.stack([a * t * 0.25, 0.15 + 0.13 * np.sin(t * 2.4) - 0.02 * abs(i - 3) * t, -0.02 - 0.24 * t ** 1.3 + 0.03 * np.sin(t * 3)], 1)
            r = 0.03 * np.sin(np.pi * (0.1 + 0.85 * t)) ** 0.7 + 0.004
            parts.append(paint(sweep(C, r, 6, up=(1, 0, 0), ry=r * 0.5), plume, 'feather').shade(0.85 + 0.05 * (i % 3)))
        parts.append(paint(sweep(np.array([[0, 0.13, -0.02], [0, 0.165, -0.02]]), [0.016, 0.012], 8), BRASS, 'gold'))
    return join(parts)


# ------------------------------------------------------------------ heraldry
def emblem(kind, r):
    if kind == 'star': return [star(r, r * 0.45, 5)]
    if kind == 'cross':
        a = r * 0.28; return [np.array([(a, r), (-a, r), (-a, a), (-r, a), (-r, -a), (-a, -a), (-a, -r), (a, -r), (a, -a), (r, -a), (r, a), (a, a)])]
    if kind == 'tower':
        q = r * 0.6; return [np.array([(-q, -r), (q, -r), (q, r * 0.3), (q * 1.3, r * 0.3), (q * 1.3, r), (q * 0.6, r), (q * 0.6, r * 0.65), (q * 0.3, r * 0.65), (q * 0.3, r), (-q * 0.3, r), (-q * 0.3, r * 0.65), (-q * 0.6, r * 0.65), (-q * 0.6, r), (-q * 1.3, r), (-q * 1.3, r * 0.3), (-q, r * 0.3)])]
    if kind == 'chevron': return [np.array([(-r, -r * 0.5), (0, r * 0.2), (r, -r * 0.5), (r, 0), (0, r * 0.7), (-r, 0)])]
    if kind == 'sun': return [star(r, r * 0.7, 10)]
    if kind == 'f':   # the lord's initial
        a = r * 0.3; return [np.array([(-r * 0.6, -r), (-r * 0.6 + 1.4 * a, -r), (-r * 0.6 + 1.4 * a, -a * 0.5), (r * 0.4, -a * 0.5), (r * 0.4, a * 0.7), (-r * 0.6 + 1.4 * a, a * 0.7), (-r * 0.6 + 1.4 * a, r - 1.3 * a), (r * 0.6, r - 1.3 * a), (r * 0.6, r), (-r * 0.6, r)])]
    return [circle(r * 0.8, 20)]


def decal(sc, kind, c, at, r, mat='cloth', back=False, lift=0.004):
    """An emblem laid on a surface, seen from the front (or back)."""
    out = []
    for P in emblem(kind, r):
        P = resample(P, 48, True)
        V2, F2 = tri2d(P, (), fill2d(P, (), r / 3.5))
        sg = -1 if back else 1
        O = np.stack([at[0] + V2[:, 0] * sg, at[1] + V2[:, 1], np.full(len(V2), sg * 2.0)], 1)
        V = sc.hit(O, (0, 0, -sg), 4.0) + [0, 0, sg * lift]
        m = Mesh(V, F2)
        if m.fnormals()[:, 2].sum() * sg < 0: m.flip()
        out.append(paint(m, c, mat))
    return join(out)


def tabard(f, c=C1, c2=C2, kind='star', pattern='half', off=0.05, hem_y=0.7, width=1.15, trimc=None):
    """Cloth tabard over the armour, front and back."""
    B, k, G = f.B, f.k, f.G
    sc = Sculpt(B.h, k=0.05 * k); sc.include(B.sculpt(arms=False, legs=False, neck=False))
    hw = max(B.pelvis[0], B.hw + B.thr[0]); sc.loft([(0, B.hip * 0.4, 0, hw, B.thr[0] * 1.05, B.thr[0] * 1.1, 2.6), (0, B.hip + 0.05 * k, 0, hw, B.pelvis[1], B.pelvis[2], 2.4)], cap=(0.2, 0.3))
    if hasattr(f, 'cuirass'): sc.include(f.cuirass)
    y0, y1 = f.y(0.93), B.hip * hem_y
    out = []
    for side in (0, math.pi):
        m = G.drape(y0, y1, rows=int(16 * f.res) + 5, n=int(22 * width) + 4, off=lambda t: (0.014 + (off - 0.014) * sstep(0.35, 0.6, t)) * k, flare=0.02 * k, hang=1.0, sc=sc, a0=side - width, arc=2 * width, th=0, fold=0.006 * k, nf=14, shape=lambda T, t: -0.0 * T)
        o = m
        # narrow toward the shoulders
        top = sstep(0.25, 0.0, o['t']); o.v[:, 0] *= 1 - 0.3 * top
        x = lambda V: V[:, 0] * (1 if side == 0 else -1)
        paint(o, c, 'cloth')
        if pattern == 'half': m = recolor_s(G, o, lambda V: -x(V), c2, 'cloth', 0.006 * k)
        elif pattern == 'quarter': m = recolor_s(G, o, lambda V: x(V) * (V[:, 1] - f.y(0.45)) * 20, c2, 'cloth', 0.006 * k)
        elif pattern == 'bend': m = recolor_s(G, o, lambda V: 0.05 * k - np.abs(x(V) * 0.7 + (V[:, 1] - f.y(0.6)) * 0.7), c2, 'cloth', 0.006 * k)
        elif pattern == 'pale': m = recolor_s(G, o, lambda V: 0.045 * k - np.abs(x(V)), c2, 'cloth', 0.006 * k)
        else: m = garb._replace(G, o, hem(o, 0.006 * k, 0.01 * k)); m.meta = dict(o.meta)
        wear(m, 0.14, k=k, seed=3); m.tint('#4a3a28', sstep(y1 + 0.2 * k, y1, m.v[:, 1]) * 0.3)
        leg_skirt(m, B, B.hip + 0.08 * k, y1, 0.8)
        up = sstep(B.hip, B.hip + 0.2 * k, m.v[:, 1])
        tmp = Mesh(m.v, m.f); tmp.transfer(G.skin.take(np.where(G.limb() < 0.2)[0], np.zeros((0, 3), int)), 8, what=('w',))
        W = {n: w * (1 - up) for n, w in m.w.items()}
        for n, w in tmp.w.items(): W[n] = W.get(n, 0) + w * up
        m.w = W
        out.append(m)
        if kind:
            d = decal(sc, kind, trimc or '#e0c060', (0, f.y(0.68)), 0.07 * k, 'cloth', back=side != 0, lift=0.026 * k)
            d.transfer(m, 4, what=('w',)); G.parts.append(d)
    # shoulder straps
    for sg in (1, -1):
        a = sc.hit((sg * 0.1 * k, y0, 1), (0, 0, -1), 2); b = sc.hit((sg * 0.1 * k, y0, -1), (0, 0, 1), 2)
        mid = sc.hit((sg * 0.11 * k, B.h, -0.01), (0, -1, 0), 2)
        C = spline(np.array([a + [0, -0.01, 0.012 * k], mid + [0, 0.02 * k, 0], b + [0, -0.01, -0.012 * k]]), n=10)
        N = unit(C - [sg * 0.1 * k, y0 - 0.1 * k, 0])
        f.add(mark(band_on(None, C, N, 0.06 * k, col(c), 'cloth', 0.006 * k), c), bone='chest2')
    return out


# ------------------------------------------------------------------ suits
def suit(f, c=STEEL, bulk=1.0, legs=True, under=MAILC, under_mat='mail'):
    B, k = f.B, f.k
    f.shirt(under, under_mat, sleeve=1.95, hem_u=0.0, v=0, off=0.01, wr=0.002, worn=0.1, neck=B.neckr * 1.1)
    f.pants(under, under_mat, top_u=0.2, bottom=B.ankle, wr=0.002)
    f.cover_all()
    cuirass(f, c, off=0.028 * bulk)
    fauld(f, c, 3, 0.3, 0.07, 0.034 * bulk)
    gorget(f, c)
    pauldron(f, c, bulk)
    limb_plate(f, 0.6, 0.92, c, 0.014, 0.004, 'arm'); limb_plate(f, 1.12, 1.8, c, 0.016, 0.008, 'fore'); cop(f, 'elbow', c, bulk)
    gauntlets(f, c)
    if legs:
        leg_plate(f, 0.85, 0.6, c, 0.018, 0.004, 'thigh'); leg_plate(f, 0.48, 0.14, c, 0.016, 0.008, 'shin'); cop(f, 'knee', c, bulk)
        b = f.boots(c, 0.3, 'metal', grow=0.016, point=0.03); steel(b, c, 4, k)
    else:
        f.boots('#3a2c24', 0.75, cuff=0.01)


def hidden_face(f, kind='plain'):
    """A face for helmeted figures: cheap, and mostly unseen."""
    F = f.face(kind, res=0.4, ears=False, teethkw=dict(on=False), brow=None, mod=dict(nosep=0.6))
    F.H.skin.shade(0.25); F.H.skin['ao'] = 0.3
    return F


ARMOR_LOOK = {'metal': {'rough': 0.42, 'scale': 2.0, 'bump': 0.3, 'alb': 0.12, 'metal': 0.85}, 'mail': {'scale': 8, 'bump': 0.8, 'alb': 0.5, 'metal': 0.7}}


@builder
def guard():
    f = Fig('guard', 1.85, 'hero', tris=5000)
    f.face('square', res=0.5, ears=False)
    suit(f, STEEL, 1.0)
    f.belt('#3a2a20', 0.3, h=0.04, off=0.058, buckle='#9a9a9a')
    with f.opt('helm', True): f.hair.append(helm('armet'))
    with f.opt('open'): f.hair.append(helm('barbute'))
    with f.opt('tabard'): tabard(f, '#2a4a8a', '#8a1e1e', 'f', 'plain', trimc='#d8b040')
    with f.opt('bolts'):
        p, n = f.on(0.15, -1.9, 0.1); k = f.k
        parts = [paint(rbox(p, (0.06, 0.1, 0.035), 0.015), '#5a3a22', 'leather')]
        for i in range(4): parts.append(paint(sweep(np.array([p + [-0.04 + i * 0.026, 0.05, 0], p + [-0.04 + i * 0.026, 0.2, 0]]), [0.006, 0.012], 4), '#c8b8a0', 'feather'))
        f.add(join(parts), bone='hips')
    return f.done(classes=ARMOR_LOOK, girth=0.45)


@builder
def herald():
    f = Fig('herald', 1.85, 'm')
    f.face('long')
    f.shirt('#2a3a6a', 'cloth', sleeve=1.95, hem_u=0.1, v=0, worn=0.04)
    f.puff('#8a1e1e', 0.05, 0.6, 0.022); f.cuff('#d8b040', 1.8, 1.95, 'gold')
    f.pants('#d8d0c0', top_u=0.3, wr=0.001, worn=0.03); f.boots('#2a2020', 0.6)
    f.pants('#2a3a6a', top_u=0.3, bottom=f.B.hip * 0.8, off=0.015)
    tabard(f, '#2a4a8a', '#8a1e1e', 'f', 'half', off=0.03, hem_y=0.6, width=1.0, trimc='#d8b040')
    f.collar('#d8b040', 'gold', 0.03, 0.02)
    f.hairstyle('bowl', '#4a3020'); f.hat('beret', '#8a1e1e', '#d8b040', mat='velvet')
    f.gloves('#e8e0d0', 'cloth')
    return f.done()


def knight(name, build, helms, bulk=1.0, c=STEEL, pattern='half', kind='star', pal=None, **kw):
    f = Fig(name, 1.9, build, tris=5000, **kw)
    hidden_face(f)
    suit(f, c, bulk)
    f.belt('#3a2a20', 0.3, h=0.045, off=0.07 * bulk, buckle=BRASS)
    for i, h in enumerate(helms):
        with f.opt('helm' + str(i), i == 0): f.hair.append(helm(h, c, C3 if i != 1 else None))
    with f.opt('tabard', True): tabard(f, C1, C2, kind, pattern, off=0.058 * bulk, trimc=C5)
    with f.opt('tabard2'): tabard(f, C1, C2, 'tower' if kind != 'tower' else 'cross', 'quarter' if pattern != 'quarter' else 'bend', off=0.058 * bulk, trimc=C5)
    with f.opt('cape'): f.cape(C1, 'cloth', length=1.0, gap=0.07, inner='#3a3030')
    return f.done(classes=ARMOR_LOOK, girth=min(1, f.girth + 0.15), pal=pal or {C1: '#2a4a8a', C2: '#9a2420', C3: '#c02a20', C5: '#e0c060'})


@builder
def knight_a(): return knight('knight_a', 'hero', ['armet', 'sallet', 'bascinet'], 1.1)


@builder
def knight_brute(): return knight('knight_brute', 'big', ['great', 'armet'], 1.25, '#8e9096', 'pale', 'tower', {C1: '#7a1e1a', C2: '#2a2a2e', C3: '#2a2a2e', C5: '#d0b060'})


@builder
def knight_lean(): return knight('knight_lean', 'lean', ['bascinet', 'armet'], 1.0, '#b0b4b8', 'bend', 'chevron', {C1: '#2e7a78', C2: '#d8d8d0', C3: '#e8e8e0', C5: '#e0e0d8'})


@builder
def captain():
    f = Fig('captain', 1.85, 'hero', res=0.7, tris=5000)
    hair = '#4a3020'
    f.face('handsome', res=0.8, lite=False, brow=hair, mod=dict(jaw=1.1, chin=1.3, nosep=1.2, eyetop=0.37, browt=0.0055, browy=-0.001))
    f.hairstyle('short', hair)
    suit(f, '#aeb2b8', 1.1)
    f.belt('#4a3020', 0.3, h=0.045, off=0.05, buckle='#c8a040')
    # gilt edging
    f.G.band(f.y(0.3) + 0.035, 0.012, off=0.05, th=0.008, col=BRASS, mat='gold')
    return f.done(classes=ARMOR_LOOK, girth=0.45, eye=dict(iris='#4a5a6a', iris2='#8090a0', pupil=0.4))


if __name__ == '__main__':
    main()
