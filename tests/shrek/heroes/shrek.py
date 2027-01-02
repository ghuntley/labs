"""Shrek: vest, helmet, groom and bath."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kit'))
from figure import *

SKIN = '#8f9c34'
TUNIC = '#d9d0b8'
VEST = '#4a3324'


def head_sculpt():
    s = Sculpt(0.5, k=0.05)
    s.ell((0, 0.03, -0.015), (0.125, 0.118, 0.13), back=0.15, e=2.15)                 # cranium
    s.ell((0, -0.125, 0.015), (0.165, 0.135, 0.15), back=0.16, k=0.09)                # jaw mass
    s.ell((0, -0.07, 0.06), (0.145, 0.085, 0.115), k=0.06)
    s.cone((0, -0.10, -0.05), (0, -0.30, -0.07), 0.14, 0.15, k=0.07)                  # neck
    s.ell((0, -0.215, 0.115), (0.08, 0.048, 0.058), k=0.045)                          # chin
    s.ell((0, -0.255, 0.06), (0.125, 0.05, 0.1), k=0.05)                              # double chin
    s.ell((0, -0.115, 0.118), (0.1, 0.065, 0.07), k=0.04)                             # muzzle
    def side(_):
        s.ell((0.112, -0.155, 0.05), (0.068, 0.085, 0.1), k=0.06)                     # jowl
        s.ell((0.09, -0.06, 0.115), (0.05, 0.04, 0.045), R=(0, 20, -15), k=0.035)     # cheek
        s.ell((0.105, -0.03, 0.07), (0.04, 0.04, 0.06), k=0.04)
        s.tube([(0.014, 0.028, 0.125), (0.05, 0.042, 0.126), (0.088, 0.034, 0.104), (0.112, 0.015, 0.07)], [0.02, 0.023, 0.021, 0.016], k=0.03)
    s.sym(side)
    s.sym(lambda _: s.ell((0.055, 0.0, 0.145), (0.034, 0.024, 0.03), op='sub', k=0.025))
    s.cone((0, 0.02, 0.122), (0, -0.035, 0.18), 0.018, 0.03, k=0.025)                 # nose
    s.ell((0, -0.045, 0.188), (0.04, 0.03, 0.032), k=0.015)
    s.sym(lambda _: s.ell((0.04, -0.055, 0.17), (0.026, 0.021, 0.026), k=0.012))
    s.sym(lambda _: s.ell((0.022, -0.073, 0.188), (0.011, 0.007, 0.013), op='sub', k=0.006))
    s.sym(lambda _: s.tube([(0.066, -0.062, 0.178), (0.098, -0.098, 0.165), (0.115, -0.14, 0.145)], [0.004, 0.006, 0.004], op='sub', k=0.022))
    s.ell((0, -0.172, 0.19), (0.05, 0.012, 0.02), op='sub', k=0.03)
    return s


def make_face(res=1.0):
    s = head_sculpt()
    E = Eye((0.055, 0.0, 0.106), 0.024, fwd=(0.12, 0, 1), gaze=(0.02, 0, 1), w=0.98, top=0.5, bot=0.38, tilt=0.06, peak=-0.2, lid=0.17, reach=1.8, crease=0.9, iris=0.52)
    seam = [s.front(x, -0.126 + 0.008 * (x / 0.092) ** 2) for x in np.linspace(0, 0.092, 6)]
    M = Mouth(seam, (0, -0.06, -0.01), lip=(0.010, 0.013), full=(0.004, 0.006), reach3=(0.035, 0.06, 0.05), open=0.34, under=0.17)
    H = Head(s, E, M, size=0.42, res=res, extra=[(0.06, 0.06, 0.13), (0, -0.23, 0.16), (0.03, -0.05, 0.2)],
             lm=dict(brow_in=(0.02, 0.036, 0.148), brow_mid=(0.056, 0.05, 0.146), brow_out=(0.098, 0.036, 0.115), nose=(0, -0.045, 0.22), ala=(0.045, -0.055, 0.19), cheek=(0.095, -0.065, 0.155)))
    m = paint_face(H, SKIN, lip='#8c8446', lipw=0.75, blush='#a39a3c', blushw=0.35, liner='#3a3018', linerw=0.7, nose=0.3, socket=0.18)
    f1 = cells(m.v * 90)[:, 0]; m.tint('#6f6a2a', sstep(0.25, 0.1, f1) * sstep(0.05, 0.1, m.v[:, 1]) * 0.5)
    F = Face(H); F.build()
    teeth(F, n=7, col='#e8dcb8', jitter=0.08)
    tongue(F)
    brows(F, w=0.0085, th=0.004, col='#3a2e1c', hairs=int(24 * res), taper=(0.9, 1.0, 0.4))
    return F


def make_body():
    return Body(h=2.2, k=1.0, hip=0.86, knee=0.47, ankle=0.11, shoulder=1.62, neck=1.72, headj=1.80, headz=0.06,
                sw=0.39, hw=0.2, ua=0.36, fa=0.33, hand=1.75, fthick=1.45, flen=0.95, palm=1.0,
                pelvis=(0.33, 0.25, 0.24), belly=(0.41, 0.36, 0.26), waist=(0.43, 0.37, 0.27), chest=(0.40, 0.27, 0.26), top=(0.33, 0.17, 0.2),
                neckr=0.17, neckz=0.0, delt=0.135, uar=(0.125, 0.10), far=(0.105, 0.075), thr=(0.17, 0.115), shr=(0.11, 0.08), calf=0.02,
                foot=(0.36, 0.17), gut=0.08, seat=0.04, pec=0.03, trap=0.11, hunch=0.03, blend=1.8)


HEAD_AT = A([0, 2.0, 0.12]); HS = 1.36


def build(look='vest', res=1.0):
    M = Model('shrek_' + look)
    B = make_body(); B.rig(M)
    F = make_face(res)
    skin = B.mesh(int(9000 * res), cell=0.012)
    skin.paint(SKIN, 'skin')
    G = Garb(B, skin, res)
    J = B.J
    dressed = look != 'bath'
    tunic, vest, legs, boots = (TUNIC, VEST, '#6b4a26', '#3b2a20') if look != 'groom' else ('#efe9dc', '#5d6b34', '#5a4630', '#2e211a')
    if dressed:
        neckline = lambda V: np.hypot(V[:, 0], (V[:, 2] - 0.06) * 1.1) - 0.21 + np.maximum(0, 1.6 - V[:, 1]) * 3
        G.shell(lambda V: np.minimum.reduce([V[:, 1] - 1.08, 1.06 - np.abs(V[:, 0]), neckline(V)]),
                off=0.018, col=tunic, mat='linen', th=0.012, lip=0.03,
                disp=lambda V, n: wrinkles(V, (1, 0, 0), 9, 0.008) * sstep(0.45, 0.6, np.abs(V[:, 0])) + 0.006 * noise(V * 6, 2))
        sk = G.drape(1.25, 0.62, rows=16, n=56, off=lambda t: 0.012 + 0.03 * np.minimum(1, t * 4), flare=0.03, hang=0.55, col=tunic, mat='linen', fold=0.012, nf=13, th=0.012, hemwave=0.01)
        leg_skirt(sk, B, 0.95, 0.55, 0.7)
        G.shell(lambda V: np.minimum(1.15 - V[:, 1], V[:, 1] - 0.12), off=0.008, col=legs, mat='plaid', th=0)
        bs = Sculpt(2.2, k=0.03); an = J['foot']
        B.foot_shape(bs, an, 0.018); bs.cone(an - [0, 0.03, 0], an + [0, 0.09, 0], 0.095, 0.1)
        bs.cut((0, 0.0, 0), (0, -1, 0), k=0.01)
        boot = bs.mesh(0.008, int(900 * res)).paint(boots, 'leather'); G.weigh(boot); G.add(boot.both())
        G.band(0.95, 0.055, off=0.05, th=0.014, col='#4b3020', tilt=0.05)
        vf = lambda V: np.minimum.reduce([V[:, 1] - 1.27, 0.40 - np.abs(V[:, 0]),
                                          np.maximum(np.abs(V[:, 0]) - (0.07 + np.maximum(0, V[:, 1] - 1.45) * 0.9), -V[:, 2]),
                                          np.hypot(V[:, 0], V[:, 2] - 0.05) - 0.25])
        G.shell(vf, off=0.045, col=vest, mat='croc' if look != 'groom' else 'brocade', th=0.02, lip=0.02, hide=False)
        p, _ = G.on_trunk(1.47, 0.0, 0.07)
        for sg in (1, -1):
            G.add(sweep(spline([p + [sg * 0.09, 0.0, -0.02], p, p + [sg * 0.03, -0.09, 0.03]], per=5), 0.008, 6).paint('#2a1c14', 'leather'))
            G.add(sweep(spline([p, p + [sg * 0.06, 0.03, 0.01], p + [sg * 0.07, -0.02, 0.01], p + [0, -0.005, 0]], per=5), 0.007, 6).paint('#2a1c14', 'leather'))
    else:
        mud = sstep(1.25, 1.0, skin.v[:, 1] + 0.08 * noise(skin.v * 5, 3))
        skin.tint('#5a3d24', mud); skin.a['mat'] = np.where(mud > 0.5, MAT['mud'], MAT['skin']).astype(float)
    body = G.bare() if dressed else skin
    hands = B.hand(SKIN, 'skin', res, nails='#b8b080').both()
    M.jiggle('belly', 'spine', (0, 1.05, 0.2), max=0.025, hz=3.0, gain=0.8)
    allb = [m for m in [body] + G.parts if len(m.f)]
    for m in allb: m.blend('belly', np.exp(-(((m.v - [0, 1.08, 0.38]) / [0.35, 0.28, 0.3]) ** 2).sum(1)) * 0.8)
    occlude(allb + [hands], 0.35, 16)
    for m in allb: B.helpers(M, m)
    ear, C = trumpet_ear((0.118, 0.035, -0.02), (1, 0.55, -0.1), 0.085, 0.014, 0.034, SKIN, '#7a4a2a')
    ear.tf(None, HEAD_AT, HS); C = C * HS + HEAD_AT
    ears = add_ears(M, ear, C, up=(0, 0, 0.3), down=(0, -0.4, -0.7))
    add_head(M, F, HEAD_AT, HS, neck=(1.86, 1.66), eye=dict(iris='#6e3b1a', iris2='#a8702e', pupil=0.42))
    M.add(merge(allb + [hands, ears]), 'body', 'body')
    mouth = F.world(F.H.seam3[0])
    B.sockets(M, top=(0, 2.2, 0.08), mouth=mouth)
    B.measure(M, 0.24, mouth, 1.0, 'ogre')
    M.meta['look'] = dict(scatter=[1.0, 0.55, 0.25], blush=[1.25, 0.75, 0.6], accent='#3a2614')
    M.meta['classes'] = {'croc': {'scale': 6}, 'linen': {'scale': 8}, 'skin': {'scale': 10}}
    return M


if __name__ == '__main__':
    run(build, 'heroes', 'shrek', ['vest'])
