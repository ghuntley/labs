"""The Ares EVA suit, modelled around the shared skeleton. Part names bind rigid pieces to bones."""
import json, math, os
import numpy as np
from mathutils import Vector, Matrix
from kit import Model, T, R, S, aim, rrect, superellipse, TAU

J = {k: Vector(v) for k, v in json.load(open(os.path.join(os.path.dirname(__file__), 'suit_rig.json')))['P'].items()}


def frame(a, b, fwd=(0, 0, 1)):
    """Matrix at a with +Y toward b and +Z as close to fwd as possible."""
    y = (b - a).normalized(); x = y.cross(Vector(fwd)).normalized(); z = x.cross(y)
    M = Matrix((x, y, z)).transposed().to_4x4(); M.translation = a; return M


def limb(m, a, b, prof, mat='cloth', n=14, folds=0.0, seed=0, sq=1.0, ext=(0, 0)):
    """Soft tube from a to b. prof: [(t, r)]."""
    L = (b - a).length; ts = np.array([p[0] for p in prof]); rs = np.array([p[1] for p in prof])
    rng = np.random.default_rng(seed); ph = rng.uniform(0, 6, 4)
    k = max(4, int(L / 0.024))
    secs = []
    for i in range(k + 1):
        t = -ext[0] + (1 + ext[0] + ext[1]) * i / k; r = np.interp(t, ts, rs)
        ring = []
        for j in range(n):
            an = TAU * j / n
            f = 1 + folds * (math.sin(t * L * 70 + 1.5 * math.sin(an * 2 + ph[0]) + ph[1]) * (0.5 + 0.5 * math.sin(an + ph[2] + t * 9)))
            ring.append((r * f * math.cos(an), t * L, r * f * sq * math.sin(an)))
        secs.append(ring)
    m.loft(secs, mat, m=frame(a, b), smooth=80)


def band(m, a, b, t, r, w, mat, n=16, sq=1.0):
    L = (b - a).length
    m.lathe([(r * .9, t * L - w / 2), (r, t * L - w / 2 + .006), (r, t * L + w / 2 - .006), (r * .9, t * L + w / 2)], mat=mat, n=n, m=frame(a, b) @ S(1, 1, sq), cap=False)


def suit():
    m = Model('suit', size=2048, scale=.25, cell=(1.2, 1.0), ao=.25, bevel=.006, dust=.45, dusth=.75, ground=None, cull=False, grime=.5, streak=0, clothf=.6, bump=.6)
    # ---- soft torso and hips
    with m.part('soft'):
        rows = [(.80, .20, .16, 0), (.86, .33, .24, 0), (.95, .37, .27, 0), (1.05, .35, .26, 0), (1.15, .36, .27, .005), (1.25, .40, .30, .01)]
        secs = []
        for i in range(22):
            y = .80 + i / 21 * .45; w, d, z = [np.interp(y, [r[0] for r in rows], [r[c] for r in rows]) for c in (1, 2, 3)]
            f = 1 + .018 * math.sin(y * 110)
            secs.append([(px * f, y, pz * f + z) for px, pz in superellipse(w, d, 2.6, 28)])
        m.loft(secs, 'cloth', smooth=80)
        for s, g in ((1, 'L'), (-1, 'R')):
            sh, el, ha = J[f'{g} UpperArm'], J[f'{g} Forearm'], J[f'{g} Hand']
            hip, kn, an = J[f'{g} Thigh'], J[f'{g} Calf'], J[f'{g} Foot']
            limb(m, sh, el, [(0, .085), (.3, .078), (1, .066)], folds=.05, seed=1 + s, ext=(.1, .08))
            limb(m, el, ha, [(0, .066), (.4, .064), (1, .05)], folds=.05, seed=3 + s, ext=(.08, -.08))
            m.ball(.068, el, 'clothg', 14)
            limb(m, hip, kn, [(0, .108), (.4, .1), (1, .082)], folds=.04, seed=5 + s, ext=(.12, .06))
            limb(m, kn, an, [(0, .082), (.35, .082), (1, .066)], folds=.05, seed=7 + s, ext=(.06, -.1))
            m.ball(.083, kn, 'cloth', 14)
            band(m, sh, el, .55, .079, .05, 'clotho'); band(m, hip, kn, .55, .1, .05, 'clotho')
            band(m, hip, kn, .3, .108, .025, 'strap')
    # ---- hard upper torso
    with m.part('Spine2'):
        rows = [(1.17, .37, .28, .01), (1.22, .41, .31, .015), (1.32, .45, .33, .02), (1.42, .45, .31, .01), (1.49, .36, .27, 0), (1.53, .27, .25, 0)]
        m.loft([[(px, y, pz + z) for px, pz in superellipse(w, d, 3.0, 32)] for y, w, d, z in rows], 'white', smooth=60)
        m.loft([[(px, y, pz + .012) for px, pz in superellipse(w, d, 3.0, 32)] for y, w, d in ((1.165, .385, .295), (1.2, .41, .315))], 'gun', cap=False)
        m.loft([[(px, y, pz + .02) for px, pz in superellipse(w, d, 3.0, 32)] for y, w, d in ((1.40, .458, .322), (1.425, .452, .314))], 'orange', cap=False)
        # chest pack
        m.box((.24, .13, .09), (0, 1.29, .2), 'grey', .02, seg=2); m.box((.2, .02, .07), (0, 1.36, .2), 'dark', .005)
        m.box((.09, .05, .01), (-.05, 1.3, .247), 'screen', 0)
        for i, c in enumerate(('red', 'yellow', 'blue')): m.cyl(.013, .02, (.03 + i * .032, 1.31, .25), c, 10, axis='z')
        m.box((.08, .015, .015), (.06, 1.265, .25), 'steel', .003)
        for s in (-1, 1):
            m.cyl(.022, .03, (s * .13, 1.22, .15), 'steel', 12, axis='z')
            m.tube([(s * .1, 1.24, .21), (s * .17, 1.18, .19), (s * .23, 1.2, .05), (s * .22, 1.25, -.15)], .016, 'rubber' if s > 0 else 'silver', 8)
        # neck ring
        m.lathe([(.12, 1.5), (.15, 1.51), (.155, 1.54), (.14, 1.555), (.12, 1.555)], (0, 0, .01), 'steel', 28, cap=False)
        # life support pack
        m.box((.44, .62, .22), (0, 1.36, -.26), 'white', .05, seg=3)
        m.box((.36, .2, .04), (0, 1.5, -.375), 'grey', .015); m.box((.3, .16, .03), (0, 1.22, -.375), 'inner2', .01)
        for i in range(6): m.box((.26, .012, .02), (0, 1.16 + i * .024, -.392), 'dark', 0)
        m.box((.46, .05, .23), (0, 1.36, -.26), 'orange', .01)
        for s in (-1, 1):
            m.cyl(.045, .4, (s * .25, 1.33, -.25), 'alu', 14, bev=.03); m.cyl(.05, .03, (s * .25, 1.25, -.25), 'gun', 14); m.cyl(.05, .03, (s * .25, 1.42, -.25), 'gun', 14)
            m.box((.06, .05, .03), (s * .14, 1.6, -.385), 'lampr' if s < 0 else 'lampg', .005)
        m.rod((.17, 1.66, -.3), (.17, 1.95, -.32), .006, 'dark', 5); m.box((.2, .06, .14), (-.05, 1.69, -.26), 'grey', .015)
        for s in (-1, 1): m.tube([(s * .13, 1.6, -.16), (s * .15, 1.53, -.02), (s * .15, 1.45, .13), (s * .13, 1.36, .17)], .018, 'strap', 6)
    with m.part('Pelvis'):
        m.loft([[(px, y, pz) for px, pz in superellipse(.385, .285, 2.6, 28)] for y in (1.0, 1.05)], 'strap', cap=False)
        m.box((.07, .06, .03), (0, 1.025, .145), 'steel', .008)
        for s in (-1, 1): m.box((.06, .12, .12), (s * .2, .99, .03), 'clothg', .02, seg=2)
    # ---- helmet
    with m.part('Head'), m.at(0, 1.69, .02):
        m.ball(.165, (0, 0, -.01), 'white', 32, s=(.95, 1.02, 1.05))
        # visor: front cap of a slightly larger ellipsoid
        def vis(u, v, k=1.0):
            a = (u - .5) * 2.5; e = -.62 + v * 1.25; e *= 1 - .35 * (abs(u - .5) * 2) ** 3
            r = .172 * k
            return (r * .95 * math.sin(a) * math.cos(e), r * 1.02 * math.sin(e) - .005, r * 1.06 * math.cos(a) * math.cos(e))
        m.surf(vis, 24, 12, 'visor')
        edge = [vis(u, 0) for u in np.linspace(0, 1, 16)] + [vis(1, v) for v in np.linspace(0, 1, 8)][1:] + [vis(u, 1) for u in np.linspace(1, 0, 16)][1:] + [vis(0, v) for v in np.linspace(1, 0, 8)][1:-1]
        m.tube(edge, .011, 'gun', 6, 1, closed=True)
        m.cyl(.13, .08, (0, -.14, -.01), 'clothg', 24)
        for s in (-1, 1):
            m.box((.035, .05, .09), (s * .165, .04, .0), 'grey', .01); m.box((.025, .03, .01), (s * .165, .04, .047), 'lamp', 0)
            m.cyl(.03, .02, (s * .158, -.03, -.01), 'steel', 12, axis='x')
    for s, g in ((1, 'L'), (-1, 'R')):
        sh, el, ha = J[f'{g} UpperArm'], J[f'{g} Forearm'], J[f'{g} Hand']
        hip, kn, an, toe = J[f'{g} Thigh'], J[f'{g} Calf'], J[f'{g} Foot'], J[f'{g} Toe0']
        with m.part(f'{g} UpperArm'):
            band(m, sh, el, .12, .094, .05, 'white'); band(m, sh, el, .22, .088, .015, 'steel')
            m.ball(.092, sh + Vector((s * .0, .005, 0)), 'cloth', 16, s=(1, .95, 1))
        with m.part(f'{g} Forearm'):
            band(m, el, ha, .86, .058, .035, 'steel'); band(m, el, ha, .78, .06, .02, 'blue' if s > 0 else 'red')
            with m.at(m=frame(el, ha)):
                L = (ha - el).length
                if s > 0:
                    m.box((.075, .1, .03), (0, L * .5, .068), 'dark', .008); m.box((.055, .07, .01), (0, L * .5, .085), 'screen', 0)
                else:
                    m.box((.04, .05, .035), (0, L * .62, .07), 'dark', .008); m.cyl(.012, .01, (0, L * .62 + .028, .072), 'glass', 8)
        with m.part(f'{g} Hand'):
            f2, f1, f0 = J[f'{g} Finger2'], J[f'{g} Finger1'], J[f'{g} Finger0']
            d = (f2 - ha).normalized()
            side = (f1 - f2); side = (side - d * side.dot(d)).normalized(); nrm = d.cross(side)
            M = Matrix((side, d, nrm)).transposed().to_4x4(); M.translation = ha
            with m.at(m=M):
                secs = [[(px, y, pz) for px, pz in superellipse(w, h, 2.5, 16)] for y, w, h in ((-.03, .09, .08), (.02, .095, .07), (.07, .105, .058), (.11, .105, .05))]
                m.loft(secs, 'clothg', smooth=80)
                for zz in (-1, 1): m.box((.075, .045, .012), (0, .075, zz * .03), 'grey', .005)
            for i in range(4):
                ln = (.075, .085, .08, .065)[i]
                base = ha + d * .1 + side * (.036 - i * .024)
                curl = (J[f'{g} Finger21'] - f2).normalized()
                mid = base + d * ln * .5; end = mid + (d + curl).normalized() * ln * .5
                m.tube([base - d * .01, mid, end], .0125, 'clothg', 8, 3); m.ball(.0125, end, 'cloth', 8)
            t1 = f0 + (f0 - ha).normalized() * .05 + d * .03
            m.tube([ha + d * .03 + side * .03, f0 + side * .01, t1], .016, 'clothg', 8, 3); m.ball(.016, t1, 'cloth', 8)
        with m.part(f'{g} Calf'):
            with m.at(m=frame(kn, an)): m.box((.11, .13, .05), (0, .03, .075), 'white', .02, seg=2)
            band(m, kn, an, .72, .074, .04, 'grey')
        with m.part(f'{g} Thigh'):
            with m.at(m=frame(hip, kn)): m.box((.05, .14, .11), (-s * .1, .2, 0), 'clothg', .02, seg=2)
        with m.part(f'{g} Foot'):
            yaw = math.degrees(math.atan2(toe.x - an.x, toe.z - an.z))
            with m.at(an.x, 0, an.z, ry=yaw):
                m.prism(rrect(.13, .31, .055, 4, 0, .06), .035, (0, .018, 0), 'rubber', plane='xz', bev=.008)
                secs = [[(px, .03 + max(0, pz), z) for px, pz in superellipse(w, h * 2, 2.6, 20)]
                        for z, w, h in ((-.09, .07, .07), (-.07, .115, .14), (0, .125, .16), (.07, .125, .11), (.14, .12, .075), (.19, .1, .06), (.215, .05, .035))]
                m.loft(secs, 'cloth', smooth=70)
                m.box((.135, .02, .03), (0, .125, .09), 'strap', .005, rot=(25, 0, 0))
                m.cyl(.075, .1, (0, .17, 0), 'grey', 16, r2=.07)
    return m


ALL = ['suit']
