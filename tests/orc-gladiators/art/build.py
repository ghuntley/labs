"""Builds every baked model. Usage: ART_WORK=/tmp/x python3 build.py orc arms human wolf spider ogre colossus
Needs g++ (OpenMP), numpy, scipy, pillow, pymeshlab and xatlas. Arena textures come from textures.py."""
import sys, os, numpy as np
from sculpt import *

OUT = os.environ.get('ART_OUT', os.path.join(HERE, '../../../games/orc-gladiators/assets'))


def grip_frames(J, hand_frame):
    """Rotation taking weapon space (+Y haft, +Z edge) into model space for each hand."""
    out = {}
    for s in 'LR':
        R = hand_frame(s)                      # cols: x, y (fingers), z (grip axis)
        y, z = R[:, 2], R[:, 1]
        x = np.cross(y, z)
        M = np.stack([x, y, z], 1)
        out[s] = [round(float(v), 5) for v in M.T.flatten()]   # column-major 3x3
    return out


def rigid_or_transfer(body, rigid=()):
    ids = [body.sc.bones.index(b) for b in rigid]
    def blend(v, w, out):
        if not ids: return out
        m = w[:, ids].sum(1, keepdims=True)
        return np.where(m > 0.5, w, out)
    return transfer(body, blend)


def build_orc():
    import orc, gear
    from orc import J, BONES
    sc = orc.make_body()
    body = Part('body', sc, 0.005, 15000, soft=0.035, smooth=8, bake=dict(ao=0.14))
    import copy
    ref = copy.copy(body)
    T = transfer(ref)
    parts = [body]
    c = body.v[body.f].mean(1)
    parts.append(split(body, (c[:, 1] > 1.80) & (c[:, 2] > 0.2) & (abs(c[:, 0]) < 0.27), 'head', 2.0))

    def add(name, g, tris, h=0.005, dens=0.8, **kw):
        kw.setdefault('wfn', T)
        if 'bone' in kw: kw.pop('wfn')
        p = Part(name, g, h, tris, density=dens, **kw)
        parts.append(cull_inside(p, sc)); return p

    def mixw(a, b, t):
        def f(v, w):
            w = np.zeros_like(w); w[:, BONES.index(a)] = 1 - t; w[:, BONES.index(b)] = t; return w
        return f

    add('loinF', gear.loin(sc, True), 500, wfn=gear.loin_w(True), smooth=2)
    add('loinB', gear.loin(sc, False), 500, wfn=gear.loin_w(False), smooth=2)
    add('topknot', gear.topknot(sc), 1200, h=0.004, wfn=None, smooth=6)
    add('mohawk', gear.mohawk(sc), 1000, h=0.004, wfn=None, smooth=2)
    add('mane', gear.mane(sc), 1800, h=0.004, wfn=None, smooth=8)
    add('hood', gear.hood(sc), 1400, h=0.004, bone='head')
    for s, x in (('L', 1), ('R', -1)):
        for t in (1, 2):
            add(f'paul{s}{t}', gear.pauldron(sc, s, x, t), 2200 if t == 1 else 3000, h=0.005, wfn=mixw('arm' + s, 'clav' + s, 0.35), smooth=0, dens=0.7)
            add(f'bracer{s}{t}', gear.bracer(sc, s, x, t), 800, h=0.004, bone='fore' + s)
        add('shackle' + s, gear.shackle(sc, s, x), 600, h=0.003, bone='fore' + s)
    add('harness', gear.harness(sc), 1200)
    add('tasset1', gear.tassets(sc, 1), 1600, wfn=None, smooth=0, dens=0.7)
    add('tasset2', gear.tassets(sc, 2), 1800, wfn=None, smooth=0, dens=0.7)
    add('pelt', gear.pelt(sc), 4000, h=0.005, wfn=rigid_or_transfer(ref, ['armL']), smooth=4, dens=0.7)
    add('jerkin', gear.jerkin(sc), 3000, dens=0.7)
    add('fetish', gear.fetish(sc), 4500, h=0.005, wfn=rigid_or_transfer(ref, ['armR']), smooth=4, dens=0.7)
    build('orc', parts, OUT, orc.SKEL, 2048, extra=dict(grip=grip_frames(J, orc.hand_frame)))


def build_arms():
    import arms
    parts = []
    for n, (fn, tris) in arms.ALL.items():
        g = fn()
        p = Part(n, g, 0.004 if n != 'arrow' else 0.0025, tris, bake=dict(ao=0.06, cav=0.004, search=0.012))
        p.meta = getattr(g, 'meta', {})
        p.meta = {k: [round(float(c), 3) for c in v] for k, v in p.meta.items()}
        parts.append(p)
    build('arms', parts, OUT, None, 1536)


def build_human():
    import human as H, copy
    g = H.body(H.base()); bones = H.B.bones; bi = bones.index
    body = Part('body', g, 0.004, 7000, soft=0.025, smooth=6, bake=dict(ao=0.1, cav=0.005))
    ref = copy.copy(body); T = transfer(ref)
    parts = [body]

    def add(name, sc, tris, h=0.004, **kw):
        kw.setdefault('wfn', T)
        if 'bone' in kw: kw.pop('wfn')
        p = Part(name, sc, h, tris, bake=dict(ao=0.08, cav=0.004), **kw); parts.append(cull_inside(p, g)); return p

    def legs(v, w, share=0.8):
        w = np.zeros_like(w); t = np.clip((1.05 - v[:, 1]) / 0.5, 0, 1) * share
        l = np.clip(v[:, 0] / 0.16 * 0.5 + 0.5, 0, 1)
        k = np.clip((0.6 - v[:, 1]) / 0.3, 0, 1) * 0.6
        w[:, bi('hips')] = 1 - t
        for s, m in (('L', l), ('R', 1 - l)):
            w[:, bi('thigh' + s)] = t * m * (1 - k); w[:, bi('shin' + s)] = t * m * k
        return w

    def headmix(v, w):
        w = np.zeros_like(w); t = np.clip((v[:, 1] - 1.52) / 0.14, 0, 1)
        w[:, bi('head')] = t; w[:, bi('chest')] = 1 - t; return w

    add('tabard', H.tabard(g), 300, wfn=lambda v, w: legs(v, w, 0.7))
    add('kettle', H.kettle(g), 1200, wfn=headmix)
    add('helm', H.greathelm(g), 1200, bone='head')
    add('crown', H.greathelm(g, True), 2400, h=0.003, bone='head', density=1.3)
    add('cowl', H.cowl(g), 1200, wfn=headmix)
    add('mitre', H.mitre(g), 1800, h=0.0035, wfn=headmix)
    add('robe', H.robe(g), 1200, h=0.006, wfn=lambda v, w: legs(v, w, 0.75))
    add('plate', H.plate(g), 4500, wfn=None, smooth=1)
    add('regalia', H.plate(g, True), 6500, wfn=None, smooth=1, density=1.2)
    build('human', parts, OUT, H.B.skel, 1536, extra=dict(grip=grip_frames(H.J, H.B.hand_frame)))


def beast(name, tris, h, size, ao, soft=0.03, smooth=5, extra=None):
    import beasts
    g, S = getattr(beasts, name)()
    p = Part('body', g, h, tris, soft=soft, smooth=smooth, bake=dict(ao=ao, cav=ao / 20, search=max(h * 4, 0.012), bump=h * 0.4))
    build(name, [p], OUT, S, size, extra=extra)


def build_wolf(): beast('wolf', 7000, 0.005, 1024, 0.12)
def build_spider(): beast('spider', 6000, 0.005, 1024, 0.12, soft=0.015, smooth=2)
def build_ogre():
    import beasts
    beast('ogre', 12000, 0.008, 1024, 0.25, soft=0.06, smooth=8, extra=dict(grip=grip_frames(beasts.OG.J, beasts.OG.hand_frame)))
def build_colossus(): beast('colossus', 14000, 0.012, 1024, 0.3, soft=0.02, smooth=1)


if __name__ == '__main__':
    for n in sys.argv[1:]:
        print('==', n, flush=True)
        globals()['build_' + n]()
