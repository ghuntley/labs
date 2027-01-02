"""Hotel Lafayette: room 1313 (lafayette.glb), corridor, stairwell and operations room (lafayette_wings.glb)."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import props as pr
import clutter as cl

H = 4.2
WINS = [-3.0, 0.0, 3.0]; WW, WS, WT = 1.5, 0.55, 3.5
WELL = (-12.8, 5.5)
CHAIR = (10.0, 0.8)
VITALS = (11.0, 2.0, -2.3)


def mats():
    wax = M('candle', '#cfc6a8', 0.6, finish=dict(kind='organic', sss=0.6))
    return dict(wall=SURF('damask', 'damask', '#f4f2ee', finish=dict(weather=0.6)), trim=PAINT('trim_old', '#c8c0a8'), trim2=PAINT('trim_dark', '#8a8068'),
                dado=PAINT('dado', '#8a8068', 'panelling'), wax=wax,
                gilt=L('brass', 'gilt', rough=0.45), plaster=L('plaster_dirty'), peel=L('plaster_peeling'), ceil=L('plaster_dirty', 'ceil', tint='#8a8474'),
                floor=L('wood_floor', 'parquet', tint='#8a7058', rough=0.4), wood=L('wood_dark'), marble=L('marble_dark'), soot=M('soot', '#0a0908', 1),
                drape=CLOTH('drape', '#6a5641', 'velvet'),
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
        b.bx(T['dado'], a, 0.3, 0, c, 1.0, 0.012, skip='z')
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


def wear(b, Lw, h, holes, n):
    """Damp, cracks and scuffs on the clear stretches of a wall."""
    import random
    R = random.Random(int(Lw * 100) + len(b.g.v))
    done = 0
    for _ in range(n * 8):
        if done >= n: break
        s = R.uniform(0.8, 1.5); x = R.uniform(s / 2 + 0.1, Lw - s / 2 - 0.1)
        if any(abs(x - c) < w / 2 + s / 2 + 0.1 for c, w, *_ in holes): continue
        k = ['damp', 'crack', 'dirt', 'crack2', 'drip'][done % 5]; done += 1
        if k == 'dirt': decal(b, k, x, 0.65, 0.014, s, 0.65)
        else: decal(b, k, x, R.uniform(1.9, h - 1.3), 0.005, s, s * (1.4 if k == 'drip' else 1), roll=0 if k == 'drip' else R.uniform(-0.6, 0.6))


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
            b.cyl(T['gilt'], s * 0.17, 0.05, 0.16, 0.035, 0.02, 8); b.cyl(T['wax'], s * 0.17, 0.07, 0.16, 0.014, 0.1, 6)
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
                b.cyl(T['gilt'], c * R, yy, s * R, 0.04, 0.02, 8); b.cyl(T['wax'], c * R, yy + 0.02, s * R, 0.014, 0.1, 6)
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
    decal(b, 'soot', 0, 1.12, 0.452, 1.1, 0.3)
    for i in range(7): b.rod(L('metal_dark'), (-0.4 + i * 0.133, 0.08, 0.3), (-0.4 + i * 0.133, 0.3, 0.36), 0.012)
    b.rod(L('metal_dark'), (-0.45, 0.25, 0.35), (0.45, 0.25, 0.35), 0.015)
    for i in range(3): b.rod(T['soot'], (-0.3, 0.12 + i * 0.03, 0.12 + i * 0.07), (0.3, 0.14, 0.15 + i * 0.05), 0.05, 7, True)
    # overmantel mirror
    b.bx(W, -0.95, 1.38, 0, 0.95, 3.3, 0.12, 0.01)
    b.panel(L('marble_dark', 'overmantel', tint='#2a2622', rough=0.5), 0, 2.35, 0.125, 1.5, 1.6)
    b.frame(T['gilt'], 1.1, 1.2, 0.02, 0.02, 0, 1.75, 0.125, bev=0)
    b.frame(T['gilt'], 1.5, 1.6, 0.08, 0.06, 0, 1.55, 0.12, bev=0.02)
    b.slab(T['gilt'], [(-0.6, 3.3), (0.6, 3.3), (0.3, 3.45), (0, 3.6), (-0.3, 3.45)], 0.02, 0.1)
    for s in (-1, 1):
        b.lathe(T['gilt'], [(0.001, 0), (0.06, 0), (0.02, 0.05), (0.015, 0.25), (0.04, 0.3), (0.001, 0.31)], s * 0.8, 1.38, 0.35, 10)
        b.cyl(T['wax'], s * 0.8, 1.68, 0.35, 0.015, 0.15, 6)
    b.box(W, 0, 1.52, 0.3, 0.3, 0.28, 0.14, 0.02)
    with b.at(0, 1.53, 0.37, rx=PI / 2): b.cyl(T['wax'], 0, 0, 0, 0.09, 0.01, 16)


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
    b = B(13, micro=0.006, least=0.07); T = mats(); P = pr.pal(); glow = E('candle', '#ffc27a', 6)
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
            for i in range(3):
                xx = b.rnd(1, Lw - 1)
                if not any(abs(xx - cc) < w / 2 + 0.7 for cc, w, *_ in holes): stain(b, xx, H - 1.2, 0.004, 1.4, 1.8, 1)
            wear(b, Lw, H, holes + ([(4.5, 2.6, 0, 4)] if k == 'w' else [(3.4, 1.6, 0, 4)] if k == 's' else [(1.9, 1.8, 0, 4)] if k == 'e' else []), 3)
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
    b.flat(SURF('rug', 'rug'), 0, 0.012, -0.5, 5.2, 3.8)
    edge = M('rugedge', '#3a2a26', 1); b.bx(edge, -2.6, 0, -2.4, 2.6, 0.0115, 1.4, skip='yY')
    with b.extra(2), b.plain():  # fringe on the short ends
        fr = M('fringe', '#8a7e68', 1)
        for s in (-1, 1):
            for i in range(70):
                z = -2.38 + i * 0.054; L_ = 0.06 + 0.03 * ((i * 7) % 5) / 5
                b.flat(fr, s * (2.6 + L_ / 2), 0.005, z, L_, 0.022, None, ((i * 13) % 7 - 3) * 0.04)
    # sideboard, side chairs, console
    with b.at(1.6, 0, 3.7, PI):
        pr.cabinet(b, T['wood'], T['gilt'], 1.8, 0.9, 0.5, 1, 3); b.box(T['marble'], 0, 0.92, 0, 1.86, 0.04, 0.54, 0.01)
        b.lathe(M('vase', '#2c4a44', 0.2), [(0.001, 0), (0.08, 0), (0.14, 0.15), (0.07, 0.35), (0.09, 0.42), (0.07, 0.42), (0.001, 0.3)], 0.5, 0.94, 0, 14)
        with b.at(-0.4, 0.94, 0): pr.stack(b, P, 4, mats=pr.book_mats())
    for (x, z, yw) in ((4.6, 3.0, -PI / 2 - 0.2), (4.55, -1.6, -PI / 2 + 0.3), (-4.5, 2.4, PI / 2)):
        with b.at(x, 0, z, yw): pr.wood_chair(b, T['wood'], T['drape'])
    # fallen plaster and dust
    for (x, z) in ((-4.3, -3.5), (4.5, 3.6), (-0.8, 3.6)):
        with b.at(x, 0, z): pr.rubble(b, T['plaster'], 10, 0.35, 0.06)
        floor_stain(b, x, 0.004, z, 1.6, 3)
    floor_decal(b, 'scorch', -4.3, 0.043, -0.5, 1.1, 1.6); floor_decal(b, 'dirt', -3, 0.004, 3.3, 1.8); floor_decal(b, 'dirt', 4.3, 0.004, 1, 1.6, yaw=1)
    floor_decal(b, 'damp', 0.3, 0.004, -3.2, 1.8); floor_decal(b, 'dirt', 3.8, 0.004, -3.4, 1.5, yaw=2)
    for i, (x, z) in enumerate(((-3.75, -3), (3.75, 1), (-1.25, 3), (1.25, -3))): ceil_decal(b, 'damp' if i % 2 else 'crack', x, H - 0.004, z, 1.7, 1.3, i)
    # Dressing kept to the edges of the room: other acts stage scenes here.
    S = cl.Scatter(b, 'lafayette', 13, 1.0).block(-4.0, -3.3, 4.0, 3.3).block(-4.2, 2.6, -1.8, 4).block(4, 0, 5, 2)
    with b.extra(2):
        S.fill('hotel', 22, x0 + 0.06, z0 + 0.06, x1 - 0.06, z1 - 0.06, edge=0.5)
        S.fill([('candlestick', 2), ('vase', 1), ('candle', 1)], 2, 1.45, 3.6, 1.85, 3.85, 0.94, loose=True)
        S.put('frame_', -4.85, 0, -2.6, PI / 2); S.put('frame_', 3.4, 0, 3.85, PI)
        S.put('candle', -4.6, 1.38, -0.05); S.put('vase', -4.62, 1.38, -0.98)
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
def rig(b, P, w, seed, gap=None):
    """Trestle table crowded with monitors and rack gear. Top at 1.0 m."""
    pr.table(b, P['worn'], P['dark'], w, 0.85, 1.0)
    b.box(P['worn'], 0, 0.3, 0, w - 0.1, 0.03, 0.7)
    x = -w / 2 + 0.3; i = seed
    while x < w / 2 - 0.25:
        k = b.rnd()
        if gap is not None and abs(x - gap) < 0.65: pass
        elif k < 0.55:
            with b.at(x, 1.0, 0.05, b.rnd(-0.15, 0.15)):
                pr.crt(b, P, 0.42, SCR(0.9), b.r.choice([P['beige'], P['black'], P['grey']]), cell(i % 8))
                if b.rnd() < 0.5:
                    with b.at(0, 0.41, -0.02): pr.tv(b, P, 0.36, SCR(0.9), uv=cell((i + 3) % 8))
            with b.at(x, 1.0, 0.3, b.rnd(-0.1, 0.1)): pr.keyboard(b, P)
        elif k < 0.8:
            y = 1.0
            for j in range(b.r.randint(2, 5)):
                hh = b.r.choice([0.06, 0.09, 0.13])
                with b.at(x, y, 0.05, b.rnd(-0.05, 0.05)): pr.rack(b, P, 0.48, hh, 0.4, b.r.choice([P['dark'], P['grey']]), b.rnd() < 0.5)
                y += hh
            with b.at(x, y, 0.15): pr.tv(b, P, 0.3, SCR(0.9), uv=cell((i + 5) % 8))
        else:
            with b.at(x, 1.0, 0.1): pr.mixer(b, P, 0.5)
        with b.at(x, 0.315, 0, b.rnd(-0.2, 0.2)):
            if b.rnd() < 0.6: pr.tower(b, P, b.r.choice([P['beige'], P['black']]))
            else: pr.rack(b, P, 0.45, 0.2, 0.4)
        for j in range(3): b.cable(b.r.choice([P['rubber'], P['rubber'], P['red'], P['blue'], P['grey']]), (x + b.rnd(-0.2, 0.2), 1.1, -0.3), (x + b.rnd(-0.6, 0.6), 0.02, b.rnd(0.3, 1.2)), 0.3, 0.008, 8, 4, 0.08)
        x += 0.58; i += 1


def stairwell(b, T, glow, ch):
    cx, cz = WELL
    hx, hz, fw, fl, n = 0.85, 1.6, 1.35, 3.6, 7   # half extents of the well, flight width, storey height
    D = fl * n
    sx0, sx1, sz0, sz1 = cx - hx - fw, cx + hx + fw, cz - hz - fw, cz + hz + fw
    chk = SURF('checker', 'checker', '#8a8c84')
    tread = L('marble', 'tread', tint='#a8a294'); iron = L('metal_dark'); rail = T['wood']
    wall = L('plaster_peeling', 'stairwall', tint='#6f7a70')
    def tiles(x0, z0, x1, z1, y):
        s = 1.0
        b.quad(chk, (x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0), (x0 / s, -z1 / s, x1 / s, -z0 / s))
    b.room(wall, sx0, sz0, sx1, sz1, D + 8, {'e': [(5.5, 2.6, D, D + ch)]}, y=-D, ceil=T['ceil'])
    b.room(T['plaster'], sx1, 4.2, -9, 6.8, ch, skip='we', ceil=T['ceil'])
    tiles(sx0, sz0, sx1, sz1, -D)
    b.bx(T['trim2'], cx - hx * 0.8, -D, cz - hz * 0.8, cx + hx * 0.8, -D + 0.01, cz + hz * 0.8, skip='y')
    tiles(cx - hx * 0.7, cz - hz * 0.74, cx + hx * 0.7, cz + hz * 0.74, -D + 0.02)

    def landing(x0, z0, x1, z1, y):
        b.bx(T['trim2'], x0, y - 0.22, z0, x1, y - 0.005, z1, skip='Y'); tiles(x0, z0, x1, z1, y)

    def balustrade(a, c, fine=True):
        a, c = Vector(a), Vector(c); up = Vector((0, 0.95, 0))
        b.rod(rail, a + up, c + up, 0.045, 6)
        b.rod(iron, a + Vector((0, 0.12, 0)), c + Vector((0, 0.12, 0)), 0.015, 4)
        cnt = max(2, int((c - a).length / (0.16 if fine else 0.4)))
        for i in range(cnt + 1):
            p = a.lerp(c, i / cnt)
            b.rod(iron, p, p + up, 0.012, 4)
            if fine and i < cnt and i % 2 == 0:
                q = a.lerp(c, (i + 1) / cnt); m = (p + q) / 2 + Vector((0, 0.5, 0))
                b.tube(iron, [p + Vector((0, 0.3, 0)), m + Vector((0, 0.25, 0)), q + Vector((0, 0.3, 0))], 0.01, 3)

    def flight(a, c, side, fine):
        """Steps descending from a to c along the well edge; `side` points out to the wall."""
        a, c, side = Vector(a), Vector(c), Vector(side)
        cnt = 12 if fine else 8
        for i in range(cnt):
            p0, p1 = a.lerp(c, i / cnt), a.lerp(c, (i + 1) / cnt); o = p1 + side * fw
            b.bx(tread, p0.x, p1.y - 0.2, p0.z, o.x, p1.y, o.z, skip='y')
            if f < 2:  # nosing
                e0 = p1 + (p1 - a).normalized() * 0.03; b.bx(tread, p1.x - (p1.x - e0.x) * 2, p1.y - 0.04, p1.z - (p1.z - e0.z) * 2, o.x + (e0.x - p1.x), p1.y + 0.004, o.z + (e0.z - p1.z), skip='y')
        # stringer under the open edge
        q = [a + Vector((0, 0.05, 0)), c + Vector((0, 0.05, 0)), c - Vector((0, 0.45, 0)), a - Vector((0, 0.45, 0))]
        b.add(T['trim2'], q, [(0, 1, 2, 3), (3, 2, 1, 0)])
        r = [a - Vector((0, 0.4, 0)), c - Vector((0, 0.4, 0)), c + side * fw - Vector((0, 0.4, 0)), a + side * fw - Vector((0, 0.4, 0))]
        b.add(T['trim2'], r, [(0, 1, 2, 3), (3, 2, 1, 0)])
        balustrade(a, c, fine)

    E_, W_, S_, N_ = cx + hx, cx - hx, cz + hz, cz - hz
    landing(E_, sz0, -9, sz1, 0)
    balustrade((E_, 0, N_), (E_, 0, S_))
    landing(sx0, S_, E_, sz1, 0)
    balustrade((W_, 0, S_), (E_, 0, S_))
    for f in range(n):
        y = -f * fl; fine = f < 3; last = f == n - 1
        # down the west side, across the north landing, down the east side
        flight((W_, y, S_), (W_, y - fl / 2, N_), (-1, 0, 0), fine)
        landing(sx0, sz0, sx1, N_, y - fl / 2); balustrade((W_, y - fl / 2, N_), (E_, y - fl / 2, N_), fine)
        flight((E_, y - fl / 2, N_), (E_, y - fl, S_), (1, 0, 0), fine)
        if not last:
            landing(sx0, S_, sx1, sz1, y - fl); balustrade((W_, y - fl, S_), (E_, y - fl, S_), fine)
        for (x, z, yy, yw) in ((cx, sz0, y - fl / 2, 0), (cx, sz1, y - fl, PI)):
            with b.at(x, yy, z, yw):
                b.bx(T['wood'], -0.55, 0, 0, 0.55, 2.3, 0.05)
                if fine:
                    b.frame(T['trim'], 1.1, 2.3, 0.1, 0.06, bottom=False)
                    decal(b, 'drip', -1.3, 2.4, 0.006, 1.4, 2.2); decal(b, 'crack' if f % 2 else 'damp', 1.4, 1.1, 0.006, 1.2)
                    sconce(b, T, 1.3, 2.0, glow)
                else: b.ball(glow, 1.3, 2.1, 0.15, 0.06, 6)
    b.flat(E('skylight', '#9fc4d0', 1.5), cx, 7.98, cz, 3.0, 4.5, down=True)
    for i in range(5): b.box(iron, cx - 1.5 + i * 0.75, 7.95, cz, 0.05, 0.05, 4.5)
    for i in range(7): b.box(iron, cx, 7.95, cz - 2.25 + i * 0.75, 3.05, 0.05, 0.05)
    for (x, z, yw) in ((sx0, cz, PI / 2), (sx1, sz0 + 0.7, -PI / 2)):
        with b.at(x, 0, z, yw): decal(b, 'drip', 0, 5, 0.006, 2.5 if yw > 0 else 1.2, 4); decal(b, 'crack2', 0, 1.6, 0.006, 1.6 if yw > 0 else 1.0)
    floor_decal(b, 'dirt', -10, 0.004, 5.5, 1.8); floor_decal(b, 'crack', -13, 0.004, sz1 - 0.7, 1.2)
    S = cl.Scatter(b, 'lafayette', 5)
    with b.extra(2): S.fill('ruin', 10, sx0 + 0.05, sz1 - 1.2, -9.1, sz1 - 0.05, edge=0.4); S.fill('ruin', 4, -11.8, sz0 + 0.05, -10.7, sz0 + 1.2)


def wings():
    b = B(29, micro=0.006, least=0.1); b.minbev = 0.06; T = mats(); P = pr.pal(); glow = E('candle', '#ffc27a', 6)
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
    b.flat(SURF('runner', 'runner'), -1.5, 0.01, 5.5, 15, 1.3, (0, 0, 15 / 1.3, 1))
    b.bx(M('rugedge', '#3a2a26', 1), -9, 0, 4.85, 6, 0.0095, 6.15, skip='yY')
    with b.at(-9, 0, 4.2): wear(b, 16, ch, [(6, 1.6, 0, 3)], 6)
    with b.at(7, 0, 6.8, PI): wear(b, 16, ch, [(x, 1.4, 0, 3) for x in (3, 8, 13)], 6)
    for i, x in enumerate((-6, -0.5, 4)): ceil_decal(b, 'damp' if i != 1 else 'crack2', x, ch - 0.004, 5.5, 1.8, 1.6, i * 2)
    for x in (-7.5, -4.5, -1.5, 1.5, 4.5): b.bx(T['trim'], x - 0.08, ch - 0.1, 4.2, x + 0.08, ch, 6.8, skip='Y')
    S = cl.Scatter(b, 'lafayette', 29, 0.8).path([(-9, 5.5), (7, 5.5)], 0.75).block(-4, 4.2, -2, 5)
    with b.extra(2): S.fill('hotel', 18, -8.9, 4.26, 6.94, 6.74, edge=0.3)
    # ---- stairwell: flights wind down around a tall rectangular well, checkerboard landings at each floor
    with b.group('stairwell'):
        stairwell(b, T, glow, ch)

    # ---- operations room
    with b.group('opsroom'):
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
                wear(b, Lw, H, holes, 3)
        b.quad(T['floor'], (x0, 0, z1), (x1, 0, z1), (x1, 0, z0), (x0, 0, z0)); b.quad(T['ceil'], (x0, H, z0), (x1, H, z0), (x1, H, z1), (x0, H, z1))
        Q = dict(P, red=P['rubber'], blue=P['grey'], beige=L('plastic_beige', 'oldbeige', tint='#8a8676'), white=P['grey'])
        with b.at(8.2, 0, -3.4): rig(b, Q, 3.6, 0, -0.6)
        with b.at(12.6, 0, -1.6, -PI / 2): rig(b, Q, 3.0, 3)
        with b.at(8.6, 0, 3.4, PI): rig(b, Q, 3.2, 5)
        # Apoc's station: a large monitor whose picture the view draws.
        with b.at(7.6, 1.0, -3.25):
            b.bx(P['dark'], -0.36, 0, -0.5, 0.36, 0.62, 0.0, 0.02)
            with b.at(0, 0, 0.17): pr.keyboard(b, Q, P['black'])
        # telephone exchange: an open frame of relays and patch cords
        with b.at(11.6, 0, 3.5, PI):
            for x in (-0.6, 0, 0.6): b.on(P['dark'], x, 0, 0, 0.05, 2.1, 0.5)
            b.on(P['dark'], 0, 2.1, 0, 1.25, 0.05, 0.5); b.on(P['dark'], 0, 0, 0, 1.25, 0.1, 0.5)
            for i in range(2):
                y = 0.15
                while y < 1.95:
                    hh = b.r.choice([0.09, 0.13, 0.18])
                    with b.at(-0.3 + i * 0.6, y, 0.02): pr.rack(b, Q, 0.5, hh - 0.01, 0.4, P['dark'], b.rnd() < 0.4)
                    y += hh
            for i in range(10): b.cable(b.r.choice([P['rubber'], P['grey'], P['red']]), (b.rnd(-0.5, 0.5), b.rnd(1.0, 1.9), 0.24), (b.rnd(-0.5, 0.5), b.rnd(0.4, 1.4), 0.24), 0.25, 0.006, 8, 3)
        # panelled backdrop behind the chair, with a hanging loom
        with b.at(12.9, 0, 1.6, -PI / 2):
            b.on(P['worn'], 0, 0, 0, 1.8, 0.9, 0.5)
            with b.at(-0.4, 0.9, 0): pr.rotary_phone(b, Q)
            with b.at(0.4, 0.9, 0): pr.rack(b, Q, 0.5, 0.2, 0.35, P['dark'])
            with b.at(0.4, 1.1, 0.1): pr.tv(b, Q, 0.4, SCR(0.9), uv=cell(6))
            for i in range(8):
                x = -0.8 + i * 0.2; b.tube(P['rubber'], smooth([(x, 3.6, -0.25), (x + 0.1, 2.6, -0.2), (x - 0.05, 1.6, -0.22), (x * 0.6, 0.92, -0.1)], 3), 0.012, 4)
        for (x, z, yw) in ((6.2, -2.6, 0.9), (11.2, -3.3, -0.6), (6.0, 3.2, 2.2)):
            with b.at(x, 0, z, yw): pr.worklight(b, P, 2.1, E('work', '#d8f0f0', 2.2))
        # vitals monitor on a stand beside the chair; its picture is drawn by the view
        vx, vz, vy = VITALS
        with b.at(vx, 0, vz, vy):
            b.rod(P['dark'], (0, 0, -0.15), (0, 1.25, -0.15), 0.02); b.cyl(P['dark'], 0, 0, -0.15, 0.25, 0.03, 10)
            b.bx(P['dark'], -0.25, 1.2, -0.4, 0.25, 1.6, 0.0, 0.015)
        # coils and a loom rising behind the chair
        cx, cz = CHAIR
        with b.at(cx + 1.1, 0, cz + 0.55, -PI / 2):
            b.rod(P['steel'], (0, 0, 0), (0, 2.2, 0), 0.018); b.cyl(P['dark'], 0, 0, 0, 0.22, 0.03, 10)
            b.rod(P['steel'], (-0.3, 2.1, 0), (0.3, 2.1, 0), 0.012)
            for s in (-1, 1):
                b.tube(L('copper'), [(s * 0.25 + math.cos(i * 0.6) * 0.06, 1.5 + i * 0.008, math.sin(i * 0.6) * 0.06) for i in range(60)], 0.008, 4)
                b.rod(P['steel'], (s * 0.25, 1.98, 0), (s * 0.25, 2.1, 0), 0.006)
            b.on(P['dark'], 0, 0.9, 0.08, 0.3, 0.2, 0.15)
        for i in range(14):
            a = (b.rnd(6.8, 9.8), 1.0, -3.1); c = (b.rnd(7.2, 10), 1.0, 3.1) if i % 2 else (12.3, 1.0, b.rnd(-3, -0.3))
            m1 = (lerp(a[0], c[0], 0.3) + b.rnd(-0.5, 0.5), 0.012, lerp(a[2], c[2], 0.3)); m2 = (lerp(a[0], c[0], 0.7) + b.rnd(-0.5, 0.5), 0.012, lerp(a[2], c[2], 0.7))
            pts = [a, (a[0], 0.012, a[2] + 0.4), m1, ((m1[0] + m2[0]) / 2 + b.rnd(-0.4, 0.4), 0.012, (m1[2] + m2[2]) / 2), m2, (c[0] - (0.4 if not i % 2 else 0), 0.012, c[2] - (0.4 if i % 2 else 0)), c]
            b.tube(b.r.choice([P['rubber'], P['rubber'], P['grey']]), smooth(pts), 0.01, 4)
        for i in range(8): b.cable(P['rubber'], (5.3, 2.6 + b.rnd(0, 1.2), -3.5 + i * 0.9), (13.1, 2.6 + b.rnd(0, 1.2), 3.5 - i * 0.8), 0.5, 0.012, 12)
        for (x, z, yw) in ((5.8, -1.2, 0.2), (10.6, 3.5, -0.3)):
            with b.at(x, 0, z, yw): b.on(P['black'], 0, 0, 0, 0.8, 0.5, 0.5, 0.02); b.box(P['steel'], 0, 0.25, 0, 0.82, 0.03, 0.52); b.box(P['steel'], 0, 0.5, 0, 0.82, 0.02, 0.52)
        for i, (x, z) in enumerate(((7, 0.5), (11.5, 0.2), (8.5, -2.4), (6, 2.4), (11, -3))): floor_decal(b, ['dirt', 'damp', 'dirt', 'soot', 'oil'][i], x, 0.004, z, 1.8, yaw=i * 1.3)
        for i, (x, z) in enumerate(((7, -2), (11.5, 1.5), (8, 2.5))): ceil_decal(b, 'damp' if i else 'crack2', x, H - 0.004, z, 2.2, yaw=i)
        S = cl.Scatter(b, 'lafayette', 31, 1.0).block(7, -2, 11.8, 2.6).block(5.2, 0, 7, 2).block(5.3, -1.7, 6.3, -0.7).block(10.1, 3, 11.1, 4)
        with b.extra(2):
            S.fill('tech', 20, x0 + 0.06, z0 + 0.06, x1 - 0.06, z1 - 0.06, edge=0.8)
            S.fill([('coil', 2), ('case', 1), ('gear', 1)], 5, 10.2, -3.9, 12, -2.6)
    with b.group('opschair'):
        lb = L('leather_black', 'opslea', tint='#3a2c24')
        b.cyl(P['steel'], 0, 0, 0, 0.3, 0.04, 16, 0.25); b.cyl(P['chrome'], 0, 0.04, 0, 0.05, 0.3, 10)
        b.rbox(lb, 0, 0.39, 0, 0.56, 0.12, 0.56, 0.05, 2)
        with b.at(0, 0.42, -0.24, rx=-0.14):
            b.rbox(lb, 0, 0.36, 0, 0.52, 0.74, 0.1, 0.05, 2); b.box(P['steel'], 0, 0.4, -0.06, 0.1, 1.0, 0.03)
            b.rbox(lb, 0, 0.86, 0.0, 0.26, 0.16, 0.08, 0.04, 2)
        for s in (-1, 1): b.rbox(lb, s * 0.33, 0.64, 0.0, 0.08, 0.05, 0.42, 0.02, 2); b.rod(P['chrome'], (s * 0.33, 0.4, -0.1), (s * 0.33, 0.62, -0.1), 0.015); b.rod(P['chrome'], (s * 0.25, 0.38, -0.1), (s * 0.33, 0.4, -0.1), 0.015)
    with b.group('leads'):
        # Electrode leads from behind the neck, down the chair back to the floor.
        for i in range(6):
            s = -1 if i % 2 else 1; k = i // 2
            pts = [(s * (0.03 + k * 0.02), 1.1 - k * 0.04, -0.17), (s * (0.1 + k * 0.04), 1.0 - k * 0.05, -0.3), (s * (0.14 + k * 0.05), 0.8, -0.42), (s * (0.2 + k * 0.06), 0.4, -0.55 - k * 0.05), (s * (0.3 + k * 0.12), 0.012, -0.75 - b.rnd(0, 0.3))]
            b.tube([P['rubber'], P['grey'], P['red']][i % 3], smooth(pts, 4), 0.004, 4)
    with b.group('mirrorframe'):
        g = L('brass', 'oldgilt', tint='#8a7040', rough=0.5); w, h, y0 = 0.9, 1.7, 0.35
        b.frame(g, w, h, 0.03, 0.05, 0, y0, -0.02, bev=0); b.frame(g, w + 0.06, h + 0.06, 0.08, 0.09, 0, y0 - 0.03, -0.04, bev=0.03)
        b.frame(T['wood'], w + 0.22, h + 0.22, 0.04, 0.06, 0, y0 - 0.11, -0.05, bev=0.01)
        b.bx(T['wood'], -w / 2, y0, -0.06, w / 2, y0 + h, -0.03)
        for s in (-1, 1):
            for yy in (y0 - 0.07, y0 + h + 0.07):
                b.ball(g, s * (w / 2 + 0.07), yy, 0.05, 0.07, 12, 1, 0.5); b.ball(g, s * (w / 2 + 0.07), yy, 0.08, 0.03, 8, 1, 0.6)
                b.rod(g, (s * (w / 2 + 0.07), y0, 0.05), (s * (w / 2 + 0.07), y0 + h, 0.05), 0.022, 10)
            for i in range(34): b.ball(g, s * (w / 2 + 0.07), y0 + 0.03 + i * 0.05, 0.066, 0.014, 8, 1.3, 0.7)
            b.box(T['wood'], s * (w / 2 + 0.21), 1.1, -0.03, 0.06, 2.2, 0.06, 0.01); b.box(T['wood'], s * (w / 2 + 0.21), 0.04, -0.03, 0.08, 0.08, 0.5, 0.01)
            b.ball(g, s * (w / 2 + 0.21), 2.24, -0.03, 0.05, 8); b.rod(g, (s * (w / 2 + 0.12), 1.3, -0.03), (s * (w / 2 + 0.21), 1.3, -0.03), 0.02)
        for yy in (y0 - 0.07, y0 + h + 0.07):
            b.rod(g, (-w / 2, yy, 0.05), (w / 2, yy, 0.05), 0.022, 10)
        b.slab(g, [(-0.4, y0 + h + 0.11), (0.4, y0 + h + 0.11), (0.25, y0 + h + 0.2), (0.08, y0 + h + 0.24), (0, y0 + h + 0.34), (-0.08, y0 + h + 0.24), (-0.25, y0 + h + 0.2)], -0.03, 0.03)
        b.ball(g, 0, y0 + h + 0.2, 0.04, 0.07, 10, 1, 0.5)
    # the small case Morpheus keeps the pills in
    with b.group('pillcase'):
        b.rbox(P['dark'], 0, 0.012, 0, 0.12, 0.024, 0.08, 0.008, 2)
        with b.group('pillcase_lid', (0, 0.024, -0.04), parent='pillcase'):
            b.rbox(P['dark'], 0, 0.006, 0.04, 0.12, 0.012, 0.08, 0.005, 2)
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
