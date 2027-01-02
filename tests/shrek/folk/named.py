"""Named supporting characters: Thelonius, the mascot, townsfolk of note and fairy-tale people."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
from people import soft_cap

GOLD, WHITE = '#c9a040', '#ece6d8'


def ring3(c, r, t, n=16, R=None, sy=1.0, m=5):
    th = np.arange(n) / n * TAU
    C = np.stack([np.cos(th) * r, np.sin(th) * r * sy, 0 * th], 1)
    return sweep(C, t, m, closed=True, up=(0, 0, 1)).tf(R, c)


def specs(F, c='#8a7a50', r=0.02):
    e = F.sc.eye; z = F.sc.front(0, 0.0)[2] + 0.012; parts = []
    for sg in (1, -1):
        parts.append(ring3((sg * e[0], 0, z), r, 0.0022, c=None) if False else ring3((sg * e[0], -0.002, z), r, 0.0022))
        parts.append(sweep(np.array([(sg * (e[0] + r), 0.004, z), (sg * 0.078, 0.01, 0.03), (sg * 0.078, 0.0, -0.02)]), 0.002, 4))
    parts.append(sweep(np.array([(-e[0] + r, 0.0, z), (0, 0.006, z + 0.004), (e[0] - r, 0.0, z)]), 0.002, 4))
    return join(parts).paint(c, 'metal')


def bow(p, s, c, mat='silk'):
    return paint(join([ball(p, 0.012 * s, 8)] + [ball(A(p) + [sg * 0.03 * s, 0, 0], (0.03 * s, 0.02 * s, 0.01 * s), 10) for sg in (1, -1)]), c, mat)


def panel(f, c, w, mat='brocade', off=0.03, length=1.0, a=0.0):
    """Straight strip down the front of the last skirt."""
    k = f.k; P = f.sk.meta['grid']; rows = max(3, int(len(P) * length)); n = 6
    ang = np.arctan2(P[0, :, 0], P[0, :, 2]) % TAU; o = np.argsort(ang); Q = np.zeros((rows, n, 3))
    for i in range(rows):
        r = np.hypot(P[i, :, 0], P[i, :, 2]); r0 = np.interp(a % TAU, ang[o], r[o], period=TAU)
        th = a + np.linspace(-1, 1, n) * w * k / max(r0, 0.05)
        rr = np.interp(th % TAU, ang[o], r[o], period=TAU) + off * k
        Q[i] = np.stack([np.sin(th) * rr, P[i, 0, 1] + 0 * th, np.cos(th) * rr], 1)
    m = grid(Q[::-1]).outward((0, Q[rows // 2, 0, 1], 0)); m = hem(paint(m, c, mat), 0.006 * k, 0.02 * k)
    on_skirt(f.M, f.sk, m); f.G.parts.append(m); return m


def robe(f, c, mat='cloth', sleeve=1.9, flare=0.14, hem_y=0.03, **kw):
    f.top = f.shirt(c, mat, sleeve, hem_u=0.3, v=0.0, neck=f.B.neckr * 1.35, worn=0.06, loose=0.01)
    f.pants('#5a5048', 'cloth', bottom=f.B.ankle, off=-0.003, wr=0, top_u=0.1, worn=0)
    f.boots('#3a2a20', 0.3, tris=400)
    return f.skirt(c, mat, top_u=0.45, hem_y=hem_y, flare=flare, off=0.025, **kw)


def bell_sleeve(f, c, mat='cloth', u0=1.0, flare=0.06, drop=0.05, off=0.015):
    k = f.k
    return mark(f.G.sleeve(f.x(u0), f.x(1.95), rows=8, n=20, off=off * k, flare=flare * k, drop=drop * k, fold=0.006 * k, col=col(c), mat=mat, th=0.006 * k), c)


def halves(f, m, c, mat=None, th=0.006):
    return recolor_s(f.G, m, lambda V: V[:, 0], c, mat, th * f.k)


# ------------------------------------------------------------------ DuLoc
@builder
def thelonius():
    SUIT, DARK = '#3a3634', '#262322'
    f = Fig('thelonius', 2.15, 'big', res=0.75, tris=7000, skin='#8a6450', sw=0.26, gut=0.1, belly=(0.25, 0.2, 0.15), waist=(0.25, 0.19, 0.15), pelvis=(0.22, 0.15, 0.15), chest=(0.26, 0.19, 0.16),
            uar=(0.085, 0.068), far=(0.07, 0.05), thr=(0.13, 0.085), shr=(0.08, 0.055), hand=1.3, hip=0.9, knee=0.48, pec=0.0)
    B, k = f.B, f.k
    F = f.face('round', hs=1.2 * k, ears=False, brow=None, lite=False, mod=dict(eyetop=0.45, eyer=0.0165, nosep=0.8, nosetip=1.0), paint=dict(socket=0.5, liner='#1a1410', linerw=1.0))
    # the hood is a full mask with eye holes
    sk = F.H.skin; V = sk.v; e = F.sc.eye
    d = np.hypot((np.abs(V[:, 0]) - e[0]) / 0.024, (V[:, 1] - 0.0) / 0.015)
    hole = (d < 1.0) & (V[:, 2] > 0.03)
    inner = (sk['feat'] == 2) & (sk['ft'] < -0.2)
    mask = ~hole & ~inner
    sk.a['col'][mask] = hexc(SUIT) * (1 + 0.12 * noise(V[mask] * 30, 2))[:, None]
    sk.a['mat'][mask] = MAT['leather']
    F.parts = []
    sk.a['col'][~mask & ~inner] = hexc('#2a1e18')
    # sack hood over the head, flaring onto the shoulders
    rows = np.array([(0.15, 0.0, 0.0), (0.14, 0.05, 0.06), (0.11, 0.085, 0.1), (0.06, 0.1, 0.125), (0.0, 0.102, 0.135), (-0.06, 0.102, 0.135), (-0.12, 0.105, 0.13), (-0.16, 0.115, 0.13), (-0.19, 0.14, 0.135), (-0.21, 0.17, 0.14)])
    Q = spline(rows, per=5); th = np.arange(64) / 64 * TAU
    P = np.stack([np.sin(th)[None] * Q[:, 1:2], Q[:, 0:1] + 0 * th, np.cos(th)[None] * Q[:, 2:3] - 0.005], -1)
    cowl = grid(P, close_u=True).weld(1e-6).outward((0, 0, 0)).paint(SUIT, 'leather')
    cowl.shade(1 + 0.15 * noise(cowl.v * 25, 2))
    cowl = hem(cowl, 0.01, 0.03)
    # eyes seen through the holes
    for sg in (1, -1):
        x = sg * (e[0] + 0.004); z = 0.135 * math.sqrt(1 - (x / 0.102) ** 2) - 0.005; Rf = look((sg * 0.45, 0, 1))
        c = A([x, 0.0, z])
        f.hair += [ball(c, (0.024, 0.013, 0.008), 14, R=Rf).paint('#0c0a0a', 'plain'), ball(c + Rf[:, 2] * 0.005, (0.014, 0.007, 0.005), 12, R=Rf).paint('#d8ccb0', 'gloss'),
                   ball(c + Rf[:, 2] * 0.008, (0.0065, 0.0065, 0.004), 10, R=Rf).paint('#5a4420', 'gloss'), ball(c + Rf[:, 2] * 0.011, (0.003, 0.003, 0.002), 8, R=Rf).paint('#0a0a0a', 'gloss')]
    f.hang(cowl, -0.12)
    C = np.concatenate([np.stack([0 * Q[:, 0], Q[:, 0], Q[:, 2] - 0.003], 1)[8::-1], np.stack([0 * Q[:, 0], Q[:, 0], -Q[:, 2] - 0.007], 1)[:28]])
    f.hair.append(sweep(C, 0.004, 5).paint(DARK, 'leather'))
    f.shirt(SUIT, 'leather', 1.95, hem_u=-0.1, v=0, off=0.01, neck=B.neckr * 1.1, wr=0.004)
    f.pants(SUIT, 'leather', bottom=B.ankle, top_u=0.3, off=0.01)
    f.boots(DARK, 0.6, grow=0.012)
    f.belt('#1e1a18', 0.22, h=0.08, off=0.03, buckle=GOLD)
    f.cuff(DARK, 1.5, 2.0, 'leather', off=0.02, flare=0.015)
    f.gloves(DARK)
    return f.done(eye=dict(iris='#6a5a30', iris2='#a08a50', pupil=0.4), girth=0.85, style='ogre', headR=0.17)


def mascot_head():
    s = Sculpt(0.3, k=0.03)
    s.ell((0, 0.02, -0.01), (0.085, 0.095, 0.09))
    s.ell((0, -0.06, 0.02), (0.075, 0.08, 0.075), k=0.04, e=2.6)
    s.ell((0, -0.125, 0.07), (0.045, 0.03, 0.045), k=0.03, e=2.4)           # jutting chin
    s.ell((0, -0.125, 0.118), (0.004, 0.02, 0.01), op='sub', k=0.006)
    s.tube([(0, 0.015, 0.075), (0, -0.015, 0.11), (0, -0.045, 0.14)], [0.012, 0.014, 0.017], k=0.015)   # long nose
    s.sym(lambda _: s.ell((0.04, 0.005, 0.065), (0.028, 0.03, 0.02), k=0.02))
    return s


@builder
def mascot():
    RED, DARK = '#b01e22', '#2e2c34'
    f = Fig('mascot', 1.9, 'lean', k=1.0, hip=0.72, knee=0.39, shoulder=1.1, neck=1.15, headj=1.22, ua=0.26, fa=0.24, tint=False)
    s = mascot_head(); FACEC = '#c4a0a4'
    E = eye_at(s, 0.04, 0.008, 0.022, 0.75, fwd=(0.25, 0, 1), gaze=(0.05, 0, 1), w=1.0, top=0.75, bot=0.7, lid=0.1, reach=1.4, crease=0.0, almond=0.55, iris=0.45)
    seam = front_seam(s, 0.05, -0.088, 0.018)
    Mo = Mouth(seam, (0, -0.04, 0.0), lip=(0.007, 0.008), full=(0.004, 0.004), reach3=(0.012, 0.02, 0.018), open=0.3, under=0.08)
    lm = {k: s.proj(A(v), it=12) for k, v in dict(brow_in=(0.018, 0.045, 0.09), brow_mid=(0.042, 0.052, 0.085), brow_out=(0.066, 0.045, 0.07), cheek=(0.055, -0.04, 0.08), nose=(0, -0.045, 0.15), ala=(0.018, -0.05, 0.12), chin=(0, -0.13, 0.11)).items()}
    F = make_face(s, E, Mo, 0.28, FACEC, 0.65, lite=True, lm=lm, paintkw=dict(lip='#8a5058', lipw=0.8, blushw=0.3, mat='cloth', mouth='#2a1418', liner='#2a2028', linerw=0.9),
                  teethkw=dict(n=5), brow='#1c1a20', browkw=dict(w=0.007, th=0.004, mat='cloth', taper=(1, 1, 0.6)), extra=[s.front(0, -0.04), s.front(0, -0.14)])
    hs = 3.1; at = (0, 1.55, 0.03)
    f.custom_face(F, at, hs, R=0.11)
    hr = bob(F.S, -0.1, '#1c1a22', open_=1.0, fringe=0.5, thick=0.018, flare=0.04, curl=0.01, puff=0.006, n=48, rows=20, ridge=0.001, nr=24, soft=0.5, mat='satin')
    capm = rev([(0.0, 0.0), (0.1, 0.0), (0.105, 0.03), (0.15, 0.07), (0.155, 0.085), (0.1, 0.1), (0, 0.105)], 36).paint(RED, 'velvet')
    top = rev([(0.0, 0.08), (0.156, 0.08), (0.157, 0.09), (0.1, 0.106), (0, 0.112)], 36).paint('#d8b030', 'cloth')
    f.hair += [hr, join([capm, top]).tf((0, 0, -8), (0, 0.07, -0.01))]
    f.tunic(RED, 'velvet', hem_y=0.8, v=0.0, fold=0.006, worn=0.03, neck=f.B.neckr * 1.2)
    f.top = recolor_s(f.G, f.top, lambda V: np.abs(V[:, 0]) - f.B.sw * 0.95, DARK, 'cloth', 0.006)
    f.band(f.sk, GOLD, 'gold', 0.03)
    f.strap([(1.0, 0.7), (0.7, 0), (1.0, -0.7)], 0.03, GOLD, 'gold', off=0.02)
    f.puff(RED, 0.05, 0.5, 0.025, 'velvet'); f.cuff(RED, 1.6, 2.0, 'leather', flare=0.015)
    f.belt(DARK, 0.32, off=0.03, buckle=GOLD)
    f.pants(DARK, wr=0.002, top_u=0.35, bottom=0.15); f.boots('#1e1a1c', 0.8, cuff=0.01)
    f.gloves(RED)
    f.cape('#8a1418', 'velvet', length=0.75, width=0.5)
    M = f.done(eye=dict(iris='#3a5a8a', iris2='#7a9ac8', pupil=0.4), girth=0.4, style='m', headR=0.36, neck=(0, -1), faceR=0.5, top=(0, 2.1, 0))
    M.meta['height'] = 1.9
    return M


@builder
def bishop():
    RED = '#b8401e'
    f = Fig('bishop', 1.8, 'stout', res=0.65)
    F = f.face('old', brow='#a09a90', lite=False, mod=dict(w=1.05, jowl=0.7, dchin=0.5))
    f.hairstyle('bald', '#b0aaa0')
    m = rev([(0.0, 0.0), (0.09, 0.0), (0.1, 0.1), (0.09, 0.2), (0.0, 0.32)], 32, 4).paint(WHITE, 'silk')
    m.v[:, 2] *= 1 - 0.7 * sstep(0.05, 0.32, m.v[:, 1])
    m = recolor(m, lambda V: 0.03 - np.abs(V[:, 0]), RED, 'brocade')
    m = recolor(m, lambda V: 0.04 - V[:, 1], RED, 'brocade')
    parts = [m]
    for y in (0.04,):
        parts.append(lathe([(0.09, y - 0.006), (0.098, y - 0.005), (0.099, y + 0.005), (0.09, y + 0.006)], 32).paint(GOLD, 'gold'))
    for sg in (1, -1):
        parts.append(sweep(np.array([(sg * 0.04, 0.02, -0.09), (sg * 0.05, -0.12, -0.13), (sg * 0.05, -0.25, -0.13)]), 0.02, 6, up=(0, 0, 1), ry=0.004).paint(RED, 'brocade'))
    f.hair.append(join(parts).tf((-3, 0, 0), (0, 0.06, -0.012), (1.05, 1, 1.18)))
    robe(f, WHITE, 'linen', flare=0.15)
    f.band(f.sk, GOLD, 'gold', 0.05)
    f.strap([(1.0, 0), (0.4, 0)], 0.12, RED, 'brocade', off=0.025, th=0.008)
    panel(f, RED, 0.065, off=0.03)
    f.strap([(1.0, math.pi), (0.4, math.pi)], 0.12, RED, 'brocade', off=0.025, th=0.008)
    panel(f, RED, 0.065, off=0.03, a=math.pi)
    f.mantle(RED, 'brocade', drop=0.16, off=0.035, fold=0.004)
    bell_sleeve(f, WHITE, 'linen', 1.1, 0.05, 0.04)
    p, _ = f.on(0.75, 0, 0.045)
    f.add(join([rbox(p, (0.01, 0.05, 0.006), 0.004), rbox(p + [0, 0.015, 0], (0.03, 0.01, 0.006), 0.004)]), GOLD, 'gold', 'chest2')
    return f.done(style='stiff')


@builder
def crier():
    RED = '#a01c20'
    f = Fig('crier', 1.75, 'lean')
    f.face('long', mod=dict(chin=1.3, eyetop=0.34))
    f.hairstyle('bowl')
    f.hat('chaperon', RED, GOLD)
    f.tunic(RED, 'velvet', hem_y=0.7, v=0.0, fold=0.008, worn=0.03)
    f.top = recolor_s(f.G, f.top, lambda V: np.abs(V[:, 0]) - f.B.sw * 0.95, '#2c2a30', 'cloth', 0.006)
    f.band(f.sk, GOLD, 'gold', 0.04)
    f.strap([(1.0, 0.8), (0.65, 0), (1.0, -0.8)], 0.03, GOLD, 'gold', off=0.02)
    f.puff(RED, 0.05, 0.55, 0.025, 'velvet'); f.cuff(GOLD, 0.55, 0.6, 'gold', off=0.02)
    f.collar(WHITE, 'linen', 0.03, 0.02)
    f.belt('#2a2426', 0.32, off=0.03, buckle=GOLD)
    f.pants('#2c2a30', wr=0.001, top_u=0.35, bottom=0.2); f.boots('#1e1a1c', 0.6)
    f.gloves(WHITE, 'cloth')
    return f.done(style='stiff', pal={HAIR_S: '#4a3020'})


# ------------------------------------------------------------------ villagers of note
@builder
def oldwoman():
    GREY = '#9a968e'
    f = Fig('oldwoman', 1.5, 'f', res=0.7, hunch=0.05, bust=0.03, k=0.86)
    F = f.face('crone', hs=1.2 * f.k, ears=False, brow='#8a867e', lite=False, mod=dict(hook=0.9, nosep=1.5, smile=-0.004, browt=0.0045, age=1.6, jowl=0.9, apple=0.8, chinf=0.014))
    f.hairstyle('bun', GREY)
    f.dress('#8a9478', 'linen', sleeve=1.9, c2='#5e5c58', mat2='cloth', hem_y=0.12, flare=0.12, neck=f.B.neckr * 1.4)
    f.vest('#5e5c58', 'cloth', hem_u=0.36, off=0.016, gap=0.0, v=0.1, arm=0.8)
    f.overskirt('#6e6a62', 'linen', width=1.0, length=0.85, off=0.025, bib=True)
    f.boots('#3a2c22', 0.3, grow=0.006, tris=400)
    return f.done(eye=dict(iris='#5a6a60', iris2='#8a9a90', pupil=0.4))


@builder
def geppetto():
    GREY = '#c8c4bc'
    f = Fig('geppetto', 1.6, 'm', res=0.65, k=0.9, hunch=0.03)
    F = f.face('old', hs=1.2 * f.k, brow=GREY, mod=dict(face=1.1, nosetip=1.5, browt=0.007, age=1.0))
    f.hairstyle('bald', GREY); f.beard('walrus', GREY); f.beard('short', GREY)
    f.hair.append(specs(F))
    f.shirt('#b8b4a4', 'linen', 1.3, hem_u=0.2, v=0.03, neck=f.B.neckr * 1.15)
    f.cuff('#b8b4a4', 1.2, 1.35, 'linen', off=0.02)
    f.vest('#4a4e5a', 'cloth', hem_u=0.25, off=0.018, gap=0.04)
    f.pants('#4a4038', bottom=f.B.ankle, top_u=0.35)
    f.boots('#3a2a20', 0.35)
    f.skirt('#6a2a24', 'leather', top_u=0.35, hem_y=0.4, flare=0.06, off=0.02, rig=False, fold=0.005)
    f.G.parts.remove(f.sk)
    f.overskirt('#6a2a24', 'leather', width=1.0, length=1.0, off=0.015, bib=True)
    f.belt('#3a2418', 0.35, h=0.03, off=0.03, buckle=None)
    f.pouch('#5a3a22', 1.3)
    return f.done()


# ------------------------------------------------------------------ fairy tales
@builder
def peterpan():
    G1, G2 = '#3e6a34', '#2e5228'
    f = Fig('peterpan', 1.4, 'child', res=0.6)
    F = f.face('boy', hs=1.3 * f.k, ears=False, mod=dict(smile=0.005, upturn=0.6))
    p = F.sc.hit((0.3, -0.01, -0.01), (-1, 0, 0), 0.3)
    ear, _ = leaf_ear(p - [0.005, 0.01, 0], (0.5, 0.7, -0.6), 0.07, 0.016, SKIN, '#c08070', face=(0.6, 0, 1), cup=0.4, th=0.005)
    f.hair.append(mark(ear.both(), SKIN_S))
    f.hairstyle('short')
    soft_cap(f, G1, '#c02a20')
    f.tunic(G1, 'cloth', hem_y=0.68, sleeve=0.6, v=0.08, jag=0.06, nf=9)
    f.mantle(G2, 'cloth', drop=0.1, off=0.02, jag=0.04, nf=9)
    f.pants('#4a6a3a', wr=0.001, top_u=0.35, bottom=0.1)
    f.boots('#6a4a2a', 0.4, point=0.04)
    f.belt('#5a3a22', 0.3, off=0.034, buckle=GOLD)
    p, n = f.on(0.25, 1.2, 0.06)
    f.add(join([sweep(np.array([p, p + [0, -0.14, 0.03]]), [0.016, 0.006], 6).paint('#3a2618', 'leather'), sweep(np.array([p, p + [0, 0.07, -0.015]]), 0.01, 6).paint('#6a4a2a', 'leather'),
                sweep(np.array([p + [0, 0, -0.035], p + [0, 0, 0.035]]), 0.007, 5).paint(GOLD, 'gold')]), bone='hips')
    return f.done(eye=dict(iris='#3a6a4a', iris2='#7aa080', pupil=0.42), pal={HAIR_S: '#8a5a2a'})


def gown(f, c, sash, flare=0.32, mat='silk', sleeve=0.5, **kw):
    f.dress(c, mat, sleeve=sleeve, hem_y=0.02, flare=lambda t: flare * f.k * (0.3 * (1 - np.exp(-t * 5)) + 0.7 * t), fold=0.012, nf=14, neck=f.B.neckr * 1.6, **kw)
    f.belt(sash, 0.42, h=0.04, off=0.016, buckle=None, mat='silk')
    f.boots(sash, 0.2, 'silk', grow=0.004, tris=300)


@builder
def cinderella():
    BLUE, PALEB, BLOND = '#8aa8d0', '#d8e0ec', '#c8a050'
    f = Fig('cinderella', 1.68, 'f', res=0.65)
    F = f.face('woman', ears=False, brow='#8a6a3a', mod=dict(smile=0.004))
    f.hairstyle('updo', BLOND)
    f.hat('tiara', GOLD, '#d8dce8')
    gown(f, BLUE, '#6a88b8')
    f.puff(PALEB, 0.05, 0.5, 0.025, 'silk')
    f.overskirt(PALEB, 'silk', width=0.7, length=1.0, off=0.025)
    f.band(f.sk, PALEB, 'lace', 0.08)
    f.cuff(WHITE, 1.2, 2.0, 'silk', off=0.004); f.gloves(WHITE, 'silk')
    return f.done(eye=dict(iris='#4a6a9a', iris2='#8aa8c8', pupil=0.4))


@builder
def snowwhite():
    RED, YEL, BLACK = '#a8242a', '#d8b040', '#1c1818'
    f = Fig('snowwhite', 1.62, 'f', res=0.65, skin='#e6c0aa', tint=False)
    F = f.face('woman2', ears=False, brow=BLACK, lip='#b02028', mod=dict(smile=0.004), paint=dict(blushw=0.35, lipw=0.9))
    f.hair.append(bob(F.S, -0.1, BLACK, open_=1.0, fringe=0.45, thick=0.018, flare=0.03, curl=0.015, n=48, rows=20, ridge=0.002, nr=16, wave=0.005, soft=0.4, puff=0.008))
    f.hat('bow', RED)
    gown(f, RED, GOLD, flare=0.28, mat='velvet', c2=YEL, mat2='silk')
    f.puff(RED, 0.05, 0.55, 0.028, 'velvet'); f.cuff(YEL, 0.5, 0.58, 'silk', off=0.02)
    th = np.linspace(math.pi - 1.5, math.pi + 1.5, 20); zc = f.B.J['neck'][2]
    P = np.array([np.stack([np.sin(th) * r, f.B.neck + h * (0.5 + 0.5 * np.cos((th - math.pi) * 0.8)), zc + np.cos(th) * r], 1) for r, h in ((0.07, -0.03), (0.1, 0.02), (0.15, 0.09), (0.17, 0.13))])
    f.add(grid(P).outward((0, f.B.neck, zc)).paint(WHITE, 'linen').solid(0.005), bone='chest2')
    return f.done(eye=dict(iris='#4a2c18', iris2='#7a5030', pupil=0.4))


def witch(name, face, build, skin, hairc):
    f = Fig(name, 1.6, build, skin=skin, tint=False, hunch=0.04)
    F = f.face(face, ears=False, brow=hairc, mod=dict(smile=-0.002), lip='#6a3a40', teethkw=dict(n=4, detail=0, gums=False, col='#d8c890', gap=0.15))
    f.hairstyle('long', hairc)
    f.hat('witch', C1, C3)
    f.dress(C1, 'cloth', sleeve=1.6, hem_y=0.08, flare=0.18, fold=0.025, neck=f.B.neckr * 1.5)
    bell_sleeve(f, C1, 'cloth', 1.0, 0.07, 0.08)
    f.belt(C3, 0.42, h=0.05, off=0.02, buckle=GOLD, mat='cloth')
    f.boots('#1e1a1c', 0.4, point=0.06, tris=400)
    with f.opt('cape', True): f.mantle(C3, 'cloth', drop=0.25, off=0.03, jag=0.05)
    with f.opt('apron'): f.overskirt(C3, 'cloth', width=0.9, length=0.7, off=0.035)
    return f.done(eye=dict(iris='#6a7a2a', iris2='#b0b050', pupil=0.38), pal={C1: '#2e2a34', C3: '#5a3a6a'})


@builder
def witch_a(): return witch('witch_a', 'hag', 'f', '#b8b090', '#8a8680')


@builder
def witch_b(): return witch('witch_b', 'crone', 'fstout', '#c8a890', '#3a3030')


@builder
def piper():
    RED, YEL = '#b02a24', '#d8a830'
    f = Fig('piper', 1.75, 'lean')
    f.face('long', mod=dict(nosep=1.4, smile=0.004, chin=1.1))
    f.hairstyle('short')
    m = recolor(rev([(0.0, 0.0), (0.09, 0.0), (0.092, 0.04), (0.07, 0.12), (0.035, 0.22), (0.0, 0.3)], 32, 4).paint(RED, 'cloth'), lambda V: V[:, 0], YEL, 'cloth')
    h = np.maximum(m.v[:, 1] - 0.1, 0); m.v[:, 2] -= h ** 2 * 1.5
    f.hair.append(join([m, feather((0.08, 0.04, 0), (0.3, 1, -0.6), 0.25, '#e8e0d0'), lathe([(0.09, 0), (0.1, 0.005), (0.1, 0.03), (0.09, 0.035)], 32).paint('#3a5a8a', 'cloth')]).tf((-8, 0, -8), (0, 0.055, -0.012), (0.96, 1, 1.12)))
    f.tunic(RED, 'cloth', hem_y=0.75, v=0.0, jag=0.05, nf=10, worn=0.05)
    f.top = halves(f, f.top, YEL); f.sk = halves(f, f.sk, YEL)
    f.mantle('#3a5a8a', 'cloth', drop=0.14, off=0.025, jag=0.05, nf=10)
    halves(f, f.pants(YEL, wr=0.001, top_u=0.35, bottom=0.1), RED, None, 0)
    f.boots('#5a2a20', 0.35, point=0.07)
    f.belt('#3a2a20', 0.3, off=0.034, buckle=GOLD)
    f.cuff('#3a5a8a', 1.7, 1.95, 'cloth', off=0.02)
    return f.done(pal={HAIR_S: '#6a4020'})


def big_beard(F, L):
    s = F.sc; cy, my = s.L['chin'], s.L['mouth']; zc = s.front(0, cy + 0.015)[2]
    b = Sculpt(0.4, k=0.03)
    with b.group(amp=0.004, freq=50, stretch=(1.6, 0.5, 1.6)):
        b.ell((0, cy + 0.015, zc - 0.03), (0.065, 0.045, 0.045))
        b.cone((0, cy, zc - 0.02), (0, cy - L, zc + 0.03), 0.055, 0.02, sq=(1.2, 0.7))
        b.sym(lambda _: b.cone((0.062, my + 0.03, 0.0), (0.045, cy + 0.005, zc - 0.025), 0.016, 0.03))
    b.ell((0, my + 0.002, zc + 0.01), (0.03, 0.014, 0.05), op='sub', k=0.008)
    b.cut((0, my - 0.006, zc), unit([0, 1, 0.9]), k=0.008)
    m = hair_col(b.mesh(0.005, 1500), BASE, 0.15, scale=60); m.a['ao'] = 0.55 + 0.45 * b.ao(m.v, m.n, 0.03)
    F.ride(mark(m, HAIR_S), 0.8)


def dwarf(name, face, beard, **mod):
    f = Fig(name, 1.0, 'short', k=0.58, headj=1.36)
    F = f.face(face, hs=1.75 * f.k, mod=dict(nosetip=1.9, nosew=1.4, nosep=1.4, w=1.1, apple=1.5, eyer=0.0165, browt=0.007, **mod), paint=dict(blushw=0.4, nose=0.5))
    f.hairstyle('crop')
    f.hat('pointy', C4, C4)
    if beard == 'walrus': f.beard(beard)
    else: f.beard('moustache'); big_beard(F, 0.1 if beard == 'full' else 0.16)
    f.tunic(C1, 'cloth', hem_y=0.6, v=0.0, flare=0.07, fold=0.02, loose=0.01, neck=f.B.neckr * 1.1)
    f.cuff(C3, 1.65, 1.95, 'cloth', off=0.025)
    f.belt('#4a3020', 0.3, h=0.07, off=0.045, buckle=GOLD)
    f.pants(C2, bottom=f.B.knee * 0.4, top_u=0.35)
    f.boots('#4a3020', 0.6, toe=1.3, grow=0.015)
    with f.opt('vest'): f.vest(C3, 'leather', hem_u=0.35, off=0.035)
    with f.opt('pouch'): f.pouch(s=1.3)
    return f.done(girth=0.7, style='short', pal={C1: '#6a7a3a', C2: '#6a5a44', C3: '#c8b890', C4: '#a85a2a', HAIR_S: '#8a6a4a'})


@builder
def dwarf_a(): return dwarf('dwarf_a', 'round', 'full')


@builder
def dwarf_b(): return dwarf('dwarf_b', 'old', 'long', eyetop=0.4)


@builder
def dwarf_c(): return dwarf('dwarf_c', 'plain', 'walrus', smile=0.006)


def wings(f, c, s=1.0):
    """Two pairs of gauzy wings on flapping bones."""
    k = f.k * s; p, _ = f.on(0.8, math.pi, 0.0); out = []
    for S, sg in (('L', 1), ('R', -1)):
        root = p + [sg * 0.03 * k, 0, 0.01]; f.M.bone('wing' + S, root, 'chest2')
        for d, L, W in (((0.8, 0.7, -0.35), 0.5, 0.13), ((0.8, -0.5, -0.3), 0.32, 0.09)):
            d = unit(A(d) * [sg, 1, 1]); t = np.linspace(0, 1, 10)
            C = root + np.outer(t * L * k, d)
            r = W * k * np.sin(np.pi * np.clip(t * 0.95 + 0.03, 0, 1)) ** 0.8 + 0.004 * k
            m = paint(sweep(C, r, 8, up=(0, 0, 1), ry=0.004 * k), c, 'membrane'); m['sss'] = 1.0; m.tint('#ffffff', m['t'] * 0.5)
            vein = sweep(C, 0.006 * k, 4).paint('#e8e0f0', 'plain')
            out.append(join([m, vein]).bind('wing' + S))
    f.extra += out
    f.M.meta['flap'] = dict(bones=['wingL', 'wingR'], hz=3.0, amp=0.35)


@builder
def fairy_godmother():
    f = Fig('fairy_godmother', 1.3, 'fstout', res=0.6, k=0.72)
    F = f.face('woman2', hs=1.35 * f.k, ears=False, mod=dict(smile=0.006, age=0.3, apple=1.6, w=1.08, dchin=0.3))
    f.hairstyle('updo', C5)
    f.hat('tiara', GOLD, '#d8d8e0')
    gown(f, C1, C3, flare=0.35, sleeve=1.2)
    f.puff(C3, 0.05, 0.55, 0.03, 'silk')
    f.band(f.sk, C3, 'silk', 0.12)
    wings(f, '#c8d8f0', 1.2)
    return f.done(eye=dict(iris='#4a6a9a', iris2='#8aa8c8', pupil=0.4), pal={C1: '#7a8ac8', C3: '#c8b8e0', C5: '#c8c8d0'})


@builder
def fairy_pixie():
    f = Fig('fairy_pixie', 1.5, 'f', res=0.5, tris=4000, bust=0.02)
    F = f.face('woman2', hs=1.3 * f.k, ears=False, mod=dict(smile=0.005, eyer=0.018))
    f.hairstyle('bun', C5)
    f.tunic(C1, 'silk', hem_y=0.65, sleeve=None, v=0.05, jag=0.08, nf=8, flare=0.08, neck=f.B.neckr * 1.5)
    f.boots(C1, 0.2, 'silk', grow=0.004, tris=300)
    wings(f, '#d8f0e0', 1.3)
    M = f.done(eye=dict(iris='#3a7a5a', iris2='#8ac8a0', pupil=0.42), pal={C1: '#8ac860', C5: '#e0c060'})
    M.meta['flap']['hz'] = 9.0; M.meta['flap']['amp'] = 0.6
    return M.rescale(0.1)


if __name__ == '__main__':
    main()
