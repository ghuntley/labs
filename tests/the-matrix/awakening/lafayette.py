"""Hotel Lafayette: room 1313 (lafayette.glb), corridor, stairwell and operations room (lafayette_wings.glb)."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import props as pr

H = 4.2
WINS = [-3.0, 0.0, 3.0]; WW, WS, WT = 1.5, 0.55, 3.5


def mats():
    return dict(wall=M('damask', tex=tex('damask'), rough=0.85), trim=PAINT('trim_old', '#c8c0a8'), trim2=PAINT('trim_dark', '#8a8068'),
                gilt=L('brass', 'gilt', rough=0.45), plaster=L('plaster_dirty'), peel=L('plaster_peeling'), ceil=L('plaster_dirty', 'ceil', tint='#8a8474'),
                floor=L('wood_floor', 'parquet', tint='#8a7058', rough=0.4), wood=L('wood_dark'), marble=L('marble_dark'), soot=M('soot', '#0a0908', 1),
                drape=CLOTH('drape', '#7a5040'), lace=M('lace', '#9a9480', 0.9, alpha=0.35, double=True),
                leather=L('leather_red'), glass=L('glass_dirty'))


def damask_wall(b, T, x0, z0, x1, z1, h, holes=(), y=0, s=1.6):
    """Wall with the damask texture tiled in metres."""
    Lw = math.hypot(x1 - x0, z1 - z0); yaw = math.atan2(-(z1 - z0), x1 - x0)
    with b.at(x0, y, z0, yaw):
        def q(a, c, lo, hi):
            if c - a > 1e-3 and hi - lo > 1e-3: b.quad(T['wall'], (a, lo, 0), (c, lo, 0), (c, hi, 0), (a, hi, 0), (a / s, lo / s, c / s, hi / s))
        cur = 0
        for c, w, lo, hi in sorted(holes):
            a, e = c - w / 2, c + w / 2; q(cur, a, 0, h); q(a, e, 0, lo); q(a, e, hi, h); cur = e
            b.bx(T['trim2'], a - 0.02, lo, -0.3, a, hi, 0); b.bx(T['trim2'], e, lo, -0.3, e + 0.02, hi, 0); b.bx(T['trim2'], a, hi, -0.3, e, hi + 0.02, 0)
            if lo > 0: b.bx(T['trim2'], a, lo - 0.02, -0.3, e, lo, 0)
        q(cur, Lw, 0, h)
    return Lw, yaw


CORNICE = [(0, -0.42), (0.03, -0.42), (0.03, -0.36), (0.06, -0.34), (0.08, -0.26), (0.14, -0.2), (0.22, -0.16), (0.26, -0.1), (0.34, -0.08), (0.36, 0)]
SKIRT = [(0.04, 0), (0.04, 0.22), (0.025, 0.25), (0.02, 0.3), (0, 0.31)]
RAIL = [(0, -0.05), (0.03, -0.03), (0.045, 0), (0.03, 0.03), (0, 0.04)]


def boiserie(b, T, Lw, h, holes=(), rich=True):
    """Panelling in the current wall frame."""
    spans, cur = [], 0
    for c, w, lo, hi in sorted(holes):
        spans.append((cur, c - w / 2 - 0.16)); cur = c + w / 2 + 0.16
        if lo > 0.3: b.sweep(T['trim'], SKIRT, [(c - w / 2 - 0.16, 0, 0), (c + w / 2 + 0.16, 0, 0)])
    spans.append((cur, Lw))
    b.sweep(T['trim'], CORNICE, [(0, h, 0), (Lw, h, 0)])
    for i in range(int(Lw / 0.12) if rich else 0): b.box(T['trim'], 0.06 + i * 0.12, h - 0.3, 0.09, 0.06, 0.07, 0.06)
    for a, c in spans:
        if c - a < 0.05: continue
        b.sweep(T['trim'], SKIRT, [(a, 0, 0), (c, 0, 0)])
        b.bx(T['trim2'], a, 0.3, 0, c, 1.0, 0.012)
        b.sweep(T['trim'], RAIL, [(a, 1.0, 0), (c, 1.0, 0)])
        n = max(1, round((c - a) / 1.3)); pw = (c - a) / n
        if pw < 0.5: continue
        for i in range(n):
            x = a + pw * (i + 0.5)
            b.frame(T['trim'], pw - 0.36, 0.4, 0.035, 0.03, x, 0.45, 0.01, bev=0.008)
            top = h - 0.75
            if top > 1.8:
                b.frame(T['trim'], pw - 0.36, top - 1.25, 0.045, 0.03, x, 1.25, 0, bev=0.01)
                if not rich: continue
                b.frame(T['gilt'], pw - 0.5, top - 1.39, 0.012, 0.012, x, 1.32, 0, bev=0)
                for sx in (-1, 1):
                    for yy in (1.25, top): b.box(T['gilt'], x + sx * (pw / 2 - 0.16), yy, 0.03, 0.08, 0.08, 0.03, 0.01)


def casing(b, T, w, h, grand=True):
    b.frame(T['trim'], w, h, 0.14, 0.05, bottom=False); b.frame(T['gilt'], w + 0.1, h + 0.05, 0.015, 0.06, bottom=False, bev=0)
    if grand:
        b.bx(T['trim'], -w / 2 - 0.2, h + 0.14, 0, w / 2 + 0.2, h + 0.4, 0.06, 0.01)
        b.sweep(T['trim'], [(0, 0), (0.1, 0.02), (0.16, 0.1), (0.18, 0.14), (0, 0.14)], [(-w / 2 - 0.28, h + 0.4, 0), (w / 2 + 0.28, h + 0.4, 0)])
        b.slab(T['trim'], [(-w / 2 - 0.2, h + 0.54), (w / 2 + 0.2, h + 0.54), (0, h + 0.85)], 0, 0.08)


def sconce(b, T, x, y, glow):
    with b.at(x, y, 0):
        b.box(T['gilt'], 0, 0, 0.015, 0.1, 0.3, 0.03, 0.01)
        for s in (-1, 1):
            b.tube(T['gilt'], [(0, -0.05, 0.02), (s * 0.08, -0.12, 0.12), (s * 0.16, -0.05, 0.16), (s * 0.17, 0.05, 0.16)], 0.012, 6)
            b.cyl(T['gilt'], s * 0.17, 0.05, 0.16, 0.035, 0.02, 8); b.cyl(M('candle', '#cfc6a8', 0.6), s * 0.17, 0.07, 0.16, 0.014, 0.1, 6)
            b.ball(glow, s * 0.17, 0.2, 0.16, 0.022, 8, 1.6)


def chandelier(b, T, glow, drop=1.0):
    cr = M('crystal', '#c8d8d8', 0.05, 0.6)
    b.lathe(T['trim'], [(0.001, -0.08), (0.2, -0.07), (0.35, -0.03), (0.5, 0)], n=20)
    b.rod(T['gilt'], (0, 0, 0), (0, -drop, 0), 0.015)
    with b.at(0, -drop, 0):
        b.lathe(T['gilt'], [(0.001, -0.35), (0.05, -0.3), (0.1, -0.15), (0.06, 0), (0.08, 0.1), (0.03, 0.25), (0.02, 0.4)], n=12)
        for ring, (R, yy, n) in enumerate(((0.6, -0.1, 8), (0.35, 0.2, 6))):
            for i in range(n):
                a = i * 2 * PI / n + ring * 0.3; c, s = math.cos(a), math.sin(a)
                b.tube(T['gilt'], [(c * 0.08, yy - 0.1, s * 0.08), (c * R * 0.6, yy - 0.2, s * R * 0.6), (c * R, yy - 0.08, s * R), (c * R, yy, s * R)], 0.012, 5)
                b.cyl(T['gilt'], c * R, yy, s * R, 0.04, 0.02, 8); b.cyl(M('candle', '#cfc6a8', 0.6), c * R, yy + 0.02, s * R, 0.014, 0.1, 6)
                b.ball(glow, c * R, yy + 0.15, s * R, 0.022, 6, 1.6)
                a2 = a + 2 * PI / n
                for k in range(1, 6):
                    u = k / 6; aa = a + (a2 - a) * u
                    b.ball(cr, math.cos(aa) * R, yy - 0.03 - 0.12 * math.sin(u * PI), math.sin(aa) * R, 0.014, 4, 1.8)
                b.lathe(cr, [(0.001, -0.12), (0.018, -0.06), (0.001, 0)], c * R, yy - 0.1, s * R, 5)


def tufted(b, mat, w, h, nx, ny, depth=0.035):
    """Buttoned upholstery panel in XY facing +Z, origin bottom centre."""
    def f(u, v):
        X, Y = u * nx, v * ny
        # diamond lattice
        a, c = (X + Y) % 1 - 0.5, (X - Y) % 1 - 0.5
        d = min(1, (abs(a) + abs(c)) * 1.3)
        edge = min(1, min(u, 1 - u, v, 1 - v) * 10)
        return ((u - 0.5) * w, v * h, depth * math.sqrt(max(0, 1 - (1 - d) ** 2)) * edge + 0.03 * math.sin(u * PI) * edge)
    b.grid(mat, nx * 8, ny * 8, f, uv=False)


def wingback(b, T):
    Lm, W = T['leather'], T['wood']
    for sx in (-1, 1):
        for sz in (-1, 1): b.lathe(W, [(0.025, 0), (0.035, 0.05), (0.03, 0.1), (0.045, 0.16)], sx * 0.36, 0, sz * 0.33, 8)
    b.rbox(Lm, 0, 0.26, 0, 0.86, 0.22, 0.82, 0.05, 2)
    b.rbox(Lm, 0, 0.40, 0.06, 0.6, 0.11, 0.66, 0.05, 3, 0.012)
    with b.at(0, 0.3, -0.36, rx=-0.16):
        b.rbox(Lm, 0, 0.5, -0.04, 0.84, 1.04, 0.16, 0.07, 3)
        with b.at(0, 0.12, 0.035): tufted(b, Lm, 0.62, 0.82, 4, 5)
        b.tube(Lm, [(-0.4, 0.98, 0), (-0.2, 1.04, 0), (0, 1.06, 0), (0.2, 1.04, 0), (0.4, 0.98, 0)], 0.06, 10, True)
        for sx in (-1, 1):
            with b.at(sx * 0.38, 0.3, 0.12, yaw=-sx * 0.25):
                b.rbox(Lm, 0, 0.36, 0.06, 0.1, 0.66, 0.36, 0.05, 3)
    for sx in (-1, 1):
        b.rbox(Lm, sx * 0.37, 0.48, 0.04, 0.14, 0.3, 0.76, 0.05, 2)
        b.tube(Lm, [(sx * 0.39, 0.64, -0.3), (sx * 0.39, 0.65, 0.1), (sx * 0.4, 0.64, 0.42)], 0.085, 12, True)
        with b.at(sx * 0.4, 0.64, 0.42, rx=PI / 2): b.lathe(Lm, [(0.085, 0), (0.07, 0.03), (0.03, 0.045), (0.001, 0.04)], n=12)
        for i in range(9): b.ball(T['gilt'], sx * 0.4 + 0.0, 0.2 + i * 0.04, 0.425, 0.008, 4)
    for i in range(20): b.ball(T['gilt'], -0.4 + i * 0.042, 0.18, 0.412, 0.008, 4)


def pedestal(b, W, r=0.28, h=0.7):
    b.lathe(W, [(0.001, h - 0.04), (r - 0.02, h - 0.04), (r, h - 0.025), (r, h - 0.01), (r - 0.01, h), (0.001, h)], n=28)
    b.lathe(W, [(0.001, 0.1), (0.06, 0.12), (0.07, 0.2), (0.04, 0.3), (0.03, 0.45), (0.05, 0.52), (0.03, 0.6), (0.08, h - 0.04)], n=12)
    for i in range(3):
        a = i * 2.094; c, s = math.cos(a), math.sin(a)
        b.tube(W, [(c * 0.04, 0.2, s * 0.04), (c * 0.14, 0.16, s * 0.14), (c * 0.2, 0.05, s * 0.2), (c * 0.26, 0.015, s * 0.26)], 0.025, 6, True, 0.015)


def fireplace(b, T):
    W, Mb = T['wood'], T['marble']
    b.bx(Mb, -1.3, 0, 0, 1.3, 0.04, 0.85, 0.01)
    for s in (-1, 1):
        b.bx(W, s * 0.6, 0, 0, s * 1.1, 1.3, 0.45, 0.01)
        b.bx(W, s * 0.58, 0, 0, s * 1.14, 0.25, 0.5, 0.015)
        b.lathe(Mb, [(0.07, 0.25), (0.07, 0.3), (0.05, 0.33), (0.05, 1.1), (0.07, 1.14), (0.07, 1.2)], s * 0.85, 0, 0.5, 12)
        b.bx(T['gilt'], s * 0.6, 0.04, 0.44, s * 0.64, 1.0, 0.47)
    b.bx(W, -1.1, 0.95, 0, 1.1, 1.3, 0.45, 0.01); b.bx(T['gilt'], -0.64, 0.96, 0.44, 0.64, 1.0, 0.47)
    b.box(T['gilt'], 0, 1.15, 0.46, 0.5, 0.16, 0.03, 0.01)
    for s in (-1, 0, 1): b.ball(T['gilt'], s * 0.15, 1.15, 0.48, 0.05, 8, 1, 0.4)
    b.bx(Mb, -1.25, 1.3, 0, 1.25, 1.38, 0.62, 0.015); b.bx(W, -1.18, 1.24, 0, 1.18, 1.3, 0.55, 0.02)
    b.bx(T['soot'], -0.6, 0.04, 0, 0.6, 0.95, 0.05)
    for i in range(7): b.rod(L('metal_dark'), (-0.4 + i * 0.133, 0.08, 0.3), (-0.4 + i * 0.133, 0.3, 0.36), 0.012)
    b.rod(L('metal_dark'), (-0.45, 0.25, 0.35), (0.45, 0.25, 0.35), 0.015)
    for i in range(3): b.rod(T['soot'], (-0.3, 0.12 + i * 0.03, 0.12 + i * 0.07), (0.3, 0.14, 0.15 + i * 0.05), 0.05, 7, True)
    # overmantel mirror
    b.bx(W, -0.95, 1.38, 0, 0.95, 3.3, 0.12, 0.01)
    b.panel(M('oldmirror', '#3a3c38', 0.12, 1.0), 0, 2.35, 0.125, 1.5, 1.6)
    b.frame(T['gilt'], 1.5, 1.6, 0.08, 0.06, 0, 1.55, 0.12, bev=0.02)
    b.slab(T['gilt'], [(-0.6, 3.3), (0.6, 3.3), (0.3, 3.45), (0, 3.6), (-0.3, 3.45)], 0.02, 0.1)
    for s in (-1, 1):
        b.lathe(T['gilt'], [(0.001, 0), (0.06, 0), (0.02, 0.05), (0.015, 0.25), (0.04, 0.3), (0.001, 0.31)], s * 0.8, 1.38, 0.35, 10)
        b.cyl(M('candle', '#cfc6a8', 0.6), s * 0.8, 1.68, 0.35, 0.015, 0.15, 6)
    b.box(W, 0, 1.52, 0.3, 0.3, 0.28, 0.14, 0.02)
    with b.at(0, 1.53, 0.37, rx=PI / 2): b.cyl(M('candle', '#cfc6a8', 0.6), 0, 0, 0, 0.09, 0.01, 16)


def tall_window(b, T):
    with b.at(0, WS, -0.18):
        pr.window_frame(b, T['trim'], None, WW, WT - WS, 2, 5, 0.07, 0.08)
        b.box(T['trim'], 0, (WT - WS) * 0.6, -0.04, WW, 0.08, 0.08)
    b.frame(T['trim'], WW, WT - WS, 0.13, 0.05, 0, WS, 0)
    b.bx(T['trim'], -WW / 2 - 0.2, WS - 0.06, -0.2, WW / 2 + 0.2, WS, 0.1, 0.01)
    b.sweep(T['trim'], [(0, 0), (0.1, 0.02), (0.15, 0.1), (0, 0.12)], [(-WW / 2 - 0.22, WT + 0.13, 0), (WW / 2 + 0.22, WT + 0.13, 0)])


def double_door(b, T, P, name, w, h):
    with b.group(name):
        b.box(T['trim2'], 0, h + 0.01, 0, w, 0.02, 0.2)
        for s, n in ((-1, 'leafL'), (1, 'leafR')):
            with b.group(f'{name}_{n}', (s * w / 2, 0, 0), parent=name):
                with b.at(sc=(-s, 1, 1)):
                    lw = w / 2 - 0.005
                    b.bx(T['wood'], 0, 0, -0.03, lw, h, 0.03, 0.006)
                    for f in (-1, 1):
                        for y0, y1 in ((0.2, 1.0), (1.2, h - 0.2)):
                            b.bx(T['wood'], 0.1, y0, f * 0.03 - 0.012, lw - 0.1, y1, f * 0.03 + 0.012, 0.012)
                            with b.at(0, 0, f * 0.03, yaw=0 if f > 0 else PI): b.frame(T['gilt'], lw - 0.26, y1 - y0 - 0.06, 0.012, 0.016, f * lw / 2, y0 + 0.03, 0, bev=0)
                        b.box(T['gilt'], lw - 0.06, 1.1, f * 0.035, 0.05, 0.22, 0.012)
                        b.rod(T['gilt'], (lw - 0.06, 1.1, f * 0.04), (lw - 0.06, 1.1, f * 0.09), 0.012); b.rod(T['gilt'], (lw - 0.06, 1.1, f * 0.09), (lw - 0.18, 1.1, f * 0.09), 0.012, 6, True)


def main_room():
    b = B(13); T = mats(); P = pr.pal(); glow = E('candle', '#ffc27a', 6)
    x0, z0, x1, z1 = -5, -4, 5, 4
    sides = {'n': ((x0, z0), (x1, z0), [(c - x0, WW, WS, WT) for c in WINS]), 'e': ((x1, z0), (x1, z1), [(1 - z0, 1.2, 0, 2.6)]),
             's': ((x1, z1), (x0, z1), [(x1 + 3, 1.3, 0, 2.7)]), 'w': ((x0, z1), (x0, z0), [])}
    for k, (a, c, holes) in sides.items():
        Lw, yaw = damask_wall(b, T, *a, *c, H, holes)
        with b.at(a[0], 0, a[1], yaw):
            boiserie(b, T, Lw, H, holes + ([(4.5, 2.3, 0, 3.6)] if k == 'w' else []))
            if k == 'n':
                for cc, *_ in holes:
                    with b.at(cc): tall_window(b, T)
                b.rod(T['gilt'], (0.6, 3.85, 0.22), (Lw - 0.6, 3.85, 0.22), 0.02, 8)
            if k in 'es':
                cc, w, _, h = holes[0]
                with b.at(cc): casing(b, T, w, h)
            if k == 'w':
                with b.at(4.5): fireplace(b, T)
                for xx in (2.6, 6.4): sconce(b, T, xx, 2.1, glow)
            if k == 's':
                for xx in (1.6, 5.2): sconce(b, T, xx, 2.1, glow)
                with b.at(3.4, 2.3, 0): b.panel(PAPER(), 0, 0, 0.04, 1.1, 1.3, cell(14)); b.frame(T['gilt'], 1.1, 1.3, 0.1, 0.07, 0, -0.65, 0, bev=0.02)
            if k == 'e':
                sconce(b, T, 3.6, 2.1, glow); sconce(b, T, 6.6, 2.1, glow)
                with b.at(1.9, 2.2, 0): b.panel(PAPER(), 0, 0, 0.04, 1.3, 1.0, cell(15)); b.frame(T['gilt'], 1.3, 1.0, 0.1, 0.07, 0, -0.5, 0, bev=0.02)
            for i in range(3): stain(b, b.rnd(1, Lw - 1), H - 1.2, 0.004, 1.6, 1.8, 1)
    b.quad(T['floor'], (x0, 0, z1), (x1, 0, z1), (x1, 0, z0), (x0, 0, z0))
    b.quad(T['ceil'], (x0, H, z0), (x1, H, z0), (x1, H, z1), (x0, H, z1))
    # coffered ceiling
    for x in (-2.5, 0, 2.5): b.bx(T['trim'], x - 0.12, H - 0.18, z0, x + 0.12, H, z1, 0.02)
    for z in (-2, 0, 2): b.bx(T['trim'], x0, H - 0.18, z - 0.12, x1, H, z + 0.12, 0.02)
    for i in range(4):
        for j in range(4):
            cx, cz = -3.75 + i * 2.5, -3 + j * 2
            with b.at(cx, H, cz, rx=PI / 2): b.frame(T['gilt'], 1.9, 1.4, 0.03, 0.03, 0, -0.7, 0, bev=0)
    with b.at(0, H - 0.18, -0.5): chandelier(b, T, glow, 0.75)
    b.flat(M('rug', tex=tex('rug'), rough=1), 0, 0.008, -0.5, 5.2, 3.8)
    # sideboard, side chairs, console
    with b.at(1.6, 0, 3.7, PI):
        pr.cabinet(b, T['wood'], T['gilt'], 1.8, 0.9, 0.5, 1, 3); b.box(T['marble'], 0, 0.92, 0, 1.86, 0.04, 0.54, 0.01)
        b.lathe(M('vase', '#2c4a44', 0.2), [(0.001, 0), (0.08, 0), (0.14, 0.15), (0.07, 0.35), (0.09, 0.42), (0.07, 0.42), (0.001, 0.3)], 0.5, 0.94, 0, 14)
        with b.at(-0.4, 0.94, 0): pr.stack(b, P, 4, mats=pr.book_mats())
    for (x, z, yw) in ((4.6, 3.0, -PI / 2 - 0.2), (4.55, -1.6, -PI / 2 + 0.3), (-4.5, 2.4, PI / 2)):
        with b.at(x, 0, z, yw): pr.wood_chair(b, T['wood'], M('velvet', '#3e4a36', 0.9))
    # fallen plaster and dust
    for (x, z) in ((-4.3, -3.5), (4.5, 3.6), (-0.8, 3.6)):
        with b.at(x, 0, z): pr.rubble(b, T['plaster'], 10, 0.35, 0.06)
        floor_stain(b, x, 0.004, z, 1.6, 3)
    # vestibules seen through the doors when the wings are absent
    with b.group('vestibule'):
        b.room(T['plaster'], -4.2, 4.3, -1.8, 6.5, 3.2, skip='n', floor=T['floor'], ceil=T['ceil'])
        b.room(T['plaster'], 5.3, -0.2, 7.5, 2.2, 3.2, skip='w', floor=T['floor'], ceil=T['ceil'])
    with b.group('bricks'):
        for c in WINS:
            b.bx(L('brick'), c - WW / 2, WS, -4.25, c + WW / 2, WT, -4.12)
            for i in range(6): b.box(M('mortar', '#77736a', 1), c + b.rnd(-0.6, 0.6), b.rnd(WS + 0.2, WT - 0.2), -4.115, b.rnd(0.1, 0.4), 0.03, 0.02)
    # props
    with b.group('armchair'): wingback(b, T)
    with b.group('table1313'): pedestal(b, T['wood'])
    with b.group('sidetable'):
        pr.table(b, T['wood'], T['wood'], 0.7, 0.5, 0.8); b.box(T['wood'], 0, 0.7, 0, 0.62, 0.12, 0.42, 0.01); b.box(T['wood'], 0, 0.2, 0, 0.6, 0.02, 0.4); b.ball(T['gilt'], 0, 0.7, 0.22, 0.015, 6)
    with b.group('phone'): pr.rotary_phone(b, P)
    with b.group('water', noshadow=1):
        g = M('tumbler', '#cfe0e0', 0.05, 0, alpha=0.3); b.lathe(g, [(0.001, 0), (0.03, 0), (0.036, 0.12), (0.033, 0.12), (0.028, 0.01), (0.001, 0.01)], n=16)
        b.cyl(M('waterfill', '#9fc0c8', 0.05, alpha=0.4), 0, 0.01, 0, 0.028, 0.07, 16, 0.031)
    with b.group('curtains'):
        for i, c in enumerate(WINS):
            for s in (-1, 1):
                n = f'cur{i}{"L" if s < 0 else "R"}'
                with b.group(n, (c + s * (WW / 2 + 0.3), 0, -0.0 + 0.12), parent='curtains'):
                    with b.at(-s * 0.3, 0.02, 0, sc=(-s, 1, 1)): pr.drape(b, T['drape'], 0.6, 3.82, 5, 0.05, 0.45, i + s)
            with b.at(c, 0, 0.1):
                b.grid(T['drape'], 16, 4, lambda u, v: ((u - 0.5) * (WW + 0.8), 3.95 - v * (0.35 + 0.2 * math.sin(u * PI * 2) ** 2), 0.06 + 0.03 * math.sin(v * 9)), uv=False)
    double_door(b, T, P, 'door', 1.3, 2.7); double_door(b, T, P, 'sidedoor', 1.2, 2.6)
    b.export('lafayette')


# ---------------------------------------------------------------- wings
def rig(b, P, w, seed):
    """Trestle table crowded with monitors and rack gear. Top at 1.0 m."""
    pr.table(b, P['worn'], P['dark'], w, 0.85, 1.0)
    b.box(P['worn'], 0, 0.3, 0, w - 0.1, 0.03, 0.7)
    x = -w / 2 + 0.3; i = seed
    while x < w / 2 - 0.25:
        k = b.rnd()
        if k < 0.55:
            with b.at(x, 1.0, 0.05, b.rnd(-0.15, 0.15)):
                pr.crt(b, P, 0.42, SCR(), b.r.choice([P['beige'], P['black'], P['grey']]), cell(i % 8))
                if b.rnd() < 0.5:
                    with b.at(0, 0.41, -0.02): pr.tv(b, P, 0.36, SCR(), uv=cell((i + 3) % 8))
            with b.at(x, 1.0, 0.3, b.rnd(-0.1, 0.1)): pr.keyboard(b, P)
        elif k < 0.8:
            y = 1.0
            for j in range(b.r.randint(2, 5)):
                hh = b.r.choice([0.06, 0.09, 0.13])
                with b.at(x, y, 0.05, b.rnd(-0.05, 0.05)): pr.rack(b, P, 0.48, hh, 0.4, b.r.choice([P['dark'], P['grey']]))
                y += hh
            with b.at(x, y, 0.15): pr.tv(b, P, 0.3, SCR(), uv=cell((i + 5) % 8))
        else:
            with b.at(x, 1.0, 0.1): pr.mixer(b, P, 0.5)
        with b.at(x, 0.315, 0, b.rnd(-0.2, 0.2)):
            if b.rnd() < 0.6: pr.tower(b, P, b.r.choice([P['beige'], P['black']]))
            else: pr.rack(b, P, 0.45, 0.2, 0.4)
        for j in range(3): b.cable(b.r.choice([P['rubber'], P['rubber'], P['red'], P['blue'], P['grey']]), (x + b.rnd(-0.2, 0.2), 1.1, -0.3), (x + b.rnd(-0.6, 0.6), 0.02, b.rnd(0.3, 1.2)), 0.3, 0.008, 8, 4, 0.08)
        x += 0.58; i += 1


def wings():
    b = B(29); T = mats(); P = pr.pal(); glow = E('candle', '#ffc27a', 6)
    # ---- corridor
    ch = 3.4
    def run(a, c, holes=()):
        Lw, yaw = damask_wall(b, T, *a, *c, ch, holes)
        with b.at(a[0], 0, a[1], yaw):
            boiserie(b, T, Lw, ch, holes, False)
            for cc, w, _, h in holes:
                with b.at(cc): casing(b, T, w, h, False)
        return a, yaw
    a, yaw = run((-9, 4.2), (7, 4.2), [(6, 1.3, 0, 2.7)])
    with b.at(a[0], 0, a[1], yaw):
        for xx in (2.5, 10, 13.5): sconce(b, T, xx, 2.0, glow)
        with b.at(6, 2.95, 0.07): b.box(T['gilt'], 0, 0, 0, 0.3, 0.1, 0.02); b.text(T['soot'], '1313', 0, 0, 0.012, 0.07, 0.004)
    a, yaw = run((7, 6.8), (-9, 6.8))
    with b.at(a[0], 0, a[1], yaw):
        for xx in (3, 8, 13):
            with b.at(xx, 0, 0.04):
                casing(b, T, 1.1, 2.4, False)
                with b.at(-0.55, 0, 0): pr.door_leaf(b, T['wood'], T['gilt'], 1.1, 2.4)
        for xx in (5.5, 10.5): sconce(b, T, xx, 2.0, glow)
    a, yaw = run((7, 4.2), (7, 6.8))
    with b.at(a[0], 0, a[1], yaw), b.at(1.3, 0, 0.04):
        casing(b, T, 1.1, 2.4, False)
        with b.at(-0.55): pr.door_leaf(b, T['wood'], T['gilt'], 1.1, 2.4)
    b.quad(T['floor'], (-9, 0, 6.8), (7, 0, 6.8), (7, 0, 4.2), (-9, 0, 4.2))
    b.quad(T['ceil'], (-9, ch, 4.2), (7, ch, 4.2), (7, ch, 6.8), (-9, ch, 6.8))
    b.flat(CLOTH('runner', '#6a2420'), -1.5, 0.006, 5.5, 15, 1.3, None)
    for z in (4.95, 6.05): b.flat(M('runner2', '#8a6a3a', 1), -1.5, 0.008, z, 15, 0.05, None)
    # ---- stairwell: square spiral around an open well, descending 40 m
    cx, cz, R0, R1, D = -12.6, 5.5, 2.0, 3.4, 24
    sx0, sx1, sz0, sz1 = cx - R1, cx + R1, cz - R1, cz + R1
    W = b.room(T['peel'], sx0, sz0, sx1, sz1, D + 7, {'e': [(5.5, 2.6, D, D + 3.4)]}, y=-D, ceil=T['ceil'])
    b.flat(M('checker', emit='tex', k=0.8, tex=tex('checker'), rough=0.35), cx, -D, cz, 2 * R1, 2 * R1, (0, 0, 8, 8))
    b.bx(T['wood'], cx + R0, -0.25, sz0, -9, 0, sz1)
    # landing bridge from x=-9.2 to -9
    b.room(T['plaster'], sx1, 4.2, -9, 6.8, ch, skip='we', ceil=T['ceil'])
    fl = 4.0; n = 10
    corners = [(1, 1), (-1, 1), (-1, -1), (1, -1)]
    for f in range(int(D / fl)):
        y0 = -f * fl
        for s in range(4):
            (ax, az), (bx_, bz) = corners[s], corners[(s + 1) % 4]
            ya, yb = y0 - s * fl / 4, y0 - (s + 1) * fl / 4
            mx, mz = (ax + bx_) / 2, (az + bz) / 2; dx, dz = (bx_ - ax) / 2, (bz - az) / 2
            if f == 0 and s == 3: continue
            mid = (R0 + R1) / 2
            if not (f == 0 and s == 0): b.box(T['wood'], cx + ax * mid, ya - 0.1, cz + az * mid, R1 - R0, 0.2, R1 - R0)
            steps = 8 if f < 3 else 4
            for i in range(steps):
                u = (i + 0.5) / steps * 2 - 1; yy = ya + (yb - ya) * (i + 1) / steps
                px, pz = cx + mx * mid + dx * u * R0, cz + mz * mid + dz * u * R0
                ln = 2 * R0 / steps
                b.box(L('marble', 'tread', tint='#9a9488'), px, yy - 0.1, pz, ln if dx else R1 - R0, 0.2 + 0.0, ln if dz else R1 - R0)
                if f < 4: b.rod(T['wood'], (cx + mx * R0 + dx * u * R0, yy, cz + mz * R0 + dz * u * R0), (cx + mx * R0 + dx * u * R0, yy + 0.95, cz + mz * R0 + dz * u * R0), 0.02, 4)
            b.rod(T['wood'], (cx + ax * R0, ya + 0.95, cz + az * R0), (cx + bx_ * R0, yb + 0.95, cz + bz * R0), 0.04, 6)
            b.rod(T['wood'], (cx + ax * R0, ya - 0.15, cz + az * R0), (cx + bx_ * R0, yb - 0.15, cz + bz * R0), 0.08, 4)
    b.rod(T['wood'], (cx + R0, 1, cz - R0), (cx + R0, 1, cz + R0), 0.04)
    for i in range(20): b.rod(T['wood'], (cx + R0, 0, cz - R0 + 0.1 + i * 0.2), (cx + R0, 1, cz - R0 + 0.1 + i * 0.2), 0.018, 4)
    b.flat(E('skylight', '#9fc4d0', 2.5), cx, 6.98, cz, 3.6, 3.6, down=True)

    # ---- operations room
    x0, z0, x1, z1 = 5.2, -4, 13.2, 4
    ow = [(9.2, WW, WS, WT)]
    for k, a, c, holes in (('n', (x0, z0), (x1, z0), [(4, WW, WS, WT)]), ('e', (x1, z0), (x1, z1), []), ('s', (x1, z1), (x0, z1), []), ('w', (x0, z1), (x0, z0), [(3, 1.2, 0, 2.6)])):
        Lw, yaw = damask_wall(b, T, *a, *c, H, holes)
        with b.at(a[0], 0, a[1], yaw):
            boiserie(b, T, Lw, H, holes, False)
            if k == 'n':
                with b.at(4): tall_window(b, T)
                with b.at(3.0, 0, 0.15): pr.drape(b, T['drape'], 0.7, 3.9, 5, 0.06, 0.3)
            if k == 'w':
                with b.at(3): casing(b, T, 1.2, 2.6, False)
            for i in range(4): stain(b, b.rnd(1, 7), b.rnd(1.5, 3.2), 0.004, 2, 2, i % 4 if i % 4 != 2 else 0)
    b.quad(T['floor'], (x0, 0, z1), (x1, 0, z1), (x1, 0, z0), (x0, 0, z0)); b.quad(T['ceil'], (x0, H, z0), (x1, H, z0), (x1, H, z1), (x0, H, z1))
    with b.at(8.2, 0, -3.4): rig(b, P, 3.6, 0)
    with b.at(12.6, 0, -1.6, -PI / 2): rig(b, P, 3.0, 3)
    with b.at(8.6, 0, 3.4, PI): rig(b, P, 3.2, 5)
    with b.at(11.6, 0, 3.5, PI):
        b.on(P['dark'], 0, 0, 0, 1.2, 1.8, 0.6, 0.01)
        for i in range(2):
            y = 0.1
            while y < 1.6:
                hh = b.r.choice([0.09, 0.13, 0.18])
                with b.at(-0.28 + i * 0.56, y, 0.12): pr.rack(b, P, 0.5, hh - 0.01, 0.4)
                y += hh
    for (x, z, yw) in ((6.2, -2.6, 0.9), (11.0, -3.2, -0.5), (12.7, 2.8, -2.2)):
        with b.at(x, 0, z, yw): pr.worklight(b, P, 1.9)
    # monitor on a stand beside the chair, cable looms, flight cases
    with b.at(10.6, 0, -1.3, -0.9):
        b.rod(P['dark'], (0, 0, 0), (0, 1.3, 0), 0.02); b.cyl(P['dark'], 0, 0, 0, 0.25, 0.03, 10)
        with b.at(0, 1.3, 0.1, rx=0.2): pr.tv(b, P, 0.45, SCR(), uv=cell(2))
    for i in range(14):
        a = (b.rnd(6.8, 9.8), 1.0, -3.1); c = (b.rnd(7.2, 10), 1.0, 3.1) if i % 2 else (12.3, 1.0, b.rnd(-3, -0.3))
        m1 = (lerp(a[0], c[0], 0.3) + b.rnd(-0.5, 0.5), 0.012, lerp(a[2], c[2], 0.3)); m2 = (lerp(a[0], c[0], 0.7) + b.rnd(-0.5, 0.5), 0.012, lerp(a[2], c[2], 0.7))
        pts = [a, (a[0], 0.012, a[2] + 0.4), m1, ((m1[0] + m2[0]) / 2 + b.rnd(-0.4, 0.4), 0.012, (m1[2] + m2[2]) / 2), m2, (c[0] - (0.4 if not i % 2 else 0), 0.012, c[2] - (0.4 if i % 2 else 0)), c]
        b.tube(b.r.choice([P['rubber'], P['rubber'], P['grey'], P['blue']]), smooth(pts), 0.01, 4)
    for i in range(6): b.cable(P['rubber'], (6 + i * 0.3, H, -3.5 + i), (12.8, 2.5 + b.rnd(0, 1), 3.5 - i * 1.1), 0.8, 0.012, 12)
    for (x, z, yw) in ((5.8, -1.2, 0.2), (12.6, 0.4, 1.4), (10.6, 3.5, -0.3)):
        with b.at(x, 0, z, yw): b.on(P['black'], 0, 0, 0, 0.8, 0.5, 0.5, 0.02); b.box(P['steel'], 0, 0.25, 0, 0.82, 0.03, 0.52); b.box(P['steel'], 0, 0.5, 0, 0.82, 0.02, 0.52)
    with b.group('opschair'):
        lb = L('leather_black')
        b.cyl(P['steel'], 0, 0, 0, 0.3, 0.04, 16, 0.25); b.cyl(P['chrome'], 0, 0.04, 0, 0.05, 0.3, 10)
        b.rbox(lb, 0, 0.39, 0, 0.56, 0.12, 0.56, 0.05, 2)
        with b.at(0, 0.42, -0.28, rx=-0.3):
            b.rbox(lb, 0, 0.38, 0, 0.54, 0.8, 0.12, 0.05, 2); b.rbox(lb, 0, 0.9, 0.02, 0.3, 0.2, 0.1, 0.04, 2); b.box(P['steel'], 0, 0.4, -0.07, 0.1, 0.9, 0.03)
        for s in (-1, 1): b.rbox(lb, s * 0.34, 0.66, 0.02, 0.09, 0.06, 0.45, 0.02, 2); b.rod(P['chrome'], (s * 0.34, 0.4, -0.1), (s * 0.34, 0.64, -0.1), 0.015); b.rod(P['chrome'], (s * 0.25, 0.38, -0.1), (s * 0.34, 0.4, -0.1), 0.015)
    with b.group('leads'):
        for i in range(8): b.cable(b.r.choice([P['red'], P['white'], P['rubber'], P['blue']]), (0.1 * (i - 4) * 0.5, 0.95 - (i % 3) * 0.12, -0.05), (b.rnd(-0.8, 0.8), 0.01, -1.2 - b.rnd(0, 0.6)), 0.25, 0.005, 10, 3, 0.05)
    with b.group('mirrorframe'):
        g = T['gilt']; w, h, y0 = 0.9, 1.7, 0.35
        b.frame(g, w, h, 0.1, 0.08, 0, y0, -0.04, bev=0.025); b.frame(T['wood'], w + 0.2, h + 0.2, 0.04, 0.06, 0, y0 - 0.1, -0.05, bev=0.01)
        b.bx(T['wood'], -w / 2, y0, -0.06, w / 2, y0 + h, -0.03)
        for s in (-1, 1):
            for yy in (y0 - 0.05, y0 + h + 0.05): b.ball(g, s * (w / 2 + 0.05), yy, 0.04, 0.08, 10, 1, 0.5)
            for i in range(12): b.ball(g, s * (w / 2 + 0.05), y0 + 0.12 + i * 0.135, 0.045, 0.022, 6, 1.5, 0.6)
            b.box(T['wood'], s * (w / 2 + 0.2), 1.1, -0.03, 0.06, 2.2, 0.06, 0.01); b.box(T['wood'], s * (w / 2 + 0.2), 0.04, -0.03, 0.08, 0.08, 0.6, 0.01)
            b.ball(g, s * (w / 2 + 0.2), 2.24, -0.03, 0.05, 8); b.rod(g, (s * (w / 2 + 0.1), 1.3, -0.03), (s * (w / 2 + 0.2), 1.3, -0.03), 0.02)
        b.slab(g, [(-0.4, y0 + h + 0.1), (0.4, y0 + h + 0.1), (0.25, y0 + h + 0.2), (0.08, y0 + h + 0.24), (0, y0 + h + 0.34), (-0.08, y0 + h + 0.24), (-0.25, y0 + h + 0.2)], -0.03, 0.03)
    b.export('lafayette_wings')


def lerp(a, b, t): return a + (b - a) * t


def smooth(pts, k=4):
    P = [Vector(p) for p in pts]; P = [P[0]] + P + [P[-1]]; out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
        for j in range(k):
            t = j / k; v = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3); v.y = max(0.012, v.y); out.append(v)
    out.append(P[-2]); return out


if __name__ == '__main__':
    which = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if not which or 'main' in which: main_room()
    if not which or 'wings' in which: wings()
