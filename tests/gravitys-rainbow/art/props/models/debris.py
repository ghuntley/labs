# A falling lump of London brickwork with plaster on one face and a splintered lath.
from _common import *
def make():
    p = Prop('debris', 1024, scale=1.2, ao=0.25, lods=(0.4, 0.15), soot=0.35); p.cls('body')
    R = random.Random(5); bw, bh, bd = 0.225, 0.068, 0.105
    def brickfx(X, o):
        n = fbm(X.P + X.seed[:, None], 30, 4, 2); f1, _, cid = cells(X.P, 120, 3)
        o.c = o.c * (0.7 + 0.6 * n)[:, None]; o.h = o.h - ss(0.3, 0.1, f1) * (cid > 0.6) * 0.004
    cols = ['#7a4a34', '#8a5a3c', '#6a4030', '#94704a', '#5a3a2e']
    bricks = [Surf('scan', c, src='rock_boulder_dry', size=0.5, tint=True, con=0.8, keep=0.2, bump=0.006, rr=(0.8, 0.95), fn=brickfx) for c in cols]
    mortar = Surf('scan', '#8a8070', src='grey_plaster', size=0.6, tint=True, bump=0.006, rr=0.95, noedge=True)
    def inside(x, y): return (x / 0.5) ** 2 + (y / 0.42) ** 2 + 0.25 * math.sin(x * 9 + y * 7) < 1
    for j in range(-6, 7):
        for i in range(-3, 4):
            x = i * (bw + 0.012) + (j % 2) * bw / 2; y = j * (bh + 0.012)
            if not inside(x, y): continue
            edge = not inside(x * 1.25, y * 1.25)
            for layer in (0, 1):
                if layer and not inside(x * 1.3, y * 1.3): continue
                L = bw * (R.uniform(0.4, 0.8) if edge and R.random() < 0.6 else 1)
                g = rbox(L, bh, bd, 0.008, 1, sub=0.08)
                g = roughen(g, 0.006 if not edge else 0.014, 18, R.randint(0, 99), 2)
                p.add(R.choice(bricks), g, xf(x + R.uniform(-0.004, 0.004), y, layer * (bd + 0.012) - 0.06, R.uniform(-0.03, 0.03) * (3 if edge else 1), 0, R.uniform(-0.02, 0.02) * (3 if edge else 1)))
    core_ = lambda P: np.maximum(sd_ell(P, (0, 0, -0.02), (0.47, 0.39, 0.2)), np.abs(P[:, 2] + 0.03) - 0.075) + (fbm(P, 8, 3, 1) - 0.5) * 0.08
    lo, _ = sculpt(core_, (-0.55, -0.5, -0.2), (0.55, 0.5, 0.2), 0.02, 800); p.add(mortar, lo)
    # plaster skin with torn wallpaper on the back
    def plaster(X, o):
        m = ss(0.48, 0.52, fbm(X.P, 4, 5, 7)); st = (np.sin(X.P[:, 0] * 90) > 0.3) * 0.15
        f1, _, _ = cells(X.P * (1, 1, 0), 22, 3, 0.2); pat = ss(0.3, 0.25, f1) * 0.3
        o.over(m, c=C('#6a6a50') * (1 - st - pat)[:, None] * (0.7 + 0.5 * fbm(X.P, 10, 3, 2))[:, None], r=0.8, h=0.001)
    pl2 = lambda P: np.maximum(sd_ell(P, (0.05, 0, -0.12), (0.4, 0.33, 0.5)) + (fbm(P, 7, 4, 3) - 0.5) * 0.25, np.abs(P[:, 2] + 0.125) - 0.013)
    lo, _ = sculpt(pl2, (-0.55, -0.5, -0.16), (0.6, 0.5, -0.09), 0.008, 1200)
    p.add(Surf('scan', '#b0a48c', src='grey_plaster', size=0.8, tint=True, bump=0.003, rr=0.9, fn=plaster, noedge=True), lo)
    lath = W('#7a6448', 'old', 0.9, size=0.6)
    for k, (a, L) in enumerate(((0.5, 1.15), (0.62, 0.8))):
        g = roughen(rbox(L, 0.07 - k * 0.03, 0.035, 0.004, 1, sub=0.1), 0.006, 10, k)
        g = deform(g, lambda P: P * np.c_[np.ones(len(P)), 1 - 0.8 * ss(L * 0.35, L * 0.5, np.abs(P[:, 0])), np.ones(len(P))])
        p.add(lath, g, xf(0.05 * k, 0.1 - 0.25 * k, -0.16, 0.1, 0, a))
    return p
