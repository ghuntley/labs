# Black Bakelite desk telephone of the 1930s-40s GPO pattern.
from _common import *
def make():
    p = Prop('phone', 512, scale=0.3, ground=0.0, lods=(0.45, 0.15)); p.cls('body'); p.meta['blob'] = 0.5
    bak = BAK('#141110', 0.22, worn=0.35, dirt=0.3)
    def body(P):
        d = sd_box(P, (0, 0.02, 0), (0.085, 0.02, 0.11), 0.012)
        q = P.copy(); t = np.clip((P[:, 1] - 0.03) / 0.08, 0, 1)
        up = sd_box(P, (0, 0.065, -0.01), (0.07, 0.045, 0.085), 0.02)
        up = smax(up, (P @ norm((0, 0.75, 0.66))) - 0.105, 0.01)        # sloping front
        up = smax(up, np.abs(P[:, 0]) - (0.078 - 0.02 * t), 0.01)
        d = smin(d, up, 0.012)
        Q = np.c_[np.abs(P[:, 0]), P[:, 1:]]
        for z in (-0.065, -0.005): d = smin(d, sd_box(Q, (0.045, 0.12, z), (0.008, 0.022, 0.008), 0.006), 0.01)   # cradle horns
        return d
    lo, hi = sculpt(body, (-0.1, -0.005, -0.125), (0.1, 0.15, 0.125), 0.0025, 2500); p.add(bak, lo, hi=hi)
    # dial
    n = norm((0, 0.75, 0.66))
    c = A((0, 0.068, 0)); c = c + n * (0.105 - c @ n)
    cv = Canvas(512, 512, '#d8d0bc'); cv.circ(256, 256, 250, o='#222222', w=6)
    letters = ['', 'ABC', 'DEF', 'GHI', 'JKL', 'MN', 'PRS', 'TUV', 'WXY', 'OQ']
    for i in range(10):
        a = math.radians(55) - i * math.radians(30)
        x, y = 256 + math.cos(a) * 180, 256 - math.sin(a) * 180
        cv.text(str((i + 1) % 10), x, y - 8, 54, '#151515', 'cond'); cv.text(letters[i], x, y + 30, 20, '#8a1810', 'cond')
    cv.circ(256, 256, 105, '#e8e0cc', '#222222', 4); cv.text('FLA 2207', 256, 256, 40, '#151515', 'type')
    with p.at(m=align(c, c + n)):
        g = disc(0.043, 32).xf(Rx(PI / 2)); g.UV = np.c_[g.P[:, 0] / 0.086 + 0.5, g.P[:, 1] / 0.086 + 0.5]
        p.add(Surf('image', '#ffffff', 0.4, img=cv.lin(), dens=3, noedge=True), g, T(0, 0, 0.004))
        holes = [circle(0.0068, 12, math.cos(math.radians(55 - i * 30)) * 0.030, math.sin(math.radians(55 - i * 30)) * 0.030) for i in range(10)]
        p.add(bak, extrude(circle(0.041, 40), 0.004, 0.001, 1, holes=holes + [circle(0.018, 24)], z0=0.007))
        p.ring(CHROME(size=0.1), 0, 0, 0.003, 0.041, 0.047, 0.008, 32, axis='z', bev=0.002)
        p.box(CHROME(size=0.1), 0.022, -0.03, 0.004, 0.03, -0.022, 0.016, 0.001)
    # handset
    with p.on('handset', (0, 0.135, -0.035)):
        def hs(P):
            Q = np.c_[np.abs(P[:, 0]), P[:, 1], P[:, 2]]
            d = sd_chain(Q, [(0, 0.022, 0), (0.05, 0.018, 0), (0.085, 0.0, 0)], [0.013, 0.013, 0.016], 0.01)
            R = Rz(-0.35); cup = sd_cyl((Q - (0.095, -0.012, 0)) @ R[:3, :3], (0, 0, 0), 0.03, 0.014, 1, 0.008)
            return smin(d, cup, 0.012)
        lo, hi = sculpt(hs, (-0.14, -0.05, -0.04), (0.14, 0.045, 0.04), 0.002, 1800); p.add(bak, lo, T(0, 0.135, -0.035), hi=hi)
    cord = CL('#2a201a', size=0.05)
    base = spline([(-0.12, 0.125, -0.035), (-0.15, 0.06, -0.02), (-0.14, 0.008, 0.06), (-0.11, 0.008, -0.08), (-0.06, 0.03, -0.11)], 16)
    base = along(base, 120); _, S, U = frames(base); a = np.linspace(0, 1, 120) * 150
    p.tube(cord, base + (S * np.cos(a)[:, None] + U * np.sin(a)[:, None]) * 0.004, 0.0028, 5, caps=False)
    return p
