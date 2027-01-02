# A parcel in brown paper and oilcloth, tied with string and freshly dug up.
from _common import *
def make():
    p = Prop('parcel', 512, scale=0.5, ground=0.0, lods=(0.45, 0.15), mud=(0.16, 0.85), mudc='#3a2c20'); p.cls('body'); p.meta['blob'] = 0.5
    w, h, d = 0.40, 0.2, 0.28
    def f(X, o):
        P = X.P; cr = ridge(P, 18, 4, 3); n = fbm(P, 8, 4, 1)
        o.h = o.h + (cr - 0.6) * 0.004
        o.c = o.c * (0.8 + 0.35 * n)[:, None] * (0.85 + 0.2 * cr)[:, None]
        # folded end flaps
        end = np.abs(X.N[:, 0]) > 0.7; fl = np.abs(np.abs(P[:, 2]) * 0.9 - (P[:, 1] - 0.02)); o.h = o.h - end * ss(0.006, 0, fl) * 0.003; o.c = o.c * (1 - 0.4 * end * ss(0.008, 0, fl))[:, None]
        dirt = ss(0.52, 0.7, fbm(P, 12, 5, 8)); o.over(dirt * 0.7, c=C('#3e3024') * (0.7 + 0.6 * fbm(P, 90, 2, 2))[:, None], r=0.95, h=0.001)
    g = rbox(w, h, d, 0.025, 3, sub=0.03)
    def dfm(P):
        q = P / (w / 2, h / 2, d / 2); bulge = (1 - q ** 2).clip(0)
        P = P + np.sign(P) * 0.008 * np.c_[bulge[:, 1] * bulge[:, 2], bulge[:, 0] * bulge[:, 2], bulge[:, 0] * bulge[:, 1]]
        pinch = np.exp(-(P[:, 0] / 0.02) ** 2) + np.exp(-(P[:, 2] / 0.02) ** 2); P = P * (1 - 0.03 * pinch)[:, None]
        return P + (fbm(P, 14, 3, 4)[:, None] - 0.5) * 0.008
    p.add(PAP('#9a7448', 0.8, src='Paper005', size=0.4, stain=0.6, con=1.5, fn=f, noedge=True), deform(g, dfm), T(0, h / 2 + 0.004, 0))
    tw = ROPE('#b8a47c', 0.004)
    for ax, half in ((0, d / 2), (2, w / 2)):
        for off in ((-0.006, 0.006) if ax == 0 else (0.0,)):
            r = rrect(2 * half + 0.012, h + 0.012, 0.03, 4); r = along(np.vstack([r, r[:1]]), 60)[:-1]
            P = np.c_[np.full(len(r), off), r[:, 1] + h / 2 + 0.004, r[:, 0]] if ax == 0 else np.c_[r[:, 0], r[:, 1] + h / 2 + 0.004, np.full(len(r), off)]
            p.rope(tw, P, 0.004, 5, loop=True)
    top = A((0, h + 0.014, 0)); p.ball(tw, *top, 0.011, 8)
    for s in (-1, 1):
        p.rope(tw, spline([top, top + (s * 0.04, 0.012, 0.03), top + (s * 0.07, 0.004, 0.0), top + (s * 0.04, 0.006, -0.02), top], 5), 0.0035, 5)
        p.rope(tw, spline([top, top + (s * 0.03, 0.0, 0.06), top + (s * 0.06, -0.004, 0.11)], 5), 0.0035, 5)
    cv = Canvas(256, 160, '#cdbb94'); cv.text('E. S.', 128, 60, 64, '#2a2a40', 'hand'); cv.text('nicht öffnen', 128, 120, 34, '#2a2a40', 'hand')
    p.decal(cv.arr(), (0.11, h + 0.01, 0.075), (0, 1, 0), up=(0.2, 0, -1), w=0.13, depth=0.05, wear=0.35)
    return p
