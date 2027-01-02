# Byron: a clear 1930s pear-shaped incandescent lamp, 0.5 m tall, cap down, origin at the centre.
from _common import *

def make():
    p = Prop('bulb', 512, scale=0.5, cull=False, lods=(0.5, 0.25))
    p.cls('body'); p.cls('glass', kind='glass', atlas='-', clear=1); p.cls('stem', kind='glass', atlas='-', clear=1); p.cls('fil', atlas='-', clear=1, kind='fil')
    p.bone('lamp', (0, -0.2, 0))
    brass = BRASS(c='#c8a458', r=0.28, size=0.15, tarnish=0.45)
    with p.on('lamp'):
        # screw cap with a true helical thread
        y0, y1, r = -0.235, -0.135, 0.058; turns = 5
        a = np.linspace(0, TAU, 41); v = np.linspace(0, 1, 41); AA, VV = np.meshgrid(a, v)
        th = np.sin((VV * turns - AA / TAU) * TAU); fade = ss(0, 0.08, VV) * ss(1, 0.9, VV)
        rr = r + 0.006 * th * fade - 0.012 * ss(0.1, 0, VV)
        P = np.stack([rr * np.sin(AA), y0 + (y1 - y0) * VV, rr * np.cos(AA)], -1); p.add(brass, grid(P))
        p.lathe(brass, 0, 0, 0, [(r, y1 - 0.002), (r + 0.004, y1 + 0.004), (r + 0.003, y1 + 0.012), (r - 0.004, y1 + 0.014)], 32)
        p.lathe(BAK('#15110e', 0.3), 0, 0, 0, [(0.012, -0.25), (0.03, -0.246), (0.047, y0 + 0.002)], 24)
        p.lathe(STEEL(c='#b0a898', r=0.35), 0, 0, 0, [(0, -0.256), (0.012, -0.254), (0.016, -0.249)], 12)
        # glass envelope
        prof = smoothprof([(0.054, -0.125), (0.058, -0.09), (0.075, -0.04), (0.115, 0.02), (0.142, 0.09), (0.138, 0.15), (0.105, 0.21), (0.055, 0.243), (0.0, 0.252)], 5)
        p.add(GLASS(), lathe(prof, 48, angle=80, uvfit=True))
        # stem and arbor
        st = GLASS('stem')
        p.add(st, lathe(smoothprof([(0.05, -0.125), (0.03, -0.10), (0.02, -0.06), (0.022, -0.03), (0.012, -0.015), (0.008, 0.0), (0.007, 0.12), (0.014, 0.135), (0.006, 0.15), (0, 0.155)], 2), 16, angle=80))
        p.add(st, rbox(0.05, 0.03, 0.014, 0.006, 2), T(0, -0.03, 0))
        # support wires and the coiled filament in a crown
        wire = STEEL(c='#8a8580', r=0.4, size=0.1, dirt=0)
        N = 8; pts = []
        for i in range(N + 1):
            a_ = (i / N) * TAU * 0.85 + 0.5; hi = i % 2
            q = A((math.sin(a_) * (0.062 if hi else 0.05), 0.125 if hi else 0.06, math.cos(a_) * (0.062 if hi else 0.05))); pts.append(q)
            hub = A((0, 0.135 if hi else 0.045, 0))
            if 0 < i < N: p.tube(wire, [hub, hub + (q - hub) * 0.6 + (0, 0.012 if hi else -0.01, 0), q], 0.0016, 4, caps=False)
        for q, s in ((pts[0], 1), (pts[-1], -1)): p.tube(wire, [(q[0] * 0.3, -0.03, q[2] * 0.3), (q[0] * 0.7, 0.02, q[2] * 0.7), q], 0.0025, 5, caps=False)
        path = []
        for i in range(N):
            for t in np.linspace(0, 1, 6, endpoint=False): path.append(pts[i] + (pts[i + 1] - pts[i]) * t - (0, 0.006 * math.sin(t * PI), 0))
        path.append(pts[-1]); path = A(path)
        g = tube(path, 0.0042, 6, caps=False); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
        g.UV = np.c_[g.UV[:, 0] / L[-1], g.UV[:, 1]]
        p.add(Surf('flat', cls='fil'), g)
    p.mark('core', 0, 0.09, 0)
    return p
