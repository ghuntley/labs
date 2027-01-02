# Gardens and Freeside: the clinic courtyard, Topkapı, Rue Jules Verne, the roof meadow, Vingtième Siècle and the cells.
from tk import *
from orbitkit import *
import orbitkit as ok, orbitart as oa, orbitgeo as og, orbitflora
from orbitkit2 import swag, tied, railrun, deco_lamp, lux, ribbon, pad, sub, festoon


def mosque(s, x, z, k=1.0, c='#1c2030'):
    m = far(c, 1.0)
    with s.at(x, 0, z, sc=k):
        s.cb(m, 0, -10, 0, 50, 30, 50, 0); s.cyl(m, 0, 20, 0, 16, 6, 20); s.add(m, sphere(15, 20, 10, 0.8, t0=0), T(0, 26, 0))
        for sx in (-1, 1):
            s.add(m, sphere(10, 14, 8, 0.8, t0=0), T(sx * 16, 20, 0))
            for sz in (-1, 1):
                px, pz = sx * 30, sz * 30; s.cyl(m, px, -10, pz, 1.8, 62, 10, r2=1.4); s.cyl(m, px, 52, pz, 1.6, 12, 10, r2=0.05)
                for y in (30, 42): s.cyl(m, px, y, pz, 2.6, 1.5, 10); s.cyl(glow('#ffc080', 1.2, z=1.0), px, y + 1.5, pz, 2.5, 0.5, 10, caps='')
        for i in range(12):
            a = i * TAU / 12; s.cb(glow('#ffc080', 1.0, z=1.0), math.cos(a) * 16.1, 21.5, math.sin(a) * 16.1, 1.5, 3, 1.5, 0)


def kiosk(s, x, z, ry, w=8, d=6, h=4.5):
    """An Ottoman pavilion: arcaded front, broad eaves, lead dome."""
    st = Mat('ashlar', '#b8b4b0'); lead = Mat('sheet', '#6a707c', r=0.5)
    with s.at(x, 0, z, ry):
        s.box(st, -w / 2, 0, -d, w / 2, h, -1.5, 0, skip='y'); s.box(st, -w / 2 - 0.3, 0, -d, w / 2 + 0.3, 0.5, 0.3, 0.02, skip='y')
        n = 4; bw = w / n
        for i in range(n + 1): s.column(Mat('marble', '#c8c8c8', mode='std'), -w / 2 + i * bw, 0, 0.13, 3.0, y=0.5, n=10)
        for i in range(n):
            cx = -w / 2 + (i + 0.5) * bw
            with s.at(0, 0.5, 0): s.archway(st, cx, bw - 0.3, 2.9, 0.3, 0.15, 0, pointed=True, top=h - 0.5 + 0.3)
            s.panel(art.M('iznik', '#a0a0b0'), cx, 2.2, -1.48, bw - 0.2, 3.2)
            s.panel(lampglow('#ffb060', 2.2) if i % 2 else Mat('plain', '#141820', 0.3), cx, 2.0, -1.46, 0.8, 1.5)
        s.box(st, -w / 2, h + 0.3, -d, w / 2, h + 0.6, 0.15, 0, skip='y')
        e = 1.3; y0 = h + 0.5
        V = [(-w / 2 - e, y0, e), (w / 2 + e, y0, e), (w / 2 + e, y0, -d - e), (-w / 2 - e, y0, -d - e), (-w / 4, y0 + 1.6, -d / 4), (w / 4, y0 + 1.6, -d / 4), (w / 4, y0 + 1.6, -d * 0.75), (-w / 4, y0 + 1.6, -d * 0.75)]
        s.mesh(lead, V, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], 10); s.ceil(wood('#5a4030'), -w / 2 - e, -d - e, w / 2 + e, e, y0)
        r = min(w, d) * 0.36; s.cyl(st, 0, y0 + 1.2, -d / 2, r, 1.2, 16, caps=''); s.add(lead, sphere(r * 1.05, 20, 8, 0.75, t0=0), T(0, y0 + 2.4, -d / 2))
        s.cyl(gold(), 0, y0 + 2.4 + r * 0.75, -d / 2, 0.08, 1.4, 6, r2=0.02)


def shore(s, pond, n, kinds, k=(0.35, 0.6), tint=None, out=0.15):
    """Stones set around a rectangular pond to hide its corners."""
    R = s.R; x0, z0, x1, z1 = pond; per = 2 * ((x1 - x0) + (z1 - z0))
    for i in range(n):
        t = (i + R.uniform(-0.3, 0.3)) / n * per; w, d = x1 - x0, z1 - z0
        if t < w: x, z, nx, nz = x0 + t, z0, 0, -1
        elif t < w + d: x, z, nx, nz = x1, z0 + t - w, 1, 0
        elif t < 2 * w + d: x, z, nx, nz = x1 - (t - w - d), z1, 0, 1
        else: x, z, nx, nz = x0, z1 - (t - 2 * w - d), -1, 0
        o = dict(tint=tint) if tint else {}
        s.put(R.choice(kinds), x + nx * out, -0.12, z + nz * out, R.uniform(0, 6), R.uniform(*k), **o)


@world('garden')
def garden(s):
    R = s.R; tk = s.v == 'topkapi'; s.sound('wind' if tk else 'garden', 'istanbul' if tk else 'calm'); s['open'] = False
    s['camAreas'] = [[-13, -17, 13, 13]]
    s.outdoor(7, (-14, 0, -18, 14, 6, 14), 0.4, 1.5); s.subdiv = 2.5
    pond = (-3.9, -3.9, 3.9, 0.9)
    if tk:
        s.hdri('dawn', 0.8, face=(-0.4, 0, -1), sun=False, tint='#a8b4e0', sat=0.6, showk=0.45)
        s.sun((-0.5, 0.45, -0.6), '#a0b0e0', 0.7)
        s.mood('night', env='dusk', fog=('#26304a', 0.006, 0.8), skyFog=0.6, rim=['#a0b8ff', 0.2], vol=dict(d=0.008, far=60), refl=-0.1, reflK=0.8,
               grade=dict(sat=0.85, bloom=0.08, contrast=1.1, gain=[0.95, 1, 1.1], streak=0.08))
        s.xk = 0.7
        g = oa.tile('ob_turf', '#a8a8a0')
        def tcol(x, z):
            t = np.clip((noise2(x * 0.15, z * 0.15, 4) - 0.35) / 0.3, 0, 1)[:, None]; return A((0.7, 0.72, 0.62)) * (1 - t) + A((1.05, 1.1, 1.2)) * t
        ground(s, g, -17, -21, 17, 17, [pond], 1.0, tcol)
        with s.mode(lmk=0.1): s.floorcut(g, -80, -80, 80, 80, [(-17, -21, 17, 17)], -0.01)
        # cold octagonal flagstones
        fl = Mat('concrete', '#6a6866', r=0.6); oc = 0.3
        for (za, zb) in ((1.6, 16), (-19.5, -4.6)):
            s.floor(Mat('gravel', '#4a4a4c'), -1.35, za, 1.35, zb, 0.008)
            for j, z in enumerate(np.arange(za + oc, zb - oc * 0.5, oc * 2)):
                for i in (-1.5, -0.5, 0.5, 1.5):
                    p = circle(oc * 1.06, 8, i * oc * 2, z, PI / 8); s.slab(fl.k(R.uniform(0.75, 1.1)), p, 0.03 + R.uniform(0, 0.01), 0, caps='t')
        st = Mat('byz', '#a8a8b0'); ash = Mat('ashlar', '#a0a0a8')
        for (x, z, ry, L_) in ((0, -20, S_, 32), (0, 16, N_, 32), (-16, -2, E_, 36), (16, -2, W_, 36)):
            with s.at(x, 0, z, ry):
                s.box(st, -L_ / 2 - 1, 0, -1, L_ / 2 + 1, 3.6, 0, 0, skip='y')
                s.box(ash, -L_ / 2 - 1, 3.6, -1.1, L_ / 2 + 1, 3.8, 0.12, 0.02)
                for i in range(int(L_ / 2)): s.ext(st, [(-0.55, 0), (0.55, 0), (0.55, 0.5), (0, 0.95), (-0.55, 0.5)], 0.5, -L_ / 2 + 1 + i * 2, 3.8, -0.6)
                for i in range(int(L_ / 6)): s.cb(ash, -L_ / 2 + 3 + i * 6, 0, 0.2, 0.7, 3.6, 0.4, 0.03)
                for i in range(4): s.put('ob_ivy', R.uniform(-L_ / 2 + 3, L_ / 2 - 3), 0, 0.02, 0, 1.0, tint='#a0a090')
        # the Gate of Salutation: twin towers with conical caps
        with s.at(0, 0, -20):
            s.box(ash, -4, 0, -3, 4, 8, 0.3, 0, skip='y')
            for i in range(6): s.ext(ash, [(-0.45, 0), (0.45, 0), (0.45, 0.5), (0, 0.9), (-0.45, 0.5)], 0.5, -3.4 + i * 1.36, 8, -0.2)
            s.archway(Mat('marble', '#b0b0b0', mode='std'), 0, 3.0, 2.6, 0.6, 0.6, 0.5, pointed=True); s.put('bigdoor', 0, 0, 0.35, 0, 1.4)
            s.box(Mat('plain', '#1e3a2a', 0.5), -1.6, 5.6, 0.3, 1.6, 6.6, 0.36, 0); s.rectframe(gold(), 0, 6.1, 3.2, 1.0, 0.06, 0.05, 0.32)
            for sx in (-1, 1):
                s.cyl(ash, sx * 5.6, 0, -1.2, 2.3, 11, 8); s.cyl(ash, sx * 5.6, 11, -1.2, 2.6, 0.6, 8)
                s.cyl(Mat('sheet', '#5a6070', r=0.5), sx * 5.6, 11.6, -1.2, 2.7, 7, 8, r2=0.05); s.cyl(gold(), sx * 5.6, 18.5, -1.2, 0.06, 1.5, 5)
                for y in (5, 8.5): s.panel(lampglow('#ffb060', 1.5) if y > 6 else Mat('plain', '#101018'), sx * 5.6, y, 1.13, 0.4, 1.1)
                s.box(iron(), sx * 2.6 - 0.15, 3.0, 0.3, sx * 2.6 + 0.15, 3.5, 0.7, 0.01); s.box(lampglow('#ffa850', 6), sx * 2.6 - 0.1, 3.08, 0.7, sx * 2.6 + 0.1, 3.42, 0.72, 0)
                s.lamp(sx * 2.6, 3.2, 1.3, 2200, 5, r=10, vol=0.8)
        kiosk(s, 15.5, -8, W_, 9, 6); kiosk(s, -15.5, 6, E_, 8, 6)
        # skyline of the old city
        for i in range(6):
            a, v = np.meshgrid(np.linspace(i, i + 1, 9) / 6 * TAU, [0, 1]); u = (a / TAU * 6 - i); u = 1 - u if i % 2 else u
            P = np.stack([np.sin(a) * 90, -2 + v * 42.0, -np.cos(a) * 90], -1)
            s.add(oa.M('ob_istanbul', '#c0c8e0', e=0.9, mode='cut', cast=False), grid(P, np.stack([u, v + 0 * u], -1)), lit='vl')
        s.add(far('#1a2030', 1.0), lathe([(91, -10), (91, -1)], 24, inside=True))
        for i, b in enumerate(s.L['blocks'][1:4]):
            s.put('ob_bare0' if i != 1 else 'ob_bare1', b[0], 0, b[1], b[0], 1.3 if i != 1 else 1.4); fpatch(s, 'ob_soil', b[0], b[1], 3.5, 0.8); fpatch(s, 'ob_litter', b[0] + 0.5, b[1] + 0.4, 3.5, mode='cut')
        b = s.L['blocks'][4]; s.put('ob_bare1', b[0] - 0.9, 0, b[1] - 1.0, 1.0, 1.1)
        T_ = ['ob_bare0', 'ob_bare1', 'ob_cypress', 'ob_cypress']
        s.trees(T_, -15, -19.3, 15, -17, 4, (1.0, 1.3), gap=4, ok=lambda x, z: abs(x) > 8.5)
        s.trees(T_, -15, 13.2, 15, 15.3, 7, (1.0, 1.3), gap=3.5)
        s.trees(T_, -15.5, -16, -13, 1, 3, (1.0, 1.3), gap=5); s.trees(T_, 13, -2, 15.5, 12, 3, (1.0, 1.3), gap=5)
        for i in range(8):
            a = i / 8 * TAU; s.put('ob_cypress' if i != 3 else 'baretree', math.cos(a) * 26, 0, -2 + math.sin(a) * 28, a, 1.5, lit='p', nocast=True)
        s.put('baretree2', -20, 0, -10, 1, 1.6, lit='p', nocast=True)
        # iron deer on low plinths
        for (x, z, ry, k) in ((-7.7, -9.7, 0.8, 1.25), (-9.0, -8.6, 1.6, 1.05)):
            with s.at(x, 0, z, ry): s.box(ash, -1.0, 0, -0.55, 1.0, 0.5, 0.55, 0.03); s.box(ash.k(0.8), -1.1, 0, -0.65, 1.1, 0.12, 0.65, 0.02)
            s.put('deer', x, 0.5, z, ry, k, tint='#e0c0a0')
        s.key((-5.5, 3.5, -5.5), (-8, 1.6, -9.5), '#ffc890', 12, 50); s.key((-10, 4, -12), (-8, 1.8, -9.5), '#90a8ff', 6, 50, key=False)
        def pick(x, z):
            if abs(x) < 2.2 or rect_d(x, z, pond) < 1.2 or math.hypot(x + 8, z + 9.5) < 3.2: return None
            n = float(noise2(x * 0.2, z * 0.2, 11))
            if n < 0.4: return None
            return 'ob_dry1' if n > 0.6 else 'ob_dry0'
        sward(s, -15, -19, 15, 15, 1.5, pick, sc=(0.8, 1.3))
        for _ in range(16):
            x, z = R.uniform(-13, 13), R.uniform(-17, 13)
            if abs(x) > 2.5 and rect_d(x, z, pond) > 2: fpatch(s, 'ob_frost', x, z, R.uniform(3, 6), 0.22)
        for _ in range(10):
            x, z = R.uniform(-12, 12), R.uniform(-16, 12)
            if rect_d(x, z, pond) > 1.5: fpatch(s, 'ob_litter', x, z, R.uniform(2, 3.5), c='#a09080', mode='cut', y=0.035)
        s.trees(['ob_shrub1', 'ob_shrub0'], -15, -19, 15, -17.5, 8, (0.8, 1.2), gap=2, ok=lambda x, z: abs(x) > 3, tint='#8a8070')
        for (x, z) in ((-2.4, 8), (2.4, -8), (-5.3, -6.5), (6, 3), (-2.4, -14)):
            s.put('streetlamp', x, 0, z, 0, 0.9, light=1.0); s.halo((x, 3.5, z), '#ffb060', 1.6, 0.5)
        s.put('parkbench', 5.4, 0, -1.5, W_)
        s.basin(*pond, depth=0.7, bed=Mat('pebbles', '#707070'), rim=ash, c='#0a1418', clear=0.4, wave=0.1, scale=1.5, lip=0.35, up=0.3)
        s.fx('fish', p=(0, -0.3, -1.5), r=[2.8, 1.3], i=0.25)
        for (x, z) in ((-3.6, -3.6), (3.6, -3.6), (-3.6, 0.6)): s.put('ob_reed', x, -0.15, z, x, 1.0, tint='#a09880')
    else:
        s.hdri('clear', 1.0, face=(0.6, 0, 0.4), showk=0.7); s.sun((0.45, 0.8, 0.45), '#fff0dc', 5.0); s.xk = 1.3
        s.mood('day', fog=('#c0d0e0', 0.003, 0.8), skyFog=0.4, refl=-0.1, reflK=0.8, grime=0.1, wear=0.2, grade=dict(contrast=1.1, sat=1.08))
        rk = oa.tile('ob_raked')
        ground(s, rk, -14, -18, 14, 14, [pond], 2.0, lambda x, z: np.repeat((0.85 + 0.3 * noise2(x * 0.2, z * 0.2, 2))[:, None], 3, 1))
        groups = [('ob_stone0', 'ob_stone1'), ('ob_stone1', 'ob_stone3'), ('ob_stone2', 'ob_stone1'), ('ob_stone0', 'ob_stone2')]
        for i, b in enumerate(s.L['blocks'][1:]):
            x, z, r = b; a, c = groups[i]
            s.put('ob_mound', x, 0, z, i, (r * 1.35, 1.2, r * 1.2))
            s.put(a, x - 0.1, 0.05, z - 0.1, i * 1.9, r * 1.05, tint='#807c74'); s.put(c, x + 0.85 * r, 0.0, z + 0.55 * r, i, r * 0.6, tint='#7c7870'); s.put('ob_stone3', x - 0.8 * r, 0.0, z + 0.7 * r, i * 2, 0.4, tint='#7c7870')
            s.put('ob_azalea', x - 0.5 * r, 0.1, z - 0.8 * r, i, 0.8); s.put('fern2', x + 0.3, 0.15, z + 0.95 * r, i, 0.7, lod=1)
            # raked rings around the island
            r0 = r * 1.3; prof = [(r0 + 1.44 - j * 0.03, 0.004 + 0.018 * (0.5 - 0.5 * math.cos(j / 4 * TAU)) * min(1, j / 4)) for j in range(49)]
            m = lathe(prof, 56, angle=80); k = 0.8 + 0.35 * np.clip(m.P[:, 1] / 0.022, 0, 1); m.C = np.repeat(k[:, None], 3, 1); m.UV = m.UV * 2
            s.add(Mat('gravel', '#1e1e20'), m, T(x, 0, z), lit='vl')
        stn = Mat('concrete', '#5e5c58')
        for z in list(np.arange(12.5, 2, -1.05)) + list(np.arange(-5.2, -15.5, -1.05)):
            flagstone(s, stn.k(R.uniform(0.85, 1.05)), math.sin(z) * 0.3, z, R.uniform(0.42, 0.52), 0.8, 0.05, 8)
        # ---- the clinic: a modern wing behind a timber veranda
        wd = wood('#4a3426'); pl = Mat('plaster', '#d8d4cc'); hin = Mat('hinoki', '#b09880')
        for (x, z, ry, L_, gate) in ((0, -17.5, S_, 27, 1), (0, 13.5, N_, 27, 0), (-13.5, -2, E_, 31, 0), (13.5, -2, W_, 31, 0)):
            with s.at(x, 0, z, ry):
                hw = L_ / 2
                if gate or ry == E_:
                    s.box(pl, -hw - 0.5, 0, -0.6, hw + 0.5, 3.4, -0.2, 0, skip='y')
                    s.box(Mat('concrete', '#8a8a88'), -hw, 0, -0.2, hw, 0.35, 1.3, 0.01, skip='y'); s.box(hin, -hw, 0.35, -0.2, hw, 0.42, 1.35, 0.01, skip='y')
                    n = round(L_ / 3); bw = L_ / n
                    for i in range(n + 1): s.cb(wd, -hw + i * bw, 0.4, 1.2, 0.16, 2.75, 0.16, 0.01); s.cb(wd, -hw + i * bw, 0.4, -0.12, 0.18, 2.9, 0.16, 0.01)
                    s.box(wd, -hw, 3.0, 1.1, hw, 3.2, 1.3, 0.01); s.box(wd, -hw, 2.9, -0.2, hw, 3.05, -0.05, 0.01)
                    for i in range(n):
                        cx = -hw + (i + 0.5) * bw
                        if gate and abs(cx) < 2: continue
                        kind = (i * 7 + int(x)) % 5
                        if kind == 0:
                            for j in range(14): s.box(wd, cx - bw / 2 + 0.15 + j * (bw - 0.3) / 14, 0.45, -0.15, cx - bw / 2 + 0.25 + j * (bw - 0.3) / 14, 2.9, -0.05, 0, skip='z')
                        elif kind == 3:
                            s.panel(winmat('#e8f0ff', 1.2, 'clinic', 1.0, R.random()), cx, 1.65, -0.18, bw - 0.3, 2.4); s.box(wd, cx - 0.03, 0.45, -0.18, cx + 0.03, 2.9, -0.1, 0)
                        else:
                            for o in (-1, 0, 1): s.panel(art.M('shoji', e=0.06), cx + o * (bw - 0.2) / 3, 1.66, -0.17 + 0.03 * (o == 0), (bw - 0.2) / 3, 2.45)
                    # upper storey of the clinic set back
                    with s.mode(lmk=0.4):
                        s.box(Mat('concrete', '#b8b8b4'), -hw, 3.4, -8, hw, 7.2, -2.5, 0, skip='y')
                        s.panel(winmat('#d0e0f0', 0.8, 'clinic', 0.6, 0.3), 0, 5.6, -2.48, L_ - 2, 1.8, 0, (0, 0, 8, 1))
                        for i in range(int(L_ / 0.8)): s.box(wd, -hw + 0.4 + i * 0.8, 4.4, -2.5, -hw + 0.48 + i * 0.8, 7.0, -2.1, 0, skip='z')
                else:
                    # earthen garden wall on a stone footing
                    s.box(Mat('rock', '#7a7874'), -hw - 0.5, 0, -0.5, hw + 0.5, 0.7, 0.1, 0.02, skip='y')
                    s.box(Mat('plaster', '#b8a888'), -hw - 0.5, 0.7, -0.4, hw + 0.5, 3.0, 0, 0, skip='y')
                    for y in (2.2, 2.4, 2.6): s.box(pl, -hw, y, 0, hw, y + 0.07, 0.01, 0, skip='z')
                    for i in range(int(L_ / 3.6) + 1): s.cb(wd, -hw + i * 3.6, 0.7, 0.03, 0.16, 2.3, 0.08, 0)
                    for sg in (-1, 1):
                        q = quad((-hw - 0.5, 2.95, -0.2 + sg * 0.75), (L_ + 1, 0, 0), (0, 0.45, -sg * 0.75)); two(s, Mat('roof', '#707078'), q)
                    s.box(Mat('roof', '#606068'), -hw - 0.5, 3.35, -0.32, hw + 0.5, 3.5, -0.08, 0.02)
                    continue
                q = quad((-hw - 1, 3.25, 2.3), (L_ + 2, 0, 0), (0, 1.1, -4.8)); s.add(Mat('roof', '#707078'), q); s.add(hin, q.flip().xf(T(0, -0.12, 0)))
                s.box(wd, -hw - 1, 3.1, 2.22, hw + 1, 3.28, 2.34, 0.01)
                for i in range(int(L_ / 0.6)): s.beam(wd, (-hw + i * 0.6, 3.1, 2.25), (-hw + i * 0.6, 3.65, -0.2), 0.06, 0.09, 0)
                if gate:
                    s.box(Mat('concrete', '#6a6a6a'), -1.8, 0.4, -0.2, 1.8, 3.0, 0.0, 0.01)
                    s.quad(lampglow('#e8f0ff', 1.3), (-1.2, 0.45, 0.01), (2.4, 0, 0), (0, 2.35, 0))
                    for o in (-1.2, 0, 1.2): s.box(steel('#a0a4a8', 0.3), o - 0.03, 0.42, 0.0, o + 0.03, 2.82, 0.05, 0)
                    s.box(steel('#a0a4a8', 0.3), -1.23, 2.8, 0, 1.23, 2.86, 0.05, 0)
                    for j in range(2): s.box(stn, -1.6, 0, 1.35, 1.6, 0.28 - j * 0.14, 1.75 + j * 0.4, 0.01, skip='y')
                    s.wash((0, 1.6, 0.6), 2.4, 2.4, (0, 0, 1), '#e8f0ff', 3)
        # planting along the walls
        for (x, z) in ((-11.8, -15.6), (-8.5, -15.8), (11.8, -15.6), (12.6, -11), (12.7, -5), (12.6, 2), (12.7, 9), (-11.5, 12.6), (-6, 12.8), (6, 12.8), (11.5, 12.6), (8.5, -15.8)):
            s.put('ob_bamboo', x, 0, z, R.uniform(0, 6), R.uniform(0.9, 1.15))
        for (x0, z0, x1, z1) in ((12.0, -16, 13.5, 13.5), (-12, 12.0, 13.5, 13.5), (-12, -16.1, -3, -15.2), (3, -16.1, 12, -15.2)):
            s.box(Mat('moss', '#a0a890'), x0, 0, z0, x1, 0.06, z1, 0.02, skip='y')
            L_ = max(x1 - x0, z1 - z0)
            for j in range(int(L_ / 1.6)):
                t = (j + R.random()) / int(L_ / 1.6); px, pz = (x0 + 0.5, z0 + t * (z1 - z0)) if z1 - z0 > x1 - x0 else (x0 + t * (x1 - x0), (z0 + z1) / 2)
                s.put(R.choice(['ob_azalea', 'ob_azalea', 'fern', 'ob_stone3', 'ob_shrub0']), px, 0.03, pz, R.uniform(0, 6), R.uniform(0.6, 1.0))
        s.put('ob_maple', -10.3, 0, -13.8, 1, 1.0); s.put('ob_jpine', 10.6, 0, -13.2, 2, 1.15); s.put('ob_jpine', 11.6, 0, -1.5, 0.5, 1.0); s.put('ob_maple', -10.5, 0, 10.8, 3, 0.9)
        s.put('ob_jpine', 4.8, 0, -15.0, 4, 0.8)
        s.put('ob_toro', -5.0, 0, -4.8, 0.5); s.put('ob_toro', 5.0, 0, -4.9, 0.2, 0.9); s.put('toro', -11.3, 0, 3, 0.3, 1.0, light=0)
        for i in range(18):
            a = i / 18 * TAU; s.put(['ob_mid0', 'ob_mid1', 'pine', 'ob_mid0'][i % 4], math.cos(a) * 24, 0, -2 + math.sin(a) * 26, a, 1.5, lit='p')
        for (nm, x, z) in (('mapletree', 22, -8), ('jpine', 20, 6), ('bamboo', 0, 22), ('bamboo', 19, -18)): s.put(nm, x, 0, z, x, 1.6, lit='p')
        with s.mode(lmk=0.1): s.floorcut(Mat('moss', '#809070'), -80, -80, 80, 80, [(-14, -18, 14, 14)], -0.02)
        s.put('crab', 5, 0, 1, W_, 0.9, tag='@crab', dyn=True, tint='#d8a070')
        # pond edged with stones
        s.basin(*pond, depth=0.7, bed=caustic(Mat('pebbles', '#808080'), 0.6), rim=Mat('rock', '#5a5a58'), c='#0c2422', clear=0.55, wave=0.08, scale=1.5, lip=0.2, up=0.08)
        shore(s, pond, 26, ['ob_stone3'], (0.35, 0.6), '#6e6c68', 0.12)
        for (x, z, k) in ((-3.9, -3.9, 0.7), (3.9, -3.9, 0.6), (-4.0, 0.8, 0.55)):
            s.put('ob_stone1', x, -0.1, z, x + z, k, tint='#74726e'); s.put('ob_mound2', x * 1.08, 0, z, 1, 0.9)
        for (x, z) in ((-3.4, -3.4), (3.5, -3.3), (-3.5, 0.3), (3.6, 0.5)): s.put('ob_reed', x, -0.12, z, x * 3, 0.8, tint='#a8b0a0')
        s.fx('fish', p=(0, -0.3, -1.5), r=[2.8, 1.3], i=0.9)
        for (x, z) in ((-2.6, -3.0), (2.4, -2.9), (-2.8, 0.0), (1.5, 0.2)): s.put('ob_lilies', x, -0.09, z, x, 0.8, nocast=True)
    s.probe(0, 2, -1.5)
    s.cams(((5, 2.2, 10), (-1, 1, -4)), ((-2, 1.7, -5), (-8, 1.5, -10)) if tk else ((2, 1.7, 6), (7, 1.0, -8)))


# ------------------------------------------------------------------ Rue Jules Verne
def riviera(s, x, z, ry, w, h, i, lit, name=None, nc='#ff60a0', room=None, near=True, kind='shop'):
    """A Mediterranean frontage: arched shopfront, shuttered windows, iron balconies."""
    R = s.R; c = ['#ece6da', '#e8d8bc', '#f0ece4', '#e6ccb0', '#e8d0c0'][i % 5]; mat = Mat('stucco', c); trimm = Mat('travertine', '#f0e8dc')
    awn = ['#b03a30', '#2a5a8a', '#3a7a4a', '#c08a30'][i % 4]; shut = paint(['#3a6a8a', '#4a7a5a', '#8a5a3a', '#6a8aa0'][i % 4], 0.6)
    with s.at(x, 0, z, ry):
        with s.mode(lmk=0.2):
            s.box(mat, -w / 2, 0, -10, w / 2, h, -0.4, 0, skip='yZz')
            q = quad((-w / 2 - 0.2, h + 0.3, 0.5), (w + 0.4, 0, 0), (0, 2.2, -5.5)); s.add(Mat('croof'), q)
            s.box(mat, -w / 2, h, -5, w / 2, h + 2.1, -0.5, 0, skip='yZ')
        s.trim(trimm, 'crown2', -w / 2, w / 2, h + 0.3, k=1.6); s.box(trimm, -w / 2, h - 0.2, -0.4, w / 2, h + 0.3, 0.05, 0)
        gh = 4.6; iw = w - 1.6
        if kind == 'shop':
            s.wallface(trimm, -w / 2, w / 2, 0, gh, [(0, 0, iw, 3.1)], 0.4)
            s.shopfront(0, iw, room or R.choice(['boutique', 'coffee', 'furs', 'flowers', 'sweets', 'lounge', 'bookshop', 'bar']), '#ffd8a8', 1.6, 3.1, frame=iron('#2a2420'), light=4 * lit if near else 0, recess=0.4)
            for sx in (-1, 1): s.ext(trimm, [(sx * iw / 2, 3.1), (sx * (iw / 2 - 0.9), 3.1), (sx * (iw / 2 - 0.3), 2.85), (sx * iw / 2, 2.2)], 0.4, z=-0.4)
            s.awning(0, 3.25, iw, 1.5, 0.6, awn, i % 2 == 0)
        elif kind == 'door':
            s.wallface(trimm, -w / 2, w / 2, 0, gh, [(0, 0, 2.2, 3.0)], 0.6)
            s.panel(winmat(nc, 1.8, room or 'bar', 1.0, R.random()), 0, 1.5, -0.58, 2.2, 3.0); s.rectframe(brass(), 0, 1.5, 2.08, 2.94, 0.06, 0.08, -0.58, bottom=False)
            s.archway(trimm, 0, 2.2, 2.2, 0.3, 0.35, 0.15)
            if near: s.lamp(0, 2.2, 0.8, nc, 5 * lit, r=8)
            for sx in (-1, 1): s.sconce(sx * 1.9, 2.4, 2600, 1.5 * lit if near else 0, 'globe'); s.put('potpalm', sx * 2.6, 0, 0.5, sx, 1.0)
        elif kind == 'stairs':
            s.wallface(trimm, -w / 2, w / 2, 0, gh, [(0, 0, 4, 3.2)], 0.4)
            s.archway(trimm, 0, 4, 1.6, 0.4, 0.4, 0.2)
            s.wallq(trimm, -2, -7, -2, -0.4, 0, 3.2); s.wallq(trimm, 2, -0.4, 2, -7, 0, 3.2); s.ceil(trimm, -2, -7, 2, -0.4, 3.2)
            s.floor(Mat('marble'), -2, -7, 2, -0.4, 0.012)
            for sx in (-1, 1): s.railing(brass(), [(sx * 1.8, -0.6), (sx * 1.8, -6.5)], 1.0, gap=2)
            s.panel(winmat('#ffc890', 1.5, 'lounge', 1.0, 0.3), 0, 1.6, -6.95, 4, 3.2)
            s.lamp(0, 2.6, -3, '#ffc080', 4 * max(lit, 0.3))
        s.trim(trimm, 'rail', -w / 2, w / 2, gh, k=3)
        if name:
            s.box(paint('#1c2a38', 0.4), -min(w - 1, 6) / 2, 3.55, 0, min(w - 1, 6) / 2, 4.35, 0.08, 0.01)
            s.neon(name, nc, 0, 3.95, 0.62, z=0.08, i=4 * lit if near else 0, maxw=min(w - 1.2, 5.8), f='serif', plate=False, e=2.5)
        n = max(1, int(w / 2.8)); bw = w / n; fl = max(1, int((h - gh) / 3.4))
        hs = [(-w / 2 + (a + 0.5) * bw, gh + b * 3.4 + 0.5, 1.2, 2.2) for b in range(fl) for a in range(n)]
        with s.mode(lmk=0.6): s.wallface(mat, -w / 2, w / 2, gh, h, hs, 0.25 if near else 0)
        for (cx, y, ww, hh) in hs:
            o = R.randrange(60); zz = -0.23 if near else 0.02
            s.panel(winmat('#ffd090', 1.3 * R.uniform(0.6, 1.2), None, 0.6, R.random()), cx, y + hh / 2, zz, ww, hh, 0, (o, o, o + 1, o + 1))
            if near:
                fr = paint('#f0ece4', 0.5); s.box(fr, cx - 0.03, y, zz, cx + 0.03, y + hh, zz + 0.05, 0); s.box(fr, cx - ww / 2, y + 1.5, zz, cx + ww / 2, y + 1.55, zz + 0.05, 0)
                s.box(trimm, cx - 0.75, y + hh, 0, cx + 0.75, y + hh + 0.15, 0.1, 0); s.box(trimm, cx - 0.75, y - 0.1, -0.2, cx + 0.75, y, 0.12, 0)
            for sx in (-1, 1): s.box(shut, cx + sx * 0.62, y, 0, cx + sx * 1.15, y + hh, 0.05, 0, skip='z')
        for b in range(fl):
            y = gh + b * 3.4 + 0.5
            if (i + b) % 2 == 0 and b < 3:
                s.box(trimm, -w / 2 + 0.5, y - 0.15, 0, w / 2 - 0.5, y, 1.0, 0.02 if near else 0, skip='z')
                s.quad(Mat('bars', '#202020'), (-w / 2 + 0.5, y, 0.97), (w - 1, 0, 0), (0, 1.0, 0)); s.box(iron(), -w / 2 + 0.5, y + 0.98, 0.94, w / 2 - 0.5, y + 1.04, 1.0, 0)
                if near:
                    for px in np.arange(-w / 2 + 1.2, w / 2 - 1, 1.8): s.put(R.choice(['bougain', 'bush3', 'bush']), px, y + 0.6, 1.0, px, 0.55, lit='p', nocast=True, lod=1)
        if near and i % 3 == 1: s.put('ivy', -w / 2 + 0.8, 4.6, 0, 0, 1.3, tint='#ff90d0' if i % 2 else None)


FACADES = ['#e8dcc4', '#d8b890', '#e4c8b0', '#c8a080', '#dcd8cc', '#c8b8a0', '#d0a890', '#e0d0a8']
AWNINGS = ['#8a2a24', '#24486a', '#2c5a40', '#a87828', '#5a2a40', '#3a3a3a']
SHUTTERS = ['#4a6a80', '#4a7058', '#7a5a40', '#8a9aa0', '#6a4a50', '#d8d0c0']

def canopy(s, x, y, w, d, drop, c, striped):
    """Sagging canvas awning with a scalloped valance."""
    n = max(4, int(w / 0.45)) if striped else 6; A_, B_ = [], []
    for i in range(n):
        u, v = np.meshgrid(np.linspace(i, i + 1, 3) / n, np.linspace(0, 1, 4))
        sag = 0.08 * np.sin(v * PI) * (0.5 + 0.5 * np.sin(u * PI))
        P = np.stack([x + (u - 0.5) * w, y - drop * v - sag, d * v], -1)
        val = np.stack([P[-1] - np.array([[0, 0.2, 0], [0, 0.27, 0], [0, 0.2, 0]]), P[-1]])
        (A_ if i % 2 else B_).extend([grid(P, flip=True), grid(val)])
    s.add(Mat('plain', c, 0.9, mode='cut'), join(B_)); s.add(Mat('plain', '#e8e0cc' if striped else c, 0.9, mode='cut'), join(A_))
    for sx in (-1, 1): s.rod(iron(), (x + sx * w / 2, y - drop - 0.4, 0), (x + sx * w / 2, y - drop, d), 0.015, 4, caps=False)

def spandrel(s, mat, cx, w, y, d, z=0.0, n=10):
    """Fill the corners above a round arch springing at y; front face at z."""
    r = w / 2; a = [(cx + r * math.cos(t), y + r * math.sin(t)) for t in np.linspace(0, PI, n + 1)]
    s.ext(mat, a + [(cx - r, y + r + 0.01), (cx + r, y + r + 0.01)], d, z=z - d, caps='t')

def frontage(s, x, z, ry, w, h, i, lit, name=None, nc='#ff60a0', room=None, near=True, kind='shop', style=None):
    """One house on Rue Jules Verne, in one of four manners."""
    R = random.Random(i * 31 + 7); style = R.randrange(4) if style is None else style
    c = FACADES[R.randrange(8)]; mat = Mat('stucco', c); trimm = Mat('travertine', '#d8ccb8'); base = Mat('ashlar', '#d0c4b0') if style % 2 else trimm
    awn = AWNINGS[R.randrange(6)]; shut = oa.M('ob_shutter', SHUTTERS[R.randrange(6)]); join_ = paint(R.choice(['#1e2a24', '#3a1a18', '#1c2434', '#2a2420', '#e0d8c8']), 0.45)
    fr = paint('#e8e2d6', 0.5); irn = oa.M('ob_iron')
    gh = 4.6
    def win(cx, y, ww, hh, zz, on=0.7):
        o = R.randrange(60); s.panel(winmat(R.choice(['#ffd090', '#ffc080', '#ffe0b0']), 1.3 * R.uniform(0.6, 1.2), None, on, R.random()), cx, y + hh / 2, zz, ww, hh, 0, (o, o, o + 1, o + 1))
    def rail(x0, x1, y, zz, hh=1.0):
        n = max(1, round((x1 - x0) / 2)); q = (x1 - x0) / n
        for j in range(n): s.panel(irn, x0 + (j + 0.5) * q, y + hh / 2, zz, q, hh)
        s.box(iron(), x0, y + hh - 0.03, zz - 0.03, x1, y + hh + 0.03, zz + 0.03, 0)
    def creep(cx, y, zz, k=1.0, p=0.6):
        if R.random() < p: s.put(R.choice(['ob_vine', 'ob_vine2', 'ob_casc0', 'ob_casc1'] if k > 1.2 else ['ob_vine', 'ob_vine2']), cx, y, zz, 0, k * R.uniform(0.8, 1.2), nocast=True)
    with s.at(x, 0, z, ry):
        bk = -7.5 if kind == 'stairs' else -4.0 if style == 2 else -0.45
        with s.mode(lmk=0.15):
            s.box(mat, -w / 2, 0, -12, w / 2, gh + max(1, int((h - gh) / 3.4)) * 3.4 + 0.4, bk, 0, skip='yZz')
            if bk < -1: s.box(mat, -w / 2, 0, bk, w / 2, gh, -0.45, 0, skip='yZ' if kind != 'stairs' else 'yZz')
        # ---- ground floor
        iw = w - 1.4
        if kind == 'shop':
            nb = 3 if style in (1, 3) and w > 7 else 1
            if nb == 3:
                bw = iw / 3; hs = [(-iw / 2 + (j + 0.5) * bw, 0, bw - 0.5, 3.3) for j in range(3)]
                s.wallface(base, -w / 2, w / 2, 0, gh, hs, 0.4)
                rm = room or 'boutique'
                for (cx, _, ww, hh) in hs:
                    s.panel(winmat('#ffd8a8', 1.6, rm, 1.0, R.random()), cx, hh / 2, -0.38, ww, hh, 0, (0, 0, 1, 1))
                    spandrel(s, base, cx, ww, hh - ww / 2, 0.4)
                    if near:
                        s.box(join_, cx - ww / 2, 0, -0.38, cx + ww / 2, 0.4, -0.3, 0); s.box(join_, cx - 0.03, 0.4, -0.38, cx + 0.03, hh, -0.32, 0)
                        s.box(trimm, cx - 0.15, hh - 0.1, 0, cx + 0.15, hh + 0.3, 0.1, 0)
                if near: s.alight((0, 1.5, 0.3), iw * 0.9, 2.0, (0, 0, 1), '#ffd8a8', 4 * lit * LK / (iw * 1.8), rng=14)
            else:
                s.wallface(base, -w / 2, w / 2, 0, gh, [(0, 0, iw, 3.2)], 0.4)
                s.panel(winmat('#ffd8a8', 1.6, room or 'boutique', 1.0, R.random()), 0, 1.6, -0.38, iw, 3.2, 0, (0, 0, max(1, round(iw / 4)), 1))
                s.box(join_, -iw / 2, 0, -0.38, iw / 2, 0.5, -0.28, 0)
                if near:
                    n = max(2, round(iw / 1.6))
                    for j in range(n + 1): px = -iw / 2 + iw * j / n; s.box(join_, px - 0.05, 0, -0.38, px + 0.05, 3.2, -0.26, 0)
                    s.box(join_, -iw / 2, 2.6, -0.38, iw / 2, 2.7, -0.28, 0)
                    s.alight((0, 1.5, 0.3), iw * 0.9, 2.0, (0, 0, 1), '#ffd8a8', 4 * lit * LK / (iw * 1.8), rng=14)
            if style != 3 or nb == 1: canopy(s, 0, 3.45, iw, 1.5 if near else 1.2, 0.65, awn, R.random() < 0.5)
            elif near:
                for sx in (-1, 1): s.put('ob_bracket', sx * iw / 6, 3.0, 0, 0, 1.3); s.lamp(sx * iw / 6, 3.0, 0.8, 2600, 1.5 * lit, r=6, key=False)
        elif kind == 'door':
            s.wallface(base, -w / 2, w / 2, 0, gh, [(0, 0, 2.2, 3.3)], 0.6)
            s.panel(winmat(nc, 1.8, room or 'bar', 1.0, R.random()), 0, 1.65, -0.58, 2.2, 3.3)
            spandrel(s, base, 0, 2.2, 2.2, 0.3)
            if near:
                s.rectframe(brass(), 0, 1.1, 2.0, 2.2, 0.06, 0.08, -0.58, bottom=False); s.lamp(0, 2.2, 0.8, nc, 5 * lit, r=8)
                for sx in (-1, 1):
                    s.put('ob_bracket', sx * 1.7, 2.8, 0, 0, 1.3); s.lamp(sx * 1.7, 2.7, 0.8, 2600, 1.5 * lit, r=6)
                    s.put('ob_urn', sx * 2.3, 0, 0.5, sx, 0.9)
                    if w > 8: s.window(sx * 3.4, 1.8, 1.0, 1.8, nc, 1.2, room, frame=join_, cols=2)
        elif kind == 'stairs':
            s.wallface(trimm, -w / 2, w / 2, 0, gh, [(0, 0, 4, 3.4)], 0.4)
            spandrel(s, trimm, 0, 4, 1.4, 0.4)
            s.wallq(trimm, -2, -7, -2, -0.4, 0, 3.4); s.wallq(trimm, 2, -0.4, 2, -7, 0, 3.4); s.ceil(trimm, -2, -7, 2, -0.4, 3.4)
            s.floor(Mat('travertine'), -2, -7, 2, -0.4, 0.012)
            for sx in (-1, 1): s.railing(brass(), [(sx * 1.8, -0.6), (sx * 1.8, -6.5)], 1.0, gap=2)
            s.panel(winmat('#ffc890', 1.5, 'lounge', 1.0, 0.3), 0, 1.7, -6.95, 4, 3.4)
            s.lamp(0, 2.6, -3, '#ffc080', 4 * max(lit, 0.3))
        s.box(trimm, -w / 2, gh - 0.15, 0, w / 2, gh + 0.1, 0.18, 0, skip='z')
        if near:
            for sx in (-1, 1): s.box(trimm.k(0.8), sx * w / 2 - 0.3, 0, 0, sx * w / 2 + 0.3, 0.5, 0.08, 0, skip='z')
            s.decal('stain', R.uniform(-w / 3, w / 3), 0.5, 2.5, 1.0, z=0.01, a=0.25)
        if name:
            sw = min(w - 1, 6); s.box(paint('#1c2028', 0.4), -sw / 2, 3.6, 0, sw / 2, 4.35, 0.08, 0)
            s.neon(name, nc, 0, 3.97, 0.58, z=0.08, i=4 * lit if near else 0, maxw=sw - 0.2, f='serif', plate=False, e=2.5)
        # ---- upper floors
        fl = max(1, int((h - gh) / 3.4)); top = gh + fl * 3.4 + 0.4
        if style == 2:
            # stepped terraces, each planted along its lip
            zz = 0.0
            for b in range(fl):
                y = gh + b * 3.4; zz = -b * 1.6 if b < 3 else -3.2
                with s.mode(lmk=0.5):
                    s.wallface(mat, -w / 2, w / 2, y, y + 3.4 + (0.4 if b == fl - 1 else 0), [(0, y + 0.2, w - 1.6, 2.6)], 0.2 if near else 0, z=zz)
                    if b: s.floor(trimm, -w / 2, zz, w / 2, zz + 1.6, y + 0.01)
                n = max(2, round((w - 1.6) / 2.2)); q = (w - 1.6) / n
                for j in range(n): win(-w / 2 + 0.8 + (j + 0.5) * q, y + 0.2, q, 2.6, zz - (0.18 if near else -0.02))
                if near:
                    for j in range(n + 1): px = -w / 2 + 0.8 + j * q; s.box(join_, px - 0.04, y + 0.2, zz - 0.2, px + 0.04, y + 2.8, zz - 0.12, 0)
                lip = zz + (1.5 if 0 < b < 3 else 0.5)
                s.box(trimm, -w / 2, y - 0.1, min(zz, lip - 0.6), w / 2, y + 0.6, lip, 0, skip='z')
                for px in np.arange(-w / 2 + 1.3, w / 2 - 0.8, 2.4 if near else 4): creep(px + R.uniform(-0.4, 0.4), y + 0.6, lip, 1.3 if near else 1.5, 0.75)
            s.box(trimm, -w / 2, top - 0.2, zz, w / 2, top + 0.2, zz + 0.8, 0)
            return top
        n = max(1, int(w / (2.6 if style != 1 else 3.2))); bw = w / n; ww, hh = (1.2, 2.2) if style != 1 else (1.6, 2.4)
        hs = [(-w / 2 + (a + 0.5) * bw, gh + b * 3.4 + 0.5, ww, hh) for b in range(fl) for a in range(n)]
        with s.mode(lmk=0.5): s.wallface(mat, -w / 2, w / 2, gh, top, hs, 0.25 if near else 0)
        zz = -0.23 if near else 0.02
        for (cx, y, _, _) in hs:
            win(cx, y, ww, hh, zz)
            if near:
                s.box(fr, cx - 0.03, y, zz, cx + 0.03, y + hh, zz + 0.05, 0); s.box(fr, cx - ww / 2, y + 1.5, zz, cx + ww / 2, y + 1.56, zz + 0.05, 0)
                s.box(trimm, cx - ww / 2 - 0.15, y - 0.12, -0.2, cx + ww / 2 + 0.15, y, 0.14, 0)
                if style == 1:
                    spandrel(s, mat, cx, ww, y + hh - ww / 2, 0.25)
                    s.ext(trimm, [(-ww / 2 - 0.15, 0), (ww / 2 + 0.15, 0), (0, 0.4)], 0.12, cx, y + hh + 0.1, 0, caps='t')
                else:
                    s.box(trimm, cx - ww / 2 - 0.15, y + hh, 0, cx + ww / 2 + 0.15, y + hh + 0.18, 0.12, 0)
                    if style == 3 and R.random() < 0.5: canopy(s, cx, y + hh, ww + 0.2, 0.7, 0.8, awn, False)
            if style in (0, 3):
                if near and R.random() < 0.15: s.panel(shut, cx, y + hh / 2, zz + 0.08, ww, hh)
                else:
                    for sx in (-1, 1):
                        with s.at(cx + sx * ww / 2, 0, 0.04, -sx * (R.uniform(0, 0.5) if near else 0)): s.panel(shut, sx * 0.3, y + hh / 2, 0, 0.58, hh)
        for b in range(fl):
            y = gh + b * 3.4 + 0.5
            if style == 1 or (style == 0 and b % 2 == 0):
                s.box(trimm, -w / 2 + 0.4, y - 0.18, 0, w / 2 - 0.4, y, 1.0, 0, skip='z'); rail(-w / 2 + 0.4, w / 2 - 0.4, y, 0.97)
                if near:
                    for sx in (-1, 1): s.add(irn, quad((sx * (w / 2 - 0.42), y, 0), (0, 0, 0.97), (0, 1, 0), uv=(0, 0, 0.5, 1)))
                    for px in np.arange(-w / 2 + 1, w / 2 - 0.5, 2.5): s.box(trimm, px - 0.1, y - 0.5, 0, px + 0.1, y - 0.18, 0.6, 0, skip='zY')
                for px in np.arange(-w / 2 + 1.4, w / 2 - 1, 2.6 if near else 5): creep(px, y + 1.0, 1.0, 1.0, 0.55)
            elif style == 3 and near:
                for a in range(n):
                    cx = -w / 2 + (a + 0.5) * bw; s.panel(irn, cx, y + 0.45, 0.15, ww + 0.2, 0.9, 0, (0, 0, 0.6, 1)); creep(cx, y + 0.8, 0.15, 0.6, 0.4)
            if b and near: s.box(trimm, -w / 2, y - 0.6, 0, w / 2, y - 0.48, 0.06, 0, skip='z')
        # cornice and roof
        s.box(trimm, -w / 2, top - 0.3, -0.45, w / 2, top + 0.1, 0.4, 0, skip='z')
        if near:
            for px in np.arange(-w / 2 + 0.3, w / 2, 0.6): s.box(trimm, px - 0.08, top - 0.45, 0, px + 0.08, top - 0.3, 0.3, 0, skip='zY')
        if style == 0:
            with s.mode(lmk=0.15): s.add(Mat('croof'), quad((-w / 2 - 0.1, top + 0.1, 0.5), (w + 0.2, 0, 0), (0, 2.4, -6)))
            s.box(mat, -w / 2, top, -5.6, w / 2, top + 2.3, -5.4, 0, skip='y')
        else:
            with s.mode(lmk=0.15): s.floor(trimm, -w / 2, -12, w / 2, 0, top + 0.05)
            if style == 1: rail(-w / 2 + 0.2, w / 2 - 0.2, top + 0.1, 0.2)
            else: s.box(mat, -w / 2, top + 0.1, -0.2, w / 2, top + 0.8, 0.1, 0)
            if near:
                for px in np.arange(-w / 2 + 1.5, w / 2 - 1, 3): creep(px, top + 0.9, 0.2, 1.5, 0.6)
                if R.random() < 0.5: s.put(R.choice(['ob_mid0', 'ob_cypress']), R.uniform(-w / 4, w / 4), top, -4, R.uniform(0, 6), 0.7, lit='p', nocast=True)
        if near and R.random() < 0.4: s.put('ob_ivy', R.choice([-1, 1]) * (w / 2 - 1), gh + 0.2, 0.05, 0, R.uniform(1.2, 1.8), nocast=True)
        return top


@world('freeside', share={'night': ''})
def freeside(s):
    R = s.R; night = s.v == 'night'; lit = 1.0 if night else 0.05
    s.sound('nightlife' if night else 'resort', 'tense' if night else 'free')
    s.outdoor(3.2, (-9, 0, -74, 9, 8, 18), 0.6, 2.0); s.subdiv = 4
    if night:
        spindle(s, True, i=0.22); s.sun((0.3, 1, 0.2), '#8090ff', 0.25)
        s.mood('night', wet=0.4, refl=0, reflK=0.6, fog=('#10142a', 0.004, 1.0), rim=['#8090ff', 0.18], facade=[0.5, 0.5, 0.6, 1], grime=0.2, wear=0.4, vol=dict(d=0.007))
        s['crowd'] = 20
    else:
        spindle(s, i=1.05, sun=(0.3, 1, 0.45), si=5.5, k=1.0, haze=0.5, sc='#ffecd4'); s.xk = 1.3
        s.mood('day', fog=('#a8c0d8', 0.0014, 0.9), emit=0.5, rooms=0.7, facade=[0.9, 0.85, 0.8, 1], grime=0.25, wear=0.4, grade=dict(sat=1.05, contrast=1.1), vol=dict(d=0.002))
    # ---- paving with worn colour, banded kerbs and compass roses
    def pcol(x, z):
        t = noise2(x * 0.15, z * 0.08, 4)[:, None]; e = np.clip(np.abs(x) / 5, 0, 1)[:, None]
        return (0.82 + 0.35 * t) * (1.05 - 0.2 * e ** 3) * A((1.0, 0.97, 0.93))
    ground(s, Mat('cobble2', '#e8e0d4'), -5, -130, 5, 34, step=2.5, col=pcol)
    trav = Mat('travertine', '#b8ac9a'); trav2 = Mat('travertine', '#8a8070')
    for sx in (-1, 1):
        a, b = sorted((sx * 5, sx * 10)); ground(s, trav, a, -130, b, 34, step=5, col=lambda x, z: np.repeat(0.85 + 0.25 * noise2(x * 0.2, z * 0.1, 2)[:, None], 3, 1))
        s.floor(trav2, sx * 5 - 0.2, -130, sx * 5 + 0.2, 34, 0.008)
        s.floor(Mat('plain', '#2a2826', 0.8), sx * 4.7 - 0.06, -80, sx * 4.7 + 0.06, 20, 0.008)
    for z in range(-8, -125, -24): s.floor(trav2, -4.8, z - 0.2, 4.8, z + 0.2, 0.008)
    for z in (-8, -20, -56): s.add(oa.M('ob_mosaic', mode='cut'), fit_top(disc(2.2, 32), 4.4, 4.4), T(0, 0.014, z))
    for _ in range(14): s.fdecal(R.choice(['stain', 'dirt']), R.uniform(-6, 6), R.uniform(-70, 14), R.uniform(1.5, 3), ry=R.uniform(0, 6), a=0.3, y=0.012)

    named = {(-1, 4): ('BEAUTIFUL GIRL', '#ff70b0', 'coffee', 'shop', 0), (1, -6): ('FOURRURES', '#ffd080', 'furs', 'shop', 1), (-1, -20): ('PRESSE', '#60c0ff', 'bookshop', 'shop', 3),
             (1, -40): ('EMERGENCY', '#30ffb0', 'bar', 'door', 0), (-1, -34): ('PARADISE', '#ff40a0', 'club', 'door', 1), (1, -58): ('DESIDERATA', '#ffc040', None, 'stairs', 2), (-1, -62): ('INTERCONTINENTAL', '#a0c0ff', 'lounge', 'door', 1)}
    other = [('HI-LO', 'bar'), ('LE MONDE', 'lounge'), ('CRICKETEER', 'bar'), ('SHOZOKU SMITH', 'boutique'), ('CAFÉ', 'coffee'), ('BIJOUX', 'boutique'), ('GALERIE', 'lounge'), ('FLEURS', 'flowers')]
    i = 0
    for sd in (-1, 1):
        marks = [(k[1], 14 if v[0] == 'INTERCONTINENTAL' else 6 if v[0] == 'EMERGENCY' else 9) for k, v in named.items() if k[0] == sd]
        for cz, w, m in lots(R, 32, -124, marks, 7, 12):
            i += 1; near = -76 < cz < 20; x = sd * 8.2; ry = W_ if sd > 0 else E_
            if m:
                nm, nc, room, kind, st = named[(sd, m[0])]
                frontage(s, x, cz, ry, w, 26 if nm == 'INTERCONTINENTAL' else R.uniform(11, 15), i, lit, nm, nc, room, near, kind, st)
                with s.at(x, 0, cz, ry):
                    if nm == 'INTERCONTINENTAL':
                        s.box(brass(), -3, 3.3, 0, 3, 3.5, 2.2, 0.02); s.ceil(lampglow('#ffe0b0', 2), -2.8, 0.2, 2.8, 2.0, 3.29); s.floor(cloth('#7a1a20', 'carpet'), -1.2, 0, 1.2, 3, 0.02)
                        for o in (-2.8, 2.8): s.cyl(brass(), o, 0, 2.0, 0.06, 3.3, 10)
                        s.wash((0, 3.1, 1.1), 5, 1.5, (0, -1, 0), 3000, 8 * lit)
                    if nm == 'BEAUTIFUL GIRL':
                        for o in (-2.8, 2.8): s.put('ob_cafe', o, 0, 0.7, 0.1 * o)
                        s.put('ob_board', 1.4, 0, 0.8, 0.5)
            else:
                oi = i % 8; nm, room = other[oi]; st = (i * 3 + (sd > 0)) % 4
                frontage(s, x, cz, ry, w, R.uniform(8.5, 15), i, lit, nm if i % 2 else None, NEON[oi], room, near, 'shop', st)
                if near:
                    with s.at(x, 0, cz, ry):
                        k = i % 4
                        if room in ('bar', 'coffee') or k == 0:
                            for o in (-1.8, 1.6): s.put('ob_cafe', o, 0, 0.7, R.uniform(-0.15, 0.15))
                            if k != 3: s.put('ob_board', w / 2 - 0.8, 0, 0.8, R.uniform(-0.6, 0.6), lod=1)
                        elif room == 'flowers' or k == 1: s.put('ob_stall', -1.2, 0, 0.65); s.put('ob_urn', w / 2 - 1, 0, 0.55)
                        elif k == 2:
                            for o in (-w / 2 + 0.9, w / 2 - 0.9): s.put('ob_urn', o, 0, 0.55, o)
                        else: s.put('ob_umb%d' % (i % 3), 0, 0, 0.8, 0, 0.9); s.put('ob_cafe', 0, 0, 0.8)
                        if i % 3 == 0 and st == 0: s.blade(nm.split()[0], NEON[oi], w / 2 - 0.3, 9.6, 2.0, i=1.5 * lit, out=0.4)
    frontage(s, 0, 32, N_, 20, 14, 3, lit, near=False, style=1)
    # ---- planters and fountain
    for b in s.L['blocks']:
        if len(b) == 3:
            s.fountain(b[0], b[1], 1.5); s.put('statue', b[0], 2.0, b[1], 0.3, fit=1.3, tint='#f0f0f0'); s.steam(b[0], 1.5, b[1])
            s.add(oa.M('ob_mosaic', mode='cut'), fit_top(disc(3.4, 32), 6.8, 6.8), T(b[0], 0.014, b[1]))
            s.lamp(b[0], 0.8, b[1] + 0.8, '#60c0ff', 5 * lit, r=9); continue
        cx, cz, _, _ = centre(b)
        s.box(trav, b[0], 0, b[1], b[2], 0.55, b[3], 0.03); s.box(trav2, b[0] - 0.06, 0.55, b[1] - 0.06, b[2] + 0.06, 0.65, b[3] + 0.06, 0.02); s.floor(Mat('plain', '#3a2c20', 0.9), b[0] + 0.08, b[1] + 0.08, b[2] - 0.08, b[3] - 0.08, 0.66)
        s.put('ob_tree3' if cz > -20 else 'ob_tree2' if cz > -40 else 'palm', cx, 0.65, cz, cz, 0.85 if cz > -40 else 0.8)
        s.put('fern2', cx, 0.65, cz - 0.6); s.put('ob_shrub2', cx, 0.65, cz + 0.55, 0, 0.6)
        s.key((cx, 0.8, cz + 0.7), (cx, 5, cz), 2800, 4 * lit, 60, key=False)
    s.put('parkbench', -5.15, 0, -11, E_)
    s.put('crab2', -3.2, 0, -0.5, 2.0, 1.0)
    with s.at(-8.2, 0, -20, E_):
        for o in (-3.2, 3.2):
            g_ = enamel('#1e4a34'); s.cb(g_, o, 0, 0.4, 1.1, 2.0, 0.45, 0.02); s.cb(g_, o, 2.0, 0.45, 1.3, 0.15, 0.7, 0.02)
            s.add(g_, sphere(0.6, 10, 5, t0=0), T(o, 2.15, 0.45) @ Sc(1, 0.5, 0.55))
            for j in range(3):
                for q in range(2): s.panel(art.M(f'star{(j * 2 + q + (o > 0) * 3) % 6}', e=0.2), o - 0.23 + q * 0.46, 0.5 + j * 0.55, 0.63, 0.4, 0.52)
    for z in range(10, -110, -12):
        for sd in (-1, 1):
            zz = z + (5 if sd > 0 else 0)
            if any(len(b) == 4 and b[0] - 2 < sd * 6.6 < b[2] + 2 and b[1] - 1 < zz < b[3] + 1 for b in s.L['blocks']) or (sd > 0 and abs(zz + 40) < 2) or (sd < 0 and abs(zz + 62) < 4): zz += 4
            s.put('streetlamp', sd * 6.6, 0, zz, 0, 1.0, light=lit * 1.2 if zz > -80 else 0)
            if night and zz > -80: s.halo((sd * 6.6, 3.9, zz), '#ffc080', 1.8, 0.5)
    for z in (-14, -44, -68): festoon(s, (-8, 7.5, z), (8, 7.5, z - 6), 24, 1.2, 2400, 4 * lit); festoon(s, (8, 7.5, z), (-8, 7.5, z - 6), 24, 1.2, 2400, 0.01)
    # ---- footbridges across the canyon, hung with greenery
    for (z, y) in ((-78, 10.5),):
        s.box(trav, -9, y, z - 1.2, 9, y + 0.4, z + 1.2, 0)
        arc_ = [(px, y - 2.5 + 2.5 * math.sqrt(max(0, 1 - (px / 8.2) ** 2))) for px in np.linspace(-8.2, 8.2, 17)]
        s.ext(trav, [(px, min(py, y - 0.3)) for px, py in arc_] + [(8.2, y + 0.01), (-8.2, y + 0.01)], 2.0, z=z - 1.0)
        for sz in (-1, 1):
            for px in np.arange(-7, 8, 2): s.panel(oa.M('ob_iron'), px, y + 0.9, z + sz * 1.15, 2, 1.0)
            s.box(iron(), -8, y + 1.38, z + sz * 1.15 - 0.03, 8, y + 1.44, z + sz * 1.15 + 0.03, 0)
            for px in (-6, -2.5, 3, 6.2): s.put(R.choice(['ob_casc0', 'ob_casc1', 'ob_vine2']), px + R.uniform(-0.5, 0.5), y + 1.3, z + sz * 1.2, 0 if sz > 0 else PI, R.uniform(0.7, 1.0), nocast=True)
    # ---- the canyon walls: tiers of terraces leaning out over the roofs
    for sd in (-1, 1):
        for t in range(4):
            x0 = (17, 16, 19, 26)[t] + (5 if sd > 0 else 0); y0 = (17, 26, 35, 45)[t] - (3 if sd > 0 else 0); z = 30 - t * 12
            while z > -170 + t * 30:
                L = R.uniform(14, 26); hh = R.uniform(-1.5, 1.5); xa = sd * (x0 + R.uniform(-1, 3) + max(0, -z - 60) * 0.25); xb = sd * (x0 + 60); top = y0 + hh; bot = top - 9
                c = R.choice(FACADES); m_ = Mat('stucco', c, sc=3)
                with s.mode(lmk=0.04):
                    s.box(m_, xa, bot, z - L, xb, top, z, 0, skip='X' if sd > 0 else 'x')
                    s.box(trav, xa - sd * 1.8, bot - 0.5, z - L, xa, bot + 0.9, z, 0)
                    s.box(trav, xa - sd * 0.8, top - 0.5, z - L, xa, top + 0.3, z, 0)
                    if t == 0: s.box(m_, sd * 20, -1, z - L, xb, bot, z, 0, skip='y')
                s.panel(facade('#ffc890', 1.2, 0.45, R.random()), xa - sd * 0.05, top - 4.3, z - L / 2, L - 2, 6.5, -sd * PI / 2, (0, 0, round(L / 3), 2))
                if z > -120 and t < 3:
                    for q in np.arange(z - L + 3, z - 2, 7):
                        s.put(R.choice(['ob_casc0', 'ob_casc1']), xa - sd * 1.8, bot + 0.9, q, -sd * PI / 2, R.uniform(1.4, 2.0), nocast=True)
                if t >= 2 or z < -100: s.put('ob_far', xa + sd * 3, top, z - R.uniform(3, L - 3), R.uniform(0, 6), R.uniform(0.8, 1.2), lit='p', nocast=True)
                z -= L + R.uniform(2, 10)
    # ---- the land beyond, bending up the inside of the hull
    RAD = 700.0
    def f(x, z):
        x, z = np.asarray(x, float), np.asarray(z, float); r = np.minimum(np.abs(x), RAD * 0.95)
        curve = (RAD - np.sqrt(RAD ** 2 - r ** 2)) * 1.5
        far_ = np.clip((-z - 130) / 500, 0, 1)
        return curve * np.clip((np.abs(x) - 20) / 80, 0, 1) + far_ ** 1.3 * 110 + (noise2(x * 0.012, z * 0.012, 5) - 0.45) * 30 * np.clip(np.maximum(far_ * 4, (np.abs(x) - 80) / 80), 0, 1) - 0.5
    s.terrain(oa.tile('ob_land'), -660, -1100, 660, 400, f, 60, 52, lmk=0.02, col=lawn((0.8, 0.85, 0.8), (1.1, 1.05, 0.95), 0.01))
    with s.mode(lmk=0.05): s.floor(trav.but(sc=3), -10, -150, 10, -130, 0.0)
    clear = lambda x, z: not (abs(x) < 90 and z > -240)
    s.trees(['villa'], -300, -600, 300, -140, 70, (1.0, 1.8), f=f, ok=clear, gap=16, lit='p', nocast=True)
    s.trees(['ob_far'], -260, -500, 260, -130, 110, (1.4, 2.6), f=f, ok=clear, gap=9, nocast=True)
    s.trees(['ob_cypress'], -60, -260, 60, -140, 12, (1.0, 1.6), f=f, gap=7, lit='p', nocast=True)
    s.trees(['casino', 'casino2'], -350, -650, 350, -300, 8, (1, 1.6), f=f, gap=60, nocast=True, tint='#c8c8c0')
    # great mesas standing along the hull
    for j, (x, z, w, top) in enumerate(((-190, -330, 30, 100), (210, -420, 36, 120), (-330, -560, 45, 230), (360, -250, 30, 230), (-300, -150, 26, 170), (250, -700, 50, 200))):
        y0 = float(f(x, z)) - 10
        s.box(Mat('stucco', '#d8d0c0', sc=6), x - w, y0, z - w, x + w, top, z + w, 0, skip='y', lit='vl')
        for (ry, ox, oz) in ((0, 0, w), (E_, w, 0), (W_, -w, 0)):
            s.panel(facade('#ffc890', 1.0, 0.35, j * 0.17), x + ox * 1.01, (y0 + top) / 2, z + oz * 1.01, w * 1.9, top - y0 - 6, ry, (0, 0, w / 2, (top - y0) / 5))
        s.box(Mat('stucco', '#c8c0b0', sc=6), x - w * 0.6, top, z - w * 0.6, x + w * 0.6, top + 18, z + w * 0.6, 0, skip='y', lit='vl')
    s.gliders(4, 0, 45, -90, 40)
    for z in (5, -25, -55): s.probe(0, 2, z, (-8.5, 0, z - 15, 8.5, 16, z + 15))
    s.cams(((3, 2, 13), (-1, 6, -25)), ((2, 1.8, -30), (7, 3, -42)), ((3, 1.8, -52), (-7, 5, -63)))


@world('meadow')
def meadow(s):
    R = s.R; s.sound('resort', 'free'); s['open'] = True
    s.outdoor(6, (-16, 0, -58, 16, 6, 16), 0.5, 2.0); s.subdiv = 3
    spindle(s, i=1.1, sun=(0.6, 0.8, 0.5), si=5.5, k=1.0, haze=0.6, sc='#ffecd4'); s.xk = 1.3
    s.mood('day', fog=('#a8c0d8', 0.0016, 0.9), refl=-0.1, reflK=0.7, grime=0.1, wear=0.3, emit=0.6, grade=dict(sat=1.02, contrast=1.1), vol=dict(d=0.0015, far=100), facade=[0.9, 0.85, 0.8, 1])
    g = oa.tile('ob_turf', '#e8e4d8'); side = Mat('rock', '#b8a890', sc=2.5)
    deck = (2.5, -3.5, 12.5, 7.5); pool = (4, -2, 8, 6)
    pathx = lambda z: math.sin(z * 0.3) * 0.5
    trunks = [(b[0], b[1]) for b in s.L['blocks'][2:]]
    near, farb = (-16, -14.5, 16, 30), (-12, -75, 12, -39.5)
    def edge(x, z):
        return np.where(z > -27, -rect_d(x, z, near), -rect_d(x, z, farb))
    def tcol(x, z):
        t = np.clip((noise2(x * 0.13, z * 0.13, 3) - 0.35) / 0.3, 0, 1)[:, None]; t2 = noise2(x * 0.5, z * 0.5, 8)[:, None]
        c = (A((0.82, 0.92, 0.78)) * (1 - t) + A((1.12, 1.06, 0.86)) * t) * (0.9 + 0.2 * t2)
        for (tx, tz) in trunks + [(-7, -6)]:
            d = np.clip(np.hypot(x - tx, z - tz) / 2.2, 0, 1)[:, None]; c = c * (0.7 + 0.3 * d)
        return c
    for (b, hs, sd) in ((near, [deck], 1), (farb, [], 2)):
        n0 = len(s.parts); s.mesa(*b, 80, g, side, hs, sd); del s.parts[n0]
        ground(s, g, *b, hs, 1.0 if b is near else 1.5, tcol)

    # ---- pool terrace
    trav = Mat('travertine', '#d8ccb8')
    s.floorcut(trav, *deck, [pool])
    for (a, b, c, d) in ((deck[0], deck[1], deck[2], deck[1] + 0.3), (deck[0], deck[3] - 0.3, deck[2], deck[3]), (deck[0], deck[1], deck[0] + 0.3, deck[3]), (deck[2] - 0.3, deck[1], deck[2], deck[3])):
        s.floor(Mat('travertine', '#a89880'), a, b, c, d, 0.006, lit='vl')
    x0, z0, x1, z1 = pool
    bed = caustic(Mat('pooltile', '#58b8c8', sc=0.6), 0.7, 0.35)
    # shelving floor: shallow at the near end
    X, Z = np.meshgrid(np.linspace(x0, x1, 5), np.linspace(z1, z0, 9)); dep = -1.0 - 0.9 * np.clip((4 - Z) / 4, 0, 1)
    m = grid(np.stack([X, dep, Z], -1), np.stack([X, -Z], -1)); k = np.clip(1 + (m.P[:, 1] + 1) * 0.45, 0.5, 1); m.C = np.c_[k * 0.8, k, k]; s.add(bed, m, lit='lm')
    for (a, b, c, d) in ((x0, z0, x1, z0), (x1, z1, x0, z1), (x0, z1, x0, z0), (x1, z0, x1, z1)):
        q = quad((a, -1.9, b), (c - a, 0, d - b), (0, 1.9, 0), 2, 4); k = np.clip(0.55 + (q.P[:, 1] + 1.9) * 0.3, 0, 1.1); q.C = np.c_[k * 0.8, k, k]; s.add(bed, q, lit='lm')
        s.add(Mat('pooltile', '#1e4a78', sc=0.6), quad((a + (0.005 if a == c == x0 else -0.005 if a == c else 0), -0.22, b + (0.005 if b == d == z0 else -0.005 if b == d else 0)), (c - a, 0, d - b), (0, 0.22, 0)))
    for i in range(3): s.box(bed, x0, -1.2, z1 - 0.9 + i * 0.3, x0 + 1.6, -0.75 + i * 0.25, z1, 0.01, skip='y')
    # coping stones
    cop = Mat('travertine', '#e4dccc'); L_ = 0.4
    def coping(ax, az, bx, bz):
        n = max(1, round(max(bx - ax, bz - az) / 0.8))
        for i in range(n):
            if bx - ax > bz - az: s.box(cop.k(R.uniform(0.93, 1.0)), ax + (bx - ax) * i / n + 0.005, -0.03, az, ax + (bx - ax) * (i + 1) / n - 0.005, 0.05, bz, 0.02, skip='y')
            else: s.box(cop.k(R.uniform(0.93, 1.0)), ax, -0.03, az + (bz - az) * i / n + 0.005, bx, 0.05, az + (bz - az) * (i + 1) / n - 0.005, 0.02, skip='y')
    coping(x0 - L_, z0 - L_, x1 + L_, z0 + 0.04); coping(x0 - L_, z1 - 0.04, x1 + L_, z1 + L_); coping(x0 - L_, z0 + 0.04, x0 + 0.04, z1 - 0.04); coping(x1 - 0.04, z0 + 0.04, x1 + L_, z1 - 0.04)
    s.add(water('#0e7a90', 0.12, 2.5, 0, 0.0, y=0.62), quad((x0, -0.12, z1), (x1 - x0, 0, 0), (0, 0, z0 - z1), 4, 4), lit='vl')
    for i, z in enumerate((-0.6, 1.0, 3.6, 5.2)):
        s.put('lounger', 10.3, 0, z, W_ + R.uniform(-0.08, 0.08))
        if i % 2 == 0: s.box(cloth(['#3a7a8a', '#c87a50'][i // 2]), 9.7, 0.39, z - 0.25, 10.4, 0.41, z + 0.25, 0.008)
    s.put('ob_umb0', 10.9, 0, 2.3, 0.3, 1.05); s.put('cafetable', 10.6, 0, 2.3, 0, 0.6); s.put('tumbler', 10.6, 0.45, 2.3)
    for o in (-0.25, 0.25): s.pipe(chrome(r=0.2), [(7.7, -1, -1 + o), (7.7, 0.8, -1 + o), (8.3, 0.8, -1 + o), (8.3, 0, -1 + o)], 0.025, 0.2)
    # the awning where orders are taken, on the far side of the terrace
    with s.at(14.9, 0, 1.5, W_):
        s.floor(trav, -2.2, -1.2, 2.2, 2.4, 0.01, lit='vl')
        wd = wood('#7a5a40')
        s.box(trav, -1.6, 0, -0.5, 1.6, 1.05, 0.1, 0.02); s.box(Mat('marble', mode='std'), -1.7, 1.05, -0.55, 1.7, 1.1, 0.2, 0.01)
        for i in range(16): s.box(wd, -1.55 + i * 0.2, 0.1, 0.1, -1.43 + i * 0.2, 0.98, 0.13, 0)
        s.box(Mat('plain', '#101418', 0.08), 0.6, 1.1, -0.1, 0.95, 1.13, 0.12, 0.005); s.floor(lampglow('#60c0ff', 1.5), 0.65, -0.05, 0.9, 0.07, 1.132)
        for sx in (-1.7, 1.7):
            for sz in (-1.2, 0.9): s.cb(wd, sx, 0, sz, 0.1, 2.6 if sz < 0 else 2.3, 0.1, 0.01)
        with s.at(0, 0, -1.3): canopy(s, 0, 2.62, 3.6, 2.3, 0.32, '#2e5a48', True)
        s.box(wd, -1.7, 0, -1.3, 1.7, 2.6, -1.2, 0)
        for y in (1.3, 1.75): s.box(wd, -1.5, y, -1.2, 1.5, y + 0.03, -0.95, 0); s.put('bottlerow%d' % (int(y * 10) % 3), -0.6, y + 0.03, -1.07); s.put('bottlerow1', 0.6, y + 0.03, -1.07)
        s.box(wd, -0.8, 1.1, -0.2, -0.3, 1.13, 0.05, 0.005)
        for i in range(6): s.box(Mat('plain', '#f4f0e8', 0.6), -0.76 + i * 0.075, 1.13, -0.1, -0.71 + i * 0.075, 1.16, -0.06, 0.005); s.box(Mat('plain', ['#f08050', '#c03030', '#f0c060'][i % 3], 0.4), -0.765 + i * 0.075, 1.16, -0.105, -0.705 + i * 0.075, 1.172, -0.055, 0)
    for (x, z) in ((12.2, 7.2), (8.8, -3.1)):
        s.lathe(Mat('travertine', '#c8b8a0'), x, 0, z, [(0, 0), (0.25, 0), (0.35, 0.55), (0.32, 0.55), (0.3, 0.5)], 14); s.put('ob_shrub2', x, 0.45, z, x, 0.6)

    # ---- breakfast
    s.put('irontable', -7, 0, -6, 0, 1.1); s.put('breakfast', -7, 0.825, -6); s.put('ob_umb1', -7, 0, -6, 0.2, 1.15)
    for m in ('table2', 'table3', 'table4'): s.seatmark(m, 'cafechair', 0.15)
    fpatch(s, 'ob_soil', -7, -6, 4.5, 0.35)

    # ---- grove
    kinds = [('ob_tree2', 0.95), ('ob_tree0', 1.0), ('ob_tree3', 1.1), ('ob_tree2', 0.9), ('ob_tree0', 1.05), ('ob_tree1', 0.95)]
    for i, b in enumerate(s.L['blocks'][2:]):
        nm, k = kinds[i]; s.put(nm, b[0], 0, b[1], i * 1.3, k)
        fpatch(s, 'ob_soil', b[0], b[1], 2.6, 0.8)
        for j in range(5):
            a = j * 1.26 + i; d = R.uniform(0.7, 1.0)
            s.put(['ob_flow0', 'fern2', 'ob_flow1', 'ob_grass2', 'ob_flow2'][(i + j) % 5], b[0] + math.cos(a) * d, 0, b[1] + math.sin(a) * d, a, 0.7, lod=1, nocast=True, lit='p')
    # trees and tables beyond the walkable edge
    for i, (x, z, nm, k) in enumerate([(-12, 19, 'ob_mid1', 1.1), (-4, 22, 'ob_mid0', 1.2), (5, 19.5, 'ob_tree2', 1.2), (12.5, 21, 'ob_mid1', 1.0), (-9, 26, 'ob_mid0', 1.2), (1, 27, 'ob_mid1', 1.1), (9, 27, 'ob_mid0', 1.2),
                                       (-8, -61, 'ob_mid1', 1.0), (0, -64, 'ob_mid0', 1.2), (8, -60, 'ob_tree3', 1.2), (-5, -70, 'ob_mid1', 1.1), (6, -70, 'ob_mid0', 1.2), (15.2, -9, 'ob_tree3', 0.9), (-15.3, -6, 'ob_tree2', 0.7), (-15.2, 9, 'ob_tree3', 0.9)]):
        s.put(nm, x, 0, z, i * 1.7, k)
    for i, (x, z) in enumerate([(-8, 17), (1.5, 17.5), (9, 16.8), (-4, -59), (4.5, -60.5)]):
        s.put('ob_bistro', x, 0, z, i); s.put(f'ob_umb{i % 3}', x, 0, z, i, 1.05)
    # borders
    shrubs = ['ob_shrub0', 'ob_shrub1', 'ob_shrub2', 'ob_shrub0', 'ob_azalea']
    s.trees(shrubs, -15.5, 15.0, 15.5, 16.2, 16, (0.8, 1.3), gap=1.6, ok=lambda x, z: abs(x) > 1.5)
    for sx in (-1, 1):
        s.trees(shrubs, min(sx * 14.6, sx * 15.6), -13.5, max(sx * 14.6, sx * 15.6), 14, 13, (0.7, 1.2), gap=1.7, ok=lambda x, z: not (x > 0 and -1.5 < z < 4.5))
        s.trees(shrubs, min(sx * 10.6, sx * 11.5), -57, max(sx * 10.6, sx * 11.5), -41, 8, (0.7, 1.1), gap=1.8)
    s.trees(shrubs, -11, -58.5, 11, -57, 9, (0.8, 1.2), gap=1.8)

    # ---- sward
    def pick(x, z):
        if rect_d(x, z, deck) < 0.9 or math.hypot(x + 7, z + 6) < 2.3: return None
        if z > -15 and abs(x - pathx(z)) < 1.0: return None
        e = float(edge(x, z)); n = float(noise2(x * 0.18, z * 0.18, 5))
        if e < 2.6 or (z < -13 and z > -15): return R.choice(['ob_flow0', 'ob_flow1', 'ob_flow2', 'ob_grass2', 'ob_grass1'])
        if n > 0.62: return R.choice(['ob_flow0', 'ob_flow1', 'ob_grass1', 'ob_flow2'])
        if n > 0.55: return 'ob_grass1'
        return 'ob_grass0'
    sward(s, -15.6, -14.2, 15.6, 18, 1.6, pick, sc=(1.0, 1.4))
    sward(s, -11.6, -60, 11.6, -40, 2.1, pick, sc=(1.2, 1.6))
    sward(s, -14, 20, 14, 28, 3.0, lambda x, z: 'lawn' if x < 0 else 'lawn2')
    # stepping path
    st = Mat('travertine', '#8a8274')
    for i, z in enumerate(np.arange(15, -14, -0.95)):
        flagstone(s, st.k(R.uniform(0.8, 1.0)), pathx(z) + (0.2 if i % 2 else -0.2), z, R.uniform(0.4, 0.55), 0.72, 0.03, 7)
    for i in range(5):
        t = (i + 1) / 6; flagstone(s, st, pathx(-1) + (-5.2 - pathx(-1)) * t, -1 - 3.6 * t, 0.36, 0.8, 0.03)
    # iron bridge
    ir = enamel('#24382e')
    s.box(Mat('planks', '#c0b0a0'), -2.2, -0.25, -39.8, 2.2, 0, -14.2, 0.01)
    for sx in (-2.25, 2.25):
        s.railing(ir, [(sx, -14.5), (sx, -39.5)], 1.1, gap=2.5, r=0.03, bars=0.35, mid=0)
        s.ibeam((sx, -0.45, -14.5), (sx, -0.45, -39.5), 0.5, ir)
        up = [(sx, math.sin(t * PI) * 5, -14.5 - t * 25) for t in np.linspace(0, 1, 21)]; lo = [(sx, -math.sin(t * PI) * 6 - 0.4, -14.5 - t * 25) for t in np.linspace(0, 1, 21)]
        s.sweep(ir, rrect(0.3, 0.4, 0.05, 1), up, closed=True); s.sweep(ir, rrect(0.35, 0.5, 0.05, 1), lo, closed=True)
        for j in range(1, 20):
            s.rod(ir, (sx, 0, up[j][2]), up[j], 0.03, 6, caps=False); s.rod(ir, (sx, -0.6, up[j][2]), lo[j], 0.06, 6, caps=False)
            if j % 2 and j < 19: s.rod(ir, lo[j], (sx, -0.6, lo[j + 1][2]), 0.04, 4, caps=False)
        for z in (-14.5, -39.5): s.cb(Mat('travertine'), sx * 1.1, -1, z, 0.7, 2.4, 0.7, 0.03); s.put('streetlamp', sx * 1.1, 1.4, z, 0, 0.5, light=0)
    for j in range(6, 15, 2):
        t = j / 20; s.rod(ir, (-2.25, math.sin(t * PI) * 5, -14.5 - t * 25), (2.25, math.sin(t * PI) * 5, -14.5 - t * 25), 0.06, 6)
    for (x0, x1, z) in ((-16, -2.5, -14.4), (2.5, 16, -14.4), (-12, -2.5, -39.6), (2.5, 12, -39.6)): s.railing(ir, [(x0, z), (x1, z)], 1.0, gap=2, bars=0.4, mid=1)
    # creepers over the cliff edge
    for x in np.arange(-15, 15, 3.2):
        if abs(x) > 4: s.put('ob_vine', x + R.uniform(-0.5, 0.5), 0, -14.55, N_, R.uniform(1.0, 1.5), nocast=True)
    for x in np.arange(-11, 11, 3.5):
        if abs(x) > 4: s.put('ob_vine2' if int(x) % 2 else 'ob_vine', x, 0, -39.45, 0, R.uniform(1.0, 1.4), nocast=True)
    # Desiderata far below, the land curving up toward the hull
    Y = -70
    def f(x, z):
        x, z = np.asarray(x, float), np.asarray(z, float); r = np.abs(x)
        return Y + np.maximum(0, noise2(x * 0.006, z * 0.006, 5) - 0.45) * 50 * np.clip((np.abs(z + 27) - 15) / 40, 0, 1) + (np.maximum(r - 150, 0) ** 2) / 1400 - 6 * np.exp(-((x + 150) ** 2 + (z + 200) ** 2) / 6000)
    s.terrain(oa.tile('ob_land'), -800, -800, 800, 600, f, 64, 56, lmk=0.04, col=lawn((0.8, 0.85, 0.8), (1.1, 1.05, 0.95), 0.01))
    s.add(water('#1a6a90', 0.3, 0.3), disc(75, 32), T(-150, Y - 1.5, -200), lit='vl')
    with s.mode(lmk=0.1): s.floor(Mat('travertine', sc=4), -300, -32, 300, -22, Y + 0.3)
    free_ = lambda x, z: not (abs(x) < 30 and -90 < z < 45) and abs(z + 27) > 14 and math.hypot(x + 150, z + 200) > 95
    s.trees(['villa'], -260, -300, 260, 120, 45, (1.0, 1.6), f=f, ok=free_, gap=18, lit='p', nocast=True)
    s.trees(['ob_far'], -260, -300, 260, 120, 160, (1.3, 2.2), f=f, ok=free_, gap=8, nocast=True)
    s.trees(['casino', 'casino2', 'casino3'], -400, -550, 400, -150, 9, (1.0, 1.8), f=f, ok=free_, gap=70, nocast=True, tint='#b8b8b0')
    # other mesas standing out of the valley
    for i, (x, z, w, top) in enumerate(((-75, -60, 14, -12), (80, -95, 16, -6), (-60, 40, 12, -18), (70, 30, 13, -10), (-30, -150, 18, -4), (45, -170, 14, -15))):
        s.box(Mat('stucco', '#d8d0c0', sc=3), x - w, Y - 5, z - w, x + w, top, z + w, 0, skip='y', lit='vl')
        for (ry, ox, oz) in ((0, 0, w), (PI, 0, -w), (E_, w, 0), (W_, -w, 0)):
            s.panel(facade('#ffc890', 1.0, 0.3, i * 0.2), x + ox * 1.005, (Y + top) / 2, z + oz * 1.005, w * 1.9, top - Y - 4, ry, (0, 0, w / 1.5, (top - Y) / 3.5))
        s.floor(g, x - w, z - w, x + w, z + w, top + 0.05, lit='vl')
        for j in range(5): s.put('ob_mid%d' % (j % 2) if j < 2 else 'ob_far', x + R.uniform(-w, w) * 0.7, top, z + R.uniform(-w, w) * 0.7, j, R.uniform(0.9, 1.3), lit='p', nocast=True)
    s.gliders(5, 0, -10, -60, 45)
    s.spare('glider', 0, 6, -24); s.spare('crab2', 0, 0.5, -44, 'crab')
    for (x, z, ry, p) in ((-11, -9, 2.5, 'talk'), (-10, -8.2, -0.6, ''), (12.5, -6, -1.2, 'idle2'), (-12, 11, 1.5, ''), (6, 11, 3, 'talk'), (6.5, 10, 0.4, ''), (-3, 10, 2, 'idle3'), (12.8, 9, -1.5, '')): s.crowd_at(x, z, ry, p)
    s.spotmark('span', 0, 0, -24)
    s.probe(6, 2, 2); s.probe(0, 2, -27)
    s.cams(((-1, 2.6, 12), (2, 0, -25)), ((-3, 1.8, -2), (-7, 1, -6)), ((-8, 2.5, -13.5), (-40, -30, -80)), ((1, 2, 8), (7, 0, 1)))


@world('resto')
def resto(s):
    R = s.R; s.sound('cafe', 'calm'); H = 6; s.h = H; s['camAreas'] = [[-8, -8, 8, 8]]; s.hall(8, 0.4); s.vol = (-9, 0, -9, 9, 6, 15); s.subdiv = 2.0; s.xk = 0.85
    s.skyfx('spindle', top='#04060e', hor='#2a2440', sun='#8090ff', k=1, p=[0.85, 1, 0, 0], land=orbitflora.skyland()); s.hdri('overcast', 0.12, show=False, tint='#8090d0')
    s.mood('room', env='dusk', grime=0.1, wear=0.3, fog=('#141830', 0.004, 1.0), refl=-1, reflK=0.9, rim=['#ffc890', 0.15], facade=[0.4, 0.4, 0.5, 1], vol=dict(d=0.008, far=40), grade=dict(bloom=0.1, contrast=1.1, vig=0.45))
    rw = Mat('rosewood', r=0.3); gd = gold('#c8a050', 0.3); lac = Mat('plain', '#141012', 0.18); vel = cloth('#6a1420', 'velvet'); vel2 = cloth('#3a0c14', 'velvet')
    fl = Mat('parquet', '#a88a70', r=0.25); deck = Mat('planks', '#907060')
    s.floor(fl, -8.5, -8.5, 8.5, 8.5); s.floor(deck, -2.3, 8.5, 2.3, 14.5)
    s.box(rw, -8.5, -1.5, -8.5, 8.5, -0.01, 8.5, 0, skip='Y'); s.box(rw, -2.3, -0.5, 8.5, 2.3, -0.01, 14.5, 0, skip='Y')
    s.sea(-700, -700, 700, 700, -1, '#08101c', 0.2, 0.5)

    # ---- floor: marquetry under the host's table, a runner from the gangway, rugs under the other tables
    s.add(oa.M('ob_inlay', '#d8c8b8', mode='cut'), fit_top(disc(3.3, 48), 6.6, 6.6), T(0, 0.008, 0))
    s.add(gd, disc(3.28, 48, 3.2), T(0, 0.012, 0))
    carp = oa.M('ob_carpet', '#c8b8b0', mode='cloth')
    s.floor(carp, -0.9, 3.35, 0.9, 6.95, 0.012, uv=(0, 0, 1, 1), lit='lm')
    s.floor(carp, -0.8, 8.6, 0.8, 11.8, 0.012, uv=(0, 0, 1, 1), lit='lm'); s.floor(carp, -0.8, 11.8, 0.8, 14.4, 0.012, uv=(0, 0, 1, 1), lit='lm')
    for (x, z, ry) in ((-5, -2, 0.1), (5, -2, -0.15), (-5, 4, -0.08), (5, 4, 0.12)):
        with s.at(x, 0, z, ry + PI / 2): s.floor(carp, -1.5, -2.2, 1.5, 2.2, 0.012, uv=(0, 0, 1, 1), lit='lm')
    for sx in (-1, 1):
        s.floor(rw, sx * 7.3 - 0.12, -5.5, sx * 7.3 + 0.12, 7.4, 0.006); s.floor(gd, sx * 7.1 - 0.015, -5.5, sx * 7.1 + 0.015, 7.2, 0.007)
    s.floor(rw, -7.42, 7.3, 7.42, 7.54, 0.006); s.floor(gd, -7.1, 7.19, 7.1, 7.22, 0.007)

    # ---- roof: dark lacquer with a stepped, lit lantern over the middle
    s.poly(Mat('coffer', '#6a5448'), [(-8.5, -8.5), (8.5, -8.5), (8.5, 8.5), (-8.5, 8.5)], H, [[(-3.5, -3.5), (3.5, -3.5), (3.5, 3.5), (-3.5, 3.5)]], down=True)
    for (a, y0, y1) in ((3.5, H, H + 0.6), (2.6, H + 0.6, H + 1.2)):
        for (p, q) in (((-a, -a), (a, -a)), ((a, -a), (a, a)), ((a, a), (-a, a)), ((-a, a), (-a, -a))): s.wallq(rw, *p, *q, y0, y1)
        b = a - 0.9
        if a > 3: s.poly(rw, [(-a, -a), (a, -a), (a, a), (-a, a)], y1, [[(-b, -b), (b, -b), (b, b), (-b, b)]], down=True)
        else: s.ceil(rw, -a, -a, a, a, y1)
        c = a - 0.12; P = [(-c, -c), (c, -c), (c, c), (-c, c), (-c, -c)]
        for (p, q) in zip(P[:-1], P[1:]): s.led((p[0], y0 + 0.08, p[1]), (q[0], y0 + 0.08, q[1]), 2500, 4, 0.05, i=1.6, d=(-p[0] * 0.1 - q[0] * 0.1, 0.6, -p[1] * 0.1 - q[1] * 0.1), key=False)
        s.sweep(gd, rrect(0.08, 0.08, 0.01, 1), [(p[0] * a / c, y0, p[1] * a / c) for p in P[:4]], closed=True, loop=True)
    s.add(oa.M('ob_inlay', '#c8a878', mode='cut'), fit_top(disc(2.3, 32), 4.6, 4.6).flip(), T(0, H + 1.18, 0))
    for i in (-4.25, 4.25):
        s.box(rw, -8.5, H - 0.35, i - 0.15, 8.5, H, i + 0.15, 0.02, skip='Y'); s.box(rw, i - 0.15, H - 0.34, -8.5, i + 0.15, H, 8.5, 0.02, skip='Y')
        s.box(gd, -8.5, H - 0.37, i - 0.03, 8.5, H - 0.35, i + 0.03, 0); s.box(gd, i - 0.03, H - 0.36, -8.5, i + 0.03, H - 0.34, 8.5, 0)
    s.box(rw, -9, H + 0.02, -9, 9, H + 0.5, -3.6, 0); s.box(rw, -9, H + 0.02, 3.6, 9, H + 0.5, 9, 0); s.box(rw, -9, H + 0.02, -3.6, -3.6, H + 0.5, 3.6, 0); s.box(rw, 3.6, H + 0.02, -3.6, 9, H + 0.5, 3.6, 0)
    s.mesh(Mat('roof', '#806060'), [(-9, 6.5, 9), (9, 6.5, 9), (9, 6.5, -9), (-9, 6.5, -9), (-4, 7.6, 4), (4, 7.6, 4), (4, 7.6, -4), (-4, 7.6, -4), (0, 10, 0)], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 8), (5, 6, 8), (6, 7, 8), (7, 4, 8)], 10)

    # ---- fluted lacquer columns with fan sconces
    cols = set()
    for i in np.linspace(-8.5, 8.5, 5):
        for (x, z) in ((i, -8.5), (i, 8.5), (-8.5, i), (8.5, i)):
            if not (z == 8.5 and i == 0): cols.add((float(x), float(z)))
    for (x, z) in sorted(cols):
        s.cb(rw, x, 0, z, 0.5, 1.1, 0.5, 0.02); s.cb(gd, x, 1.1, z, 0.54, 0.05, 0.54, 0); s.cb(lac, x, 1.15, z, 0.34, H - 1.6, 0.34, 0.03)
        for j in range(3): s.cb(gd if j == 1 else rw, x, H - 0.75 + j * 0.25, z, 0.42 + j * 0.14, 0.25, 0.42 + j * 0.14, 0.01)
        for o in (-0.09, 0.09):
            s.box(gd, x + o - 0.012, 1.3, z - 0.18, x + o + 0.012, H - 0.9, z + 0.18, 0); s.box(gd, x - 0.18, 1.3, z + o - 0.012, x + 0.18, H - 0.9, z + o + 0.012, 0)
        if z > -8:
            ry = facing(x, z, x * 0.6 if abs(z) > 8 else 0, z * 0.6 if abs(x) > 8 else 0)
            with s.at(x, 0, z, ry): s.put('ob_sconce', 0, 2.7, 0.17, 0, 1.3); s.lamp(0, 2.9, 0.6, 2500, 1.4, r=5, key=False)
    for (x, z, ry) in ((0, 8.5, N_), (-8.5, 0, E_), (8.5, 0, W_)):
        with s.at(x, 0, z, ry):
            s.box(rw, -8.5, H - 0.6, -0.15, 8.5, H, 0.15, 0.02); s.box(gd, -8.5, H - 0.62, 0.1, 8.5, H - 0.56, 0.17, 0)
            for j in range(4):
                cx = -6.375 + j * 4.25
                for o in (-1, 1): swag(s, vel, cx + (o - 1) * 1.0, cx + (o + 1) * 1.0, H - 0.6, 0.55, 0.12, trim=gd)
                s.ball(gd, cx, H - 0.75, 0.16, 0.07, 8); s.cyl(gd, cx, H - 1.15, 0.16, 0.06, 0.3, 8, r2=0.02)
                if not (z == 8.5 and abs(cx) < 3):
                    for sx in (-1, 1): tied(s, vel, cx + sx * 1.5, H - 0.6, 0.9, sx, 0.0, 1.5, j * 3 + sx + 5, gd)

    # ---- terraces beyond the rail: a piano lounge to port, supper tables to starboard
    for (x0, x1, z0, z1) in ((-13, -8.5, -7, 6.5), (8.5, 12.5, -6, 7)):
        s.floor(deck, x0, z0, x1, z1, -0.15); s.box(rw, x0, -1.5, z0, x1, -0.16, z1, 0, skip='Y')
    railrun(s, [(-8.5, -8.5), (-8.5, -7), (-13, -7), (-13, 6.5), (-8.5, 6.5), (-8.5, 8.5), (-2.3, 8.5), (-2.3, 14.5), (2.3, 14.5), (2.3, 8.5), (8.5, 8.5), (8.5, 7), (12.5, 7), (12.5, -6), (8.5, -6), (8.5, -8.5)], rw, gd, y=0.0, c='#a08868')
    s.box(rw, -8.6, -0.15, -7, -8.4, 0.0, 6.5, 0); s.box(rw, 8.4, -0.15, -6, 8.6, 0.0, 7, 0)
    y = -0.15
    s.cyl(rw, -10.9, y, -3.6, 1.7, 0.2, 28); s.torus(gd, -10.9, y + 0.2, -3.6, 1.7, 0.02, 28, 4)
    s.put('ob_piano', -10.9, y + 0.2, -3.4, 0.9); s.key((-8.8, 5, -1.5), (-10.9, 0.8, -3.6), 2800, 7, 40, vol=0.8)
    s.put('ob_flowers', -12.4, y, -6.3, 0, 1.2)
    for (x, z, k) in ((-10.6, 1.2, 0), (-10.8, 4.4, 1), (10.4, -3.8, 0), (10.6, -0.4, 1), (10.3, 2.6, 0), (10.6, 5.3, 1)):
        s.put('ob_table1', x, y, z, R.uniform(0, 6), 1.15, light=2.2)
        for a in (0.6, 3.7):
            a += z; s.put('ob_chair', x + math.sin(a) * 1.0, y, z + math.cos(a) * 1.0, a + PI + R.uniform(-0.2, 0.2))
        s.key((x * 0.85, 5.2, z), (x, 0.6, z), 2700, 3.5, 35)
    for (x, z) in ((-12.6, -0.8), (12.1, -5.6), (12.1, 6.6), (-12.6, 6.1)): s.put('potpalm', x, y, z, z, 1.1)
    for sx, xo, z0, z1 in ((-1, 12.9, -7, 6.5), (1, 12.4, -6, 7)):
        zs = np.linspace(z0, z1, 4)
        for z in zs: s.cyl(lac, sx * xo, 0, z, 0.04, 3.2, 6); s.ball(gd, sx * xo, 3.25, z, 0.07, 6); festoon(s, (sx * 8.6, 4.6, z), (sx * xo, 3.2, z), 10, 0.4, 2400, 0.8)
        for a, b in zip(zs[:-1], zs[1:]): festoon(s, (sx * xo, 3.2, a), (sx * xo, 3.2, b), 12, 0.5, 2400, 1.0)

    # ---- stage
    s.box(rw, -8.5, 0, -8.8, 8.5, H, -8.5, 0)
    with s.at(0, 0, -8.5):
        s.curtain(vel2, 0, 8.6, 5.2, 0, 0.08, folds=30, depth=0.08)
        s.panel(oa.M('ob_deco', '#e0c090', mode='cut', e=0.12), 0, 2.6, 0.22, 6.4, 4.4)
        for sx in (-1, 1):
            # stepped proscenium
            for j in range(3):
                x = sx * (4.15 + j * 0.28); s.box(lac if j != 1 else rw, x - 0.14, 0, 0, x + 0.14, 5.0 + j * 0.2, 0.9 - j * 0.2, 0.02, skip='z'); s.box(gd, x - 0.02, 0.4, 0.9 - j * 0.2, x + 0.02, 4.9 + j * 0.2, 0.92 - j * 0.2, 0)
            tied(s, vel, sx * 3.45, 4.4, 1.2, sx, 0.75, 1.4, 7 + sx, gd, y=0.4)
            s.put('ob_flowers', sx * 3.6, 0.4, 2.6, sx, 0.8)
        s.box(lac, -4.9, 4.8, 0, 4.9, 5.6, 0.95, 0.03); s.box(gd, -4.9, 4.78, 0.9, 4.9, 4.84, 0.98, 0); s.box(gd, -4.9, 5.56, 0.9, 4.9, 5.62, 0.98, 0)
        for j in range(5): swag(s, vel, -4 + j * 1.6, -2.4 + j * 1.6, 4.8, 0.45, 0.85, trim=gd)
        s.sign('VINGTIÈME SIÈCLE', 0, 5.2, 0.5, z=0.95, fg='#f0d890', bg='#141012', f='roman', e=1.4, d=0.01, border=False)
        # panelled flanks
        for sx in (-1, 1):
            a, b = sorted((sx * 5.0, sx * 8.4)); s.wallface(cloth('#4a2a28', 'velvet'), a, b, 0, H, z=0.01)
            with s.at(0, 0, 0.01): s.raised(rw, a, b, 0, 1.1, 3, tmat=gd); s.trim(gd, 'rail', a, b, 1.1, k=1.5)
    s.box(rw, -4, 0, -8.5, 4, 0.4, -5.5, 0.02); s.lift(-4, -8.5, 4, -5.5, 0.4); s.floor(Mat('parquet', '#6a5040', r=0.2), -4, -8.5, 4, -5.5, 0.405)
    with s.at(0, 0, -5.5): s.panels(rw, -4, 4, 0.05, 0.35, 12, 1, 0.03, 0.015)
    s.box(gd, -4.02, 0.37, -5.52, 4.02, 0.41, -5.47, 0)
    for x in np.linspace(-3.6, 3.6, 13):
        s.add(gd, sphere(0.09, 8, 4, t0=0), T(x, 0.4, -5.65) @ Sc(1.3, 0.8, 0.8)); s.ball(lampglow('#ffc080', 6), x, 0.44, -5.74, 0.035, 6)
    s.strip((-3.6, 0.6, -5.9), (3.6, 0.6, -5.9), '#ffb070', 3 * LK, d=(0, 0.5, -1), key=False)
    s.spotmark('stage', 0, 0.4, -6.8)
    for sx in (-1, 1): s.key((sx * 3, 5.5, -1), (0, 1.2, -6.8), '#ffd8b0', 7, 40, vol=1.0)
    s.key((0, 4.6, -6.2), (0, 2.4, -8.3), '#ffb070', 4, 90, key=False)

    # ---- tables
    for b in s.L['blocks'][:5]:
        x0, z0 = b[0], b[1]
        if x0 == 0:
            s.put('dintable', 0, 0, 0, 0.4, light=1.0, tint='#d8d0c4')
            for m in ('seat', 'seat2', 'seat3'): s.seatmark(m, 'giltchair', 0.1)
            s.put('ob_bucket', -0.75, 0, -0.7, 1.0)
        else:
            s.put('ob_table0', x0, 0, z0, R.uniform(0, 6), light=2.5)
            for i in range(3):
                a = i * 2.1 + x0; x, z = x0 + math.sin(a) * 1.15, z0 + math.cos(a) * 1.15; s.put('giltchair', x, 0, z, a + PI)
                if i < 2: s.crowd_at(x, z, a + PI, 'sit')
            s.put('ob_bucket', x0 + math.sin(x0 + 1.05) * 0.95, 0, z0 + math.cos(x0 + 1.05) * 0.95, a, lod=1)
        deco_lamp(s, x0, 3.5 if x0 else 4.3, z0, H if x0 else H + 1.2, 2600, 2.5 if x0 else 4, 0.42 if x0 else 0.9)
        s.key((x0 + 0.8, 5.4, z0 + 0.8), (x0, 0.7, z0), 2700, 6 if x0 else 4, 32, vol=0.5)
    s.key((0.2, 3.2, 2.2), (1.4, 1.2, 0), '#ffd0a0', 1.6, 40); s.key((-0.2, 3.2, 2.2), (-1.4, 1.2, 0), '#ffd0a0', 1.6, 40)
    s.key((0, 5.4, 6.5), (0, 0, 5.2), 2700, 4, 40)
    # garlands of light strung from the lantern to the corners
    for sx in (-1, 1):
        for sz in (-1, 1): festoon(s, (sx * 3.5, H - 0.1, sz * 3.5), (sx * 8.3, H - 0.8, sz * 8.3), 14, 0.7, 2400, 0.8)

    # ---- 3Jane's box
    s.floor(cloth('#6a1a24', 'carpet'), 5.3, -8.4, 8.4, -5.6, 0.015)
    s.put('couch_v', 7.0, 0, -7.9, 0, tint='#8a1a28'); railrun(s, [(5.3, -8.4), (5.3, -6.6)], rw, gd, 0.9)
    s.rtab(7.3, -6.9, 0.3, 0.6, Mat('bmarble', mode='std'), gd); s.put('ob_bucket', 7.9, 0, -6.6); s.candle(7.3, 0.6, -6.9, 0.15, 0.8); s.put('wineglass', 7.15, 0.6, -6.8, lod=1)
    s.lamp(6.3, 2.8, -6.0, '#ffd0a0', 3, r=5); s.put('potpalm', 8.2, 0, -5.9, 1, 0.9)
    with s.at(6.9, 0, -8.45): s.pic('art5', 0, 2.6, 1.5, z=0.02, light=1.5); s.put('ob_sconce', -1.3, 2.4, 0, 0, 1.3); s.put('ob_sconce', 1.3, 2.4, 0, 0, 1.3)
    with s.at(6.9, 0, -5.6): swag(s, vel, -1.6, 0, 4.2, 0.5, 0, trim=gd); swag(s, vel, 0, 1.6, 4.2, 0.5, 0, trim=gd)
    s.box(vel2, 5.3, 4.2, -8.5, 8.5, 4.4, -5.6, 0.02); s.cyl(gd, 5.3, 0, -5.6, 0.04, 4.2, 8); s.cyl(gd, 8.4, 0, -5.6, 0.04, 4.2, 8)

    # ---- bar
    with s.at(-6.6, 0, -7.3): s.counter(-1.4, 1.4, 0.6, 1.05, rw, Mat('bmarble', mode='std'), strip=2600); s.scatter(['wineglass', 'tumbler', 'bottle0', 'wineglass'], -1.1, -0.4, 1.1, -0.15, 6, y=1.05, sc=1.0, gap=0.15, avoid=False)
    with s.at(-6.6, 0, -8.45):
        s.backbar(-1.5, 1.5, 1.0, 4, glowc=2600, body=rw, i=1.6); s.panel(oa.M('ob_deco', mode='cut', e=0.15), 0, 3.9, 0.05, 3.0, 1.8)
    s.lamp(-6.6, 3.2, -6.6, 2600, 3, r=6)
    for x in (-7.4, -6.0): deco_lamp(s, x, 2.9, -7.5, H, 2600, 1.2, 0.22)
    s.put('ob_trolley', -4.6, 0, -7.6, 0.2)

    # ---- gangway
    for sx in (-1, 1):
        for z in (11.5, 14.5):
            s.cb(rw, sx * 2.3, 0, z, 0.2, 1.3, 0.2, 0.02); s.cyl(gd, sx * 2.3, 1.3, z, 0.03, 0.5, 6); s.ball(lampglow('#ffc070', 5), sx * 2.3, 1.95, z, 0.15, 12)
            s.lamp(sx * 2.0, 2.1, z - 0.2, 2500, 1.5, r=5)
        s.put('ob_flowers', sx * 3.0, 0, 8.2, sx, 0.9)
        s.put('potpalm', sx * 7.9, 0, 7.9, sx, 1.1)
    s.lamp(0, 3, 12, '#8090ff', 1.5, r=8)
    for i in range(9):
        a = i / 9 * TAU + 0.3; d = R.uniform(40, 110); s.put('barge', math.cos(a) * d, -1, math.sin(a) * d, -a, R.uniform(0.9, 1.4), nocast=True)
    for i in range(40):
        a = R.uniform(0, TAU); d = R.uniform(16, 45); x, z = math.cos(a) * d, math.sin(a) * d
        if abs(x) < 14 and -10 < z < 16: continue
        s.ball(lampglow(R.choice(['#ffb060', '#ff9060', '#ffd090']), 5), x, -0.9, z, 0.12, 4, sy=0.7)
    s.skyline(0, 0, 240, 340, 50, y=-2, h0=10, h1=50, on=0.5, beacon=False, e=1.4)
    s.probe(0, 2, 2, (-8.5, 0, -8.5, 8.5, H, 8.5))
    s.cams(((4, 2.2, 7.5), (-1, 1.5, -6)), ((1, 1.8, 13.5), (30, 3, 20)), ((-3, 1.7, -3), (5, 1.2, 4)))


def celldoor(s, num, c, leaf, frame):
    """Enamelled cell door in a recess, its number lit above a black sensor."""
    blk = Mat('plain', '#08090c', 0.12); ch = chrome('#a8b0c0', 0.25)
    s.quad(Mat('plain', '#050608', 0.9), (-0.55, 0, -0.16), (1.1, 0, 0), (0, 2.2, 0))
    s.box(leaf, -0.52, 0.02, -0.16, 0.52, 2.17, -0.1, 0.015, skip='z')
    s.rectframe(frame, 0, 1.1, 1.1, 2.2, 0.07, 0.05, bottom=False)
    for y in (0.35, 1.25): s.box(leaf.k(0.8), -0.4, y, -0.1, 0.4, y + 0.7, -0.09, 0.01, skip='z')
    s.box(ch, -0.5, 0.03, -0.1, 0.5, 0.25, -0.095, 0); s.box(ch, 0.36, 0.95, -0.1, 0.42, 1.2, -0.07, 0.005)
    s.box(blk, -0.2, 1.5, -0.1, 0.2, 2.08, -0.08, 0.005)
    s.panel(oa.lit('ob_nums', 2.2, '#ffffff' if num != 35 else '#80b0ff'), 0, 1.9, -0.077, 0.3, 0.3, 0, _num(num))
    s.cyl(ch, 0, 1.63, -0.08, 0.07, 0.02, 14, axis='z'); s.add(blk, sphere(0.055, 12, 6, t0=0), T(0, 1.63, -0.06) @ Rx(PI / 2) @ Sc(1, 0.6, 1))
    s.ball(lampglow(c, 10), 0.12, 1.63, -0.075, 0.014, 6)
    s.box(lampglow(c, 4), -0.5, 0.0, -0.1, 0.5, 0.018, -0.09, 0)

def _num(n):
    u0, v0, u1, v1 = sub(n - 30, 8, 2, 0.0); h = v1 - v0; return (u0, v0 + h * 0.22, u1, v1 - h * 0.22)


@world('cells')
def cells(s):
    R = s.R; H = 2.8; s.h = H; s.sound('club', 'tense'); s.density = 10; s.cell = 0.25; s.subdiv = 1.2; s.vol = (-1.8, 0, -24.5, 2.4, 3, 9.3)
    s.mood('tech', env='night', wear=0.35, grime=0.15, refl=0, reflK=0.7, fog=('#050a1c', 0.022, 0.8), rim=['#5080ff', 0.25], vol=dict(d=0.014), skinGrey=0.5, grade=dict(bloom=0.1, contrast=1.1, sat=0.95, vig=0.45)); s.xk = 0.6
    fl = Mat('polish', '#3a4250', r=0.18); wall = Mat('clean', '#5a6478'); rib = Mat('fluted', '#4a5470', sc=0.6); frame = metal('#7a8090', 0.35)
    leaf = Mat('plain', '#8a94a8', 0.22); dark = Mat('plain', '#10131c', 0.4); blue = '#3a68ff'
    W = 1.7; Z0, Z1 = -24.3, 6.3
    s.floor(fl, -W, Z0, W, Z1); s.ceil(dark, -W, Z0, W, Z1, H)
    # inlaid guide lines
    for sx in (-1, 1): s.floor(frame, sx * 0.9 - 0.015, Z0, sx * 0.9 + 0.015, 1.0, 0.004); s.floor(Mat('polish', '#1c2030', r=0.15), min(sx * 0.95, sx * W), Z0, max(sx * 0.95, sx * W), Z1, 0.003)
    zs = list(range(-2, -24, -3)); n = 30; doors = {}
    for z in zs:
        for sx in (-1, 1):
            num = 35 if (z == -8 and sx > 0) else 43 if (z == -20 and sx < 0) else n
            if num == n:
                n += 1
                if n in (35, 43): n += 1
            doors[(sx, z)] = num
    for sx in (-1, 1):
        ry = -sx * PI / 2; lx = lambda z: z * sx   # local x along the wall
        with s.at(sx * W, 0, 0, ry):
            a, b = sorted((lx(Z0), lx(Z1)))
            hs = [(lx(z), 0, 1.1, 2.2) for z in zs] + ([(lx(3), 0, 3.0, 2.5)] if sx > 0 else [])
            s.wallface(wall, a, b, 0, H, hs, 0.16, reveal=frame)
            s.trim(frame, 'rail', a, b, 2.45, k=1.2)
            for z in zs:
                num = doors[(sx, z)]; c = '#4080ff' if num == 35 else '#ff3060' if num == 43 or num % 3 else '#ff9040'
                with s.at(lx(z), 0, 0):
                    celldoor(s, num, c, leaf, frame)
                    if num == 35: s.lamp(0, 0.25, 0.3, '#4080ff', 2.0, r=4); s.box(lampglow('#4080ff', 5), -0.62, 2.3, 0, 0.62, 2.33, 0.02, 0); s.lamp(0, 2.2, 0.5, '#4080ff', 1.2, r=4)
                    if num == 43: s.lamp(0, 0.25, 0.3, '#ff3060', 1.4, r=4); s.lamp(0.3, 1.7, 0.4, '#ff3060', 0.5, r=3)
            # fluted acoustic bays between the doors, each with a slot of light
            for z in [q + 1.5 for q in zs] + [-24.5]:
                x = lx(z); x0, x1 = max(a, x - 0.75), min(b, x + 0.75)
                if x1 - x0 < 0.5: continue
                s.box(rib, x0, 0.15, 0, x1, 2.35, 0.04, 0.01, skip='z'); s.box(dark, x0, 0, 0, x1, 0.15, 0.03, 0, skip='z')
                if x1 - x0 > 1.2:
                    s.box(dark, x - 0.06, 0.5, 0.04, x + 0.06, 2.1, 0.05, 0)
                    on = (int(z * 2) + sx) % 4 != 1
                    s.box(lampglow('#6a90ff', 3.5) if on else Mat('plain', '#303848', 0.3), x - 0.025, 0.55, 0.05, x + 0.025, 2.05, 0.06, 0)
                    if on: s.strip((x, 0.7, 0.25), (x, 1.9, 0.25), blue, 0.9 * LK, rng=6, key=False)
                    s.handrail(frame, (x - 0.6, 0.95, 0.04), (x + 0.6, 0.95, 0.04), (0, 0, 0.07), 0.018)
    # ceiling: transverse ribs and a recessed spine of light
    for z in np.arange(Z1 - 0.3, Z0, -1.5): s.box(wall, -W, H - 0.12, z - 0.06, W, H, z + 0.06, 0.01, skip='Y')
    for sx in (-1, 1):
        s.box(wall, sx * 0.35, H - 0.16, Z0, sx * 0.45, H, Z1, 0.01, skip='Y'); s.box(frame, sx * 1.5, H - 0.3, Z0, sx * W, H - 0.12, Z1, 0.01)
    for i, z in enumerate(np.arange(4.5, Z0 + 1, -1.5)):
        on = i % 2 == 0 or i in (7, 17); c = '#5078ff' if i % 6 else '#8098ff'
        s.ceil(lampglow(c, 3.0) if on else Mat('plain', '#20242e', 0.4), -0.3, z - 1.4, 0.3, z - 0.1, H - 0.02)
        if on: s.wash((0, H - 0.2, z - 0.75), 0.6, 1.3, (0, -1, 0), c, 2.2)
    for z in (-5, -14, -23): s.add(dark, sphere(0.1, 10, 5, t0=0), T(1.0, H, z) @ Rx(PI)); s.ball(lampglow('#ff2020', 8), 1.0, H - 0.1, z, 0.012, 4)

    # ---- end wall behind Molly: a lit grille over a service lift
    with s.at(0, 0, Z0):
        s.wallface(wall, -W, W, 0, H, [(0, 0, 1.8, 2.3)], 0.12, reveal=frame)
        s.quad(lampglow('#3a60e0', 0.5), (-0.9, 0, -0.11), (1.8, 0, 0), (0, 2.3, 0))
        for y in (0.9, 1.5, 2.1): s.quad(lampglow('#6a90ff', 3), (-0.9, y, -0.105), (1.8, 0, 0), (0, 0.06, 0))
        for x in np.linspace(-0.85, 0.85, 15): s.box(dark, x - 0.025, 0, -0.08, x + 0.025, 2.3, -0.03, 0)
        for y in (0.5, 1.15, 1.8): s.box(frame, -0.9, y, -0.04, 0.9, y + 0.05, 0.0, 0)
        s.rectframe(frame, 0, 1.15, 1.8, 2.3, 0.08, 0.05, bottom=False)
        s.wash((0, 1.2, 0.2), 1.6, 2.0, (0, 0, 1), '#4068ff', 1.5)
        for sx in (-1, 1): s.box(rib, sx * 1.15, 0.15, 0, sx * 1.6, 2.35, 0.04, 0.01, skip='z')
        lux(s, 3, 1.37, 1.5, 0.045, 0.3, e=1.5)
    s.key((1.2, 2.5, -20.4), (-0.4, 1.5, -21.5), '#c8d8ff', 5, 40); s.key((-1.3, 2.4, -23.5), (-0.4, 1.5, -21.5), '#ff5080', 2.5, 45)
    s.key((-1.0, 2.5, -7.0), (1.1, 1.4, -8), '#90b0ff', 1.2, 55)

    # ---- reception: a counter set into an alcove
    with s.at(W, 0, 3, W_):
        D = 0.7
        s.wallface(rib, -1.5, 1.5, 0, 2.5, z=-D); s.wallq(wall, -1.5, -D, -1.5, 0, 0, 2.5); s.wallq(wall, 1.5, 0, 1.5, -D, 0, 2.5); s.ceil(wall, -1.5, -D, 1.5, 0, 2.5); s.floor(fl, -1.5, -D, 1.5, 0)
        s.rectframe(frame, 0, 1.25, 3.0, 2.5, 0.08, 0.05, bottom=False)
        s.counter(-1.2, 1.2, 0.45, 1.08, Mat('bmarble', mode='std'), chrome('#b0b8c8', 0.3), z=0.42, kind='slats', rail=False, strip='#ff3060', over=0.03)
        s.put('mon2', 0.55, 1.08, 0.15, PI - 0.5, 0.7); s.put('phone', -0.6, 1.08, 0.2, 0.4); s.put('papers', -0.1, 1.08, 0.2, 0.3, lod=1)
        with s.at(0, 0, -D):
            s.box(dark, -1.1, 1.3, 0, 0.5, 2.2, 0.04, 0.01)
            for j in range(16):
                x, y = -0.98 + (j % 8) * 0.195, 1.95 - (j // 8) * 0.42
                s.panel(oa.lit('ob_nums', 1.2), x, y + 0.08, 0.045, 0.15, 0.15, 0, _num(30 + j)); s.box(lampglow('#4080ff' if j == 5 else '#ff3060' if j % 3 else '#ff9040', 5), x - 0.05, y - 0.08, 0.04, x + 0.05, y - 0.05, 0.05, 0)
            s.box(dark, 0.7, 1.35, 0, 1.3, 2.15, 0.04, 0.01); s.panel(oa.lit('ob_menu', 1.6), 1.0, 1.75, 0.045, 0.54, 0.72)
        s.led((-1.4, 2.47, -0.1), (1.4, 2.47, -0.1), '#ff6080', 4, 0.03, i=1.5, d=(0, -1, -0.3))
    s.key((-0.6, 2.5, 4.4), (0.9, 1.5, 3), '#ffc0b0', 1.8, 55)
    with s.at(-W, 0, 3, E_):
        s.box(rib, -2.8, 0.15, 0, 2.8, 2.35, 0.04, 0.01, skip='z')
        s.box(dark, -0.2, 1.3, 0.04, 2.2, 2.2, 0.07, 0.01); s.neon('PRIVÉ', '#ff3080', 1.0, 1.75, 0.5, z=0.07, f='script', i=1.2, plate=False)
        s.box(dark, -2.3, 0.9, 0.04, -0.7, 2.1, 0.07, 0.01); s.panel(art.lit('media3', 0.9), -1.5, 1.5, 0.075, 1.5, 1.1)
        s.box(frame, 0.0, 0.42, 0.04, 2.0, 0.47, 0.3, 0.01); s.box(cloth('#2a3050', 'velvet'), 0.02, 0.47, 0.05, 1.98, 0.53, 0.3, 0.02)
    # ---- spiral stair
    sw = cloth('#3a4058', 'velvet')
    s.floor(fl, -W, Z1, W, 9.3); s.wallq(sw, W, 9.3, -W, 9.3, 0, 8); s.wallq(sw, -W, 9.3, -W, Z1, 0, 8); s.wallq(sw, W, Z1, W, 9.3, 0, 8)
    s.wallq(sw, -W, Z1, W, Z1, H, 8); s.ceil(lampglow('#ff40a0', 0.8), -W, Z1, W, 9.3, 8)
    ir = brass('#8a7040', 0.4); s.cyl(ir, 0, 0, 7.8, 0.08, 8, 10); rail = []
    for i in range(30):
        a = i * 0.45; y = i * 0.22
        with s.at(0, y, 7.8, a): s.box(ir, -0.25, 0, 0.05, 0.25, 0.04, 1.3, 0); s.rod(ir, (0, 0, 1.28), (0, 0.9, 1.28), 0.012, 4)
        rail.append((math.sin(a) * 1.28, y + 0.9, 7.8 + math.cos(a) * 1.28))
    s.tube(ir, rail, 0.025, 6); s.lamp(0, 5, 7.8, '#c060ff', 3)
    s.probe(0, 1.5, -2, (-1.7, 0, -24.3, 1.7, H, 9)); s.probe(0, 1.5, -16, (-1.7, 0, -24.3, 1.7, H, 9))
    s.cams(((0.5, 1.6, 5.5), (0, 1.3, -15)), ((-0.5, 1.6, 0), (0.5, 1.8, 8)))
