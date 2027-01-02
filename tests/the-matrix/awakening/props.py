"""Reusable furniture, hardware and street furniture. Each prop stands on the origin facing +Z."""
import math
from kit import L, M, E, PI

def pal():
    return dict(
        dark=L('metal_dark'), steel=L('metal_brushed'), chrome=L('chrome'), brass=L('brass'), rust=L('metal_rust'),
        black=M('plastic_black', '#141516', 0.45), grey=M('plastic_grey', '#55595a', 0.5), beige=L('plastic_beige'),
        rubber=L('rubber'), wood=L('wood_dark'), light=L('wood_light'), worn=L('wood_worn'),
        paper=M('paper', '#c9c6b8', 0.9), screen=M('crt_off', '#0b0f0e', 0.15, 0.2),
        card=M('cardboard', '#8a6c4a', 0.9), red=M('cable_red', '#6a1410', 0.5), blue=M('cable_blue', '#1a2c5a', 0.5),
        white=M('plastic_white', '#c8c8c0', 0.4),
    )


# ---------------------------------------------------------------- hardware
def crt(b, P, w=0.4, scr=None, body=None, uv=(0, 0, 1, 1)):
    """CRT monitor. Screen centre at (0, h*0.55+0.05, 0.02)."""
    body = body or P['beige']; h = w * 0.85; y0 = 0.05
    b.cyl(body, 0, 0, -0.08, w * 0.3, 0.025, 12); b.cyl(body, 0, 0.02, -0.08, w * 0.12, 0.05, 8)
    b.box(body, 0, y0 + h / 2, -0.03, w, h, 0.08, 0.012)
    # tapered back
    def ring(k, z, dy=0):
        return [(-w / 2 * k, y0 + h / 2 - h / 2 * k + dy, z), (w / 2 * k, y0 + h / 2 - h / 2 * k + dy, z), (w / 2 * k, y0 + h / 2 + h / 2 * k + dy, z), (-w / 2 * k, y0 + h / 2 + h / 2 * k + dy, z)]
    b.loft(body, [ring(0.45, -w * 0.95, -0.02), ring(0.7, -w * 0.55), ring(0.95, -0.06)], smooth=False)
    sw, sh = w * 0.8, h * 0.74
    b.grid(scr or P['screen'], 4, 3, lambda u, v: ((u - 0.5) * sw, y0 + h * 0.54 + (v - 0.5) * sh, 0.012 + 0.012 * math.sin(u * PI) * math.sin(v * PI)))
    if uv != (0, 0, 1, 1): _remap(b, 20, uv)
    b.box(P['black'], w * 0.36, y0 + h * 0.07, 0.012, 0.02, 0.012, 0.01)
    return (0, y0 + h * 0.54, 0.02)


def _remap(b, n, uv):
    u0, v0, u1, v1 = uv
    for i in range(len(b.g.uv) - n, len(b.g.uv)):
        u, v = b.g.uv[i]; b.g.uv[i] = (u0 + (u1 - u0) * u, v0 + (v1 - v0) * v)


def tv(b, P, w=0.5, scr=None, body=None, uv=(0, 0, 1, 1)):
    body = body or P['black']; h = w * 0.8
    b.box(body, 0, h / 2, -w * 0.3, w, h, w * 0.6, 0.015)
    b.box(body, 0, h / 2, -w * 0.7, w * 0.6, h * 0.6, w * 0.3, 0.02)
    b.grid(scr or P['screen'], 3, 3, lambda u, v: ((u - 0.5) * w * 0.84, h / 2 + (v - 0.5) * h * 0.8, 0.004 + 0.01 * math.sin(u * PI) * math.sin(v * PI)))
    _remap(b, 16, uv)


def keyboard(b, P, body=None):
    body = body or P['beige']
    with b.at(0, 0.015, 0, rx=0.08):
        b.box(body, 0, 0, 0, 0.45, 0.025, 0.16, 0.006)
        for r in range(5):
            b.box(P['grey'] if body != P['black'] else P['black'], -0.06, 0.016, -0.055 + r * 0.026, 0.29, 0.01, 0.02)
            b.box(P['grey'], 0.16, 0.016, -0.055 + r * 0.026, 0.08, 0.01, 0.02)


def tower(b, P, body=None, h=0.45):
    body = body or P['beige']
    b.on(body, 0, 0, 0, 0.2, h, 0.45, 0.008)
    for i in range(3): b.box(P['grey'], 0, h - 0.05 - i * 0.05, 0.226, 0.15, 0.04, 0.005)
    b.box(E('led_g', '#30ff60', 4), 0.05, 0.12, 0.227, 0.01, 0.01, 0.005)


def rack(b, P, w=0.48, h=0.09, d=0.35, body=None, leds=True):
    """Rack unit / modem / scope."""
    body = body or P['dark']
    b.on(body, 0, 0, 0, w, h, d, 0.005)
    b.box(P['steel'], 0, h / 2, d / 2, w * 0.98, h * 0.9, 0.008)
    n = int(w / 0.08)
    for i in range(n):
        x = -w / 2 + 0.06 + i * 0.08
        if b.rnd() < 0.5:
            with b.at(x, h / 2, d / 2, rx=PI / 2): b.cyl(P['black'], 0, 0, 0, min(0.015, h * 0.25), 0.015, 8)
        elif leds:
            b.box(b.r.choice([E('led_g', '#30ff60', 4), E('led_r', '#ff3020', 4), E('led_a', '#ffb020', 4)]), x, h / 2, d / 2 + 0.005, 0.03, 0.008, 0.004)


def mixer(b, P, w=0.8):
    with b.at(0, 0.05, 0, rx=0.2):
        b.box(P['dark'], 0, 0, 0, w, 0.06, 0.45, 0.01)
        n = int(w / 0.05)
        for i in range(n):
            x = -w / 2 + 0.04 + i * (w - 0.08) / (n - 1)
            b.box(P['white'], x, 0.04, 0.1 + b.rnd(-0.05, 0.05), 0.02, 0.02, 0.03)
            for k in range(3): b.cyl(P['grey'], x, 0.03, -0.15 + k * 0.06, 0.01, 0.015, 6)


def papers(b, P, n=5, spread=0.2, mat=None):
    for i in range(n):
        b.box(mat or P['paper'], b.rnd(-spread, spread), 0.002 + i * 0.003, b.rnd(-spread, spread), 0.21, 0.002, 0.29, yaw=b.rnd(-0.6, 0.6))


def stack(b, P, n=6, w=0.22, d=0.28, mats=None):
    y = 0
    for i in range(n):
        h = b.rnd(0.02, 0.05); m = b.r.choice(mats) if mats else P['paper']
        b.on(m, b.rnd(-0.01, 0.01), y, b.rnd(-0.01, 0.01), w * b.rnd(0.9, 1.05), h, d * b.rnd(0.9, 1.05), yaw=b.rnd(-0.15, 0.15)); y += h
    return y


def books(b, w, mats, h=0.26, d=0.18):
    x = -w / 2
    while x < w / 2 - 0.05:
        t = b.rnd(0.02, 0.06); hh = h * b.rnd(0.75, 1.05)
        if b.rnd() < 0.06: x += 0.08; continue
        b.on(b.r.choice(mats), x + t / 2, 0, b.rnd(-0.01, 0.01), t * 0.96, hh, d, -1); x += t


def book_mats():
    return [M('bk%d' % i, c, 0.7) for i, c in enumerate(['#4a1c18', '#1f3328', '#23304a', '#6b5a3a', '#2a2a2a', '#7a7468'])]


def mug(b, mat):
    b.lathe(mat, [(0.001, 0), (0.04, 0), (0.042, 0.1), (0.037, 0.1), (0.035, 0.01), (0.001, 0.01)], n=12)
    b.tube(mat, [(0.04, 0.08, 0), (0.065, 0.075, 0), (0.07, 0.05, 0), (0.06, 0.03, 0), (0.04, 0.025, 0)], 0.006, 5)


def bottle(b, mat, h=0.25, r=0.035):
    b.lathe(mat, [(0.001, 0), (r, 0), (r, h * 0.6), (r * 0.4, h * 0.78), (r * 0.38, h), (0.001, h)], n=8)


def can(b, mat):
    b.lathe(mat, [(0.001, 0), (0.03, 0), (0.033, 0.01), (0.033, 0.11), (0.028, 0.122), (0.001, 0.12)], n=8)


def cardboard(b, P, w=0.5, h=0.4, d=0.4):
    b.on(P['card'], 0, 0, 0, w, h, d, 0.005)
    b.box(M('tape', '#a89878', 0.4), 0, h + 0.001, 0, w + 0.002, 0.002, 0.06)


def desk_phone(b, body, P, receiver=True):
    with b.at(0, 0, 0, yaw=-PI / 2):
        b.slab(body, [(-0.11, 0), (0.11, 0), (0.11, 0.035), (-0.06, 0.09), (-0.11, 0.08)], -0.1, 0.1)
    with b.at(0.03, 0.062, 0.02, rx=0.31):
        for i in range(3):
            for j in range(4): b.box(P['grey'], (i - 1) * 0.025, 0.004, (j - 1.5) * 0.022, 0.018, 0.008, 0.015)
    if receiver: receiver_(b, body)


def receiver_(b, body):
    b.rbox(body, -0.06, 0.1, 0, 0.05, 0.035, 0.22, 0.015, 2)
    for z in (-0.08, 0.08): b.rbox(body, -0.06, 0.085, z, 0.06, 0.04, 0.06, 0.015, 2)


def rotary_phone(b, P, body=None):
    body = body or P['black']
    b.lathe(body, [(0.001, 0), (0.11, 0), (0.11, 0.03), (0.07, 0.1), (0.001, 0.11)], n=12)
    with b.at(0, 0.07, 0.075, rx=0.8): b.cyl(P['white'], 0, 0, 0, 0.045, 0.01, 12); b.cyl(body, 0, 0.005, 0, 0.018, 0.01, 8)
    b.tube(body, [(-0.11, 0.13, 0), (-0.05, 0.15, 0), (0.05, 0.15, 0), (0.11, 0.13, 0)], 0.016, 8)
    for x in (-0.11, 0.11): b.cyl(body, x, 0.1, 0, 0.035, 0.035, 10, 0.02)


def desk_lamp(b, P, glow=None):
    b.cyl(P['dark'], 0, 0, 0, 0.08, 0.02, 12)
    b.tube(P['dark'], [(0, 0.02, 0), (0, 0.25, -0.08), (0, 0.4, 0.05)], 0.008, 5)
    with b.at(0, 0.33, 0.1, rx=-0.4):
        b.lathe(P['dark'], [(0.08, 0), (0.03, 0.1), (0.001, 0.11)], n=12)
        b.ball(glow or E('bulb', '#ffd9a0', 5), 0, 0.02, 0, 0.03, 8)


def worklight(b, P, h=1.9, glow=None):
    for i in range(3):
        a = i * 2.094; b.rod(P['dark'], (0, 0.6, 0), (math.cos(a) * 0.45, 0, math.sin(a) * 0.45), 0.012)
    b.rod(P['dark'], (0, 0.5, 0), (0, h, 0), 0.015)
    b.box(P['dark'], 0, h + 0.15, 0, 0.45, 0.32, 0.15, 0.01)
    b.panel(glow or E('work', '#f4f8ff', 6), 0, h + 0.15, 0.078, 0.4, 0.27)


# ---------------------------------------------------------------- furniture
def table(b, top, leg, w=1.4, d=0.7, h=0.75, t=0.04):
    b.box(top, 0, h - t / 2, 0, w, t, d, 0.008)
    for sx in (-1, 1):
        for sz in (-1, 1): b.on(leg, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), 0.04, h - t, 0.04)


def office_chair(b, P, seat=None, high=False):
    seat = seat or L('fabric_dark')
    for i in range(5):
        a = i * 1.2566; x, z = math.cos(a) * 0.3, math.sin(a) * 0.3
        b.rod(P['black'], (0, 0.1, 0), (x, 0.06, z), 0.02, 5); b.ball(P['black'], x, 0.03, z, 0.03, 6)
    b.cyl(P['steel'], 0, 0.08, 0, 0.025, 0.3, 8)
    b.rbox(seat, 0, 0.41, 0, 0.5, 0.08, 0.48, 0.03, 2)
    hh = 0.85 if high else 0.5
    with b.at(0, 0.45, -0.25, rx=-0.12):
        b.rbox(seat, 0, hh / 2 + 0.05, 0, 0.48 if high else 0.44, hh, 0.08, 0.035, 2)
        if high:
            for k in range(4): b.rbox(seat, 0, 0.15 + k * 0.19, 0.04, 0.42, 0.17, 0.04, 0.02, 1)
    for sx in (-1, 1):
        b.box(P['black'], sx * 0.27, 0.62, 0, 0.05, 0.03, 0.28, 0.01); b.box(P['black'], sx * 0.27, 0.52, -0.05, 0.03, 0.2, 0.04)


def wood_chair(b, mat, seat=None):
    b.box(seat or mat, 0, 0.43, 0, 0.44, 0.04, 0.42, 0.01)
    for sx in (-1, 1):
        b.on(mat, sx * 0.19, 0, 0.18, 0.035, 0.42, 0.035)
        b.on(mat, sx * 0.19, 0, -0.18, 0.035, 0.95, 0.035)
    b.box(mat, 0, 0.88, -0.18, 0.42, 0.1, 0.03, 0.008)
    for i in (-1, 0, 1): b.box(mat, i * 0.09, 0.65, -0.18, 0.03, 0.4, 0.015)


def steel_chair(b, P):
    b.box(P['steel'], 0, 0.44, 0, 0.44, 0.025, 0.42, 0.008)
    for sx in (-1, 1):
        b.tube(P['steel'], [(sx * 0.2, 0, 0.2), (sx * 0.2, 0.43, 0.19), (sx * 0.2, 0.43, -0.19), (sx * 0.2, 0.9, -0.24)], 0.013, 6)
        b.rod(P['steel'], (sx * 0.2, 0.43, -0.19), (sx * 0.2, 0, -0.23), 0.013)
    with b.at(0, 0.78, -0.225, rx=-0.1): b.box(P['steel'], 0, 0, 0, 0.42, 0.2, 0.02, 0.006)


def shelf(b, mat, w=1.2, h=2.0, d=0.35, n=5):
    for sx in (-1, 1): b.on(mat, sx * (w / 2 - 0.015), 0, 0, 0.03, h, d)
    b.on(mat, 0, 0, -d / 2 + 0.005, w, h, 0.01)
    ys = [0.08 + i * (h - 0.1) / (n - 1) for i in range(n)]
    for y in ys: b.box(mat, 0, y, 0, w - 0.04, 0.025, d - 0.01)
    return [y + 0.0125 for y in ys]


def cabinet(b, mat, knob, w=1.0, h=0.9, d=0.5, rows=3, cols=1):
    b.on(mat, 0, 0.06, 0, w, h - 0.06, d, 0.01); b.on(mat, 0, 0, 0, w - 0.06, 0.06, d - 0.06)
    cw, rh = (w - 0.04) / cols, (h - 0.12) / rows
    for i in range(cols):
        for j in range(rows):
            x, y = -w / 2 + 0.02 + cw * (i + 0.5), 0.09 + rh * (j + 0.5)
            b.box(mat, x, y, d / 2, cw - 0.015, rh - 0.015, 0.02, 0.006); b.box(knob, x, y, d / 2 + 0.02, 0.1, 0.015, 0.02)


def door_leaf(b, mat, knob, w=1.0, h=2.1, t=0.045, panels=True, glass=None):
    """Leaf hinged at x=0 extending to +x."""
    if glass:
        f = 0.1
        b.bx(mat, 0, 0, -t / 2, f, h, t / 2); b.bx(mat, w - f, 0, -t / 2, w, h, t / 2); b.bx(mat, f, 0, -t / 2, w - f, 0.25, t / 2); b.bx(mat, f, h - f, -t / 2, w - f, h, t / 2)
        b.bx(glass, f, 0.25, -0.005, w - f, h - f, 0.005)
    else:
        b.bx(mat, 0, 0, -t / 2, w, h, t / 2, 0.005)
        if panels:
            for s in (-1, 1):
                for (y0, y1) in ((0.15, h * 0.45), (h * 0.52, h - 0.15)):
                    for (x0, x1) in ((0.12, w / 2 - 0.05), (w / 2 + 0.05, w - 0.12)):
                        b.bx(mat, x0, y0, s * t / 2 - 0.008, x1, y1, s * t / 2 + 0.008, 0.008)
    for s in (-1, 1):
        b.ball(knob, w - 0.08, 1.0, s * (t / 2 + 0.05), 0.03, 8); b.rod(knob, (w - 0.08, 1, 0), (w - 0.08, 1, s * (t / 2 + 0.05)), 0.01)


def radiator(b, mat, w=0.9, h=0.65):
    n = int(w / 0.06)
    for i in range(n): b.rbox(mat, -w / 2 + (i + 0.5) * w / n, 0.1 + h / 2, 0, w / n * 0.8, h, 0.16, 0.02, 1)
    for y in (0.15, h + 0.05): b.rod(mat, (-w / 2, y, 0), (w / 2, y, 0), 0.03)
    b.rod(mat, (w / 2 + 0.03, 0, 0), (w / 2 + 0.03, 0.15, 0), 0.015)


def window_frame(b, mat, glass, w, h, nx=2, ny=3, t=0.06, d=0.08):
    """Sash window centred on x, standing on y=0."""
    b.frame(mat, w - 2 * t, h - 2 * t, t, d, 0, t, -d, bev=0)
    for i in range(1, nx): b.box(mat, -w / 2 + w * i / nx, h / 2, -d / 2, t * 0.6, h - t, d * 0.6)
    for j in range(1, ny): b.box(mat, 0, h * j / ny, -d / 2, w - t, t * 0.6, d * 0.6)
    if glass: b.panel(glass, 0, h / 2, -d / 2, w - t, h - t)


def drape(b, mat, w, h, folds=6, amp=0.06, tie=0.0, seed=0):
    """Hanging cloth from y=h down to 0, spanning x -w/2..w/2."""
    def f(u, v):
        pinch = 1 - tie * math.exp(-((v - 0.35) ** 2) / 0.03)
        x = (u - 0.5) * w * pinch - (1 - pinch) * w * 0.5
        z = amp * math.sin(u * folds * 2 * PI + seed) * (0.6 + 0.6 * (1 - v)) + 0.02 * math.sin(v * 5 + u * 9 + seed)
        return (x, v * h, z)
    b.grid(mat, folds * 4, 8, f, uv=False)


# ---------------------------------------------------------------- street
def street_lamp(b, P, h=6, glow=None):
    b.lathe(P['dark'], [(0.16, 0), (0.14, 0.6), (0.08, 0.8), (0.06, h)], n=10)
    b.tube(P['dark'], [(0, h - 0.1, 0), (0, h + 0.3, 0.3), (0, h + 0.4, 1.0), (0, h + 0.35, 1.6)], 0.045, 6)
    b.rbox(P['dark'], 0, h + 0.33, 1.8, 0.35, 0.15, 0.7, 0.06, 1)
    b.box(glow or E('sodium', '#ffcf90', 8), 0, h + 0.25, 1.8, 0.25, 0.03, 0.5)


def hydrant(b, mat):
    b.lathe(mat, [(0.16, 0), (0.16, 0.05), (0.11, 0.08), (0.11, 0.55), (0.14, 0.57), (0.14, 0.6), (0.1, 0.62), (0.06, 0.72), (0.001, 0.75)], n=10)
    b.rod(mat, (-0.18, 0.42, 0), (0.18, 0.42, 0), 0.05, 8, True); b.rod(mat, (0, 0.4, 0), (0, 0.4, 0.18), 0.06, 8, True)


def bin_(b, mat):
    b.lathe(mat, [(0.001, 0), (0.26, 0), (0.3, 0.9), (0.32, 0.92), (0.28, 0.92), (0.25, 0.1), (0.001, 0.1)], n=12)


def dumpster(b, mat, P, w=1.8):
    b.slab(mat, [(-w / 2, 0.15), (w / 2, 0.15), (w / 2, 1.2), (-w / 2, 1.2)], -0.55, 0.55)
    with b.at(0, 1.22, 0, rx=0.12): b.box(P['black'], 0, 0, 0, w + 0.05, 0.05, 1.2, 0.01)
    for sx in (-1, 1):
        b.box(mat, sx * (w / 2 + 0.05), 0.8, 0, 0.1, 0.15, 1.0)
        for sz in (-1, 1): b.ball(P['rubber'], sx * (w / 2 - 0.15), 0.08, sz * 0.4, 0.08, 6)


def trash_bag(b, P, r=0.3):
    m = M('bag', '#0c0d0e', 0.3)
    b.lathe(m, [(0.001, 0), (r * 0.8, 0.01), (r, r * 0.5), (r * 0.85, r * 1.1), (r * 0.3, r * 1.5), (r * 0.1, r * 1.6), (r * 0.25, r * 1.8), (0.001, r * 1.85)], n=9)


def crate(b, mat, s=0.8):
    b.on(mat, 0, 0, 0, s, s, s, 0.01)
    for k in (-1, 1):
        for y in (0.06, s - 0.06):
            b.box(mat, 0, y, k * s / 2, s, 0.1, 0.03); b.box(mat, k * s / 2, y, 0, 0.03, 0.1, s)


def rubble(b, mat, n, spread, s=0.15):
    for i in range(n):
        k = s * b.rnd(0.4, 1.4)
        with b.at(b.rnd(-spread, spread), k * 0.3, b.rnd(-spread, spread), b.rnd(0, 6), b.rnd(-0.5, 0.5), b.rnd(-0.5, 0.5)):
            b.box(mat, 0, 0, 0, k * 1.6, k * 0.7, k, -1)


def ac_unit(b, P, w=1.6, h=1.1, d=1.2, body=None):
    """Packaged rooftop condenser: skid rails, louvred coil guards on both faces, an access door and a guarded fan."""
    body = body or P['steel']
    for s in (-1, 1): b.on(P['dark'], 0, 0, s * d * 0.38, w, 0.12, 0.1)
    b.on(body, 0, 0.12, 0, w, h - 0.12, d, 0.02)
    b.on(body, 0, h - 0.03, 0, w + 0.03, 0.04, d + 0.03)
    n = 5; cw = w * 0.58; cx = -w * 0.16
    for s in (-1, 1):
        z = s * (d / 2)
        b.box(P['black'], cx, h * 0.55, z, cw, h - 0.36, 0.012)
        for i in range(n):
            y = 0.3 + i * (h - 0.44) / (n - 1)
            with b.at(cx, y, z + s * 0.02, rx=s * 0.6): b.box(body, 0, 0, 0, cw, 0.012, 0.09, -1)
        b.box(body, cx, h * 0.55, z + s * 0.03, 0.03, h - 0.36, 0.05, -1)
        b.box(P['dark'], w * 0.31, h * 0.55, z + s * 0.004, w * 0.26, h - 0.4, 0.012, -1)
        b.box(body, w * 0.31, h * 0.55, z + s * 0.01, w * 0.24, h - 0.44, 0.012, -1)
        b.box(P['dark'], w * 0.23, h * 0.55, z + s * 0.025, 0.02, 0.12, 0.03, -1)
    for s in (-1, 1): b.box(P['dark'], s * w / 2, h * 0.55, 0, 0.012, h - 0.4, d * 0.7, -1)
    r = min(w, d) * 0.38; fx = -w * 0.1
    b.lathe(P['dark'], [(r + 0.03, 0), (r + 0.03, 0.08), (r, 0.1), (r - 0.02, 0.1)], fx, h, 0, 16)
    b.cyl(P['black'], fx, h, 0, r, 0.03, 16)
    for i in range(3): b.box(body, fx, h + 0.05, 0, r * 1.8, 0.01, 0.12, -1, yaw=i * PI / 3)
    b.cyl(P['dark'], fx, h + 0.03, 0, 0.08, 0.06, 8)
    b.lathe(P['dark'], [(r * 0.6, 0.1), (r * 0.6, 0.115)], fx, h, 0, 12)
    for i in range(4): b.box(P['dark'], fx, h + 0.11, 0, r * 2, 0.012, 0.015, -1, yaw=i * PI / 4)
