"""Models the swamp chapters hand about and the camera lingers on. Packed into assets/swamp/handprops.glb.
Tools run along +Y from the grip at the origin; their working face looks toward +Z."""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from homely import *
import kit

MODELS = {}


def model(name, **ex):
    def wrap(f): MODELS[name] = (f, ex); return f
    return wrap


def skinm(c, **k): return gloss(c, **{'rough': .4, 'sss': .4, **k})


def fin(s, m, pts, t=.008, **k):
    """A thin fin from an outline in (z, y)."""
    s.extrude(m, [(-z, y) for z, y in pts], t, yaw=PI / 2, b=0, **k)


def carp(s, L=.6, back=(.32, .36, .22), belly=(1, .9, .72), m=None):
    """A plump pond fish along +Z, centred on the origin."""
    m = m or gloss('#c8b088', rough=.28, sss=.3)
    prof = [(-.5, .03, .06), (-.38, .05, .09), (-.2, .1, .19), (0, .13, .25), (.18, .13, .24), (.32, .11, .19), (.43, .07, .12), (.5, .03, .05), (.52, 0, 0)]
    n = 14; rings = []; verts, cl, faces = [], [], []
    for z, w, h in prof:
        for k in range(n):
            a = TAU * k / n; up = math.cos(a)
            verts.append((math.sin(a) * w * L, up * h * L, z * L))
            bar = .85 + .15 * math.sin(z * 28)
            cl.append(mulc(mixc(belly, back, smooth((up + .5) / 1.1)), bar))
    for i in range(len(prof) - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n; faces.append((a, a + n, b + n, b))
    s.mesh(m, verts, faces, None, True, cl)
    F = gloss('#a8683a', rough=.45, sss=.5)
    q = lambda P: [(z * L, y * L) for z, y in P]
    fin(s, F, q([(-.46, .04), (-.72, .24), (-.64, 0), (-.72, -.22), (-.46, -.04)]))
    fin(s, F, q([(-.25, .14), (-.2, .3), (-.05, .36), (.1, .33), (.16, .2)]))
    fin(s, F, q([(-.3, -.1), (-.3, -.24), (-.12, -.2)]))
    for sg in (-1, 1):
        with s.at(sg * .12 * L, -.08 * L, .18 * L, yaw=-sg * .5, rz=sg * .6): fin(s, F, q([(0, .03), (-.16, .05), (-.14, -.06), (0, -.03)]))
        s.ball(gloss('#f0e8d0', rough=.15), sg * .095 * L, .06 * L, .33 * L, .045 * L, (.6, 1, 1), n=10)
        s.ball(gloss('#101010', rough=.1), sg * .118 * L, .06 * L, .335 * L, .024 * L, (.5, 1, 1), n=8)
        s.tube(paint('#4a3a24'), curve([(sg * .1 * L, .14 * L, .22 * L), (sg * .135 * L, 0, .2 * L), (sg * .1 * L, -.14 * L, .23 * L)], 3), .008 * L, 4)
    s.torus(skinm('#c08070'), 0, -.02 * L, .51 * L, .03 * L, .014 * L, n=10, k=5, rx=PI / 2)


@model('hp_fish')
def _(s): carp(s)


@model('hp_grub')
def _(s):
    m = skinm('#8aa83a', rough=.3, sss=.6)
    for i in range(7):
        t = i / 6; r = .045 * (.7 + .4 * math.sin(t * PI))
        s.ball(m if i % 2 else skinm('#a8b84a', rough=.3, sss=.6), 0, .03 * math.sin(t * PI), -.12 + t * .24, r, (1, 1, .8), n=10)
    for sg in (-1, 1): s.ball(gloss('#181008', rough=.1), sg * .02, .02, .15, .009, n=6)


@model('hp_toothbrush')
def _(s):
    """Long-handled brush; bristles at y = .42 facing +Z."""
    W = lit('wood_beam', (2.4, 2.2, 2.0), var=0, uv=3)
    s.tube(W, [(0, -.25, 0), (.005, 0, 0), (0, .25, .005), (0, .36, 0), (0, .48, 0)], [.024, .028, .024, .03, .024], 8, flat=.7)
    B = paint('#d8c8a0', var=.15)
    for i in range(6):
        for j in (-1, 0, 1): s.rod(B, (j * .018, .36 + i * .022, .005), (j * .024 + jit(.004), .36 + i * .022 + jit(.005), .07), .012, .009, n=4)
    s.blob(gloss('#7aa82a', rough=.2, sss=.5), 0, .42, .075, .035, (.8, 1.8, .6), sub=1)


@model('hp_paintbrush')
def _(s):
  with s.at(s=(1.8, 1.3, 1.8)): _brush(s)


def _brush(s):
    """Bundle of twigs bound to a stick; tip at y = .45."""
    s.tube(STICK, [(0, -.15, 0), (.01, .1, 0), (0, .34, 0)], [.018, .02, .022], 7)
    lash(s, (0, .3, 0), UP, .03, 4, .008)
    for i in range(16):
        d = ring(rnd(0, TAU)) * rnd(0, .03)
        s.rod(paint('#5a7a2a', var=.2), d + UP * .27, d * 1.3 + UP * rnd(.42, .47), .012, .005, n=4)


@model('hp_pail')
def _(s):
    stave_bucket(s, .24, .4, 12, OAK, gloss('#4a5a30', rough=.1))
    for i, (x, z, a) in enumerate(((.08, .02, .4), (-.08, -.04, 2.6), (0, .1, 4.4))):
        with s.at(x, .42, z, yaw=a, rx=-1.9): carp(s, .36)


@model('hp_bucket')
def _(s): stave_bucket(s, .24, .4, 12)


@model('hp_snag')
def _(s):
    """A broken bough jammed in the chute."""
    gnarl(s, ROOT, [(-.7, -.3, 0), (-.2, .5, .1), (.2, 1.1, -.1), (.35, 1.7, .1)], .26, .1, n=9, jag=1.5, col=mossy(amt=.7))
    gnarl(s, ROOT, [(-.2, .5, .1), (-.5, 1.0, .2), (-.6, 1.4, .3)], .12, .04, n=6, jag=1)
    gnarl(s, ROOT, [(.1, .9, 0), (.6, 1.2, -.2), (.8, 1.5, -.2)], .1, .03, n=6, jag=1)
    leafy(s, (.4, 1.7, .1), .45, 8, .4, m=STILL); leafy(s, (-.6, 1.4, .3), .35, 6, .35, m=STILL)


@model('hp_logbar')
def _(s):
    """A log lying across the chute, to hop over."""
    gnarl(s, BARK, [(-1.8, .25, 0), (0, .35, .1), (1.8, .25, 0)], .3, .26, n=10, col=mossy(amt=.8), jag=.8)
    gnarl(s, ROOT, [(.6, .5, 0), (.8, .8, .2)], .1, .05, n=6, jag=1)


@model('hp_toadstool')
def _(s):
    """A glowing prize mushroom, floating."""
    s.lathe(skinm('#e8dcc0'), [(0, 0), (.06, 0), (.05, .15), (.045, .25), (0, .26)], n=10, sharp=90)
    s.lathe(glow('#ffb040', 2.2), [(0, .22), (.17, .22), (.18, .25), (.12, .35), (0, .39)], n=14, sharp=90)
    for i in range(6):
        d = ring(i * 1.05) * .1; s.ball(glow('#fff0c0', 3), d.x, .355, d.z, .022, (1, .5, 1), n=6)


@model('hp_wax')
def _(s):
    """A lump of earwax."""
    s.blob(gloss('#d8a030', rough=.35, sss=.7), 0, 0, 0, .07, (1, .85, 1), sub=2, rough=.3)


@model('hp_waxcandle')
def _(s):
    """A hand-rolled earwax candle on a dish."""
    W = gloss('#d8a030', rough=.38, sss=.7)
    s.lathe(IRON, [(0, 0), (.1, 0), (.13, .03), (.12, .035), (.09, .015), (0, .015)], n=16)
    s.lathe(W, [(0, .01), (.075, .01), (.062, .06), (.058, .2), (.055, .32), (.04, .33), (0, .31)], n=16, sharp=90,
            rfn=lambda a, h, r: r * (1 + .1 * math.sin(a * 3 + h * 40) + .06 * nz(a, h * 20)))
    for i in range(5):
        d = ring(i * 1.3); y = rnd(.2, .32); s.tube(W, [d * .055 + UP * y, d * .065 + UP * (y - .06), d * .066 + UP * (y - rnd(.1, .16))], [.012, .01, .016], 5)
    s.rod(BLACK, (0, .31, 0), (.005, .36, 0), .005, n=4)


@model('hp_tankard')
def _(s): tankard(s, 1.2)


@model('hp_jug')
def _(s): jug(s, 1.2)


def build():
    P = Pack('swamp')
    for n, (f, ex) in MODELS.items():
        with P.model(n, **ex): f(P)
    P.per_part = True
    P.export('assets/swamp/handprops.glb', meta=False, rays=8)
    open(os.path.join(kit.ROOT, 'realms', 'swamp', 'gen', 'handprops.js'), 'w').write('// Generated by the Blender build of assets/swamp/handprops.glb\nexport default %s;\n' % json.dumps({'names': P.names}))


if __name__ == '__main__':
    run({'handprops': build})
