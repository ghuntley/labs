# A shore crab on a string. Origin at the centre of the shell, facing +z.
from _common import *

def shell_sdf(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; Q = np.c_[np.abs(x), y, z]
    # broad five-sided carapace, widest forward
    w = 0.075 * (1 - 0.45 * ss(0.01, -0.06, z))
    q = np.c_[x / w, y / np.where(y > 0, 0.026, 0.02), z / 0.058]
    d = (np.linalg.norm(q, axis=1) - 1) * 0.03
    d = smax(d, (np.abs(x) * 0.75 + z * 0.66 - 0.058), 0.008)
    # anterolateral teeth
    for k in range(5):
        a = 0.55 + k * 0.24; c = A((math.sin(a) * 0.066, 0.004, math.cos(a) * 0.052 - 0.004)); o = norm((math.sin(a), 0.1, math.cos(a) * 0.8 + 0.3))
        d = smin(d, sd_cap(Q, c - o * 0.008, c + o * 0.009, 0.006, 0.0012), 0.003)
    for k in range(3): d = smin(d, sd_sph(Q, (0.004 + k * 0.007, 0.006, 0.054 - k * 0.002), 0.004), 0.003)
    # regions of the back
    for c, r in (((0, 0.022, 0.012), (0.016, 0.008, 0.018)), ((0.034, 0.019, 0.0), (0.02, 0.008, 0.022)), ((0, 0.02, -0.025), (0.013, 0.007, 0.012)), ((0.016, 0.021, 0.032), (0.01, 0.006, 0.01))):
        d = smin(d, sd_ell(Q, c, r), 0.008)
    # eye notches and underside
    d = smax(d, -sd_sph(Q, (0.024, 0.008, 0.054), 0.007), 0.003)
    d = smin(d, sd_ell(P, (0, -0.014, -0.005), (0.045, 0.012, 0.042)), 0.008)
    d = smin(d, sd_ell(P, (0, -0.024, -0.012), (0.014, 0.005, 0.03)), 0.003)
    return d + (fbm(P, 300, 2, 1) - 0.5) * 0.0008

def chitin(X, o, part=0):
    P = X.P; up = ss(-0.3, 0.5, X.N[:, 1]) if part == 0 else ss(0.2, 0.8, X.N[:, 1] * 0.5 + 0.5)
    n = fbm(P, 60, 5, 3); f = fbm(P, 400, 3, 4); c1, c2, cid = cells(P, 500, 2); s1, _, sid = cells(P + n[:, None] * 0.01, 160, 8)
    top = mix(C('#3e3a1e'), C('#6e5a2a'), ss(0.3, 0.7, n)); top = mix(top, C('#7a3a1c'), ss(0.5, 0.75, fbm(P, 30, 3, 9)) * 0.7)
    top = mix(top, C('#b8a878'), ss(0.3, 0.15, s1) * (sid > 0.6) * 0.6)
    top = top * (0.8 + 0.4 * f)[:, None]
    bot = mix(C('#b89a68'), C('#d8c8a0'), f)
    if part == 0:
        col = mix(bot, top, up); edge = ss(0.012, 0.0, np.abs(P[:, 1] - 0.004)); col = mix(col, C('#8a4a22'), edge * 0.4)
    else:
        t = X.X[:, 0]; col = mix(mix(C('#a8683a'), C('#c89a60'), f), top * 1.1 + C('#301808'), up * 0.8)
        joint = ss(0.08, 0.0, np.minimum((t * X.X[:, 2]) % 1, 1 - (t * X.X[:, 2]) % 1)) * (t > 0.05) * (t < 0.95)
        col = mix(col, C('#d8b890'), joint * 0.6); col = mix(col, C('#2a1a10') if part == 2 else C('#4a2a18'), ss(0.72 if part == 2 else 0.85, 0.95, t))
    gran = ss(0.5, 0.1, c1)
    o.set(c=col, r=0.28 + 0.2 * f + 0.1 * (1 - gran), h=gran * 0.0005 + (n - 0.5) * 0.0008)

def seg_limb(p, mat, pts, rs, flat=0.7, n=8):
    """Jointed limb through points; returns nothing. Each span bulges like a crab segment."""
    pts = A(pts); path, rad, T_ = [], [], []; m = len(pts) - 1
    for i in range(m):
        for u in np.linspace(0, 1, 6)[(1 if i else 0):]:
            path.append(pts[i] + (pts[i + 1] - pts[i]) * u); r = rs[i] + (rs[i + 1] - rs[i]) * u
            rad.append(r * (0.72 + 0.4 * math.sin(u * PI) ** 0.6)); T_.append((i + u) / m)
    g = limb(path, rad, n, flat)
    k = len(path); X = np.zeros((len(g.P), 4)); tt = np.r_[np.repeat(T_, n + 1), np.zeros(n + 1), np.ones(n + 1)][:len(g.P)]
    X[:, 0] = tt; X[:, 2] = m
    return g, X

def make():
    p = Prop('crab', 1024, scale=0.3, cull=False, ao=0.05, cav=0.008, th=0.02, cage=0.004, edges=False, lods=(0.4, 0.15), nres=512)
    p.cls('body', sss=[0xff7040, 0.4, 0.3, 0.05])
    shell = Surf('custom', f=chitin, part=0, noedge=True); leg = Surf('custom', f=chitin, part=1, noedge=True); claw = Surf('custom', f=chitin, part=2, noedge=True)
    p.bone('shell', (0, 0, 0))
    with p.on('shell'):
        lo, hi = sculpt(shell_sdf, (-0.09, -0.035, -0.07), (0.09, 0.04, 0.07), 0.0012, 3500); p.add(shell, lo, hi=hi)
        for s in (-1, 1):
            p.rod(leg, (s * 0.022, 0.006, 0.046), (s * 0.026, 0.014, 0.058), 0.003, 6); p.ball(FLAT('#0c0a08', 0.1), s * 0.026, 0.015, 0.059, 0.0045, 10)
            for k in range(3): p.blob(leg, s * (0.006 + 0.0 * k), -0.008 - k * 0.004, 0.046 - k * 0.006, 0.011, 0.012, 0.008, 0.6, n=8, m=6)
        # string tied round the waist
        ring = [(0.0, math.sin(a) * 0.031, math.cos(a) * 0.062 - 0.004) for a in np.linspace(0, TAU, 28, endpoint=False)]
        p.rope(ROPE('#c8b890', 0.0018), ring, 0.0018, 5, loop=True); p.ball(ROPE('#c8b890', 0.0018), 0, 0.032, -0.004, 0.005, 8)
    p.mark('tie', 0, 0.034, -0.004)
    for s, nm in ((1, 'L'), (-1, 'R')):
        for i in range(4):
            a = 0.35 - i * 0.42; d = A((s * math.cos(a), 0, math.sin(a))); L = [0.085, 0.095, 0.09, 0.075][i]
            b0 = A((s * 0.045, -0.01, 0.018 - i * 0.017))
            k1 = b0 + d * L * 0.45 + (0, 0.022, 0); k2 = b0 + d * L * 0.8 + (0, 0.004, -0.004); k3 = b0 + d * L + (0, -0.035, -0.01)
            with p.on(f'leg{nm}{i}', b0):
                g, X = seg_limb(p, leg, [b0 - d * 0.01, k1], [0.008, 0.0075]); X[:, 0] *= 0.33; X[:, 2] = 3; p.add(leg, g, X=X)
                with p.on(f'leg{nm}{i}b', k1):
                    g, X = seg_limb(p, leg, [k1, k2, k3], [0.0072, 0.0055, 0.0012], 0.6 if i < 3 else 0.4); X[:, 0] = 0.33 + X[:, 0] * 0.67; X[:, 2] = 3; p.add(leg, g, X=X)
        big = 1.15 if s > 0 else 1.0
        b0 = A((s * 0.04, -0.008, 0.035)); e1 = A((s * 0.085, -0.004, 0.06)); w1 = A((s * 0.08, 0.004, 0.095)); h1 = A((s * 0.045, 0.006, 0.118)); tip = A((s * 0.012, 0.0, 0.122))
        with p.on(f'arm{nm}', b0):
            g, X = seg_limb(p, claw, [b0, e1, w1], [0.009, 0.011, 0.012], 0.85); X[:, 0] *= 0.5; X[:, 2] = 4; p.add(claw, g, X=X)
            with p.on(f'claw{nm}', w1):
                pth = spline([w1, (w1 + h1) / 2 + (s * 0.004, 0.002, 0.004), h1, (h1 + tip) / 2 - (0, 0.006, 0), tip - (0, 0.006, 0)], 4)
                rr = np.interp(np.linspace(0, 1, len(pth)), [0, 0.2, 0.45, 0.6, 1], [0.011, 0.019, 0.018, 0.008, 0.0015]) * big
                g = limb(pth, rr, 12, 1.25); X = np.zeros((len(g.P), 4)); X[:, 0] = 0.5 + 0.5 * np.r_[np.repeat(np.linspace(0, 1, len(pth)), 13), np.zeros(13), np.ones(13)]; X[:, 2] = 1
                p.add(claw, g, X=X)
                with p.on(f'fing{nm}', h1 + (0, 0.008, 0)):
                    pth = spline([h1 + (0, 0.008, 0), (h1 + tip) / 2 + (0, 0.012, 0.002), tip + (0, 0.0, 0.002)], 5)
                    g = limb(pth, np.linspace(0.008, 0.0015, len(pth)) * big, 8, 1.1); X = np.zeros((len(g.P), 4)); X[:, 0] = 0.7 + 0.3 * np.r_[np.repeat(np.linspace(0, 1, len(pth)), 9), np.zeros(9), np.ones(9)]; X[:, 2] = 1
                    p.add(claw, g, X=X)
    return p
