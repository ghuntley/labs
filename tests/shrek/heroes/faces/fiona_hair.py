"""Fiona's hair: parted in the middle, lifted at the front, swept down over the ears and gathered at the nape."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'kit'))
from locks import *

AUBURN, AUBURN2, AUBURNT = '#4e2a1c', '#5e3424', '#683c2a'

# Her own readings of the shared expressions.
FACES = dict(
    smile=dict(smile=0.85, cheek=0.55, squint=0.2),
    grin=dict(smile=1.0, jawOpen=0.18, upperUp=0.6, lowerDown=0.15, stretch=0.1, squint=0.3),
    laugh=dict(smile=1.05, jawOpen=0.6, gape=0.1, upperUp=0.6, lowerDown=0.2, squint=0.6),
    smirk=dict(smileL=1.05, browUpL=0.8, browDownR=0.5),
    smug=dict(smileL=0.9, smileR=0.55, browUpL=0.8),
    brow=dict(browUpL=1.1, browDownR=0.9, frownR=0.5),
    angry=dict(browDown=1.15, browKnit=1, sneer=0.5, squint=0.35, frown=1.0, upperUp=0.35, lowerDown=0.2, stretch=0.2),
    shout=dict(browDown=1.1, jawOpen=1, gape=0.5, upperUp=0.6, lowerDown=0.4, stretch=0.25, frown=0.5),
    roar=dict(jawOpen=1.1, gape=1, upperUp=0.7, lowerDown=0.4, stretch=0.3, browDown=1.1, squint=0.1),
    fear=dict(browIn=1.1, browUp=0.8, jawOpen=0.45, gape=0.2, stretch=0.8, lowerDown=0.4, frown=0.8),
    shock=dict(browUp=1.15, jawOpen=1, gape=0.3, funnel=0.5),
    surprise=dict(browUp=1.1, jawOpen=0.55),
    sad=dict(browIn=1.15, frown=1.1, chinUp=0.6, blink=0.3, squint=0),
    cry=dict(browIn=1.15, frown=1.1, jawOpen=0.35, gape=0.15),
    disgust=dict(frown=1, sneerL=1.0), annoyed=dict(browDown=0.9, frown=0.8), bored=dict(frown=0.5),
    worried=dict(browIn=1.1, frown=0.85), confused=dict(browUpL=1, browDownR=0.9, frownR=0.7, smileL=0),
    determined=dict(browDown=0.9, frown=0.3), love=dict(smile=0.9), wink=dict(smileL=1.05),
    sly=dict(smileL=1, smileR=0.7), pain=dict(frown=0.9), effort=dict(frown=0.6),
)

# Left half. Each row: position along the parting (0 at the forehead, 1 at the crown), then keys (az, el, swell).
SWEEP = [
    (0.00, [(0, 28, 0.1), (10, 34, 0.8), (31, 26, 1.0), (48, 3, 1.0), (58, -28, 1.0), (104, -50, 0.75), (172, -38, 0.1)]),
    (0.25, [(0, 48, 0.1), (22, 56, 0.95), (56, 36, 1.0), (76, 8, 1.0), (90, -22, 1.0), (126, -42, 0.75), (174, -37, 0.1)]),
    (0.50, [(0, 68, 0.1), (50, 74, 0.9), (88, 48, 1.0), (104, 18, 1.0), (118, -12, 1.0), (144, -34, 0.75), (176, -36, 0.1)]),
    (0.75, [(1, 86, 0.1), (120, 76, 0.9), (128, 52, 1.0), (136, 22, 1.0), (146, -8, 1.0), (160, -30, 0.75), (178, -35, 0.1)]),
    (1.00, [(180, 80, 0.0), (180, 68, 0.8), (180, 48, 1.0), (180, 22, 1.0), (180, -6, 1.0), (180, -26, 0.75), (180, -34, 0.1)]),
]
# Hair from the temples and nape, underneath.
UNDER = [
    (0.00, [(28, 27, 0.0), (42, 18, 0.6), (55, -2, 0.8), (66, -28, 0.8), (118, -48, 0.5), (172, -40, 0.1)]),
    (0.40, [(58, 8, 0.0), (68, -6, 0.5), (78, -24, 0.7), (100, -40, 0.7), (138, -48, 0.5), (174, -41, 0.1)]),
    (0.70, [(110, -30, 0.0), (118, -34, 0.4), (128, -38, 0.5), (140, -42, 0.5), (158, -44, 0.3), (176, -41, 0.1)]),
    (1.00, [(178, -60, 0.0), (178, -57, 0.3), (178, -54, 0.4), (179, -50, 0.4), (179, -46, 0.3), (180, -42, 0.1)]),
]


def style(sc, c=(0, 0.015, -0.005), R=(0.11, 0.136, 0.14, 0.124, 0.135), gather=(0, -0.062, -0.098), sweep=SWEEP, under=UNDER, seed=3, n=1.0, wave=0.0, loose=0.0,
          cols=(AUBURN, AUBURN2, AUBURNT), avoid=None, gr=0.02, look=None):
    """Returns a Locks with .goal and .on(D, off) for fitting crowns and veils."""
    c, gather = A(c), A(gather); L = Locks(*cols, seed=seed, c=c, var=0.05); rng = L.rng
    body = avoid or sc

    def sheet(table, m, k, depth):
        f = np.linspace(0, 1, m)
        # interpolate directions, so guides cross the crown cleanly
        K = keyed([(q, [(*sph(a, el), s) for a, el, s in row]) for q, row in table], f)
        D = unit(K[..., :3]); sw = K[..., 3]
        S = on_scalp(sc, c, D, 0.002)
        O = dome(c, R, D)
        # never inside the skull
        ro = np.linalg.norm(O - c, axis=-1); rs = np.linalg.norm(S - c, axis=-1)
        O = c + D * np.maximum(ro, rs + 0.012)[..., None]
        P = mix(S, O, sw[..., None])
        # gather into a ring round the tie
        ang = f * math.pi; ring = gather + np.stack([np.sin(ang) * gr, -np.cos(ang) * gr * 0.8 + 0 * ang, 0 * ang], 1)
        P[:, -1] = ring; P[:, -2] = mix(P[:, -2], ring, 0.25)
        G = curves(P, k); t = np.linspace(0, 1, k)
        G = clear(G, body, 0.004 + 0.01 * np.sin(np.pi * t)[None], 4)
        G = smooth_sheet(G, 1.0, 1.2); G[:, 0] = P[:, 0]; G[:, -1] = ring
        G = relax(G, 3, pin=(True, True))
        # the two halves meet down the back
        G[-1, 1:-1, 0] = 0; G[-2, 1:-1, 0] *= 0.8
        I = clear(G - unit(G - c) * depth, body, 0.003, 3)
        I = mix(G, I, (sstep(0, 0.15, t) * (1 - sstep(0.85, 1, t)))[None, :, None])
        return G, I

    k = 28
    G, I = sheet(sweep, 24, k, 0.03)
    G2, I2 = sheet(under, 12, k, 0.012)
    cnt = lambda x: int(x * n)
    flows = []
    for sg in (1, -1):
        X = A([sg, 1, 1])
        F = Flow(G * X, I * X, c); U = Flow(G2 * X, I2 * X, c); flows.append(F)
        wv = dict(wave=0.006 + wave, wf=1.2 + wave * 20)
        L.shell(F, d=0.6, m=20, k=18, span=(0.04, 1.0), ao=0.6, lift=0.8, sides=(0.1, 0.0))
        L.shell(U, d=0.7, m=10, k=14, span=(0.3, 1.0), ao=0.45, lift=0.7, fade=(0.2, 0), sides=0.2)
        L.hull(F, d=-0.08, u=(0.04, 1.0))
        L.fill(U, cnt(36), 0.012, ['dense', 'clump'], k=10, d=(0.1, 0.6), ao=(0.7, 0.4), across=2, lift=0.85, taper=(0.4, 1, 0.5), root=0.5)
        L.fill(F, cnt(64), 0.015, 'dense', k=12, d=(0.25, 0.55), ao=(0.85, 0.5), across=2, lift=0.9, taper=(0.6, 1, 0.4), jit=(0.03, 0.02))
        L.fill(F, cnt(100), 0.012, ['clump', 'dense'], k=14, d=(0.0, 0.3), ao=(1.0, 0.65), across=3, cup=0.3, taper=(0.5, 1, 0.35), jit=(0.03, 0.03), drift=0.02, gather=0.5, groups=14, twist=0.2, **wv)
        L.fill(F, cnt(56), 0.008, 'clump', k=12, d=(-0.05, 0.08), ao=(1.0, 0.85), across=2, taper=(0.3, 1, 0.3), jit=(0.2, 0.15), drift=0.03, lift=1.05, twist=0.25, **wv)
        L.fill(F, cnt(36), 0.008, 'wisp', k=12, d=(-0.12, 0.0), span=(0.05, 0.95), jit=(0.3, 0.3), across=2, rise=0.15 + loose, drift=0.06, lift=1.1, alpha=0.9, **wv)
        L.fill(F, cnt(10), 0.012, 'dense', k=12, u=(0.94, 1.0), d=(0.05, 0.3), ao=(1.0, 0.7), across=2, taper=(0.5, 1, 0.4))
        L.fuzz(F, cnt(140), 0.0002, k=10, rise=0.3 + loose, d=(-0.1, 0.0), alpha=0.8, **wv)
        # fine hairs rooted along the hairline soften its edge
        L.fill(F, cnt(24), 0.008, ['clump', 'wisp'], k=12, u=(0, 0.12), d=(0.0, 0.5), span=(0.0, 0.8), jit=(0.0, 0.3), across=2, taper=(0.4, 1, 0.3), ao=(0.9, 0.6), root=0.0)
    L.flows = flows; L.goal = gather; L.c = c
    hull = join([Mesh(m.v, m.f) for m in L.shells])
    outer = join([grid(F.G.transpose(1, 0, 2)) for F in flows]); L.hull = outer
    def on(D, off=0.0):
        D = unit(np.atleast_2d(D)); far = 0.5
        t, _, _ = raycast(outer, c + D * far, -D)
        P = on_scalp(sc, c, D); r = np.where(t < 0, np.linalg.norm(P - c, axis=1), far - t)
        return c + D * (r + off)[..., None]
    L.on = on
    L.spots = [((sg * R[0] * 0.9, c[1] - 0.06, c[2]), (0.05, 0.07, 0.08), 0.8) for sg in (1, -1)] + [((0, c[1] + 0.02, c[2] - R[4]), (0.08, 0.06, 0.05), 0.5)]
    L.wear = lambda M, F: L.add(M, F.at, F.s, L.sway(M, F.at, F.s, L.spots, max=0.005))
    L.look = {**dict(gloss=60, spec=0.035, spec2=0.16, thru=0.4, sheen='#fff0e4', root=0.7, contrast=0.55, fill=0.6), **(look or {})}
    return L


def scalp(c, line, col='#4e2c20', amt=0.75, soft=6.0):
    """Painter darkening the skin under the hair. line: [(az, el)] in degrees."""
    c = A(c); T_ = np.array(line, float)
    def paint(T):
        az, el = azel(T.P - c); e = el - np.interp(np.abs(az), T_[:, 0], T_[:, 1]) + T.noise(900, 1, 4) * 0.6
        w = sstep(-soft, soft * 0.5, e) * amt * sstep(-80, -70, el)
        T.tint(col, w); T.sss *= 1 - w; T.spec *= 1 - 0.7 * w; T.rough = mix(T.rough, 0.7, w); T.ao *= 1 - 0.4 * w
    return paint
