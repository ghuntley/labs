"""Bosses and set-piece creatures."""
from kit import *
from folk import boar_head, face


def onball(d, up=(0, 1, 0)):
    """Frame with local +Z along d."""
    z = unit(d); x = np.cross(up, z)
    if np.linalg.norm(x) < 1e-3: x = np.cross((1, 0, 0), z)
    x = unit(x); y = np.cross(z, x)
    return np.stack([x, y, z], 1)


def fib(n):
    for i in range(n):
        y = 1 - 2 * (i + 0.5) / n; r = math.sqrt(1 - y * y); a = i * 2.39996
        yield A([math.cos(a) * r, y, math.sin(a) * r])


def swineball():
    R = 1.0; C = A([0, 1.05, 0])
    S = skel([('root', None, (0, 0, 0)), ('body', 'root', C)]); g = new(S); rr = np.random.default_rng(5)
    M(g, 'skin', 'skin', '#d89a94', '#b87070', scale=90, rough=0.4); M(g, 'snout', 'skin', '#c87878', '#b06068', skin=0)
    M(g, 'iris', 'eye', '#100808'); M(g, 'tux', 'cloth', '#16161a', '#26262c', rough=0.6); M(g, 'shirt', 'cloth', '#e0dcd4', '#b8b4ac')
    M(g, 'gown', 'sequin', '#c01828', '#ff7080', emit=0.3, scale=60); M(g, 'flower', 'flat', '#8a30c0', '#c060f0'); M(g, 'hoof', 'chitin', '#2a2020', '#4a3a38')
    g.use('skin', 'body', k=0.1)
    with g.group(noise=0.03, freq=5, nk=3):
        g.ell(C, R * 0.9)
        for d in fib(34): g.ell(C + d * 0.74, rr.uniform(0.24, 0.32), k=0.12)
    for i, d in enumerate(fib(22)):
        mat = ['tux', 'gown', 'tux', 'shirt', 'gown'][i % 5]
        F = onball(d, rr.normal(size=3))
        with g.at(C + d * 0.95, F):
            g.ell((0, 0, 0), (0.34, 0.2, 0.3), op='paint', mat=mat, soft=0.015)
            if mat == 'tux': g.box((0, 0, 0), (0.06, 0.16, 0.3), op='paint', mat='shirt', soft=0.005)
    faces = [A([1, 0, 0]), A([-1, 0, 0])] + [unit(d) for d in fib(9) if abs(d[0]) < 0.8]
    for i, d in enumerate(faces):
        with g.at(C + d * 0.93, onball(d, (0, 1, 0) if i < 2 else rr.normal(size=3))):
            g.bones = ['root', 'body', 'head', 'jaw']; i0 = len(g.prims)
            boar_head(g, (0, 0, 0), 1.9 if i < 2 else 1.4)
            if i % 2:
                for j in range(6): a = j * 1.047; g.ell((0.2 + math.cos(a) * 0.07, 0.2 + math.sin(a) * 0.07, 0.05), (0.06, 0.06, 0.025), mat='flower', k=0.01)
    del g.face
    for p in g.prims: p[3] = 1
    g.bones = ['root', 'body']
    g.use('skin', 'body', k=0.04)
    for d in fib(14):
        d = unit(d + rr.normal(0, 0.2, 3)); F = onball(d, rr.normal(size=3))
        with g.at(C + d * 0.9, F):
            g.cone((0, 0, 0), (0.1, 0.05, 0.15), 0.08, 0.06); g.cone((0.1, 0.05, 0.15), (0.28, 0.1, 0.1), 0.06, 0.045)
            g.ell((0.32, 0.11, 0.09), 0.05, mat='hoof', k=0.01)
    for d in fib(30):
        d = unit(d + rr.normal(0, 0.3, 3))
        spike(g, C + d * 0.95, d + rr.normal(0, 0.5, 3), 0.16, 0.03, mat='tooth', k=0.01)
    for d in fib(18):
        d = unit(d + rr.normal(0, 0.3, 3)); g.ell(C + d * 1.0, 0.03, mat='iris', k=0.02)
    return g, S


def krak_mats(g):
    M(g, 'skin', 'skin', '#c8808a', '#a04a68', scale=80, rough=0.28); M(g, 'lip', 'skin', '#d01020', '#a00818', skin=0, rough=0.2)
    M(g, 'under', 'skin', '#e8b0b0', '#d898a0', skin=0, rough=0.3)


def lips(g, c, d, s, up=(0, 1, 0)):
    with g.at(c, onball(d, up), s=s):
        g.ell((0, 0, 0), (0.1, 0.07, 0.04), mat='lip', k=0.02)
        g.ell((0, 0, 0.03), (0.075, 0.045, 0.06), op='sub', mat='mouth', k=0.008)
        g.box((0, 0.04, 0.0), (0.05, 0.012, 0.015), mat='tooth', k=0.004)
        g.box((0, -0.04, 0.0), (0.045, 0.012, 0.015), mat='tooth', k=0.004)


def tentacle():
    n = 6; pts = [A([0, i * 0.5, 0.0]) for i in range(n + 1)]
    S = [('root', None, (0, 0, 0))] + [(f's{i}', 'root' if i == 0 else f's{i - 1}', pts[i]) for i in range(n)]
    S = skel(S); g = new(S); krak_mats(g); rr = np.random.default_rng(3)
    rad = lambda t: 0.32 * (1 - t) + 0.04
    g.use('skin', 's0', k=0.08); g.ell((0, 0.05, 0), (0.55, 0.2, 0.55))
    for i in range(n):
        g.use('skin', f's{i}', k=0.05); g.cone(pts[i], pts[i + 1], rad(i / n), rad((i + 1) / n))
    for i in range(16):
        t = 0.08 + i * 0.052; a = i * 2.4; d = A([math.cos(a), 0, math.sin(a)])
        g.use('skin', f's{min(n - 1, int(t * n))}')
        lips(g, A([0, t * 3, 0]) + d * rad(t) * 0.97, d, 1.5 * (1 - t * 0.6), up=(rr.normal(0, 0.3), 1, 0))
    g.plane((0, 0, 0), (0, -1, 0))
    return g, S


def krakaren():
    S = [('root', None, (0, 0, 0)), ('body', 'root', (0, 0.8, 0))]
    n = 7; arms = []
    for i in range(n):
        a = i / n * 6.283 + 0.4; d = A([math.cos(a), 0, math.sin(a)])
        pts = [d * 0.8 + A([0, 0.6, 0]), d * 1.4 + A([0, 0.45, 0]), d * 1.9 + A([0, 0.7, 0]), d * 2.1 + A([0, 1.3, 0]), d * 1.9 + A([0, 1.9, 0])]
        if i % 2: pts = [d * 0.8 + A([0, 0.6, 0]), d * 1.4 + A([0, 0.3, 0]), d * 2.0 + A([0, 0.22, 0]), d * 2.5 + A([0, 0.3, 0]), d * 2.8 + A([0, 0.7, 0])]
        arms.append((d, pts))
        for j in range(4): S.append((f't{i}_{j}', 'body' if j == 0 else f't{i}_{j - 1}', pts[j]))
    S = skel(S); g = new(S); krak_mats(g); rr = np.random.default_rng(8)
    M(g, 'sac', 'vein', '#c07088', '#7a2040', scale=4, bump=1.2, wear=0.8, rough=0.25)
    g.use('sac', 'body', k=0.15)
    with g.group(noise=0.04, freq=4, nk=3):
        g.ell((0, 0.9, 0), (1.1, 0.85, 1.1)); g.ell((0, 1.6, -0.2), (0.8, 0.8, 0.8)); g.ell((0, 2.1, -0.4), (0.5, 0.5, 0.55))
        for d in fib(14):
            if d[1] > -0.3: g.ell(A([0, 1.2, -0.1]) + d * 0.8, rr.uniform(0.25, 0.4))
    g.bind(); spots = []
    for d in fib(26):
        if d[1] < -0.2: continue
        c = A([0, 1.2, -0.1]); spots.append((g.surf(c + d * 2.5, -d, 3), d))
    g.use('skin', 'body')
    for p, d in spots: lips(g, p, d, rr.uniform(1.6, 2.6), up=(rr.normal(0, 0.4), 1, rr.normal(0, 0.2)))
    for i, (d, pts) in enumerate(arms):
        R = [0.36, 0.28, 0.2, 0.13, 0.04]
        E = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
        for j in range(4):
            g.use('skin', f't{i}_{j}', k=0.1 if j == 0 else 0.03)
            p0, p1, p2, p3 = E[j:j + 4]
            cr = lambda t: 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)
            for q in range(5): g.cone(cr(q / 5), cr(q / 5 + 0.2), R[j] + (R[j + 1] - R[j]) * q / 5, R[j] + (R[j + 1] - R[j]) * (q + 1) / 5)
        for j in range(1, 4):
            ax = unit(pts[j + 1] - pts[j]); side = unit(np.cross(ax, (0, 1, 0) if abs(ax[1]) < 0.9 else d))
            o = unit(np.cross(side, ax)) if j % 2 else side
            if o @ (d + A([0, 1, 0])) < -0.3: o = -o
            g.use('skin', f't{i}_{j}'); lips(g, lerp(pts[j], pts[j + 1], 0.5) + o * (R[j] + R[j + 1]) * 0.48, o, 1.5 - j * 0.3, up=ax)
    g.plane((0, 0, 0), (0, -1, 0))
    return g, S


def elemental():
    S = [('root', None, (0, 0, 0)), ('body', 'root', (0, 1.3, 0)), ('head', 'body', (0, 1.6, 0.8)), ('jaw', 'head', (0, 1.5, 1.0))]
    legs = []
    for s, x in SIDES:
        for i, (z, dz) in enumerate(((0.1, 0.2), (-0.6, -0.5))):
            a = A([0.7 * x, 1.2, z]); b = A([1.5 * x, 1.5, z + dz * 0.5]); c = A([1.7 * x, 0.25, z + dz])
            S += [(f'l{i}a{s}', 'body', a), (f'l{i}b{s}', f'l{i}a{s}', b)]; legs.append((f'l{i}', s, x, a, b, c))
        a = A([0.6 * x, 1.5, 0.6]); b = A([1.3 * x, 1.9, 1.1]); c = A([1.3 * x, 1.2, 1.9])
        S += [(f'arm{s}', 'body', a), (f'fore{s}', f'arm{s}', b)]; legs.append(('arm', s, x, a, b, c))
    S = skel(S); g = new(S); rr = np.random.default_rng(13)
    M(g, 'smoke', 'vein', '#16101c', '#6a28b0', scale=2.2, emit=0.45, wear=0.6, rough=0.9, bump=1.0)
    M(g, 'obs', 'chitin', '#0c0a10', '#5a3a80', rough=0.12, metal=0.3); M(g, 'skull', 'bone', '#c8bca8', '#3a2a40', scale=60, wear=0.8)
    M(g, 'horn', 'bone', '#4a3a40', '#1a1018', scale=50); M(g, 'iris', 'glow', '#ff2010', '#ffb040', scale=20)
    g.use('smoke', 'body', k=0.2)
    with g.group(noise=0.12, freq=2.5):
        g.ell((0, 1.35, -0.2), (1.0, 0.75, 1.2)); g.ell((0, 1.6, 0.4), (0.85, 0.7, 0.7))
        for i in range(16):
            d = unit(rr.normal(size=3) * [1, 0.6, 1] + [0, 0.4, -0.5])
            tuft(g, A([0, 1.4, -0.2]) + d * 0.7, d + A([0, 0.5, -0.8]), rr.uniform(0.5, 0.9), 0.3, k=0.15)
    g.cone((0, 1.5, 0.5), (0, 1.65, 1.0), 0.5, 0.35, bone='head')
    H = A([0, 1.75, 1.25]); g.face = (H, 0.6); g.use('skull', 'head', k=0.05)
    g.ell(H, (0.42, 0.32, 0.42)); g.cone(H + A([0, -0.02, 0.2]), H + A([0, -0.15, 0.8]), 0.26, 0.13, sq=(1, 0.8), hint=(0, 1, 0))
    g.box(H + A([0, 0.32, -0.05]), (0.04, 0.08, 0.3), r=0.03)
    g.ell(H + A([0, -0.12, 0.92]), (0.07, 0.07, 0.1), op='sub', mat='dark', k=0.02)
    for x in X2:
        g.cone(H + A([0.3 * x, -0.08, 0.25]), H + A([0.42 * x, -0.08, -0.15]), 0.06, k=0.04)
        e = H + A([0.22 * x, 0.05, 0.32])
        g.ell(e, 0.14, op='sub', mat='dark', k=0.03); g.ell(e - A([0.03 * x, 0, 0.05]), 0.09, mat='iris', k=0.01)
        g.tube([H + A([0.25 * x, 0.2, -0.1]), H + A([0.6 * x, 0.6, -0.3]), H + A([0.95 * x, 0.65, -0.6]), H + A([1.1 * x, 0.3, -0.6]), H + A([1.05 * x, 0.1, -0.3])], [0.15, 0.13, 0.1, 0.07, 0.02], n=4, mat='horn', k=0.03)
        spike(g, H + A([0.12 * x, -0.22, 0.72]), (0, -1, 0.1), 0.25, 0.045, mat='tooth', k=0.01)
        for i in range(4): spike(g, H + A([(0.14 + i * 0.02) * x, -0.22, 0.6 - i * 0.09]), (0, -1, 0), 0.1, 0.03, mat='tooth', k=0.01)
    g.use('skull', 'jaw', k=0.04)
    for x in X2:
        g.cone(H + A([0.3 * x, -0.25, -0.1]), H + A([0.1 * x, -0.5, 0.7]), 0.08, 0.06)
        spike(g, H + A([0.1 * x, -0.45, 0.68]), (0, 1, 0.1), 0.16, 0.04, mat='tooth', k=0.01)
    g.cone(H + A([-0.1, -0.5, 0.7]), H + A([0.1, -0.5, 0.7]), 0.06)
    g.ell(H + A([0, -0.33, 0.35]), (0.15, 0.08, 0.3), mat='iris', k=0.02)
    for n, s, x, a, b, c in legs:
        arm = n == 'arm'
        g.use('smoke', f'arm{s}' if arm else f'{n}a{s}', k=0.12); g.cone(a, b, 0.32, 0.2)
        g.use('smoke', f'fore{s}' if arm else f'{n}b{s}', k=0.06); g.cone(b, c, 0.2, 0.14)
        g.ell(c, 0.16, mat='obs', k=0.05)
        d = unit(c - b)
        for i in range(4 if arm else 3):
            o = A([(i - 1.5) * 0.11 * (1.3 if arm else 1), 0, 0 if arm else (i - 1) * 0.1])
            p = c + o
            if arm: g.tube([p, p + A([0, 0.05, 0.35]), p + A([0, -0.2, 0.7]), p + A([0, -0.6, 0.8])], [0.06, 0.055, 0.04, 0.01], n=3, mat='obs', k=0.02)
            else: g.tube([p, p + A([0.1 * x, -0.05, 0.3]), p + A([0.15 * x, -0.24, 0.55])], [0.07, 0.055, 0.012], n=3, mat='obs', k=0.02)
        spike(g, b, (0.5 * x, 1, -0.3), 0.35, 0.08, mat='obs', k=0.03)
    return g, S


def odette():
    S = [('root', None, (0, 0, 0)), ('body', 'root', (0, 0.75, 0)), ('chest', 'body', (0, 1.05, 0.25)), ('head', 'chest', (0, 1.6, 0.28)), ('jaw', 'head', (0, 1.7, 0.32))]
    for s, x in SIDES:
        S += [('arm' + s, 'chest', (0.2 * x, 1.5, 0.27)), ('fore' + s, 'arm' + s, (0.36 * x, 1.27, 0.3))]
        for i in range(4):
            a = math.radians(50 - i * 33); d = A([math.cos(a) * x, 0, math.sin(a)])
            o = A([0, 0.72, 0.2 - i * 0.15]) + d * 0.35
            S += [(f'l{i}a{s}', 'body', o), (f'l{i}b{s}', f'l{i}a{s}', o + d * 0.45 + A([0, 0.3, 0]))]
    S = skel(S); J = joints(S); g = new(S); rr = np.random.default_rng(21)
    M(g, 'shell', 'chitin', '#1a1010', '#701810', rough=0.3, wear=0.6, scale=80); M(g, 'shell2', 'chitin', '#4a100c', '#a03020', rough=0.3)
    M(g, 'skin', 'skin', '#c89a80', '#b88a70'); M(g, 'gown', 'sequin', '#1c2a6a', '#6080e0', scale=110, emit=0.2); M(g, 'gold', 'metal', '#e8c060', '#8a6020', rough=0.25, wear=0.2)
    M(g, 'mask', 'chitin', '#141416', '#34343c', rough=0.2); M(g, 'mirror', 'metal', '#a0b0c8', '#506070', rough=0.08, wear=0.1); M(g, 'nail', 'flat', '#2060e0', rough=0.2)
    M(g, 'iris', 'eye', '#4a6a5a'); M(g, 'hair', 'hair', '#8a8480', '#c8c0b8'); M(g, 'lip', 'flat', '#a04048'); M(g, 'shirt', 'cloth', '#1e1c22', '#2e2c34')
    g.use('shell', 'body', k=0.08)
    with g.group(noise=0.02, freq=10):
        g.ell((0, 0.8, -0.1), (0.62, 0.3, 0.6)); g.ell((0, 0.95, -0.2), (0.4, 0.22, 0.4))
    for d in fib(60):
        if d[1] > 0.1 and not (d[2] > 0.3 and abs(d[0]) < 0.5): spike(g, A([0, 0.8, -0.1]) + d * A([0.6, 0.32, 0.58]), d, 0.08, 0.03, mat='shell2', k=0.015)
    for s, x in SIDES:
        for i in range(4):
            a, b = J[f'l{i}a{s}'], J[f'l{i}b{s}']; d = unit((b - a) * [1, 0, 1]); c = b + d * 0.35; c[1] = 0.02
            g.use('shell', f'l{i}a{s}', k=0.03); g.cone(a, b, 0.09, 0.08)
            for t in (0.3, 0.6, 0.9): spike(g, lerp(a, b, t) + A([0, 0.07, 0]), (0, 1, 0), 0.07, 0.025, mat='shell2', k=0.01)
            g.use('shell2', f'l{i}b{s}', k=0.02); g.ell(b, 0.09); g.cone(b, c, 0.08, 0.015)
        # claws
        g.use('shell', 'body', k=0.03); a = A([0.25 * x, 0.7, 0.4]); b = A([0.5 * x, 0.6, 0.75]); c = A([0.4 * x, 0.7, 1.0])
        g.cone(a, b, 0.07); g.cone(b, c, 0.07, 0.1); g.ell(c, (0.12, 0.12, 0.18), mat='shell2')
        spike(g, c + A([0, 0.06, 0.12]), (-0.2 * x, -0.2, 1), 0.2, 0.05, mat='shell2'); spike(g, c + A([0, -0.06, 0.12]), (-0.2 * x, 0.2, 1), 0.18, 0.045, mat='shell2')
    # torso in a modest evening gown
    g.use('gown', 'chest', k=0.06)
    g.cone((0, 0.95, 0.25), (0, 1.2, 0.27), 0.2, 0.14, sq=(1, 0.75)); g.ell((0, 1.38, 0.28), (0.18, 0.17, 0.13))
    g.cone((-0.17, 1.5, 0.27), (0.17, 1.5, 0.27), 0.07)
    g.torus((0, 1.12, 0.27), 0.17, 0.025, mat='gold', k=0.01)
    g.use('skin', 'chest', k=0.03); g.cone((0, 1.52, 0.27), (0, 1.66, 0.29), 0.055, 0.05)
    g.torus((0, 1.57, 0.28), 0.065, 0.015, mat='gold', k=0.005)
    for s, x in SIDES:
        a, b = J['arm' + s], J['fore' + s]; c = b + A([0.02 * x, 0.05, 0.26])
        g.use('gown', 'arm' + s, k=0.03); g.cone(a, b, 0.055, 0.042)
        g.use('skin', 'fore' + s, k=0.02); g.cone(b, c, 0.04, 0.03); g.ell(c + A([0, 0.01, 0.05]), (0.04, 0.02, 0.05))
        for i in range(4):
            p = c + A([(i - 1.5) * 0.02, 0.01, 0.09]); g.cone(p, p + A([0, 0, 0.05]), 0.011, k=0.005)
            spike(g, p + A([0, 0, 0.05]), (0, -0.3, 1), 0.06, 0.01, bend=(0, -0.03, 0), mat='nail', k=0.003)
    H = A([0, 1.76, 0.3])
    face(g, H, 1.15, nose=(0.013, 0.02, 0.018), eyes=(0.045, 0.015, 0.017), brow=0.6, mouth=0.025, teeth=0, open_=0.002, cheeks=0.9, chin=0.9)
    g.ell(H + A([0, -0.076, 0.115]), (0.03, 0.01, 0.04), op='paint', mat='lip', soft=0.005)
    g.use('hair', 'head', k=0.02)
    with g.group(k=0.015):
        g.ell(H + A([0, 0.05, -0.03]), (0.115, 0.125, 0.13)); g.ell(H + A([0, 0.08, -0.16]), 0.06)
        g.ell(H + A([0, -0.04, 0.1]), (0.09, 0.13, 0.12), op='sub', k=0.02)
    t = g.sub(); t.use('mask', 'head', k=0.03)
    with t.at(H + A([0, 0.03, 0.02])):
        t.ell((0, 0.08, 0), (0.24, 0.11, 0.17)); t.cone((0, 0.06, 0.03), (0, -0.2, 0.1), 0.15, 0.04, sq=(1, 0.9))
        for x in X2:
            t.ell((0.2 * x, 0.1, 0.07), (0.12, 0.1, 0.12), R=(0, 0, 25 * x), mat='mirror', k=0.01)
            t.tube([(0.06 * x, 0.17, 0.08), (0.25 * x, 0.45, 0.15), (0.6 * x, 0.6, 0.1), (0.95 * x, 0.55, 0.0)], [0.018, 0.015, 0.013, 0.012], n=4, k=0.01)
            spike(t, (0.04 * x, -0.2, 0.12), (-0.4 * x, -1, 0.3), 0.08, 0.02, k=0.01)
    g.gear = [('mask', t, 1800, dict(bone='head', h=0.006))]
    return g, S


def pupa():
    S = skel([('root', None, (0, 0, 0)), ('body', 'root', (0, 0, 0))]); g = new(S); rr = np.random.default_rng(4)
    M(g, 'sac', 'vein', '#7a4a30', '#ffb030', scale=4, emit=0.9, wear=1.0, rough=0.18, bump=1.0); M(g, 'red', 'glow', '#ff3010', '#ff8030', scale=10, emit=0.8)
    M(g, 'silk', 'rope', '#b8a888', '#7a6a50', scale=40)
    g.use('sac', 'body', k=0.08)
    with g.group(noise=0.03, freq=6):
        for i in range(7):
            t = i / 6; r = 0.5 * math.sin(1.1 + t * 1.9) + 0.08
            g.ell((0, 0.12 + t * 1.5, 0), (r, 0.24, r), k=0.08)
    for d in fib(16):
        y = 0.3 + (d[1] * 0.5 + 0.5) * 1.1; r = 0.5 * math.sin(1.1 + (y - 0.12) / 1.5 * 1.9) + 0.08
        o = unit([d[0], 0, d[2]]); g.ell(o * r * 0.95 + A([0, y, 0]), 0.1, op='paint', mat='red', soft=0.06)
    for i in range(6):
        a = i * 1.05; d = A([math.cos(a), 0, math.sin(a)])
        g.tube([d * 0.5 + A([0, 0.6, 0]), d * 0.62 + A([0, 0.15, 0]), d * 0.85], [0.05, 0.06, 0.04], n=3, mat='silk', k=0.06)
    g.plane((0, 0, 0), (0, -1, 0))
    return g, S


if __name__ == '__main__':
    for n in sys.argv[1:]:
        g, S = globals()[n]()
        for _, t, *_ in getattr(g, 'gear', []): g.include(t)
        preview(n, g, views=((25, 10), (90, 5), (200, 20)), size=380)
