"""Two-legged creatures of the dungeon."""
from kit import *


def start(B):
    g = new(B.skel); g.B = B; g.gear = []
    return g


def done(g, B):
    g.plane((0, 0, 0), (0, -1, 0), k=0.005)
    if not g.gear: del g.gear
    return g, B.skel


def add(g, name, tris, **o):
    t = g.sub(); g.gear.append((name, t, tris, o)); return t


def face(g, c, s=1.0, w=1.0, skull=1.0, jaw=1.0, nose=(0.02, 0.03, 0.03), hook=0.0, ears=0.0, ear_up=0.3, eyes=(0.04, 0.015, 0.018), brow=1.0,
         mouth=0.04, teeth=6, fangs=0.0, cheeks=1.0, chin=1.0, skin='skin', snout=0.0, open_=0.012, slit=False, white='white', depth=1.0):
    """Generic head in a ~0.2 m frame centred at c."""
    g.face = (A(c), 0.16 * s)
    g.use(skin, 'head', k=0.02)
    with g.at(c, s=s):
        g.ell((0, 0.03, -0.01), (0.085 * w * skull, 0.1 * skull, 0.1 * skull * depth))
        g.ell((0, -0.02, 0.035), (0.072 * w, 0.07, 0.07))
        fz = 0.1
        if snout:
            g.cone((0, -0.02, 0.04), (0, -0.035, 0.06 + snout), 0.06 * w, 0.04 * w, k=0.03); fz = 0.1 + snout
        for x in X2:
            g.ell((0.05 * w * x, -0.015, 0.06), (0.03 * cheeks, 0.028 * cheeks, 0.03 * cheeks), k=0.02)
            ex, ey, er = eyes
            g.cone((0.012 * x, ey + er * 1.3, 0.098), ((ex + er * 1.4) * x, ey + er * 1.8, 0.08), 0.014 * brow, 0.012 * brow, k=0.015)
            if ears:
                g.cone((0.075 * w * x, 0.0, -0.01), ((0.075 * w + ears) * x, ears * ear_up, -0.04 - ears * 0.2), 0.035, 0.006, sq=(1, 0.4), k=0.012)
                g.cone((0.09 * w * x, 0.005, 0.005), ((0.07 * w + ears * 0.8) * x, ears * ear_up * 0.8, -0.02 - ears * 0.2), 0.018, 0.004, sq=(1, 0.4), op='sub', k=0.006)
            else:
                g.ell((0.085 * w * skull * x, 0.0, -0.01), (0.015, 0.03, 0.02), k=0.01)
        if nose:
            g.cone((0, 0.02, 0.09), (0, -0.02, fz + nose[2]), nose[0] * 0.7, nose[0], k=0.012)
            g.ell((0, -0.025, fz + nose[2]), (nose[0] * 1.2, nose[1] * 0.7, nose[0]), k=0.01)
            if hook: g.cone((0, -0.02, fz + nose[2]), (0, -0.03 - hook, fz + nose[2] + 0.01), nose[0] * 0.9, nose[0] * 0.4, k=0.01)
            for x in X2: g.ell((nose[0] * 0.55 * x, -0.04, fz + nose[2] + nose[0] * 0.4), nose[0] * 0.3, op='sub', mat='dark', k=0.003)
        g.use(bone='jaw')
        my = -0.065
        g.ell((0, my - 0.025 * chin - open_, 0.04 + snout * 0.5), (0.062 * w * jaw, 0.035 * chin, 0.065 + snout * 0.5), k=0.02)
        g.ell((0, my - 0.04 * chin - open_, fz - 0.02), (0.03 * jaw, 0.022 * chin, 0.025), k=0.02)
        g.ell((0, my - open_ * 0.5, fz), (mouth, open_ + 0.004, 0.05), op='sub', mat='mouth', k=0.005)
        for i in range(teeth):
            u = (i + 0.5) / teeth * 2 - 1
            p = A([u * mouth * 0.85, my + 0.006, fz + 0.002 - abs(u) ** 2 * 0.03])
            g.cone(p, p - A([0, 0.014 + open_ * 0.6, 0]), 0.006, 0.002, mat='tooth', k=0.002, bone='head')
            if i % 2 == 0 or fangs:
                q = p - A([0, open_ + 0.012, 0.004]); g.cone(q, q + A([0, 0.012 + open_ * 0.5, 0]), 0.006, 0.002, mat='tooth', k=0.002)
        if fangs:
            for x in X2: spike(g, (mouth * 0.7 * x, my - open_ - 0.01, fz - 0.01), (0.2 * x, 1, 0.3), fangs, 0.011, mat='tooth', k=0.003)
        g.use(bone='head')
        ex, ey, er = eyes
        for x in X2: eye(g, (ex * x, ey, 0.088), er, (0.15 * x, 0, 1), slit=slit, white=white)


def rags(g, B, src, mat, top, bot, grow=0.012, bones=None):
    wear(g, src, bones or TORSO, mat, (0, (top + bot) / 2, 0), (2, (top - bot) / 2, 2), grow, noise=0.006, freq=30, nk=3)


def loin(g, B, src, mat, L=0.25, w=0.1):
    y = B.J['hips'][1]; src.bind()
    for d in (1, -1):
        f = src.surf((0, y, 1.2 * d), (0, 0, -d), 2)
        g.use(mat, 'cloth1' if d > 0 else 'hips', k=0.01)
        g.poly((0, y + 0.02, f[2] + 0.02 * d), [(-w, 0), (w, 0), (w * 0.9, -L), (w * 0.3, -L * 0.85), (0, -L * 1.1), (-w * 0.4, -L * 0.9), (-w * 0.9, -L)], 0.012, bevel=0.008, R=(-8 * d, 0, 0))


def boots(g, B, src, mat, t=0.5, grow=0.015):
    for s, x in SIDES:
        band(g, src, B, s, 'shin', mat, t, 1.2, grow)
        wear(g, src, ['foot' + s], mat, B.J['foot' + s], (0.3, 0.3, 0.4), grow * 1.3)


def goblin():
    B = Biped(hip=0.62, sh=(0.17, 1.0, 0.03), neck=(1.04, 0.06), head=(1.12, 0.1), arm=(0.26, 0.26), stance=0.11, hunch=0.08, hand=1.0, drop=55)
    g = start(B); J = B.J
    M(g, 'skin', 'skin', '#5e7a34', '#7a8a3c'); M(g, 'iris', 'glow', '#ffc020', '#ff8010', emit=0.5)
    M(g, 'rag', 'leather', '#5a4030', '#3a2a20', skin=-1); M(g, 'rope', 'rope', '#8a7450', '#5a4a30')
    M(g, 'iron', 'metal', '#8a8c90', '#4a3020'); M(g, 'robe', 'cloth', '#1c1a20', '#2c2832'); M(g, 'spark', 'glow', '#ffb040', '#ffffa0')
    M(g, 'band', 'leather', '#3a2a1c', '#2a1c12'); M(g, 'red', 'flat', '#b02018', '#801410', rough=0.4); M(g, 'bone', 'bone', '#d8ccb0', '#7a6440')
    src = body(B, g, hip=(0.12, 0.1, 0.1), gut=(0.13, 0.13, 0.12), chest=(0.15, 0.13, 0.11), arm=(0.045, 0.035, 0.03), leg=(0.065, 0.045, 0.035), neck=0.045, k=0.04, hunch=1)
    face(g, (0, 1.22, 0.13), 1.45, w=1.1, nose=(0.022, 0.035, 0.06), hook=0.03, ears=0.16, ear_up=0.35, eyes=(0.042, 0.02, 0.022), brow=1.3, mouth=0.05, teeth=8, fangs=0.03, open_=0.012, white='iris', slit=True, chin=1.2)
    fists(g, B)
    rags(g, B, src, 'rag', 1.02, 0.5, bones=TORSO + ['thighL', 'thighR'])
    wear(g, src, TORSO, 'rope', (0, 0.7, 0), (1, 0.018, 1), 0.022, bone='hips')
    loin(g, B, src, 'rag', 0.22, 0.08)
    for s, x in SIDES: band(g, src, B, s, 'fore', 'rope', 0.6, 0.9, 0.01)
    H = A([0, 1.22, 0.13])
    t = add(g, 'pot', 500, bone='head'); t.use('iron', 'head', k=0.005)
    t.cyl(H + A([0, 0.1, 0]), H + A([0, 0.3, 0]), 0.15, 0.14, rnd=0.02); t.torus(H + A([0, 0.1, 0]), 0.155, 0.015)
    t.cone(H + A([0.14, 0.16, 0]), H + A([0.36, 0.2, 0]), 0.02, 0.022)
    t = add(g, 'helm', 600, bone='head'); t.use('iron', 'head', k=0.005)
    with t.group():
        t.ell(H + A([0, 0.1, -0.01]), (0.15, 0.15, 0.17)); t.plane(H + A([0, 0.08, 0]), (0, -1, 0))
    t.torus(H + A([0, 0.09, -0.01]), 0.155, 0.015)
    spike(t, H + A([0, 0.24, 0]), (0, 1, 0), 0.16, 0.035); t.ell(H + A([0, 0.4, 0]), 0.025, mat='spark')
    t = add(g, 'bombs', 700); t.use('band', 'chest', k=0.005)
    wear(t, src, TORSO, 'band', (0, 0.86, 0), (1, 0.035, 1), 0.03, R=(0, 0, 40))
    src.bind()
    for i in range(5):
        u = (i - 2) * 0.04; p = src.surf((u, 0.86 + u * 0.84, 1), (0, 0, -1)) + A([0, 0, 0.05])
        t.cyl(p + A([-0.03, 0.04, 0]), p + A([0.03, -0.04, 0]), 0.022, mat='red')
    t = add(g, 'robe', 1500, wfn=skirt_w(B.bones, 0.7, 0.5)); t.use('robe', 'hips')
    wear(t, src, TORSO + ['armL', 'armR', 'foreL', 'foreR'], 'robe', (0, 0.9, 0), (2, 0.5, 2), 0.035)
    skirt(t, (0, 0.75, 0), 0.17, 0.3, 0.68, 'robe')
    for i in range(7):
        a = (i - 3) * 0.03; t.ell(front(src, a, 0.93 + abs(a) * 0.6, 0.045), (0.014, 0.025, 0.014), mat='bone', bone='chest')
    return done(g, B)


def mordecai():
    B = Biped(hip=0.85, sh=(0.2, 1.32, 0.03), neck=(1.37, 0.08), head=(1.45, 0.13), arm=(0.28, 0.27), stance=0.12, hunch=0.1, hand=1.0, drop=60)
    g = start(B); J = B.J
    M(g, 'skin', 'fur', '#6a5e54', '#94867a'); M(g, 'beard', 'hair', '#b8b0a4', '#e8e2d8'); M(g, 'pink', 'skin', '#c89890', '#a87870', skin=0)
    M(g, 'vest', 'cloth', '#1e1c1e', '#34302e'); M(g, 'pants', 'cloth', '#2c4a80', '#22385e'); M(g, 'iris', 'eye', '#c08a20'); M(g, 'sandal', 'leather', '#6a4a2c', '#4a3220')
    M(g, 'brass', 'metal', '#c8a050', '#6a5020')
    src = body(B, g, hip=(0.16, 0.13, 0.13), gut=(0.17, 0.17, 0.15), chest=(0.18, 0.16, 0.13), arm=(0.055, 0.045, 0.035), leg=(0.085, 0.06, 0.045), neck=0.08, hunch=1, toe_mat='pink')
    H = A([0, 1.55, 0.16]); g.face = (H, 0.25); g.use('skin', 'head', k=0.04)
    g.ell(H, (0.13, 0.13, 0.15)); g.cone(H, H + A([0, -0.05, 0.26]), 0.1, 0.04)
    g.ell(H + A([0, -0.045, 0.3]), 0.03, mat='pink', k=0.01)
    for x in X2:
        with g.group(k=0.015):
            g.ell(H + A([0.11 * x, 0.13, -0.05]), (0.07, 0.08, 0.02), R=(0, 25 * x, -20 * x))
            g.ell(H + A([0.115 * x, 0.13, -0.03]), (0.05, 0.06, 0.02), R=(0, 25 * x, -20 * x), op='sub', mat='pink', k=0.008)
        g.cone(H + A([0.03 * x, 0.07, 0.13]), H + A([0.09 * x, 0.08, 0.08]), 0.016, mat='beard', k=0.01)
        eye(g, H + A([0.065 * x, 0.035, 0.115]), 0.024, (0.5 * x, 0, 1))
        g.box(H + A([0.012 * x, -0.11, 0.24]), (0.011, 0.025, 0.008), mat='tooth', k=0.003)
    g.use('skin', 'jaw', k=0.02); g.cone(H + A([0, -0.09, 0.05]), H + A([0, -0.12, 0.2]), 0.06, 0.03)
    with g.group(k=0.02, noise=0.01, freq=30, nk=1):
        g.cone(H + A([0, -0.1, 0.1]), H + A([0, -0.32, 0.16]), 0.09, 0.02)
        for x in X2: g.cone(H + A([0.08 * x, -0.05, 0.05]), H + A([0.03 * x, -0.25, 0.14]), 0.05, 0.02)
    fists(g, B, 'pink')
    wear(g, src, TORSO + LEGS, 'pants', (0, 0.6, 0), (1, 0.38, 1), 0.018, noise=0.005, freq=30, nk=3)
    with g.layer(src, TORSO, grow=0.03, mat='vest', k=0.006):
        g.box((0, 1.18, 0), (1, 0.24, 1), op='int'); g.box((0, 1.3, 0.2), (0.05, 0.2, 0.2), R=(0, 0, 0), op='sub')
    for i in range(3): g.ell(front(src, 0.07, 1.02 + i * 0.07, 0.032), 0.012, mat='brass', bone='spine')
    for s, x in SIDES: g.box(J['toe' + s] + A([0, -0.025, -0.05]), (0.06, 0.012, 0.14), r=0.01, mat='sandal', bone='foot' + s, k=0.005)
    tail(g, [(0, 0.82, -0.12), (0, 0.5, -0.4), (0.1, 0.08, -0.6), (0.4, 0.03, -0.8)], [0.04, 0.03, 0.022, 0.01], 'pink', k=0.02)
    return done(g, B)


def bugaboo():
    B = Biped(hip=0.9, sh=(0.42, 1.6, 0.0), neck=(1.62, 0.02), head=(1.68, 0.06), arm=(0.5, 0.5), stance=0.16, hand=1.3, drop=68)
    g = start(B); J = B.J; rr = np.random.default_rng(4)
    M(g, 'skin', 'fur', '#1c1a20', '#3a3642', scale=90, bump=1.0); M(g, 'iris', 'glow', '#ffb020', '#fff0a0', emit=0.6); M(g, 'disc', 'fur', '#4a4450', '#6a6270', skin=0)
    src = body(B, g, hip=(0.3, 0.25, 0.26), gut=(0.4, 0.38, 0.34), chest=(0.42, 0.34, 0.34), arm=(0.06, 0.05, 0.045), leg=(0.07, 0.055, 0.05), neck=0.2, k=0.08, bulge=0)
    H = A([0, 1.8, 0.1]); g.face = (H + A([0, 0, 0.2]), 0.35)
    with g.group(k=0.08, noise=0.025, freq=14, nk=1):
        g.use('skin', 'head'); g.ell(H, (0.34, 0.3, 0.3))
        for i in range(70):
            a = rr.uniform(0, 6.28); y = rr.uniform(0.8, 1.95); r = 0.38 * math.sin(min(1, max(0.1, (y - 0.6) / 1.6)) * 3.14) + 0.05
            d = A([math.cos(a), 0, math.sin(a) * 0.85])
            tuft(g, d * r + A([0, y, 0]), d * 0.5 + A([0, -1, 0]), 0.18, 0.08, k=0.04, bone='head' if y > 1.65 else 'chest' if y > 1.3 else 'spine' if y > 1.05 else 'hips')
        for x in X2: g.ell(H + A([0.25 * x, 0.25, 0]), 0.1)
    for x in X2:
        g.ell(H + A([0.14 * x, 0.04, 0.27]), (0.14, 0.14, 0.08), op='paint', mat='disc', soft=0.03)
        g.use('skin', 'head'); eye(g, H + A([0.14 * x, 0.04, 0.25]), 0.1, (0.15 * x, 0, 1), white='iris')
        g.ell(H + A([0.155 * x, 0.04, 0.35]), (0.05, 0.05, 0.05), op='paint', mat='dark', soft=0.005)
    g.use('skin', 'jaw', k=0.03); g.ell(H + A([0, -0.17, 0.24]), (0.16, 0.07, 0.1))
    g.ell(H + A([0, -0.12, 0.32]), (0.12, 0.025, 0.08), op='sub', mat='mouth', k=0.01)
    for i in range(6): spike(g, H + A([(i - 2.5) * 0.035, -0.1, 0.31 - abs(i - 2.5) * 0.01]), (0, -1, 0), 0.04, 0.014, mat='tooth', k=0.003, bone='head')
    claws(g, B)
    return done(g, B)


def bopca():
    B = Biped(hip=0.55, sh=(0.26, 0.98, 0.0), neck=(1.02, 0.02), head=(1.06, 0.05), arm=(0.24, 0.22), stance=0.14, hand=1.2, drop=55)
    g = start(B); J = B.J; rr = np.random.default_rng(8)
    M(g, 'skin', 'hair', '#5a4a2c', '#6e6a3a', scale=120, bump=1.0); M(g, 'nose', 'skin', '#b86a58', '#a03a30', skin=0, rough=0.4)
    M(g, 'apron', 'cloth', '#c8c8c8', '#a0a0a0', skin=-1); M(g, 'paper', 'flat', '#f0ece4', '#d8d4cc', rough=0.8); M(g, 'iris', 'eye', '#080606')
    M(g, 'hand', 'skin', '#8a6a50', '#7a5a44', skin=0)
    src = body(B, g, hip=(0.22, 0.16, 0.18), gut=(0.25, 0.22, 0.22), chest=(0.25, 0.18, 0.19), arm=(0.08, 0.07, 0.06), leg=(0.1, 0.08, 0.07), neck=0.12, k=0.06, toe_mat='hand')
    H = A([0, 1.2, 0.06]); g.face = (H, 0.3)
    with g.group(k=0.05, noise=0.02, freq=20, nk=1):
        g.use('skin', 'head'); g.ell(H, (0.22, 0.22, 0.21))
        g.use(bone='jaw'); g.cone(H + A([0, -0.08, 0.1]), H + A([0, -0.36, 0.2]), 0.17, 0.06)
        for i in range(30):
            a = rr.uniform(-2.5, 2.5); d = A([math.sin(a), 0, math.cos(a)])
            tuft(g, H + d * 0.18 + A([0, rr.uniform(-0.1, 0.1), 0]), d * 0.4 + A([0, -1, 0]), 0.2, 0.06, k=0.03, bone='jaw' if abs(a) < 1 else 'head')
    g.use('skin', 'head')
    for x in X2:
        g.ell(H + A([0.08 * x, 0.04, 0.2]), (0.045, 0.035, 0.05), op='sub', mat='dark', k=0.015)
        g.ell(H + A([0.08 * x, 0.04, 0.175]), 0.03, mat='iris', k=0.005)
        g.ell(H + A([0.09 * x, 0.05, 0.203]), 0.007, mat='white', k=0.002)
    g.ell(H + A([0, -0.02, 0.23]), (0.065, 0.06, 0.06), mat='nose', k=0.02)
    fists(g, B, 'hand')
    with g.layer(src, TORSO, grow=0.02, mat='apron', k=0.006):
        g.box((0, 0.7, 0.3), (0.16, 0.3, 0.3), op='int')
    g.use('apron', 'hips'); g.box((0, 0.4, 0.215), (0.16, 0.13, 0.015), r=0.012, k=0.03, R=(-6, 0, 0))
    g.box(front(src, 0.1, 0.72, 0.025), (0.04, 0.02, 0.01), mat='paper', bone='spine')
    g.use('paper', 'head', k=0.005); g.poly(H + A([0, 0.2, 0]), [(-0.2, -0.04), (0.2, -0.04), (0.16, 0.1), (-0.16, 0.1)], 0.07, bevel=0.02, R=(0, 90, 0))
    return done(g, B)


def lizard_head(g, H, s=1.0, L=0.2):
    g.face = (A(H), 0.2 * s); g.use('skin', 'head', k=0.03)
    with g.at(H, s=s):
        g.ell((0, 0.02, 0), (0.1, 0.085, 0.12))
        g.cone((0, 0.01, 0.05), (0, -0.01, L), 0.08, 0.05, sq=(1, 0.7), hint=(0, 1, 0))
        for x in X2:
            g.cone((0.04 * x, 0.07, 0.1), (0.09 * x, 0.08, 0.0), 0.02, 0.025, k=0.015)
            g.ell((0.025 * x, 0.02, L + 0.03), 0.01, op='sub', mat='dark', k=0.004)
            for i in range(6):
                t = i / 5; p = A([(0.065 - t * 0.025) * x, -0.035, 0.04 + t * (L - 0.03)])
                spike(g, p, (0, -1, 0), 0.035 if i == 4 else 0.022, 0.009, mat='tooth', k=0.002)
        for i in range(4): spike(g, (0, 0.09 - i * 0.01, 0.02 - i * 0.05), (0, 1, -0.8), 0.06, 0.018, mat='skin2', k=0.01)
        g.use(bone='jaw'); g.cone((0, -0.07, 0.0), (0, -0.09, L - 0.02), 0.065, 0.04, sq=(1, 0.5), hint=(0, 1, 0), k=0.015)
        g.cone((0, -0.05, 0.04), (0, -0.065, L - 0.04), 0.045, 0.03, sq=(1, 0.4), hint=(0, 1, 0), mat='mouth', k=0.005)
        g.use(bone='head')
        for x in X2: eye(g, (0.075 * x, 0.04, 0.06), 0.024, (0.8 * x, 0.1, 0.6), white='iris', slit=True)


def trog():
    B = Biped(hip=0.8, sh=(0.22, 1.22, 0.12), neck=(1.26, 0.18), head=(1.33, 0.26), arm=(0.27, 0.26), stance=0.15, hunch=0.2, hand=1.1, drop=55)
    g = start(B); J = B.J
    M(g, 'skin', 'scale', '#5a6a3a', '#2e3420', scale=70); M(g, 'skin2', 'scale', '#3e4a2a', '#22281a', scale=60); M(g, 'belly', 'scale', '#a8a070', '#6a6440', scale=45)
    M(g, 'iris', 'glow', '#ffd020', '#ff9010', emit=0.4); M(g, 'rag', 'cloth', '#6a5038', '#4a3828')
    src = body(B, g, hip=(0.15, 0.13, 0.14), gut=(0.15, 0.16, 0.13), chest=(0.2, 0.17, 0.15), arm=(0.065, 0.05, 0.04), leg=(0.11, 0.07, 0.05), neck=0.08, hunch=1, bulge=0.25, pecs=1)
    lizard_head(g, (0, 1.4, 0.32), 1.4)
    g.ell((0, 1.1, 0.25), (0.12, 0.3, 0.12), op='paint', mat='belly', soft=0.04)
    claws(g, B)
    tail(g, [(0, 0.8, -0.1), (0, 0.55, -0.45), (0, 0.2, -0.8), (0.1, 0.06, -1.2)], [0.12, 0.09, 0.05, 0.015], 'skin', k=0.04)
    for i in range(6): spike(g, (0, 1.38 - i * 0.1, 0.08 - i * 0.05 - max(0, i - 4) * 0.1), (0, 0.6, -1), 0.08, 0.025, mat='skin2', k=0.01, bone='chest' if i < 3 else 'spine')
    rags(g, B, src, 'rag', 0.9, 0.7, bones=TORSO + ['thighL', 'thighR']); loin(g, B, src, 'rag')
    return done(g, B)


def juicer():
    B = Biped(hip=1.0, sh=(0.46, 1.62, 0.02), neck=(1.7, 0.08), head=(1.78, 0.14), arm=(0.4, 0.38), stance=0.26, hunch=0.05, hand=1.5, drop=48)
    g = start(B); J = B.J
    M(g, 'skin', 'vein', '#6e7a44', '#3e5a3a', scale=7, bump=1.0, wear=0.7, rough=0.32, skin=1); M(g, 'skin2', 'scale', '#4a5a30', '#262e1a', scale=50)
    M(g, 'iris', 'glow', '#ff5020', '#ffb040', emit=0.7); M(g, 'shorts', 'cloth', '#141416', '#26262a', rough=0.5); M(g, 'zit', 'skin', '#d8a080', '#c06050', skin=0, rough=0.3)
    src = body(B, g, hip=(0.24, 0.18, 0.2), gut=(0.24, 0.24, 0.2), chest=(0.42, 0.28, 0.27), arm=(0.17, 0.12, 0.08), leg=(0.2, 0.13, 0.09), neck=0.15, k=0.05, bulge=0.45, pecs=1.4, traps=1.5, sh=1.25, hunch=1)
    for s, x in SIDES:
        a, e = B.limb(s, 'arm'); _, w = B.limb(s, 'fore'); h, kn = B.limb(s, 'thigh'); _, an = B.limb(s, 'shin')
        g.use('skin', 'arm' + s, k=0.03); g.ell(lerp(a, e, 0.55) + A([0, 0, 0.1]), 0.15); g.ell(lerp(a, e, 0.5) + A([0, 0, -0.1]), 0.14)
        g.use(bone='fore' + s); g.ell(lerp(e, w, 0.3), 0.14)
        g.use(bone='thigh' + s); g.ell(lerp(h, kn, 0.45) + A([0.06 * x, 0, 0.08]), (0.17, 0.24, 0.17))
        g.use(bone='shin' + s); g.ell(lerp(kn, an, 0.3) + A([0, 0, -0.08]), (0.12, 0.16, 0.12))
        g.use(bone='chest'); g.ell((0.3 * x, 1.4, -0.08), (0.16, 0.22, 0.14))
        for i in range(3): g.use(bone='spine'); g.ell((0.08 * x, 1.32 - i * 0.1, 0.2), (0.07, 0.05, 0.05), k=0.02)
    lizard_head(g, (0, 1.9, 0.24), 1.8, 0.17)
    fists(g, B)
    tail(g, [(0, 0.98, -0.15), (0, 0.7, -0.55), (0, 0.3, -0.95), (0.1, 0.08, -1.4)], [0.16, 0.12, 0.07, 0.02], 'skin', k=0.05)
    wear(g, src, TORSO + ['thighL', 'thighR'], 'shorts', (0, 0.95, 0), (1, 0.17, 1), 0.03)
    for s, x in SIDES: wear(g, src, ['thigh' + s], 'shorts', lerp(*B.limb(s, 'thigh'), 0.3), (0.5, 0.12, 0.5), 0.07)
    return done(g, B)


def boar_head(g, H, s=1.0, tusk='tooth', tusk2='tooth', skin='skin'):
    g.face = (A(H), 0.2 * s); g.use(skin, 'head', k=0.03)
    with g.at(H, s=s):
        g.ell((0, 0.03, -0.02), (0.13, 0.12, 0.13))
        for x in X2: g.ell((0.08 * x, -0.03, 0.03), (0.07, 0.08, 0.08))
        g.cone((0, 0.0, 0.06), (0, -0.02, 0.17), 0.08, 0.055)
        g.cyl((0, -0.02, 0.17), (0, -0.02, 0.225), 0.058, rnd=0.012, mat='snout', k=0.01)
        for x in X2:
            g.ell((0.022 * x, -0.02, 0.228), (0.012, 0.018, 0.02), op='sub', mat='dark', k=0.004)
            g.cone((0.03 * x, 0.065, 0.11), (0.09 * x, 0.085, 0.07), 0.02, k=0.015)
            g.cone((0.1 * x, 0.1, -0.03), (0.17 * x, 0.19, -0.02), 0.045, 0.01, sq=(1, 0.4), k=0.015)
        g.use(bone='jaw'); g.ell((0, -0.1, 0.08), (0.1, 0.05, 0.1), k=0.02)
        g.ell((0, -0.075, 0.15), (0.07, 0.012, 0.06), op='sub', mat='mouth', k=0.006)
        for x in X2:
            g.tube([(0.06 * x, -0.1, 0.14), (0.1 * x, -0.04, 0.2), (0.09 * x, 0.04, 0.21)], [0.022, 0.016, 0.004], n=3, mat=tusk if x > 0 else tusk2, k=0.004)
            g.tube([(0.08 * x, -0.1, 0.1), (0.13 * x, -0.06, 0.13), (0.14 * x, -0.01, 0.13)], [0.016, 0.012, 0.004], n=2, mat='tooth', k=0.004)
        g.use(bone='head')
        for x in X2: eye(g, (0.062 * x, 0.04, 0.1), 0.017, (0.4 * x, 0, 1))


def tuskling():
    B = Biped(hip=0.5, sh=(0.3, 1.02, 0.0), neck=(1.08, 0.02), head=(1.12, 0.05), arm=(0.25, 0.23), stance=0.15, hand=1.2, drop=50)
    g = start(B); J = B.J
    M(g, 'skin', 'skin', '#d89a94', '#c88080'); M(g, 'snout', 'skin', '#c87878', '#b06068', skin=0); M(g, 'iris', 'eye', '#201010')
    M(g, 'tux', 'cloth', '#16161a', '#26262c', rough=0.6); M(g, 'shirt', 'cloth', '#e8e4dc', '#c8c4bc'); M(g, 'hoof', 'chitin', '#2a2020', '#4a3a38')
    M(g, 'gown', 'sequin', '#c01828', '#ff7080', emit=0.3); M(g, 'flower', 'flat', '#8a30c0', '#c060f0'); M(g, 'tie', 'cloth', '#101012', '#202024')
    src = body(B, g, hip=(0.26, 0.18, 0.22), gut=(0.32, 0.28, 0.3), chest=(0.3, 0.2, 0.24), arm=(0.09, 0.075, 0.06), leg=(0.12, 0.09, 0.07), neck=0.16, k=0.06, toe_n=2, toe_mat='hoof')
    H = A([0, 1.26, 0.08]); boar_head(g, H, 1.5); fists(g, B)
    t = add(g, 'tux', 1800)
    wear(t, src, TORSO + ARMS, 'tux', (0, 0.85, 0), (2, 0.45, 2), 0.025)
    wear(t, src, ['hips', 'thighL', 'thighR', 'shinL', 'shinR'], 'tux', (0, 0.4, 0), (2, 0.2, 2), 0.02)
    t.poly((0, 0.98, 0.3), [(-0.1, 0.14), (0.1, 0.14), (0, -0.14)], 0.3, op='paint', mat='shirt', soft=0.005)
    t.use('tie', 'chest', k=0.005)
    for x in X2: t.cone((0, 1.08, 0.27), (0.06 * x, 1.08, 0.26), 0.015, 0.035, sq=(0.5, 1))
    t = add(g, 'gown', 1800, wfn=skirt_w(B.bones, 0.7, 0.6, 0.5))
    wear(t, src, TORSO, 'gown', (0, 0.75, 0), (2, 0.3, 2), 0.025)
    skirt(t, (0, 0.7, 0.02), 0.28, 0.4, 0.65, 'gown', sq=0.9)
    t.use('flower', 'head', k=0.01)
    for i in range(6): a = i * 1.047; t.ell(H + A([0.14 + math.cos(a) * 0.05, 0.2 + math.sin(a) * 0.05, 0.08]), (0.04, 0.04, 0.02))
    return done(g, B)


def maestro():
    B = Biped(hip=1.0, sh=(0.36, 1.58, 0.02), neck=(1.64, 0.05), head=(1.72, 0.1), arm=(0.36, 0.34), stance=0.18, hand=1.4, drop=55)
    g = start(B); J = B.J
    M(g, 'skin', 'skin', '#6a4a3c', '#5a3c30'); M(g, 'snout', 'skin', '#8a5a50', '#7a4a44', skin=0); M(g, 'iris', 'eye', '#c08020')
    M(g, 'bristle', 'hair', '#141010', '#2e2624'); M(g, 'gold', 'metal', '#f0c040', '#a07020', rough=0.2, wear=0.15)
    M(g, 'silk', 'cloth', '#e8409a', '#c02a80', rough=0.3, wear=0.5); M(g, 'pants', 'cloth', '#e8e0d0', '#c8c0b0'); M(g, 'shoe', 'leather', '#1a1414', '#2a2020', rough=0.3)
    src = body(B, g, hip=(0.2, 0.15, 0.15), gut=(0.22, 0.22, 0.17), chest=(0.32, 0.24, 0.2), arm=(0.11, 0.085, 0.065), leg=(0.13, 0.09, 0.07), neck=0.14, k=0.06, bulge=0.35, pecs=1.2, traps=1.0, toe_n=0)
    H = A([0, 1.84, 0.14]); boar_head(g, H, 1.35, tusk='gold')
    g.use('bristle', 'head', k=0.02)
    for i in range(8): tuft(g, H + A([0, 0.18 - i * 0.025, 0.08 - i * 0.05]), (0, 1, -0.8), 0.1, 0.05)
    for i in range(4): g.torus(H + A([0.19 + i * 0.012, 0.17 + i * 0.025, -0.03]), 0.016, 0.006, R=(0, 0, 90), mat='gold', k=0.002)
    fists(g, B)
    with g.layer(src, TORSO + ['armL', 'armR'], grow=0.02, mat='silk', k=0.006, noise=0.005, freq=25, nk=3):
        g.box((0, 1.35, 0), (2, 0.36, 2), op='int'); g.poly((0, 1.55, 0.3), [(-0.14, 0.25), (0.14, 0.25), (0, -0.18)], 0.3, op='sub')
    wear(g, src, ['hips'] + LEGS, 'pants', (0, 0.6, 0), (1, 0.44, 1), 0.02)
    boots(g, B, src, 'shoe', 0.85)
    g.use('gold', 'chest', k=0.004)
    for i in range(3):
        r = 0.1 + i * 0.04
        y = 1.56 - i * 0.05; r = 0.05 + i * 0.02
        g.tube([front(src, -r, y + 0.1, 0.03), front(src, -r * 0.7, y + 0.03, 0.03), front(src, 0, y, 0.03), front(src, r * 0.7, y + 0.03, 0.03), front(src, r, y + 0.1, 0.03)], 0.012, n=3)
    p = front(src, 0, 1.43, 0.02); g.cyl(p, p + A([0, 0, 0.03]), 0.04)
    return done(g, B)


def clurichaun():
    B = Biped(hip=0.6, sh=(0.18, 0.98, 0.02), neck=(1.02, 0.04), head=(1.08, 0.07), arm=(0.24, 0.23), stance=0.12, hunch=0.05, hand=1.1, drop=55)
    g = start(B); J = B.J; rr = np.random.default_rng(9)
    M(g, 'skin', 'skin', '#b89a78', '#8a8a5a', wear=1); M(g, 'ruddy', 'skin', '#b87a64', '#a86a58', skin=0); M(g, 'iris', 'eye', '#4a6a20')
    M(g, 'over', 'cloth', '#3a6a34', '#2a4a28'); M(g, 'patch', 'cloth', '#8a6a3a', '#6a4a2a'); M(g, 'shirt', 'cloth', '#b8a888', '#8a7a60')
    M(g, 'hair', 'hair', '#141210', '#2e2a26'); M(g, 'shoe', 'leather', '#1e1a18', '#2e2824'); M(g, 'brass', 'metal', '#d0b050', '#705a20'); M(g, 'snot', 'glow', '#90e040', '#c0ff80', emit=0.3)
    src = body(B, g, hip=(0.14, 0.11, 0.12), gut=(0.16, 0.15, 0.15), chest=(0.16, 0.13, 0.12), arm=(0.05, 0.04, 0.035), leg=(0.07, 0.05, 0.04), neck=0.06, k=0.04, toe_n=0)
    H = A([0, 1.24, 0.1])
    face(g, H, 1.9, w=1.15, nose=(0.024, 0.04, 0.05), hook=0.035, ears=0.07, eyes=(0.042, 0.02, 0.017), mouth=0.04, teeth=3, open_=0.014, cheeks=1.4, jaw=1.1)
    for x in X2: g.ell(H + A([0.11 * x, -0.04, 0.17]), 0.035, op='paint', mat='ruddy', soft=0.04)
    g.ell(H + A([0, -0.07, 0.31]), 0.04, op='paint', mat='ruddy', soft=0.03)
    g.use('snot', 'head', k=0.005); g.cone(H + A([0.03, -0.08, 0.27]), H + A([0.03, -0.15, 0.27]), 0.012, 0.016)
    g.use('hair', 'head', k=0.02)
    with g.group(k=0.02):
        g.ell(H + A([0, 0.07, -0.03]), (0.2, 0.2, 0.2)); g.plane(H + A([0, 0.08, 0]), (0, -1, 0.7))
    for i in range(60):
            d = unit(rr.normal(size=3) * [1, 0.6, 1] + [0, 0.8, -0.5])
            if d[1] - 0.7 * d[2] < 0.1: continue
            g.ell(H + A([0, 0.07, -0.03]) + d * A([0.19, 0.19, 0.19]), rr.uniform(0.035, 0.055))
    fists(g, B)
    wear(g, src, TORSO + ARMS, 'shirt', (0, 0.9, 0), (2, 0.3, 2), 0.012)
    wear(g, src, TORSO + LEGS, 'over', (0, 0.5, 0), (1, 0.3, 1), 0.022)
    wear(g, src, TORSO, 'over', (0, 0.88, 0.2), (0.1, 0.1, 0.2), 0.022)
    for x in X2: wear(g, src, TORSO, 'over', (0.09 * x, 1.0, 0), (0.02, 0.15, 0.5), 0.022)
    g.box((0.12, 0.4, 0.1), (0.05, 0.05, 0.2), op='paint', mat='patch', soft=0.004); g.box((-0.05, 0.86, 0.2), (0.04, 0.04, 0.2), op='paint', mat='patch', soft=0.004)
    boots(g, B, src, 'shoe', 0.9, 0.03)
    for s, x in SIDES: g.box(J['toe' + s] + A([0, 0.06, -0.03]), (0.03, 0.012, 0.025), mat='brass', bone='foot' + s, k=0.003)
    return done(g, B)


def kobold():
    B = Biped(hip=0.6, sh=(0.17, 0.98, 0.02), neck=(1.02, 0.05), head=(1.1, 0.08), arm=(0.24, 0.23), stance=0.12, hand=1.0, drop=55)
    g = start(B); J = B.J
    M(g, 'skin', 'fur', '#b88a58', '#d8b080'); M(g, 'iris', 'eye', '#1a100a'); M(g, 'mail', 'mail', '#c0c4c8', '#40444a', scale=45); M(g, 'iron', 'metal', '#9a9ca0', '#4a3a30')
    M(g, 'coat', 'fur', '#8a5a34', '#c09060', skin=0); M(g, 'pink', 'skin', '#c08880', '#a06860', skin=0)
    src = body(B, g, hip=(0.13, 0.11, 0.11), gut=(0.13, 0.14, 0.12), chest=(0.15, 0.13, 0.12), arm=(0.045, 0.038, 0.032), leg=(0.07, 0.05, 0.04), neck=0.07, k=0.04)
    H = A([0, 1.24, 0.1]); g.face = (H, 0.3); g.use('skin', 'head', k=0.04)
    g.ell(H, (0.17, 0.16, 0.16)); g.cone(H + A([0, -0.04, 0.1]), H + A([0, -0.06, 0.24]), 0.08, 0.05)
    g.ell(H + A([0, -0.045, 0.29]), 0.035, mat='dark', k=0.01)
    for x in X2:
        with g.group(k=0.02):
            g.cone(H + A([0.1 * x, 0.08, -0.02]), H + A([0.28 * x, 0.32, -0.04]), 0.09, 0.015, sq=(1, 0.35))
            g.cone(H + A([0.12 * x, 0.11, 0.01]), H + A([0.25 * x, 0.28, -0.02]), 0.055, 0.01, sq=(1, 0.35), op='sub', mat='pink', k=0.01)
        eye(g, H + A([0.085 * x, 0.03, 0.13]), 0.045, (0.3 * x, 0, 1), white='iris')
        g.ell(H + A([0.11 * x, 0.05, 0.172]), 0.01, op='paint', mat='white', soft=0.003)
        spike(g, H + A([0.04 * x, -0.1, 0.22]), (0, -1, 0), 0.04, 0.012, mat='tooth', k=0.003)
    g.use(bone='jaw'); g.cone(H + A([0, -0.12, 0.08]), H + A([0, -0.14, 0.22]), 0.05, 0.03, k=0.015)
    g.use('iron', 'head', k=0.005)
    with g.group():
        g.ell(H + A([0, 0.08, 0]), (0.13, 0.12, 0.13)); g.plane(H + A([0, 0.1, 0]), (0, -1, 0))
    spike(g, H + A([0, 0.19, 0]), (0, 1, 0), 0.12, 0.025)
    fists(g, B)
    wear(g, src, TORSO + ['armL', 'armR', 'thighL', 'thighR'], 'mail', (0, 0.78, 0), (0.3, 0.28, 1), 0.02)
    tail(g, [(0, 0.6, -0.1), (0, 0.6, -0.3), (0, 0.8, -0.4)], [0.04, 0.03, 0.015], 'skin', k=0.02)
    t = add(g, 'coat', 1200, wfn=skirt_w(B.bones, 0.7, 0.5))
    with t.layer(src, TORSO + ARMS, grow=0.05, mat='coat', k=0.01, noise=0.012, freq=20, nk=1):
        t.box((0, 0.9, 0), (2, 0.4, 2), op='int'); t.box((0, 0.8, 0.3), (0.06, 0.5, 0.3), op='sub')
    skirt(t, (0, 0.72, 0), 0.18, 0.3, 0.55, 'coat'); t.box((0, 0.4, 0.4), (0.07, 0.5, 0.3), op='sub')
    return done(g, B)


def fairy():
    B = Biped(hip=0.8, sh=(0.2, 1.22, 0.0), neck=(1.27, 0.02), head=(1.34, 0.04), arm=(0.25, 0.24), stance=0.11, hand=1.0, drop=55)
    g = start(B); J = B.J
    M(g, 'skin', 'skin', '#e0b098', '#d09a88'); M(g, 'iris', 'eye', '#3a7a4a'); M(g, 'leaf', 'scale', '#5a8a48', '#3a6a34', scale=25, wear=0.8, skin=-1, rough=0.6)
    M(g, 'hair', 'hair', '#c8a060', '#e8c888', skin=0); M(g, 'wing', 'glow', '#5a90b8', '#a0d0e8', scale=8, emit=0.35, rough=0.2); M(g, 'lip', 'flat', '#b03040')
    src = body(B, g, hip=(0.19, 0.14, 0.14), gut=(0.19, 0.17, 0.16), chest=(0.19, 0.15, 0.14), arm=(0.06, 0.05, 0.04), leg=(0.1, 0.065, 0.045), neck=0.06, toe_n=0)
    H = A([0, 1.46, 0.06])
    face(g, H, 1.5, w=1.05, nose=(0.012, 0.016, 0.012), ears=0.0, eyes=(0.04, 0.015, 0.018), brow=0.5, mouth=0.025, teeth=0, open_=0.002, cheeks=1.1, chin=0.8)
    g.ell(H + A([0, -0.1, 0.15]), (0.04, 0.014, 0.05), op='paint', mat='lip', soft=0.006)
    g.use('hair', 'head', k=0.02)
    with g.group(k=0.02):
        g.ell(H + A([0, 0.06, -0.03]), (0.165, 0.18, 0.18)); g.cone(H + A([0, 0.05, -0.04]), H + A([0, -0.1, -0.03]), 0.165, 0.18)
        g.plane(H + A([0, -0.12, 0.05]), (0, -1, 0.4)); g.ell(H + A([0, -0.06, 0.15]), (0.115, 0.16, 0.15), op='sub', k=0.02)
    fists(g, B)
    wear(g, src, TORSO + ARMS + LEGS, 'leaf', (0, 0.75, 0), (2, 0.55, 2), 0.02)
    skirt(g, (0, 0.9, 0), 0.2, 0.27, 0.3, 'leaf', sq=0.85)
    for x in X2:
        g.use('wing', 'chest', k=0.01)
        g.ell((0.35 * x, 1.35, -0.22), (0.32, 0.13, 0.012), R=(0, 20 * x, 30 * x)); g.ell((0.25 * x, 1.05, -0.22), (0.2, 0.09, 0.012), R=(0, 20 * x, -25 * x))
    return done(g, B)


def zev():
    B = Biped(hip=0.6, sh=(0.2, 0.98, 0.0), neck=(1.03, 0.0), head=(1.08, 0.02), arm=(0.22, 0.2), stance=0.13, hand=1.2, drop=50)
    g = start(B); J = B.J
    M(g, 'skin', 'cloth', '#dcdcd8', '#b8bcc0', rough=0.6, skin=0); M(g, 'fish', 'scale', '#5a8a9a', '#2a4a5a', scale=60, skin=0)
    M(g, 'brass', 'metal', '#c8a050', '#6a5020'); M(g, 'iris', 'eye', '#e0c040'); M(g, 'fin', 'vein', '#d06a40', '#f0b060', scale=14); M(g, 'hose', 'rope', '#303438', '#505458')
    M(g, 'lamp', 'glow', '#40c0ff', '#c0f0ff'); M(g, 'boot', 'leather', '#50545a', '#30343a')
    src = body(B, g, hip=(0.17, 0.13, 0.15), gut=(0.19, 0.17, 0.17), chest=(0.2, 0.15, 0.17), arm=(0.07, 0.065, 0.06), leg=(0.09, 0.08, 0.075), neck=0.1, k=0.05, bulge=0.2, toe_n=0)
    H = A([0, 1.24, 0.03]); g.face = (H, 0.25); g.use('fish', 'head', k=0.03)
    g.ell(H, (0.12, 0.14, 0.14)); g.ell(H + A([0, -0.05, 0.08]), (0.09, 0.07, 0.08))
    for x in X2:
        eye(g, H + A([0.07 * x, 0.03, 0.09]), 0.04, (0.5 * x, 0, 1), white='iris')
        g.ell(H + A([0.15 * x, 0.0, -0.03]), (0.06, 0.08, 0.012), R=(0, 30 * x, 0), mat='fin', k=0.01)
    g.ell(H + A([0, 0.15, -0.03]), (0.012, 0.06, 0.1), mat='fin', k=0.01)
    g.use(bone='jaw'); g.ell(H + A([0, -0.1, 0.1]), (0.06, 0.025, 0.05), k=0.01); g.ell(H + A([0, -0.08, 0.15]), (0.04, 0.01, 0.03), op='sub', mat='mouth', k=0.004)
    fists(g, B, 'boot'); boots(g, B, src, 'boot', 0.6, 0.015)
    g.use('brass', 'chest', k=0.005); g.torus((0, 1.08, 0.01), 0.17, 0.035)
    g.box((0, 0.9, -0.24), (0.16, 0.2, 0.09), r=0.04, mat='boot'); 
    for x in X2:
        g.cyl((0.08 * x, 0.72, -0.34), (0.08 * x, 1.08, -0.34), 0.06, rnd=0.04, mat='brass')
        g.tube([(0.1 * x, 1.08, -0.3), (0.16 * x, 1.2, -0.3), (0.12 * x, 1.14, -0.14)], 0.022, n=4, mat='hose')
    g.box((0, 0.9, 0.18), (0.08, 0.06, 0.03), r=0.01, mat='brass'); g.ell((0, 0.9, 0.215), (0.04, 0.03, 0.01), mat='lamp')
    wear(g, src, TORSO, 'brass', (0, 0.7, 0), (1, 0.025, 1), 0.015)
    g.extra = dict(helmet=[0, 1.25, 0.03, 0.24])
    return done(g, B)


def thug():
    B = Biped(hip=0.62, sh=(0.18, 1.0, 0.03), neck=(1.04, 0.06), head=(1.1, 0.1), arm=(0.24, 0.23), stance=0.12, hunch=0.08, hand=1.0, drop=55)
    g = start(B); J = B.J
    M(g, 'skin', 'fur', '#6a6662', '#8e8a84'); M(g, 'mask', 'fur', '#1a1818', '#2e2a2a', skin=0); M(g, 'pale', 'fur', '#c8c4bc', '#e8e4dc', skin=0)
    M(g, 'ring', 'stripe', '#8a8680', '#1a1818', wear=0.4); M(g, 'iris', 'glow', '#ffe080', '#ffffff', emit=0.4); M(g, 'rag', 'leather', '#4a3424', '#2e2018')
    src = body(B, g, hip=(0.15, 0.12, 0.13), gut=(0.17, 0.16, 0.16), chest=(0.16, 0.13, 0.13), arm=(0.05, 0.042, 0.035), leg=(0.08, 0.055, 0.04), neck=0.07, k=0.04, toe_mat='mask')
    H = A([0, 1.22, 0.13]); g.face = (H, 0.28); g.use('skin', 'head', k=0.04)
    g.ell(H, (0.17, 0.14, 0.15)); g.cone(H + A([0, -0.03, 0.08]), H + A([0, -0.05, 0.24]), 0.08, 0.035)
    g.ell(H + A([0, -0.02, 0.2]), (0.08, 0.08, 0.1), op='paint', mat='pale', soft=0.02)
    g.ell(H + A([0, 0.08, 0.13]), (0.14, 0.03, 0.1), op='paint', mat='pale', soft=0.015)
    g.ell(H + A([0, 0.02, 0.12]), (0.2, 0.045, 0.1), op='paint', mat='mask', soft=0.012)
    g.ell(H + A([0, -0.04, 0.275]), 0.03, mat='dark', k=0.01)
    for x in X2:
        g.cone(H + A([0.1 * x, 0.1, -0.02]), H + A([0.14 * x, 0.2, -0.03]), 0.055, 0.02, sq=(1, 0.5), mat='pale', k=0.015)
        g.ell(H + A([0.07 * x, 0.025, 0.135]), 0.022, mat='iris', k=0.005)
    g.use('pale', 'jaw'); g.cone(H + A([0, -0.1, 0.06]), H + A([0, -0.11, 0.2]), 0.05, 0.025, k=0.015)
    fists(g, B, 'mask'); rags(g, B, src, 'rag', 1.0, 0.55, bones=TORSO + ['thighL', 'thighR'])
    tail(g, [(0, 0.62, -0.1), (0, 0.5, -0.35), (0, 0.55, -0.6), (0, 0.7, -0.75)], [0.07, 0.11, 0.1, 0.04], 'ring', k=0.03)
    return done(g, B)


def hoarder():
    B = Biped(hip=0.95, sh=(0.42, 1.62, 0.02), neck=(1.7, 0.08), head=(1.78, 0.14), arm=(0.4, 0.38), stance=0.24, hunch=0.1, hand=1.6, drop=52)
    g = start(B); J = B.J; rr = np.random.default_rng(11)
    M(g, 'skin', 'skin', '#a89a88', '#7e7a66', wear=1, scale=90); M(g, 'iris', 'eye', '#3a2a1a')
    M(g, 'shirt', 'cloth', '#a8a090', '#6a5e48', wear=1, scale=90); M(g, 'sweat', 'cloth', '#2e4a8a', '#22345e', scale=90); M(g, 'pinkc', 'cloth', '#e060a0', '#c04888')
    M(g, 'hair', 'hair', '#121010', '#2a2422', scale=120); M(g, 'bag', 'chitin', '#141416', '#3a3a40', rough=0.3); M(g, 'junk', 'wood', '#8a6a48', '#6a4e34'); M(g, 'can', 'metal', '#b0b0b8', '#a02020')
    M(g, 'burn', 'skin', '#5a3a30', '#3a2420', skin=0, rough=0.7)
    src = body(B, g, hip=(0.4, 0.28, 0.34), gut=(0.5, 0.44, 0.46), gut_z=0.12, chest=(0.42, 0.3, 0.34), arm=(0.17, 0.14, 0.1), leg=(0.22, 0.16, 0.12), neck=0.16, k=0.1, hunch=1, toe_n=4)
    H = A([0, 1.94, 0.2])
    face(g, H, 1.9, w=1.2, nose=(0.02, 0.03, 0.025), eyes=(0.042, 0.02, 0.016), brow=0.9, mouth=0.045, teeth=1, open_=0.02, cheeks=1.7, chin=1.5, jaw=1.3)
    g.ell(H + A([-0.14, 0.0, 0.12]), (0.12, 0.2, 0.2), op='paint', mat='burn', soft=0.04)
    g.use('hair', 'head', k=0.03)
    with g.group(k=0.03, noise=0.012, freq=25, nk=1):
        g.ell(H + A([0, 0.12, -0.06]), (0.22, 0.2, 0.22))
        for i in range(26):
            a = rr.uniform(0.9, 5.4); d = A([math.sin(a), 0, math.cos(a)])
            g.cone(H + d * 0.2 + A([0, 0.1, -0.03]), H + d * 0.27 + A([0, -rr.uniform(0.15, 0.35), -0.05]), 0.05, 0.02)
    fists(g, B)
    wear(g, src, TORSO, 'shirt', (0, 1.4, 0), (2, 0.48, 2), 0.035, noise=0.012, freq=14, nk=3)
    for s, x in SIDES: band(g, src, B, s, 'arm', 'shirt', -0.5, 0.55, 0.03)
    wear(g, src, ['hips'] + LEGS, 'sweat', (0, 0.65, 0), (2, 0.42, 2), 0.025, noise=0.01, freq=14, nk=3)
    g.box((0.5, 0.65, 0.03), (0.2, 0.4, 0.025), op='paint', mat='pinkc', soft=0.005)
    # refuse clinging to her back
    for i in range(9):
        p = A([rr.uniform(-0.35, 0.35), rr.uniform(1.3, 1.85), -0.36 - rr.uniform(0, 0.1)])
        g.use('bag', 'chest', k=0.01)
        with g.group(k=0.01, noise=0.02, freq=10): g.ell(p, rr.uniform(0.12, 0.2))
    for i in range(8):
        p = A([rr.uniform(-0.4, 0.4), rr.uniform(1.2, 1.9), -0.45]); d = unit(rr.normal(size=3))
        if i % 2: g.box(p, (0.12, 0.08, 0.1), R=tuple(rr.uniform(0, 90, 3)), mat='junk', bone='chest', k=0.005)
        else: g.cyl(p, p + d * 0.15, 0.05, mat='can', bone='chest', k=0.005)
    return done(g, B)


if __name__ == '__main__':
    for n in sys.argv[1:]:
        g, S = globals()[n]()
        if getattr(g, 'gear', None) and os.environ.get('GEAR'):
            for name, t, *_ in g.gear:
                if name == os.environ['GEAR']: g.include(t)
        preview(n, g, views=((20, 6), (90, 5), (200, 10)), size=380)
