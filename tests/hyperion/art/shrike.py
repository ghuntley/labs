# blender -b --python tests/hyperion/art/shrike.py
# The Shrike: armoured chrome segments bound rigidly to the shared rig, so it moves with the same clips.
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector as V
from kit import Model, M, curve, taper
from pack import Pack, GAME, load

bpy.ops.wm.read_factory_settings(use_empty=True)
meta, _ = load(f'{GAME}/assets/cast/kassad.bin')
J = np.array(meta['J']).reshape(-1, 3)
BONES = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head', 'clavL', 'uaL', 'faL', 'handL', 'fingL', 'fing2L',
         'clavR', 'uaR', 'faR', 'handR', 'fingR', 'fing2R', 'thL', 'shL', 'ftL', 'toeL', 'thR', 'shR', 'ftR', 'toeR']
B = {b: i for i, b in enumerate(BONES)}
# lengthen limbs a little for an inhuman silhouette
J = J.copy()
for s, sg in (('L', 1), ('R', -1)):
    o = J[B['ua' + s], 0]
    for k in ('fa', 'hand', 'fing', 'fing2'): J[B[k + s], 0] = o + (J[B[k + s], 0] - o) * 1.18
CH, DK, EYE = M('chrome'), M('dark'), M('eye')
parts = {}
EXTRA = []
r = random.Random(7)
def P(b):
    if b not in parts: parts[b] = Model(b, 0, False)
    return parts[b]
def j(b): x, y, z = J[B[b]]; return V((x, -z, y))  # to Blender axes
F = V((0, -1, 0)); U = V((0, 0, 1)); X = V((1, 0, 0))


def seg(b, a, c, prof, n=10, flat=1.0, mat=CH, up=(0, -1, 0)):
    m = P(b); pts = [a.lerp(c, t) for t, _ in prof]; m.tube(mat, pts, [w for _, w in prof], n, True, flat, up=up)


def thorn(b, a, d, L, w, bend=None, flat=.35):
    d = V(d).normalized(); P(b).spike(CH, a, a + d * L, w, 4, flat, bend=bend)


def core(b, a, c, w): seg(b, a, c, [(0, w), (1, w)], 6, mat=DK)

# torso
h, sp, c1, c2, nk, hd = [j(b) for b in BONES[:6]]
seg('hips', h - U * .1, h + U * .1, [(0, .05), (.4, .15), (1, .12)], 10, .7)
for s in (-1, 1): thorn('hips', h + X * s * .1, X * s + U * .6, .16, .04); thorn('hips', h + F * .06, -U + F * .3, .2, .05)
core('spine', sp - U * .05, c1 + U * .03, .07)
for k in range(5):
    z = sp.lerp(c1, k / 5) - U * .02
    for s in (-1, 1):
        P('spine').tube(CH, curve([z + F * .085 + U * .01, z + F * .06 + X * s * .08 + U * .03, z + X * s * .11 - F * .02 + U * .05, z + X * s * .05 - F * .08 + U * .04], 2), [.022, .024, .022, .02, .018, .014, .01], 4, False, .5)
    thorn('spine', z - F * .07, -F + U * .5, .12, .025)
seg('spine', sp - U * .03, c1 + U * .03, [(0, .1), (.5, .085), (1, .11)], 8, .7, mat=DK)
core('chest', c1, c2, .08)
seg('chest', c1 - U * .02, c2 + U * .02, [(0, .11), (.5, .14), (1, .16)], 10, .68, mat=DK)
for k in range(4):
    z = c1.lerp(c2, k / 4); w = .13 + k * .015
    for s in (-1, 1):
        P('chest').tube(CH, curve([z + F * w * .72 - U * .02, z + F * w * .6 + X * s * w * .7 + U * .02, z + X * s * w * 1.05 + U * .05, z + X * s * w * .6 - F * w * .6 + U * .04], 2), [.03, .032, .03, .028, .024, .02, .012], 4, False, .5)
    thorn('chest', z - F * w * .6, -F + U * .6, .18, .03)
seg('chest2', c2 - U * .02, nk, [(0, .15), (.35, .21), (.7, .22), (1, .08)], 14, .62)
for s in (-1, 1):
    for k in range(3):  # rib blades
        o = c2 + U * (.02 + k * .055) + F * .1 + X * s * .03
        P('chest2').tube(CH, curve([o, o + X * s * .12 + F * .03 + U * .02, o + X * s * .2 - F * .06 + U * .05], 3), taper(7, .03, .005), 4, False, .4)
    thorn('chest2', c2 + U * .08 + F * .12 + X * s * .07, F + U * .3 + X * s * .2, .2, .03)
    thorn('chest2', c2 + U * .12 - F * .1 + X * s * .1, -F + U + X * s * .5, .38, .045, bend=U * .05)
    # lower pair of arms, on bones of their own
    side = 'L' if s > 0 else 'R'; lo, lf = 'lo' + side, 'lf' + side
    sh = c1 + U * .06 + X * s * .15; el = sh + X * s * .2 - U * .26 + F * .06; wr = el + X * s * .06 - U * .1 + F * .32
    for b, par, at in ((lo, 'chest', sh), (lf, lo, el)):
        B[b] = len(BONES); BONES.append(b); EXTRA.append([b, B[par], round(at.x, 4), round(at.z, 4), round(-at.y, 4)])
    P('chest').ball(DK, *sh, .05)
    seg(lo, sh, el, [(0, .04), (.3, .05), (1, .03)], 8); seg(lf, el, wr, [(0, .035), (.3, .045), (1, .025)], 8)
    P(lf).ball(DK, *el, .035)
    thorn(lf, el, -F - U * .3, .18, .03)
    for f in range(4):
        d = (wr - el).normalized() + X * s * (f - 1.5) * .25 + U * (f - 1.5) * .15
        thorn(lf, wr, d, .24, .016, bend=-U * .04)
thorn('chest2', c2 + U * .1 + F * .13, F + U * .5, .26, .035)
# neck and head
core('neck', nk - U * .03, hd + U * .05, .045)
for k in range(3): seg('neck', nk + U * k * .03, nk + U * (k * .03 + .025), [(0, .06), (1, .055)], 8)
hc = hd + U * .1 + F * .02
def skull(z, w, d, fo):
    # keeled, angular cross-section
    return [tuple(hc + V(q) + V((0, -fo, z))) for q in ((0, -d * 1.15, 0), (w * .55, -d * .8, 0), (w, -d * .1, 0), (w * .8, d * .6, 0), (0, d, 0), (-w * .8, d * .6, 0), (-w, -d * .1, 0), (-w * .55, -d * .8, 0))]
P('head').loft(CH, [skull(*q) for q in ((-.15, .012, .02, .08), (-.1, .045, .06, .05), (-.04, .07, .095, .025), (.02, .085, .11, .0), (.08, .075, .11, -.03), (.13, .04, .09, -.07), (.16, .01, .04, -.12))], smooth=False)
for s in (-1, 1):
    e = hc + X * s * .036 + F * .1 + U * .012
    with P('head').at(*e, rz=s * 32, ry=s * -22):
        P('head').ball(DK, 0, 0, 0, .03, (1.25, .5, .55), 1, smooth=False)
        P('head').ball(EYE, 0, -.01, 0, .02, (1.3, .6, .42), 1, smooth=False)
    P('head').tube(CH, [hc + F * .125 + U * .03, e + U * .022 + F * .012, hc + X * s * .1 + U * .06 - F * .0, hc + X * s * .15 + U * .12 - F * .12], [.012, .02, .022, .001], 4, False, .6)
    thorn('head', hc + X * s * .06 - U * .07 + F * .04, X * s * .4 - U + F * .1, .12, .022)
    thorn('head', hc + X * s * .07 - U * .02 + F * .04, X * s - F * .8 - U * .1, .13, .02)
    for k in range(3): thorn('head', hc + X * s * .05 + U * (.08 - k * .04) - F * .04, X * s * (.5 + k * .35) - F + U * (.8 - k * .45), .28 - k * .05, .03, bend=U * .03)
thorn('head', hc + F * .1 + U * .05, F * .7 + U, .28, .03, bend=F * .05)
thorn('head', hc + U * .12 - F * .06, U * .6 - F, .3, .04)
with P('head').at(*(hc + F * .118 - U * .07), rx=-12):
    P('head').ball(DK, 0, .004, 0, .04, (.9, .5, .6), 1)
    for k in range(9):
        x = (k - 4) * .008; y = abs(x) * .5
        P('head').spike(CH, V((x, y - .012, .022)), V((x, y - .016, -.004)), .004, 3); P('head').spike(CH, V((x, y - .012, -.022)), V((x, y - .016, .002)), .004, 3)

for s, sg in (('L', 1), ('R', -1)):
    S = X * sg
    cl, ua, fa, ha, f1, f2 = [j(b + s) for b in ('clav', 'ua', 'fa', 'hand', 'fing', 'fing2')]
    seg('clav' + s, cl, ua, [(0, .05), (1, .06)], 8)
    P('ua' + s).ball(CH, *(ua + U * .02), .1, (1.2, 1, .8), 2)
    for k in range(4): thorn('ua' + s, ua + U * .06 + F * (k - 1.5) * .05, U + S * (.2 + k * .25) - F * (k - 1.5) * .3, .3 - abs(k - 1.5) * .06, .035, bend=-S * .03)
    core('ua' + s, ua, fa, .03); seg('ua' + s, ua, fa, [(.1, .055), (.4, .065), (.9, .04)], 8)
    core('fa' + s, fa, ha, .025); seg('fa' + s, fa, ha, [(.02, .045), (.3, .058), (.95, .032)], 8)
    thorn('fa' + s, fa, -S * .6 - F, .22, .035)
    for k in range(3): thorn('fa' + s, fa.lerp(ha, .3 + k * .25) - F * .03, -F - S * .5, .16 - k * .02, .025)
    thorn('fa' + s, fa.lerp(ha, .85) + U * .03, S + U * .5, .2, .02)
    seg('hand' + s, ha, f1, [(0, .035), (.6, .05), (1, .045)], 8, .5, up=(0, 0, 1))
    for f in range(4):
        o = f1 + F * (f - 1.5) * .025
        seg('fing' + s, o, o + S * .06, [(0, .012), (1, .011)], 5)
        thorn('fing2' + s, o + S * .05, S + F * (f - 1.5) * .12, .26, .014, bend=-U * .05, flat=.6)
    thorn('hand' + s, ha + S * .04 + F * .04, S + F, .16, .014)
    th, kn, ft, to = [j(b + s) for b in ('th', 'sh', 'ft', 'toe')]
    core('th' + s, th, kn, .04); seg('th' + s, th, kn, [(0, .08), (.3, .095), (.95, .05)], 10, .9)
    thorn('th' + s, th.lerp(kn, .3) + S * .07, S + U * .8, .18, .03)
    core('sh' + s, kn, ft, .03); seg('sh' + s, kn, ft, [(.03, .05), (.3, .065), (.95, .035)], 8)
    P('sh' + s).ball(CH, *(kn + F * .03), .06, sub=1, smooth=False)
    thorn('sh' + s, kn + F * .06, F + U * .8, .22, .035)
    for k in range(2): thorn('sh' + s, kn.lerp(ft, .35 + k * .3) - F * .04, -F + U * .6, .15, .025)
    seg('ft' + s, ft + U * .02, V((to.x, to.y, .04)), [(0, .045), (.5, .055), (1, .05)], 8, .7, up=(0, 0, 1))
    thorn('ft' + s, ft - F * .02, -F + U * .2, .14, .025)
    for f in (-1, 0, 1): thorn('toe' + s, V((to.x + f * .03, to.y + .02, .04)), F + X * f * .3 - U * .15, .14, .02)

pos, nor, rm, jn = [], [], [], []
for b, m in parts.items():
    bm = m.bm; bmesh.ops.triangulate(bm, faces=bm.faces); bm.normal_update()
    for f in bm.faces:
        mat = m.mats[f.material_index]
        val = {'chrome': (.14, 1), 'dark': (.5, .6), 'eye': (0, 0)}[mat]
        for l in f.loops:
            p = l.vert.co; n = l.vert.normal if f.smooth else f.normal
            pos.append((p.x, p.z, -p.y)); nor.append((n.x, n.z, -n.y)); rm.append(val); jn.append(B[b])
pos, nor, rm, jn = map(np.array, (pos, nor, rm, jn))
rec = np.concatenate([np.round(pos / 2.5 * 8191) * 4, np.round(nor * 63) * 2, np.round(rm * 255), jn[:, None]], 1).astype(np.int32)
u, inv = np.unique(rec, axis=0, return_inverse=True); inv = inv.ravel()
assert len(u) < 65536
dl = lambda z: np.diff(np.asarray(z).astype('<i4').T, axis=1, prepend=0).astype('<i2')
jj = np.zeros((4, len(u)), 'u1'); jj[0] = u[:, 8]; ww = np.zeros((4, len(u)), 'u1'); ww[0] = 255
pk = Pack()
out = {'J': np.round(J, 4).ravel().tolist(), 'eye': [0.038, round(hc.z, 3), round(-hc.y + .1, 3)], 'f': 0, 'sc': 2.5, 's': 1.62, 'n': len(u), 'bare': 1,
       'p': pk.add(dl(u[:, :3])), 'nr': pk.add(u[:, 3:6].T, 'i1'), 'rm': pk.add(u[:, 6:8].T, 'u1'), 'uv': pk.add(np.zeros((2, len(u))), '<i2'),
       'j': pk.add(jj), 'w': pk.add(ww), 'i': pk.add(dl(inv[:, None])), 'op': len(inv), 'extra': EXTRA}
pk.save(f'{GAME}/assets/cast/shrike.bin', out)
print('SHRIKE', len(u), len(inv) // 3)
