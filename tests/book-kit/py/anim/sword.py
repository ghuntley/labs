"""One-handed sword work, keyed over captured body motion."""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
import edit as E, author as A, retarget as rt

LOOK = [0, 1.5, 4.0]
G = dict(t=0, hips=[0, 0.885, 0], hip=[6, -32, 0], bend=[8, 14, 0], head=[4, 0, 0],
         fL=[0.13, 0.24], fyawL=-12, fpitchL=0, fR=[-0.15, -0.24], fyawR=-55, fpitchR=8,
         hR=[-0.16, 1.12, 0.36], bR=[0.12, 0.62, 0.78], eR=[0, -0.78, 0.62], pR=[-0.5, -1, -0.2],
         hL=[0.2, 1.18, 0.26], pL=[0.6, -1, -0.2], dL=[-0.2, 0.5, 0.8], nL=[-0.8, -0.3, 0.3])


def K(t, **kw): return {'t': t, **kw}


def guard(t, dz=0.0, dx=0.0, **kw):
    k = {**G, 't': t}
    k['hips'] = [G['hips'][0] + dx, G['hips'][1], G['hips'][2] + dz]
    k['fL'] = [G['fL'][0] + dx, G['fL'][1] + dz]; k['fR'] = [G['fR'][0] + dx, G['fR'][1] + dz]
    k.update(kw); return k


def feet(dz, which='LR', dx=0.0):
    return {'f' + s: [G['f' + s][0] + dx, G['f' + s][1] + dz] for s in which}


_life = None
def src_life():
    global _life
    if _life is None:
        m = rt.load('accad:E8_Bounce').cut(1.0, 6.5); E.center(m); E.close_loop(m, 0.3); _life = m
    return _life


def done(m, hits=(), travel=True, k=0.35, **meta):
    A.life(m, src_life(), k, ['spine', 'chest', 'chest2', 'neck', 'head', 'clavL', 'uaL', 'faL'])
    A.follow(m, ('head', 'uaL', 'handL'), 16, 0.45, 0.6)
    m.hand('R', 'grip'); m.hand('L', 'loose')
    E.share_twist(m, 0.5)
    m.meta.update({'src': 'authored+accad', 'cat': 'fight', 'tags': ['combat', 'sword'], 'props': {'R': 'sword'}, **meta})
    if travel and not m.loop: E.extract_root(m, 0.12)
    if hits:
        m.meta['hits'] = []
        for t in hits:
            # contact where the outer third of the blade crosses the line of attack
            along = 0.85 if 'thrust' in m.meta['tags'] else 0.68
            tip = m.aux['sword'] + m.aux['sword_dir'] * along
            a, b = m.f(t - 0.1), m.f(t + 0.12)
            i = a + int(np.argmax(tip[a:b, 2] - np.abs(tip[a:b, 0]) * 0.8 - np.abs(tip[a:b, 1] - 1.3) * 0.8))
            p = tip[i]
            m.meta['hits'].append({'t': round(i / m.fps, 3), 'limb': 'handR', 'at': [round(float(x), 3) for x in p], 'reach': round(float(p[2]), 3)})
    m.c[:, CH['look']] = 0.5
    return m


def idle():
    d = 3.2
    def g(t, a, b):
        return guard(t, hips=[0.012 * a, 0.885 + 0.012 * b, 0.01 * a], bend=[8 + 1.5 * b, 14 + 2 * a, 0],
                     hR=[-0.16 + 0.015 * a, 1.12 + 0.02 * b, 0.36], bR=[0.12 + 0.06 * a, 0.62 + 0.04 * b, 0.78], hL=[0.2, 1.18 + 0.015 * b, 0.26])
    m = A.build([g(0, 0, 0), g(0.8, 1, 1), g(1.6, 0, -0.6), g(2.4, -1, 0.8), g(d, 0, 0)], look_at=LOOK, loop=True, lag={'hips': 0, 'hip': 0, 'bend': 0, 'blade': 0})
    done(m, travel=False, k=0.6)
    E.close_loop(m, 0.4); m.aux = {}
    return m


def attack():
    """Forehand diagonal cut from high right to low left."""
    s = 0.4
    keys = [guard(0),
            K(0.22, ease='out', hips=[-0.03, 0.9, -0.04], hip=[3, -50, 0], bend=[0, -24, -5], hR=[-0.36, 1.6, 0.06], bR=[-0.3, 0.7, -0.65], eR=[0.3, 0.6, 0.7], pR=[-1, -0.1, 0.2],
              hL=[0.14, 1.32, 0.44], **feet(0)),
            K(0.29, ease='lin', hips=[-0.02, 0.895, 0.03], hip=[5, -48, 0], bend=[2, -22, -5], hR=[-0.38, 1.63, 0.08], bR=[-0.3, 0.62, -0.72]),
            K(0.38, ease='in', hips=[0.0, 0.85, 0.2], hip=[9, -18, 0], bend=[10, 8, 4], hR=[-0.24, 1.46, 0.5], bR=[0.0, 0.7, 0.7], eR=[0.5, -0.6, 0.6], pR=[-1, -0.5, 0], hL=[0.26, 1.15, 0.12], fpitchR=22),
            K(0.44, ease='lin', hips=[0.02, 0.82, 0.28], hip=[11, -5, 0], bend=[15, 22, 6], hR=[-0.06, 1.24, 0.62], bR=[0.3, 0.1, 0.95], eR=[0.6, -0.75, -0.2], pR=[-0.8, -0.8, 0], **feet(s, 'L'), **feet(0, 'R')),
            K(0.56, ease='out', hips=[0.03, 0.8, 0.34], hip=[12, 8, 0], bend=[18, 34, 7], hR=[0.24, 0.96, 0.4], bR=[0.75, -0.55, 0.35], eR=[0.2, -0.5, -0.8], pR=[-0.3, -1, 0.3], hL=[0.32, 1.02, -0.12], nofeet=True),
            K(0.72, ease='out', hips=[0.03, 0.82, 0.38], hip=[11, 4, 0], bend=[16, 30, 5], hR=[0.22, 0.97, 0.4], bR=[0.7, -0.45, 0.5], fpitchR=12, **feet(s * 0.8, 'R')),
            K(0.86, ease='in', hips=[0.02, 0.85, 0.39], bend=[12, 22, 2], hR=[0.06, 1.04, 0.4], bR=[0.4, 0.1, 0.9], eR=[0.3, -0.9, 0.2], nofeet=True),
            guard(1.08, s, ease='out')]
    return done(A.build(keys, fps=60, lag={'blade': 0.015}, look_at=[0, 1.5, 5]), [0.44])


def attack2():
    """Backhand cut rising from low left to high right."""
    s = 0.34
    keys = [guard(0),
            K(0.22, ease='out', hips=[0.03, 0.85, -0.01], hip=[9, -6, 0], bend=[13, 42, 6], hR=[0.16, 1.04, 0.34], bR=[0.9, -0.3, -0.3], eR=[0.3, 0.2, 0.9], pR=[-0.5, -0.5, 0.6], hL=[0.34, 1.12, -0.02], **feet(0)),
            K(0.28, ease='lin', hips=[0.03, 0.85, 0.02], bend=[13, 45, 6], hR=[0.18, 1.03, 0.28]),
            K(0.37, ease='in', hips=[0.0, 0.84, 0.16], hip=[9, -22, 0], bend=[10, 20, 0], hR=[0.1, 1.12, 0.55], bR=[0.8, 0.0, 0.6], eR=[-0.6, 0.3, 0.75], pR=[-0.6, -1, 0.2], fpitchR=20),
            K(0.43, ease='lin', hips=[-0.02, 0.84, 0.24], hip=[8, -34, 0], bend=[9, 0, -4], hR=[-0.1, 1.24, 0.64], bR=[0.05, 0.2, 0.98], eR=[-0.95, 0.3, 0.0], pR=[-0.7, -1, 0], **feet(s, 'L'), **feet(0, 'R')),
            K(0.56, ease='out', hips=[-0.04, 0.85, 0.3], hip=[6, -50, 0], bend=[6, -22, -6], hR=[-0.6, 1.42, 0.26], bR=[-0.8, 0.4, 0.45], eR=[-0.45, 0.1, -0.9], pR=[-0.6, -1, -0.2], hL=[0.14, 1.25, 0.38], nofeet=True),
            K(0.72, ease='out', hips=[-0.03, 0.86, 0.33], bend=[6, -18, -4], hR=[-0.57, 1.38, 0.26], bR=[-0.75, 0.42, 0.5], fpitchR=12, **feet(s * 0.8, 'R')),
            guard(1.06, s, ease='io')]
    return done(A.build(keys, fps=60, lag={'blade': 0.015}, look_at=[0, 1.5, 5]), [0.43])


def two_hands(m, w):
    """Bring the left hand onto the grip below the right."""
    H = m.W[:, B['handR']]; g = m.aux['sword'] - m.aux['sword_dir'] * 0.1
    edge = mv(H, A.GRIP_EDGE); HL = A.grip_rot(m.aux['sword_dir'], edge, 'L')
    wrist = g - mv(HL, A.GRIP_AT * [-1, 1, 1])
    solve_limb(m, 'armL', wrist, mv(m.W[:, 3], [0.8, -1, 0.1]), w)
    m.W[:, B['handL']] = slerp(m.W[:, B['handL']], HL, w)
    m.c[:, CH['grip']] = w
    return m


def heavy():
    """Two-handed overhead cut with a long step."""
    s = 0.6
    keys = [guard(0),
            K(0.34, ease='io', hips=[-0.02, 0.92, -0.08], hip=[0, -36, 0], bend=[-10, 10, 0], hR=[-0.08, 1.8, 0.1], bR=[0.0, 0.5, -0.86], eR=[0, 0.86, 0.5], pR=[-0.8, 0.0, 0.6], **feet(0)),
            K(0.46, ease='lin', hips=[-0.02, 0.925, -0.05], bend=[-13, 10, 0], hR=[-0.08, 1.82, 0.07], bR=[0.0, 0.4, -0.9]),
            K(0.58, ease='in', hips=[0.0, 0.86, 0.28], hip=[10, -22, 0], bend=[10, 12, 0], hR=[-0.06, 1.6, 0.48], bR=[0.02, 0.85, 0.52], eR=[0, -0.52, 0.85], pR=[-0.8, -0.6, 0.2], fpitchR=25),
            K(0.65, ease='lin', hips=[0.0, 0.8, 0.44], hip=[14, -14, 0], bend=[22, 12, 0], hR=[-0.04, 1.22, 0.58], bR=[0.03, 0.1, 1], eR=[0, -1, 0.1], pR=[-0.7, -1, 0], **feet(s, 'L'), **feet(0, 'R')),
            K(0.78, ease='out', hips=[0.0, 0.76, 0.52], hip=[17, -12, 0], bend=[28, 12, 0], hR=[-0.03, 0.88, 0.5], bR=[0.03, -0.6, 0.8], eR=[0, -0.8, -0.6], fpitchR=30, nofeet=True),
            K(1.0, ease='io', hips=[0.0, 0.79, 0.57], hip=[14, -16, 0], bend=[23, 13, 0], hR=[-0.04, 0.93, 0.48], bR=[0.04, -0.45, 0.9], fpitchR=15, **feet(s * 0.85, 'R')),
            guard(1.45, s, ease='io')]
    m = A.build(keys, fps=60, lag={'blade': 0.015}, look_at=[0, 1.4, 5])
    w = E.env(m, 0.05, 0.3, 1.05, 1.35); two_hands(m, w)
    m = done(m, [0.66], tags=['combat', 'sword', 'heavy'])
    return m.hand('L', 'grip', w)


def thrust():
    s = 0.55
    keys = [guard(0),
            K(0.24, ease='out', hips=[-0.02, 0.86, -0.08], hip=[4, -52, 0], bend=[4, -20, 0], hR=[-0.3, 1.2, 0.02], bR=[0.2, 0.12, 1], eR=[0, -1, 0.1], pR=[-0.6, -0.6, -0.6], hL=[0.14, 1.32, 0.45], **feet(0)),
            K(0.31, ease='lin', hR=[-0.31, 1.2, -0.01], hips=[-0.02, 0.855, -0.07]),
            K(0.45, ease='in', hips=[0.0, 0.79, 0.42], hip=[15, -8, 0], bend=[15, 30, 0], hR=[-0.06, 1.3, 0.74], bR=[0.06, 0.04, 1], eR=[-0.6, -0.8, 0], pR=[-0.8, -0.8, 0], hL=[0.34, 1.12, -0.25], dL=[0.3, -0.2, -0.9], nL=[0, -1, 0], fpitchR=25, **feet(s, 'L')),
            K(0.52, ease='out', hips=[0.0, 0.78, 0.47], hR=[-0.05, 1.3, 0.78], **feet(0, 'R')),
            K(0.66, ease='io', hips=[0.0, 0.79, 0.47], hR=[-0.06, 1.27, 0.72], **feet(0, 'R')),
            K(0.9, ease='io', hips=[0.0, 0.84, 0.52], hip=[9, -22, 0], bend=[10, 20, 0], hR=[-0.12, 1.18, 0.52], bR=[0.1, 0.3, 0.95], fpitchR=10, **feet(s * 0.9, 'R')),
            guard(1.1, s, ease='out')]
    return done(A.build(keys, fps=60, lag={'blade': 0.015}, look_at=[0, 1.5, 5]), [0.47], tags=['combat', 'sword', 'thrust'])


def block():
    keys = [guard(0),
            K(0.14, ease='snap', hips=[0, 0.85, -0.05], hip=[6, -28, 0], bend=[6, 18, 0], head=[10, 0, 0], hR=[-0.24, 1.5, 0.36], bR=[0.9, 0.38, 0.15], eR=[-0.2, 0.6, 0.75], pR=[-1, -0.4, 0],
              hL=[0.2, 1.56, 0.36], dL=[0.0, 0.8, 0.5], nL=[0, 0.3, 1], pL=[0.8, -1, 0]),
            K(0.22, ease='out', hips=[0, 0.83, -0.09], bend=[0, 16, 0], hR=[-0.24, 1.46, 0.28], hL=[0.2, 1.52, 0.29]),
            K(0.5, ease='io', hips=[0, 0.85, -0.07], bend=[5, 18, 0], hR=[-0.24, 1.49, 0.34], hL=[0.2, 1.55, 0.34]),
            guard(0.9, ease='io')]
    m = done(A.build(keys, fps=60, look_at=LOOK, lag={'hips': 0, 'hip': 0, 'bend': 0, 'blade': 0.01}), travel=False, key=0.3, events=[[0.16, 'block']], tags=['combat', 'sword', 'block'])
    return m


def gait(d=0.0, dist=0.5, dur=0.9):
    """Guard footwork: lead foot steps, trail foot follows."""
    ax = E.axis(d); v = ax * dist
    lead = 'L' if (d >= -0.1 and abs(d) < 2) else 'R'; trail = 'R' if lead == 'L' else 'L'
    f0 = {s: np.array(G['f' + s]) for s in 'LR'}; st = v[[0, 2]]
    def k(u, a, b, y, **kw):
        h = st * u
        return guard(u * dur, hips=[h[0], 0.885 + y, h[1]], **{'f' + lead: list(f0[lead] + st * a), 'f' + trail: list(f0[trail] + st * b)}, **kw)
    keys = [k(0, 0, 0, 0), k(0.08, 0, 0, -0.005), k(0.3, 0.6, 0, 0.012), k(0.48, 1, 0, -0.012), k(0.55, 1, 0, -0.012), k(0.75, 1, 0.6, 0.012), k(0.92, 1, 1, -0.005), k(1, 1, 1, 0)]
    # continuous foot arcs: replace the sampled keys with two clean steps
    for kk in (keys[2], keys[5]): kk['nofeet'] = True
    m = A.build(keys, look_at=[v[0], 1.5, 6 + v[2]], lag={'hips': 0, 'hip': 0, 'bend': 0, 'blade': 0})
    m.shift(-np.linspace(0, 1, len(m))[:, None] * v)
    m.loop = True
    ph = m.t() / dur * 2 * np.pi
    E.bend(m, 0.02 * np.sin(2 * ph), 0.04 * np.sin(ph))
    done(m, travel=False, k=0.3)
    m.aux = {}
    m.meta['speed'] = round(dist / dur, 3)
    if d: m.meta['dir'] = round(d, 4)
    E.close_loop(m, 0.3)
    return m

