"""Four-legged, crawling and flying creatures. Modelled near 1-2 m and scaled in game."""
from kit import *


def donut():
    S = quad(H=0.62, L=0.78, W=0.15, neck=(0.22, 0.22), head=0.16, tail=((0, -0.4), (0.35, -0.3), (0.45, -0.1)))
    J = joints(S); g = new(S); rr = np.random.default_rng(7)
    M(g, 'coat', 'tortie', '#3a2c24', '#c08a58', scale=170, bump=0.6, wear=0.45)
    M(g, 'cream', 'furz', '#e8dcc8', '#fff6e6', scale=170, bump=0.8, skin=0)
    M(g, 'ginger', 'furz', '#a87850', '#d0a478', scale=170, bump=0.8, skin=0)
    M(g, 'pink', 'skin', '#d88a88', '#c07070', skin=0, rough=0.35)
    M(g, 'ear', 'skin', '#b87a70', '#8a5a50', skin=0)
    M(g, 'iris', 'glow', '#c88a18', '#f0c040', emit=0.12, rough=0.1)
    M(g, 'lid', 'flat', '#1a1210', rough=0.4)
    M(g, 'gold', 'metal', '#e8c060', '#8a6020', rough=0.25, wear=0.2)
    M(g, 'silver', 'metal', '#d0d4dc', '#60646c', rough=0.25, wear=0.2)
    M(g, 'gem', 'glow', '#7a20e0', '#d080ff', emit=0.8, scale=30)
    M(g, 'smoke', 'gem', '#3a3048', emit=0.1)
    M(g, 'collar', 'leather', '#6a2a90', '#4a1a70', rough=0.4)
    M(g, 'fae', 'scale', '#c8d0dc', '#50586a', metal=1, rough=0.28, scale=38, skin=0)
    H = A([0, 0.95, 0.6])
    with g.group(k=0.06, noise=0.012, freq=16):
        g.use('coat', 'hips', k=0.1); g.ell((0, 0.6, -0.34), (0.29, 0.28, 0.3))
        g.use(bone='spine'); g.ell((0, 0.6, -0.05), (0.3, 0.28, 0.34))
        g.use(bone='chest'); g.ell((0, 0.64, 0.26), (0.31, 0.31, 0.3))
        g.use(bone='neck'); g.cone((0, 0.66, 0.36), (0, 0.86, 0.54), 0.3, 0.24)
        for i in range(70):  # ruff
            a = rr.uniform(-3.1, 3.1); t = rr.uniform(0, 1)
            c = lerp((0, 0.68, 0.34), (0, 0.84, 0.54), t); r = 0.31 - 0.05 * t
            d = A([math.sin(a), math.cos(a), 0])
            tuft(g, c + d * r * 0.85, d * 0.6 + A([0, -0.6, -0.6]), rr.uniform(0.1, 0.16), 0.08, k=0.05)
        for i in range(50):
            t = rr.uniform(0, 1); a = rr.uniform(-2.8, 2.8)
            c = A([0, 0.61, 0.2 - t * 0.7]); d = A([math.sin(a), math.cos(a), 0])
            tuft(g, c + d * 0.26, d * 0.35 + A([0, -0.5, -1]), 0.12, 0.08, k=0.05, bone='chest' if t < 0.2 else 'spine' if t < 0.6 else 'hips')
    # flat Persian face
    g.use('coat', 'head', k=0.04)
    with g.at(H, s=1.4):
        g.ell((0, 0.0, -0.02), (0.2, 0.175, 0.17))
        for x in X2:
            g.ell((0.12 * x, -0.06, 0.03), (0.11, 0.1, 0.11), k=0.05)
            for i in range(7):
                a = -0.2 - i * 0.22
                d = A([math.cos(a) * x, math.sin(a), 0])
                tuft(g, d * 0.17 + A([0, -0.02, -0.02]), d + A([0, -0.2, -0.6]), 0.09, 0.05, k=0.03)
            g.ell((0.045 * x, -0.075, 0.135), (0.055, 0.045, 0.045), k=0.025)   # muzzle
            g.ell((0.075 * x, 0.075, 0.10), (0.06, 0.03, 0.05), R=(0, 0, -10 * x), k=0.03)
            with g.group(k=0.02):
                g.cone((0.11 * x, 0.11, -0.04), (0.17 * x, 0.22, -0.04), 0.065, 0.015, sq=(1, 0.5))
                g.cone((0.12 * x, 0.13, -0.015), (0.165 * x, 0.2, -0.03), 0.035, 0.008, sq=(1, 0.5), op='sub', mat='ear', k=0.008)
        g.ell((0, -0.03, 0.15), (0.04, 0.04, 0.035), k=0.02)
        g.ell((0, -0.035, 0.182), (0.026, 0.017, 0.014), mat='pink', k=0.006)
        g.use(bone='jaw'); g.ell((0, -0.125, 0.11), (0.045, 0.025, 0.045), k=0.015)
        g.ell((0, -0.108, 0.15), (0.04, 0.006, 0.04), op='sub', mat='mouth', k=0.004)
    legs4(g, J, 'coat', 0.16)
    with g.group(k=0.04, noise=0.015, freq=14):
        tail3(g, J, 'coat', (0.1, 0.16, 0.16, 0.09), J['tail3'] + A([0, 0.25, 0.05]))
    # calico markings
    g.ell((0, 0.55, 0.58), (0.22, 0.25, 0.22), op='paint', mat='cream', soft=0.05)
    g.ell((0, 0.36, 0.0), (0.22, 0.12, 0.5), op='paint', mat='cream', soft=0.06)
    g.box((0, 0.03, 0), (0.5, 0.09, 1.2), op='paint', mat='cream', soft=0.04)
    g.ell(H + A([0, -0.14, 0.19]), (0.14, 0.09, 0.13), op='paint', mat='cream', soft=0.03)
    g.ell(H + A([0.0, 0.05, 0.2]), (0.025, 0.12, 0.1), op='paint', mat='cream', soft=0.02)
    g.ell(H + A([0.18, 0.08, 0.05]), (0.13, 0.15, 0.22), op='paint', mat='ginger', soft=0.04)
    g.use('coat', 'head')
    with g.at(H, s=1.4):
        for x in X2:
            c = A([0.08 * x, 0.015, 0.112]); look = unit([0.22 * x, 0, 1])
            g.ell(c + look * 0.02, 0.05, op='paint', mat='lid', soft=0.006)
            eye(g, c, 0.043, look, white='iris')
            g.ell(c + look * 0.043, (0.017, 0.03, 0.026), op='paint', mat='dark', soft=0.003)
            g.ell(c + look * 0.041 + A([0.011, 0.013, 0]), 0.007, op='paint', mat='white', soft=0.002)
            g.ell(c + A([0, 0.052, 0.012]), (0.055, 0.022, 0.04), R=(0, 0, 12 * x), k=0.012, mat='ginger' if x > 0 else 'coat')
    # gear
    gear = []
    t = g.sub(); t.use('gold', 'head', k=0.004)
    with t.at(H + A([0, 0.225, 0.03]), (-12, 0, 0), s=1.3):
        t.torus((0, 0, 0), 0.1, 0.012)
        for i in range(9):
            a = (i - 4) * 0.42; d = A([math.sin(a), 0, math.cos(a)]); h = 0.11 - abs(i - 4) * 0.018
            t.cone(d * 0.1, d * 0.115 + A([0, h, 0]), 0.018, 0.006)
            t.ell(d * 0.115 + A([0, h, 0]), 0.012, mat='smoke' if i != 4 else 'gem')
        t.ell((0, 0.04, 0.115), (0.03, 0.04, 0.02), mat='gem')
        for x in X2: t.ell((0.06 * x, 0.02, 0.095), 0.016, mat='smoke')
    gear.append(('crown', t, 900, dict(bone='head', h=0.004)))
    c = g.sub(); c.use('collar', 'neck', k=0.005)
    ax = unit([0, 0.9, 0.45]); cc = A([0, 0.7, 0.36]); R = frame(ax, (0, 0, 1))
    c.torus(cc, 0.31, 0.02, R=R, flat=0.6)
    f = cc + R @ A([0, 0, 0.33])
    for x in X2:
        c.ell(f + A([0.04 * x, -0.02, 0.02]), (0.04, 0.035, 0.012), R=(0, 0, 25 * x), mat='silver')
        c.ell(f + A([0.03 * x, -0.07, 0.02]), (0.028, 0.025, 0.012), mat='silver')
    c.ell(f + A([0, -0.04, 0.03]), (0.012, 0.05, 0.015), mat='gold')
    gear.append(('charm', c, 500, dict(bone='neck', h=0.006)))
    k = g.sub(); k.use('fae', 'hips', k=0.02)
    with k.group(k=0.01):
        with k.group(shell=0.014):
            k.ell((0, 0.6, -0.34), (0.35, 0.33, 0.36)); k.ell((0, 0.6, -0.08), (0.36, 0.33, 0.38))
            k.ell((0, 0.45, -0.25), (0.37, 0.4, 0.45))
        k.plane((0, 0.4, 0), (0, -1, 0), k=0.01); k.plane((0, 0.6, -0.05), (0, -0.4, 1), k=0.01)
        k.ell(J['tail1'] + A([0, 0, -0.1]), 0.13, op='sub', k=0.01)
    gear.append(('crupper', k, 1200, dict(bone='hips', h=0.008)))
    g.gear = gear
    return g, S


def dingo():
    S = quad(H=0.95, L=1.0, W=0.18, neck=(0.2, 0.32), head=0.2)
    J = joints(S); g = new(S); rr = np.random.default_rng(3)
    M(g, 'fur', 'furz', '#8a5a34', '#b08050'); M(g, 'fur2', 'furz', '#5a3018', '#7a4824'); M(g, 'fur3', 'furz', '#c8a078', '#e0c098')
    M(g, 'paint', 'furz', '#cfcac0', '#a8a298', skin=0); M(g, 'black', 'furz', '#141212', '#2a2626', skin=0)
    M(g, 'iris', 'glow', '#ff4020', '#ffa040'); M(g, 'iron', 'metal', '#5e5a58', '#3a2418'); M(g, 'strap', 'leather', '#3a2618', '#24180e')
    with g.group(k=0.05, noise=0.008, freq=14):
        g.use('fur', 'hips', k=0.08); g.ell((0, 0.95, -0.48), (0.21, 0.22, 0.27))
        g.use(bone='spine'); g.ell((0, 0.99, -0.12), (0.19, 0.2, 0.32))
        g.use(bone='chest'); g.ell((0, 0.98, 0.36), (0.27, 0.33, 0.36)); g.ell((0, 1.18, 0.38), (0.25, 0.2, 0.3))
        g.use(bone='neck'); g.cone((0, 1.05, 0.5), (0, 1.27, 0.92), 0.26, 0.18)
        for i in range(14):
            t = i / 13; c = lerp((0, 1.36, 0.6), (0, 1.14, -0.6), t)
            tuft(g, c, (rr.normal(0, 0.2), 0.5, -1), 0.13, 0.05, k=0.03, bone='chest' if t < 0.35 else 'spine' if t < 0.7 else 'hips')
    g.use('fur', 'head', k=0.03)
    H = J['head'] + A([0, 0.02, 0.06])
    with g.at(H, s=1.5):
        g.ell((0, 0.01, 0), (0.13, 0.12, 0.14))
        g.cone((0, -0.01, 0.08), (0, -0.03, 0.28), 0.08, 0.05, sq=(1, 0.85), hint=(0, 1, 0))
        g.ell((0, -0.01, 0.32), (0.036, 0.028, 0.028), mat='dark', k=0.01)
        for x in X2:
            g.ell((0.09 * x, -0.03, 0.0), (0.06, 0.08, 0.09))
            g.cone((0.03 * x, 0.06, 0.12), (0.09 * x, 0.075, 0.07), 0.022, 0.025, k=0.02)
            with g.group(k=0.015):
                g.cone((0.075 * x, 0.08, -0.04), (0.12 * x, 0.26, -0.07), 0.06, 0.01, sq=(1, 0.45))
                g.cone((0.08 * x, 0.11, -0.022), (0.115 * x, 0.23, -0.05), 0.032, 0.006, sq=(1, 0.5), op='sub', k=0.01)
        g.use(bone='jaw')
        g.cone((0, -0.10, 0.02), (0, -0.15, 0.25), 0.06, 0.032, sq=(1, 0.6), hint=(0, 1, 0), k=0.015)
        g.ell((0, 0.03, 0.14), (0.14, 0.11, 0.2), op='paint', mat='paint', soft=0.03)
        for x in X2:
            g.cone((0.06 * x, 0.14, 0.12), (0.07 * x, -0.12, 0.1), 0.03, 0.02, sq=(1, 5), op='paint', mat='black', soft=0.008)
            g.cone((0.0, 0.02, 0.2), (0.1 * x, -0.04, 0.12), 0.012, 0.02, sq=(1, 6), op='paint', mat='black', soft=0.006)
        g.cone((0, 0.14, 0.0), (0, 0.03, 0.3), 0.012, 0.02, sq=(1, 5), hint=(0, 1, 0), op='paint', mat='black', soft=0.006)
        g.cone((0, -0.085, 0.06), (0, -0.128, 0.23), 0.042, 0.024, sq=(1, 0.4), hint=(0, 1, 0), mat='mouth', k=0.005)
        for x in X2: spike(g, (0.03 * x, -0.135, 0.22), (0, 1, 0.1), 0.05, 0.012, mat='tooth', k=0.003)
        g.use(bone='head')
        for x in X2:
            g.ell((0.06 * x, 0.032, 0.125), (0.024, 0.015, 0.02), R=(0, 30 * x, 20 * x), mat='iris', k=0.004, soft=0.002)
            spike(g, (0.04 * x, -0.06, 0.24), (0, -1, 0.1), 0.1, 0.016, mat='tooth', k=0.003)
            for i in range(3): spike(g, (0.05 * x, -0.065, 0.11 + i * 0.04), (0, -1, 0), 0.035, 0.011, mat='tooth', k=0.003)
    legs4(g, J, 'fur', 0.145, 'claw')
    tail3(g, J, 'fur', (0.06, 0.1, 0.1, 0.03), J['tail3'] + A([0, -0.15, -0.2]))
    g.ell((0, 1.3, -0.05), (0.2, 0.16, 0.8), op='paint', mat='fur2', soft=0.08)
    g.ell((0, 0.74, 0.25), (0.16, 0.12, 0.5), op='paint', mat='fur3', soft=0.08)
    g.use('iron', 'neck', k=0.005)
    ax = unit(J['head'] - J['neck']); c = lerp(J['neck'], J['head'], 0.35) + A([0, -0.02, 0]); R = frame(ax, (0, 1, 0))
    g.torus(c, 0.25, 0.035, R=R, flat=0.6)
    for i in range(10):
        a = i / 10 * 6.283; d = R @ A([math.cos(a), 0, math.sin(a)]); spike(g, c + d * 0.27, d, 0.1, 0.028)
    return g, S


def llama():
    S = quad(H=1.05, L=0.95, W=0.17, neck=(0.75, 0.2), head=0.16, tail=((0, -0.15), (-0.1, -0.1), (-0.1, -0.05)), hind=0.7)
    J = joints(S); g = new(S); rr = np.random.default_rng(5)
    M(g, 'wool', 'fur', '#b89a70', '#e0c8a0', scale=90, bump=1.0); M(g, 'wool2', 'fur', '#6a4a30', '#8a6444', scale=90, bump=1.0)
    M(g, 'scorch', 'fur', '#2a201a', '#4a3a2c', scale=90, bump=1.0, skin=0)
    M(g, 'lava', 'vein', '#3a1a10', '#ff6a10', scale=9, emit=1.0, wear=1.0, bump=0.8)
    M(g, 'iris', 'glow', '#ff5010', '#ffb030'); M(g, 'buck', 'bone', '#d8c060', '#8a7020'); M(g, 'hoof', 'chitin', '#2a2420', '#4a4038')
    M(g, 'bag', 'leather', '#5a3a24', '#3a2616'); M(g, 'tat', 'flat', '#2a3a5a', rough=0.8)
    with g.group(k=0.06, noise=0.02, freq=12):
        g.use('wool', 'hips', k=0.1); g.ell((0, 1.08, -0.45), (0.27, 0.3, 0.32))
        g.use(bone='spine'); g.ell((0, 1.08, -0.08), (0.28, 0.3, 0.36))
        g.use(bone='chest'); g.ell((0, 1.1, 0.36), (0.28, 0.33, 0.34))
        g.use(bone='neck'); g.tube([(0, 1.15, 0.55), (0, 1.5, 0.75), J['head']], [0.2, 0.14, 0.12], n=3)
    g.use('wool', 'head', k=0.04)
    H = J['head'] + A([0, 0.05, 0.03])
    with g.at(H, s=1.35):
        g.ell((0, 0.02, 0), (0.1, 0.11, 0.13))
        g.cone((0, 0.0, 0.06), (0, -0.04, 0.26), 0.075, 0.058)
        g.ell((0, 0.12, -0.02), (0.1, 0.06, 0.1), mat='wool2', k=0.03)
        for x in X2:
            g.tube([(0.06 * x, 0.08, -0.05), (0.1 * x, 0.2, -0.06), (0.09 * x, 0.3, -0.03)], [0.035, 0.03, 0.01], n=3, k=0.015)
            g.cone((0.05 * x, 0.07, 0.1), (0.1 * x, 0.09, 0.03), 0.02, k=0.015)
            g.ell((0.025 * x, -0.01, 0.315), (0.012, 0.018, 0.02), op='sub', mat='dark', k=0.005)
            g.box((0.018 * x, -0.11, 0.29), (0.016, 0.04, 0.012), r=0.005, mat='buck', k=0.004)
        g.use(bone='jaw'); g.cone((0, -0.08, 0.05), (0, -0.12, 0.24), 0.05, 0.035, k=0.015)
        g.ell((0, -0.095, 0.2), (0.04, 0.015, 0.08), mat='mouth', k=0.005)
        g.use(bone='head')
        for x in X2: eye(g, (0.085 * x, 0.035, 0.07), 0.026, (0.8 * x, 0, 0.6), white='iris')
    legs4(g, J, 'wool', 0.15, 'hoof')
    tail3(g, J, 'wool', (0.07, 0.09, 0.08, 0.04), J['tail3'] + A([0, -0.1, -0.03]))
    g.ell((0.2, 1.2, -0.4), (0.3, 0.3, 0.3), op='paint', mat='wool2', soft=0.05)
    g.ell((-0.2, 1.25, 0.1), (0.3, 0.25, 0.25), op='paint', mat='wool2', soft=0.05)
    g.ell(H + A([0.1, 0.05, 0.15]), 0.16, op='paint', mat='scorch', soft=0.06)
    g.ell((0, 1.55, 0.88), (0.13, 0.24, 0.14), op='paint', mat='lava', soft=0.04)
    g.use('bag', 'spine', k=0.01)
    for x in X2: g.box((0.31 * x, 1.08, -0.2), (0.07, 0.14, 0.16), r=0.05)
    g.torus((0, 1.08, -0.2), 0.3, 0.02, R=(90, 0, 0), flat=0.4)
    return g, S


def rat():
    S = quad(H=0.5, L=0.9, W=0.2, neck=(0.05, 0.4), head=0.25, tail=((0, -0.9), (-0.4, -0.9), (-0.3, -0.9)))
    J = joints(S); g = new(S)
    M(g, 'fur', 'furz', '#4a4038', '#7a6c5c', scale=110); M(g, 'fur3', 'furz', '#8a7c6c', '#a89a88', scale=110)
    M(g, 'pink', 'skin', '#c08880', '#a06860', skin=0); M(g, 'iris', 'glow', '#ff2010', '#ff8040'); M(g, 'buck', 'bone', '#d8b060', '#8a7020')
    with g.group(k=0.06, noise=0.012, freq=14):
        g.use('fur', 'hips', k=0.12); g.ell((0, 0.52, -0.4), (0.32, 0.32, 0.4))
        g.use(bone='spine'); g.ell((0, 0.55, -0.05), (0.32, 0.31, 0.4))
        g.use(bone='chest'); g.ell((0, 0.53, 0.35), (0.27, 0.27, 0.32))
        g.use(bone='neck'); g.cone((0, 0.55, 0.5), J['head'], 0.24, 0.2)
    g.use('fur', 'head', k=0.04)
    H = J['head']
    g.ell(H + A([0, 0.02, 0.05]), (0.2, 0.19, 0.24)); g.cone(H, H + A([0, -0.06, 0.45]), 0.16, 0.06)
    g.ell(H + A([0, -0.05, 0.5]), 0.05, mat='pink', k=0.02)
    for x in X2:
        with g.group(k=0.02):
            g.ell(H + A([0.16 * x, 0.2, -0.05]), (0.1, 0.12, 0.03), R=(0, 30 * x, -20 * x))
            g.ell(H + A([0.17 * x, 0.2, -0.02]), (0.07, 0.09, 0.03), R=(0, 30 * x, -20 * x), op='sub', mat='pink', k=0.01)
        g.ell(H + A([0.12 * x, 0.07, 0.2]), 0.04, mat='iris', k=0.01)
        g.box(H + A([0.02 * x, -0.15, 0.4]), (0.017, 0.05, 0.015), mat='buck', k=0.005)
    g.use(bone='jaw'); g.cone(H + A([0, -0.12, 0.1]), H + A([0, -0.17, 0.36]), 0.08, 0.04, k=0.02)
    legs4(g, J, 'fur', 0.15, 'claw')
    g.box((0, 0.04, 0), (0.6, 0.08, 1), op='paint', mat='pink', soft=0.03)
    g.ell((0, 0.28, 0), (0.2, 0.1, 0.6), op='paint', mat='fur3', soft=0.06)
    tail3(g, J, 'pink', (0.08, 0.06, 0.04, 0.015), J['tail3'] + A([0.2, -0.05, -0.45]))
    return g, S


def ralph():
    S = quad(H=0.5, L=0.6, W=0.2, neck=(0.1, 0.3), head=0.25, tail=((0, -0.7), (-0.3, -0.7), (-0.3, -0.7)))
    J = joints(S); g = new(S)
    M(g, 'fur', 'furz', '#b07a40', '#d8a868', scale=110); M(g, 'fur3', 'furz', '#e8dcc8', '#fff4e0', scale=110)
    M(g, 'iris', 'glow', '#ff1000', '#ff6020'); M(g, 'gum', 'skin', '#7a2024', '#501418', skin=0, rough=0.25)
    M(g, 'scar', 'skin', '#c08878', '#a06858', skin=0)
    g.use('fur', 'hips', k=0.12); g.ell((0, 0.52, -0.28), (0.36, 0.36, 0.38))
    g.use(bone='spine'); g.ell((0, 0.55, -0.05), (0.37, 0.37, 0.36))
    g.use(bone='chest'); g.ell((0, 0.56, 0.22), (0.34, 0.34, 0.3))
    g.use(bone='neck'); g.cone((0, 0.58, 0.3), J['head'], 0.3, 0.28)
    H = J['head'] + A([0, 0.05, 0.1]); g.use(bone='head', k=0.05)
    g.ell(H, (0.3, 0.27, 0.28))
    for x in X2:
        g.ell(H + A([0.2 * x, 0.24, -0.05]), (0.09, 0.1, 0.04))
        g.cone(H + A([0.06 * x, 0.14, 0.24]), H + A([0.2 * x, 0.2, 0.17]), 0.035, k=0.02)
    g.ell((0, 0.3, 0.1), (0.3, 0.15, 0.5), op='paint', mat='fur3', soft=0.05)
    # impossible maw
    c = H + A([0, -0.1, 0.14])
    g.ell(c, (0.3, 0.29, 0.16))
    g.use('gum', 'head', k=0.03); g.torus(c + A([0, 0, 0.06]), 0.24, 0.05, R=(90, 0, 0))
    g.ell(c + A([0, 0, 0.08]), (0.23, 0.23, 0.2), op='sub', mat='mouth', k=0.02)
    for i in range(18):
        a = i / 18 * 6.283; d = A([math.cos(a), math.sin(a), 0])
        spike(g, c + d * 0.22 + A([0, 0, 0.08]), -d + A([0, 0, 0.5]), 0.13 if i % 2 else 0.09, 0.028, mat='tooth', k=0.004)
    for x in X2: g.ell(H + A([0.16 * x, 0.2, 0.16]), 0.055, mat='iris', k=0.01)
    legs4(g, J, 'fur', 0.14, 'claw')
    tail3(g, J, 'fur', (0.06, 0.05, 0.04, 0.06), J['tail3'] + A([0, 0, -0.3]))
    return g, S


def bug_skel(H=0.3, L=0.5, reach=0.6, knee=0.15):
    S = [('root', None, (0, 0, 0)), ('body', 'root', (0, H, 0.1)), ('abd', 'body', (0, H, -0.15)), ('fangL', 'body', (0.08, H - 0.03, 0.1 + L)), ('fangR', 'body', (-0.08, H - 0.03, 0.1 + L))]
    for s, x in SIDES:
        for i in range(4):
            a = math.radians(55 - i * 38); d = A([math.cos(a) * x, 0, math.sin(a)])
            o = A([0, H, 0.3 - i * 0.14]) + d * 0.15
            k1 = o + d * reach * 0.5 + A([0, knee, 0]); k2 = o + d * reach * 0.85 + A([0, -H * 0.3, 0]); k3 = o + d * reach; k3[1] = 0
            S += [(f'l{i}a{s}', 'body', o), (f'l{i}b{s}', f'l{i}a{s}', k1), (f'l{i}c{s}', f'l{i}b{s}', k2), (f'l{i}d{s}', f'l{i}c{s}', k3)]
    return skel(S)


def roach():
    S = bug_skel(0.32, 0.62, 0.62, 0.12); J = joints(S); g = new(S)
    M(g, 'shell', 'chitin', '#4a1e0c', '#a8561c', rough=0.22, skin=1); M(g, 'shell2', 'chitin', '#2a1208', '#6a3010', rough=0.25, skin=1)
    M(g, 'under', 'chitin', '#8a5a30', '#c08a50', rough=0.4, skin=1); M(g, 'iris', 'eye', '#0a0806')
    g.use('shell2', 'body', k=0.03)
    g.ell((0, 0.36, 0.38), (0.34, 0.14, 0.3)); g.ell((0, 0.42, 0.4), (0.16, 0.1, 0.16), op='paint', mat='under', soft=0.05)
    g.ell((0, 0.28, 0.62), (0.15, 0.13, 0.13), mat='under')
    for x in X2:
        g.ell((0.11 * x, 0.32, 0.68), (0.05, 0.07, 0.05), mat='iris', k=0.01)
        g.tube([(0.06 * x, 0.36, 0.72), (0.3 * x, 0.6, 1.0), (0.6 * x, 0.55, 1.35)], [0.02, 0.014, 0.01], n=4, mat='shell2', k=0.005)
    g.ell((0, 0.3, 0.1), (0.25, 0.12, 0.35), mat='under')
    g.use('under', 'abd')
    for i in range(6): g.ell((0, 0.3, -0.05 - i * 0.14), (0.3 - max(0, i - 2) * 0.05, 0.12, 0.13), k=0.01)
    for x in X2:
        g.ell((0.15 * x, 0.4, -0.3), (0.2, 0.1, 0.62), R=(4, -4 * x, -12 * x), mat='shell', k=0.01)
        for j in range(3): g.cone((0.08 * x + j * 0.08 * x, 0.5, 0.2), (0.1 * x + j * 0.07 * x, 0.45, -0.8), 0.012, sq=(1, 6), hint=(0, 1, 0), op='paint', mat='shell2', soft=0.01)
        g.cone((0.1 * x, 0.3, -0.8), (0.22 * x, 0.32, -1.0), 0.03, 0.01, mat='shell2')
    for s, x in SIDES:
        g.use('shell2', 'fang' + s, k=0.01)
        g.tube([(0.08 * x, 0.26, 0.72), (0.14 * x, 0.24, 0.86), (0.03 * x, 0.24, 0.95)], [0.04, 0.03, 0.008], n=3)
        for i in range(4):
            a, b, c, d = (J[f'l{i}{k}{s}'] for k in 'abcd')
            g.use('shell', f'l{i}a{s}', k=0.01); g.cone(a, b, 0.05, 0.04, bulge=0.012)
            g.use('shell2', f'l{i}b{s}'); g.cone(b, c, 0.035, 0.028)
            for t in (0.3, 0.7): spike(g, lerp(b, c, t), (0.3 * x, 0.6, -0.6), 0.08, 0.014, k=0.004)
            g.use(bone=f'l{i}c{s}'); g.cone(c, d, 0.026, 0.012)
    return g, S


def chain(n, pts, name='s'):
    S = [('root', None, (0, 0, 0))]
    for i in range(n): S.append((f'{name}{i}', 'root' if i == 0 else f'{name}{i - 1}', pts[i]))
    return S


def grub():
    pts = [A([0, 0.3 - max(0, i - 3) * 0.03, 0.6 - i * 0.24]) for i in range(6)]
    S = skel(chain(6, pts)); g = new(S)
    M(g, 'coat', 'stripe', '#2e2018', '#9a7048', scale=120, wear=0.45); M(g, 'face', 'chitin', '#3a2418', '#6a4a30')
    M(g, 'iris', 'glow', '#ffb020', '#ffe080', emit=0.6)
    for i, p in enumerate(pts):
        r = [0.27, 0.32, 0.33, 0.31, 0.27, 0.2][i]
        g.use('coat', f's{i}', k=0.05); g.ell(p, (r * 1.05, r, 0.2))
    g.use('face', 's0', k=0.03); g.ell(pts[0] + A([0, -0.02, 0.16]), (0.18, 0.17, 0.12))
    for x in X2:
        g.tube([pts[0] + A([0.1 * x, -0.08, 0.22]), pts[0] + A([0.16 * x, -0.1, 0.36]), pts[0] + A([0.04 * x, -0.1, 0.44])], [0.045, 0.035, 0.01], n=3, mat='tooth', k=0.01)
        g.ell(pts[0] + A([0.09 * x, 0.06, 0.25]), 0.035, mat='iris', k=0.01)
    g.use('face', 's5'); g.tube([pts[5], pts[5] + A([0, 0.1, -0.3]), pts[5] + A([0, 0.3, -0.5])], [0.08, 0.04, 0.015], n=3)
    return g, S


def sticker():
    S = skel([('root', None, (0, 0, 0)), ('body', 'root', (0, 0.3, 0))]); g = new(S)
    M(g, 'hide', 'vein', '#1c181c', '#ff5a20', scale=6, emit=0.9, wear=1.0, rough=0.3); M(g, 'rim', 'skin', '#2a2428', '#3a3036', skin=0, rough=0.35)
    M(g, 'iris', 'glow', '#ffcc40', '#ff8020')
    g.use('hide', 'body', k=0.05); g.ell((0, 0.3, 0), (0.45, 0.26, 0.45)); g.box((0, 0.3, 0), (0.36, 0.18, 0.36), r=0.17, k=0.1)
    g.use('rim', k=0.06)
    g.box((0, 0.28, 0), (0.52, 0.04, 0.52), r=0.04)
    for i in range(9):
        t = -0.5 + i * 0.125
        for p in ((t, 0.28, 0.55), (t, 0.28, -0.55), (0.55, 0.28, t), (-0.55, 0.28, t)): g.ell(p, (0.05, 0.06, 0.05), k=0.02)
    for x in X2:
        g.ell((0.13 * x, 0.44, 0.36), 0.06, mat='iris', k=0.01)
        for z in (-0.25, 0, 0.25): g.cone((0.3 * x, 0.2, z), (0.45 * x, 0.02, z * 1.2), 0.05, 0.025, k=0.02)
    return g, S


def slime():
    S = skel([('root', None, (0, 0, 0)), ('body', 'root', (0, 0.0, 0))]); g = new(S)
    M(g, 'goo', 'vein', '#2a7a18', '#70d040', scale=4, emit=0.12, wear=0.4, rough=0.08, bump=0.2); M(g, 'iris', 'glow', '#f0ff80', '#ffffc0')
    g.use('goo', 'body', k=0.15)
    with g.group(noise=0.03, freq=4):
        g.ell((0, 0.35, 0), (0.6, 0.5, 0.6)); g.ell((0, 0.1, 0), (0.8, 0.18, 0.8))
        for i in range(7): a = i * 0.9; g.ell((math.cos(a) * 0.7, 0.08, math.sin(a) * 0.7), (0.2, 0.12, 0.2))
    for x in X2: g.ell((0.2 * x, 0.55, 0.5), (0.08, 0.1, 0.06), mat='iris', k=0.02)
    g.plane((0, 0, 0), (0, -1, 0))
    return g, S


def horror():
    S = [('root', None, (0, 0, 0)), ('body', 'root', (0, 1.3, 0))]
    n = 6
    for i in range(n):
        a = i / n * 6.283; d = A([math.cos(a), 0, math.sin(a)])
        for j in range(3): S.append((f't{i}_{j}', 'body' if j == 0 else f't{i}_{j - 1}', d * (0.18 + j * 0.05) + A([0, 1.1 - j * 0.3, 0])))
    S = skel(S); J = joints(S); g = new(S)
    M(g, 'brain', 'vein', '#c08a90', '#7a3a50', scale=9, bump=1.6, wear=0.9, rough=0.3); M(g, 'tent', 'skin', '#a07090', '#705080', rough=0.3)
    M(g, 'iris', 'glow', '#c060ff', '#f0c0ff')
    g.use('brain', 'body', k=0.04)
    with g.group(noise=0.025, freq=14, nk=3):
        for x in X2: g.ell((0.17 * x, 1.35, 0), (0.22, 0.3, 0.42))
    g.ell((0, 1.25, 0.4), 0.09, mat='iris', k=0.02)
    for i in range(n):
        pts = [J[f't{i}_{j}'] for j in range(3)] + [J[f't{i}_2'] + A([0, -0.3, 0])]
        for j in range(3):
            g.use('tent', f't{i}_{j}', k=0.03); g.cone(pts[j], pts[j + 1], 0.07 - j * 0.02, 0.05 - j * 0.018)
    return g, S


def vespa():
    S = skel([('root', None, (0, 0, 0)), ('body', 'root', (0, 1.2, 0)), ('abd', 'body', (0, 1.15, -0.25)), ('head', 'body', (0, 1.3, 0.3)),
              ('wingL', 'body', (0.12, 1.42, 0)), ('wingR', 'body', (-0.12, 1.42, 0)), ('armL', 'body', (0.18, 1.1, 0.2)), ('armR', 'body', (-0.18, 1.1, 0.2))])
    J = joints(S); g = new(S)
    M(g, 'shell', 'chitin', '#3a2414', '#8a5a28', skin=1); M(g, 'band', 'chitin', '#c8902a', '#e8c060'); M(g, 'fuzz', 'stripe', '#2e2018', '#9a7048', wear=0.6)
    M(g, 'iris', 'chitin', '#1a0c08', '#5a2a10', rough=0.1); M(g, 'wing', 'vein', '#b8a890', '#4a3a28', scale=5, rough=0.2, wear=1)
    M(g, 'acid', 'glow', '#e8f0c0', '#ffffff', emit=0.5)
    g.use('fuzz', 'body', k=0.04); g.ell((0, 1.22, 0.05), (0.24, 0.25, 0.3))
    g.use('shell', 'head'); g.ell((0, 1.32, 0.45), (0.2, 0.2, 0.17)); g.cone((0, 1.3, 0.5), (0, 1.12, 0.58), 0.14, 0.07)
    for x in X2:
        g.ell((0.14 * x, 1.36, 0.52), (0.09, 0.14, 0.1), R=(0, 0, 15 * x), mat='iris', k=0.01)
        g.tube([(0.06 * x, 1.48, 0.55), (0.15 * x, 1.7, 0.7), (0.3 * x, 1.72, 0.9)], [0.025, 0.02, 0.015], n=3, k=0.01)
        g.tube([(0.08 * x, 1.12, 0.6), (0.12 * x, 1.02, 0.68), (0.03 * x, 0.98, 0.72)], [0.04, 0.03, 0.01], n=2, mat='tooth', k=0.005)
    g.ell((0, 1.08, 0.64), 0.05, mat='acid')
    g.use('shell', 'abd', k=0.02)
    for i in range(8):
        t = i / 7; c = A([0, 1.12 - t * t * 0.5 - t * 0.08, -0.32 - math.sin(t * 2.0) * 0.45]); r = 0.14 + math.sin(min(1, t * 1.1 + 0.1) * 3.14) * 0.2
        g.ell(c, (r, r, r * 0.8), R=(-t * 70, 0, 0), mat='band' if i % 2 else 'shell', soft=0.02)
    spike(g, c, (0, -1, 0.4), 0.35, 0.06, mat='shell')
    for s, x in SIDES:
        g.use('wing', 'wing' + s, k=0.01)
        g.ell((0.65 * x, 1.5, -0.15), (0.55, 0.012, 0.2), R=(0, 20 * x, 10 * x)); g.ell((0.5 * x, 1.46, -0.45), (0.38, 0.012, 0.14), R=(0, 40 * x, 8 * x))
        g.use('shell', 'arm' + s, k=0.02)
        a = J['arm' + s]; b = a + A([0.15 * x, -0.3, 0.1]); c = b + A([-0.05 * x, -0.15, 0.3])
        g.cone(a, b, 0.06, 0.045); g.cone(b, c, 0.045, 0.04); g.ell(c, 0.06)
        for i in range(4): g.tube([c, c + A([(i - 1.5) * 0.04, -0.05, 0.12]), c + A([(i - 1.5) * 0.05, -0.16, 0.14])], [0.02, 0.018, 0.008], n=2, k=0.008)
        g.use(bone='body')
        for z in (0.0, -0.15): g.tube([(0.15 * x, 1.05, z), (0.35 * x, 0.8, z - 0.1), (0.3 * x, 0.5, z - 0.25)], [0.04, 0.03, 0.012], n=2, k=0.01)
    return g, S


def mongo():
    S = skel([('root', None, (0, 0, 0)), ('hips', 'root', (0, 0.7, 0)), ('chest', 'hips', (0, 0.78, 0.25)), ('neck', 'chest', (0, 0.85, 0.4)),
              ('head', 'neck', (0, 1.1, 0.5)), ('jaw', 'head', (0, 1.08, 0.6)), ('tail1', 'hips', (0, 0.72, -0.2)), ('tail2', 'tail1', (0, 0.72, -0.55)), ('tail3', 'tail2', (0, 0.78, -0.9))]
             + sum([[('bl1' + s, 'hips', (0.14 * x, 0.68, 0)), ('bl2' + s, 'bl1' + s, (0.17 * x, 0.45, 0.15)), ('bl3' + s, 'bl2' + s, (0.16 * x, 0.2, -0.05)),
                     ('arm' + s, 'chest', (0.13 * x, 0.78, 0.35))] for s, x in SIDES], []))
    J = joints(S); g = new(S); rr = np.random.default_rng(2)
    M(g, 'skin', 'skin', '#e8a0a0', '#d08088', scale=100); M(g, 'down', 'fur', '#ff70b0', '#ffc0e0', scale=120, skin=0)
    M(g, 'beak', 'bone', '#e0b060', '#a07030'); M(g, 'iris', 'eye', '#f0c020')
    g.use('skin', 'hips', k=0.06); g.ell((0, 0.72, 0), (0.17, 0.19, 0.25))
    g.use(bone='chest'); g.ell((0, 0.78, 0.25), (0.17, 0.2, 0.22))
    g.use(bone='neck'); g.tube([(0, 0.82, 0.36), (0, 0.98, 0.42), (0, 1.1, 0.5)], [0.11, 0.08, 0.09], n=3)
    g.use(bone='head', k=0.03); H = A([0, 1.16, 0.56])
    g.ell(H, (0.14, 0.14, 0.17)); g.cone(H, H + A([0, -0.03, 0.3]), 0.1, 0.04, mat='beak', soft=0.03)
    for x in X2:
        eye(g, H + A([0.1 * x, 0.04, 0.08]), 0.05, (0.7 * x, 0.1, 0.7), white='iris')
        for i in range(4): spike(g, H + A([0.06 * x - i * 0.008 * x, -0.07, 0.12 + i * 0.045]), (0, -1, 0), 0.04, 0.012, mat='tooth', k=0.003)
    g.use('beak', 'jaw'); g.cone(H + A([0, -0.1, 0.05]), H + A([0, -0.13, 0.27]), 0.06, 0.025, k=0.01)
    tail3(g, J, 'skin', (0.12, 0.08, 0.05, 0.015), (0, 0.9, -1.25))
    for s, x in SIDES:
        a, b, c = (J[f'bl{i}{s}'] for i in (1, 2, 3))
        g.use('skin', 'bl1' + s, k=0.04); g.cone(a, b, 0.12, 0.07)
        g.use(bone='bl2' + s, k=0.02); g.cone(b, c, 0.06, 0.04)
        g.use(bone='bl3' + s); f = A([c[0], 0.04, 0.02]); g.cone(c, f, 0.04, 0.04)
        for i in (-1, 0, 1):
            e = f + A([i * 0.07, -0.01, 0.16]); g.cone(f, e, 0.03, 0.022, k=0.01); spike(g, e, (i * 0.3, -0.2, 1), 0.07 if i else 0.1, 0.02, mat='tooth', k=0.004)
        g.use(bone='arm' + s, k=0.02); a = J['arm' + s]; e = a + A([0.06 * x, -0.15, 0.12]); g.cone(a, e, 0.04, 0.03)
        for i in (-1, 1): spike(g, e, (i * 0.3, -1, 0.5), 0.07, 0.015, mat='tooth', k=0.004)
    g.use('down', k=0.01)
    for i in range(9):
        g.use(bone='head'); tuft(g, H + A([rr.normal(0, 0.05), 0.12, rr.normal(-0.03, 0.05)]), (rr.normal(0, 0.5), 1, -0.6), rr.uniform(0.1, 0.18), 0.035)
    for i in range(16):
        z = rr.uniform(-0.2, 0.35); a = rr.uniform(-1.6, 1.6); d = A([math.sin(a), math.cos(a), 0])
        g.use(bone='chest' if z > 0.12 else 'hips'); tuft(g, A([0, 0.76, z]) + d * 0.17, d + A([0, 0, -1]), 0.12, 0.045)
    for i in range(5):
        g.use(bone='tail3'); tuft(g, (0, 0.86, -1.15), (rr.normal(0, 0.6), rr.uniform(0, 0.8), -1), 0.16, 0.04)
    return g, S


if __name__ == '__main__':
    for n in sys.argv[1:]:
        g, S = globals()[n]()
        for _, t, *_ in getattr(g, 'gear', []): g.include(t)
        preview(n, g)
