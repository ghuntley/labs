# Gardens and Freeside: the clinic courtyard, Topkapı, Rue Jules Verne, the roof meadow, Vingtième Siècle and the cells.
from tk import *
from orbitkit import *
import orbitkit as ok, orbitart as oa, orbitgeo as og, orbitflora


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
        s.mood('night', env='dusk', fog=('#26304a', 0.008, 1.0), skyFog=0.6, rim=['#a0b8ff', 0.2], vol=dict(d=0.008, far=60), refl=-0.1, reflK=0.8,
               grade=dict(sat=0.85, bloom=0.08, contrast=1.1, gain=[0.95, 1, 1.1], streak=0.08))
        s.xk = 0.7
        g = oa.tile('ob_turf', '#a8a8a0')
        def tcol(x, z):
            t = np.clip((noise2(x * 0.15, z * 0.15, 4) - 0.35) / 0.3, 0, 1)[:, None]; return A((0.7, 0.72, 0.62)) * (1 - t) + A((1.05, 1.1, 1.2)) * t
        ground(s, g, -17, -21, 17, 17, [pond], 1.0, tcol)
        with s.mode(lmk=0.1): s.floorcut(g, -80, -80, 80, 80, [(-17, -21, 17, 17)], -0.01)
        # cold octagonal flagstones
        fl = Mat('rock', '#7c7c80', sc=0.5); oc = 0.3
        for (za, zb) in ((1.6, 16), (-19.5, -4.6)):
            s.floor(Mat('gravel', '#4a4a4c'), -1.35, za, 1.35, zb, 0.008)
            for j, z in enumerate(np.arange(za + oc, zb - oc * 0.5, oc * 2)):
                for i in (-1.5, -0.5, 0.5, 1.5):
                    p = circle(oc * 1.06, 8, i * oc * 2, z, PI / 8); s.slab(fl.k(R.uniform(0.75, 1.05)), p, 0.03 + R.uniform(0, 0.01), 0, caps='t')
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
            P = np.stack([np.sin(a) * 160, -22 + v * 42.0, -np.cos(a) * 160], -1)
            s.add(oa.M('ob_istanbul', '#8090b0', e=0.16, mode='cut', cast=False), grid(P, np.stack([u, v + 0 * u], -1)), lit='vl')
        for i, b in enumerate(s.L['blocks'][1:4]):
            s.put('ob_bare0' if i != 1 else 'ob_bare1', b[0], 0, b[1], b[0], 1.3 if i != 1 else 1.4); fpatch(s, 'ob_soil', b[0], b[1], 3.5, 0.8); fpatch(s, 'ob_litter', b[0] + 0.5, b[1] + 0.4, 3.5, mode='cut')
        b = s.L['blocks'][4]; s.put('ob_bare1', b[0] - 0.3, 0, b[1] - 0.4, 1.0, 1.2)
        T_ = ['ob_bare0', 'ob_bare1', 'ob_cypress', 'ob_cypress']
        s.trees(T_, -15, -19.3, 15, -17, 7, (1.0, 1.4), gap=3.2, ok=lambda x, z: abs(x) > 8.5)
        s.trees(T_, -15, 13.2, 15, 15.3, 7, (1.0, 1.3), gap=3.5)
        s.trees(T_, -15.5, -16, -13, 1, 5, (1.0, 1.4), gap=3); s.trees(T_, 13, -2, 15.5, 12, 5, (1.0, 1.4), gap=3)
        for i in range(14):
            a = i / 14 * TAU; s.put('ob_cypress' if i != 3 else 'baretree', math.cos(a) * 26, 0, -2 + math.sin(a) * 28, a, 1.5, lit='p', nocast=True)
        s.put('baretree2', -20, 0, -10, 1, 1.6, lit='p', nocast=True)
        # iron deer on low plinths
        for (x, z, ry, k) in ((-7.6, -9.6, 0.8, 1.1), (-9.6, -7.4, 2.0, 0.95)):
            with s.at(x, 0, z, ry): s.box(ash, -1.0, 0, -0.5, 1.0, 0.3, 0.5, 0.03)
            s.put('deer', x, 0.3, z, ry, k, tint='#c8a890')
        s.key((-5, 3.5, -6), (-8, 1.2, -9.5), '#ffc890', 5, 50)
        def pick(x, z):
            if abs(x) < 1.9 or rect_d(x, z, pond) < 1.0: return None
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
        for (x, z) in ((-2.2, 8), (2.2, -8), (-5.5, -5.5), (6, 3), (-2.2, -14)):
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
            s.put(a, x - 0.1, 0.05, z - 0.1, i * 1.9, r * 1.05); s.put(c, x + 0.85 * r, 0.0, z + 0.55 * r, i, r * 0.6); s.put('ob_stone3', x - 0.8 * r, 0.0, z + 0.7 * r, i * 2, 0.4)
            s.put('ob_azalea', x - 0.5 * r, 0.1, z - 0.8 * r, i, 0.8); s.put('fern2', x + 0.3, 0.15, z + 0.95 * r, i, 0.7, lod=1)
            # raked rings around the island
            r0 = r * 1.3; prof = [(r0 + 1.44 - j * 0.03, 0.004 + 0.018 * (0.5 - 0.5 * math.cos(j / 4 * TAU)) * min(1, j / 4)) for j in range(49)]
            m = lathe(prof, 56, angle=80); k = 0.8 + 0.35 * np.clip(m.P[:, 1] / 0.022, 0, 1); m.C = np.repeat(k[:, None], 3, 1); m.UV = m.UV * 2
            s.add(Mat('gravel', '#343436'), m, T(x, 0, z), lit='vl')
        stn = Mat('rock', '#8e8c88', sc=0.6)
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
        shore(s, pond, 26, ['ob_stone3'], (0.35, 0.6), '#8a8884', 0.12)
        for (x, z, k) in ((-3.9, -3.9, 0.7), (3.9, -3.9, 0.6), (-4.0, 0.8, 0.55)):
            s.put('ob_stone1', x, -0.1, z, x + z, k, tint='#9a9894'); s.put('ob_mound2', x * 1.08, 0, z, 1, 0.9)
        for (x, z) in ((-3.4, -3.4), (3.5, -3.3), (-3.5, 0.3), (3.6, 0.5)): s.put('ob_reed', x, -0.12, z, x * 3, 0.9)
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


@world('freeside', share={'night': ''})
def freeside(s):
    R = s.R; night = s.v == 'night'; lit = 1.0 if night else 0.05
    s.sound('nightlife' if night else 'resort', 'tense' if night else 'free')
    s.outdoor(4, (-9, 0, -74, 9, 8, 18), 0.6, 2.0)
    if night:
        s.spindle(True, i=0.2); s.sun((0.3, 1, 0.2), '#8090ff', 0.25)
        s.mood('night', wet=0.4, refl=0, reflK=0.6, fog=('#10142a', 0.006, 1.0), rim=['#8090ff', 0.18], facade=[0.5, 0.5, 0.6, 1], grime=0.1, wear=0.3, vol=dict(d=0.008))
        s['crowd'] = 20
    else:
        s.spindle(i=1.0, sun=(0.45, 1, 0.3), si=5.0, k=1.0, haze=0.8); s.xk = 1.35
        s.mood('day', fog=('#b8d0e4', 0.0025, 0.9), emit=0.5, rooms=0.7, facade=[0.9, 0.85, 0.8, 1], grime=0.1, wear=0.3, grade=dict(sat=1.1, contrast=1.06), vol=dict(d=0.003))
    s.floor(Mat('cobble2', '#e8e0d4'), -10, -130, 10, 40)
    for sx in (-1, 1): s.floor(Mat('travertine', '#e0d8cc'), min(sx * 5, sx * 9), -130, max(sx * 5, sx * 9), 40, 0.01)
    named = {(-1, 4): ('BEAUTIFUL GIRL', '#ff70b0', 'coffee', 'shop'), (1, -6): ('FOURRURES', '#ffd080', 'furs', 'shop'), (-1, -20): ('PRESSE', '#60c0ff', 'bookshop', 'shop'),
             (1, -40): ('EMERGENCY', '#30ffb0', 'bar', 'door'), (-1, -34): ('PARADISE', '#ff40a0', 'club', 'door'), (1, -58): ('DESIDERATA', '#ffc040', None, 'stairs'), (-1, -62): ('INTERCONTINENTAL', '#a0c0ff', 'lounge', 'door')}
    other = [('HI-LO', 'bar'), ('LE MONDE', 'lounge'), ('CRICKETEER', 'bar'), ('SHOZOKU SMITH', 'boutique'), ('CAFÉ', 'coffee'), ('BIJOUX', 'boutique'), ('GALERIE', 'lounge'), ('TABAC', 'deli')]
    i = 0
    for sd in (-1, 1):
        marks = [(k[1], 14 if v[0] == 'INTERCONTINENTAL' else 6 if v[0] == 'EMERGENCY' else 9) for k, v in named.items() if k[0] == sd]
        for cz, w, m in lots(R, 32, -124, marks, 8, 11):
            i += 1; near = -76 < cz < 20; x = sd * 8.2; ry = W_ if sd > 0 else E_
            if m:
                nm, nc, room, kind = named[(sd, m[0])]
                riviera(s, x, cz, ry, w, 30 if nm == 'INTERCONTINENTAL' else R.uniform(9, 13), i, lit, nm, nc, room, near, kind)
                if nm == 'INTERCONTINENTAL':
                    with s.at(x, 0, cz, ry):
                        s.box(brass(), -3, 3.3, 0, 3, 3.5, 2.2, 0.02); s.ceil(lampglow('#ffe0b0', 2), -2.8, 0.2, 2.8, 2.0, 3.29); s.floor(cloth('#7a1a20', 'carpet'), -1.2, 0, 1.2, 3, 0.02)
                        for o in (-2.8, 2.8): s.cyl(brass(), o, 0, 2.0, 0.06, 3.3, 10)
                        s.wash((0, 3.1, 1.1), 5, 1.5, (0, -1, 0), 3000, 8 * lit)
            else:
                oi = i % 8; nm, room = other[oi]
                riviera(s, x, cz, ry, w, R.uniform(8.5, 15), i, lit, nm if i % 2 else None, NEON[oi], room, near)
                if i % 2 == 0 and near:
                    for o in (-1.8, 1.8):
                        cx = sd * 7.3; s.put('cafetable', cx, 0, cz + o, 0, 0.8); s.put('cafechair', cx, 0, cz + o - 0.65, 0.2); s.put('cafechair', cx, 0, cz + o + 0.65, PI - 0.2)
                        s.put('cup', cx, 0.6, cz + o)
    riviera(s, 0, 32, N_, 20, 14, 3, lit, near=False)
    for b in s.L['blocks']:
        if len(b) == 3:
            s.fountain(b[0], b[1], 1.5); s.put('statue', b[0], 2.0, b[1], 0.3, fit=1.3, tint='#f0f0f0'); s.steam(b[0], 1.5, b[1])
            s.lamp(b[0], 0.8, b[1] + 0.8, '#60c0ff', 5 * lit, r=9); continue
        cx, cz, _, _ = centre(b)
        s.box(Mat('travertine'), b[0], 0, b[1], b[2], 0.6, b[3], 0.03); s.floor(Mat('soil'), b[0] + 0.08, b[1] + 0.08, b[2] - 0.08, b[3] - 0.08, 0.61)
        s.put('palm' if cz < -20 else 'tree3', cx, 0.6, cz, cz, 0.8); s.put('fern2', cx, 0.6, cz - 0.6); s.put('bush3', cx, 0.6, cz + 0.6, 0, 0.6)
    s.put('parkbench', -5.15, 0, -11, E_)
    s.put('crab2', -3.2, 0, -0.5, 2.0, 1.0)
    with s.at(-8.2, 0, -20, E_):
        for o in (-3.2, 3.2):
            s.cb(enamel('#1e4a34'), o, 0, 0.4, 1.0, 1.9, 0.4, 0.02)
            for j in range(3):
                for q in range(2): s.panel(art.M(f'star{(j * 2 + q + (o > 0) * 3) % 6}', e=0.2), o - 0.23 + q * 0.46, 0.5 + j * 0.55, 0.605, 0.4, 0.52)
    for z in range(10, -110, -12):
        for sd in (-1, 1):
            zz = z + (5 if sd > 0 else 0)
            if any(len(b) == 4 and b[0] - 2 < sd * 6.6 < b[2] + 2 and b[1] - 1 < zz < b[3] + 1 for b in s.L['blocks']) or (sd > 0 and abs(zz + 40) < 2) or (sd < 0 and abs(zz + 62) < 4): zz += 4
            s.put('streetlamp', sd * 6.6, 0, zz, 0, 1.0, light=lit * 1.2 if zz > -80 else 0)
            if night and zz > -80: s.halo((sd * 6.6, 3.9, zz), '#ffc080', 1.8, 0.5)
    for z in (-14, -44, -68): s.stringlights((-8, 6.5, z), (8, 6.5, z - 6), 24, 1.0, 2400, 4 * lit, 6)
    # terraces climbing at the end of the avenue
    f = lambda x, z: np.clip(-z - 125, 0, None) * 0.22 + np.clip(np.abs(x) - 30, 0, None) * 0.15 + (noise2(x * 0.02, z * 0.02) - 0.5) * 8 * np.clip((-z - 125) / 30, 0, 1) - 0.3
    s.terrain(Mat('aerial'), -400, -500, 400, 100, f, 40, 40, lmk=0.05)
    s.trees(['villa'], -120, -330, 120, -135, 40, (1.0, 1.8), f=f, gap=14, lit='p', nocast=True)
    s.trees(['fartree', 'cypress'], -100, -300, 100, -128, 70, (1.2, 2.2), f=f, gap=6, lit='p', nocast=True)
    s.trees(['casino', 'casino2'], -150, -420, 150, -250, 6, (1, 1.6), f=f, gap=40, nocast=True)
    s.gliders(3, 0, 40, -80, 40)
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
        for i in range(12):
            q = quad((-1.8 + i * 0.3, 2.3, 1.0), (0.3, 0, 0), (0, 0.32, -2.3)); s.add(Mat('plain', '#2e5a48' if i % 2 else '#f0eadc', 0.9, mode='cut'), q)
            s.add(Mat('plain', '#2e5a48' if i % 2 else '#f0eadc', 0.9, mode='cut'), quad((-1.8 + i * 0.3, 2.1, 1.0), (0.3, 0, 0), (0, 0.2, 0)))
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
    for i, (x, z, nm, k) in enumerate([(-12, 19, 'ob_tree0', 1.1), (-4, 22, 'ob_tree1', 1.1), (5, 19.5, 'ob_tree2', 1.2), (12.5, 21, 'ob_tree0', 1.0), (-9, 26, 'ob_mid0', 1.2), (1, 27, 'ob_mid1', 1.1), (9, 27, 'ob_mid0', 1.2),
                                       (-8, -61, 'ob_tree1', 1.0), (0, -64, 'ob_tree0', 1.1), (8, -60, 'ob_tree3', 1.2), (-5, -70, 'ob_mid1', 1.1), (6, -70, 'ob_mid0', 1.2), (15.2, -9, 'ob_tree3', 0.9), (-15.3, -6, 'ob_tree2', 0.7), (-15.2, 9, 'ob_tree3', 0.9)]):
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
    sward(s, -15.6, -14.2, 15.6, 18, 1.45, pick)
    sward(s, -11.6, -60, 11.6, -40, 2.1, pick, sc=(1.2, 1.6))
    sward(s, -14, 20, 14, 28, 3.0, lambda x, z: 'lawn' if x < 0 else 'lawn2')
    # stepping path
    st = Mat('rock', '#a8a094', sc=0.5)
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
    R = s.R; s.sound('cafe', 'calm'); H = 6; s.h = H; s['camAreas'] = [[-8, -8, 8, 8]]; s.hall(8, 0.4); s.vol = (-9, 0, -9, 9, 6, 15)
    s.skyfx('spindle', top='#04060e', hor='#2a2440', sun='#8090ff', k=1, p=[0.85, 1, 0, 0], land='land'); s.hdri('overcast', 0.12, show=False, tint='#8090d0')
    s.mood('room', env='dusk', grime=0.1, wear=0.3, fog=('#141830', 0.005, 1.0), refl=-1, reflK=0.9, rim=['#ffc890', 0.15], facade=[0.4, 0.4, 0.5, 1], vol=dict(d=0.01, far=40), grade=dict(bloom=0.09, contrast=1.06, vig=0.4))
    rw = Mat('rosewood'); gd = gold('#c8a050', 0.3); cream = paint('#e8e0d0', 0.4)
    s.floor(Mat('parquet', '#c0a080', r=0.3), -8.5, -8.5, 8.5, 8.5); s.floor(Mat('planks', '#a08070'), -2.3, 8.5, 2.3, 14.5)
    s.box(rw, -8.5, -1.5, -8.5, 8.5, -0.01, 8.5, 0, skip='Y'); s.box(rw, -2.3, -0.5, 8.5, 2.3, -0.01, 14.5, 0, skip='Y')
    s.sea(-700, -700, 700, 700, -1, '#08101c', 0.2, 0.5)
    # pavilion
    s.ceil(Mat('coffer', '#5a4a40'), -8.5, -8.5, 8.5, 8.5, H); s.box(cream, -9, H, -9, 9, H + 0.6, 9, 0.03, skip='y')
    s.mesh(Mat('roof', '#806060'), [(-9, 6.6, 9), (9, 6.6, 9), (9, 6.6, -9), (-9, 6.6, -9), (0, 10, 0)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], 10)
    for i in np.linspace(-8.5, 8.5, 5):
        for (x, z) in ((i, -8.5), (i, 8.5), (-8.5, i), (8.5, i)):
            if not (z == 8.5 and i == 0): s.column(cream, x, z, 0.16, H, base=gd, kind='classic', n=16)
    for (x, z, ry) in ((0, 8.5, N_), (-8.5, 0, E_), (8.5, 0, W_)):
        with s.at(x, 0, z, ry):
            for j in range(4):
                cx = -6.375 + j * 4.25
                s.curtain(cloth('#6a1a24', 'velvet'), cx, 4.0, 0.7, H - 0.7, 0, folds=14, depth=0.04, two=True)
                s.stringlights((cx - 2, H - 0.8, 0), (cx + 2, H - 0.8, 0), 10, 0.4, 2400, 1.5)
                if not (z == 8.5 and abs(cx) < 3):
                    for sx in (-1, 1): s.curtain(cloth('#6a1a24', 'velvet'), cx + sx * 1.75, 0.5, H - 0.7, 0, 0.05, folds=5, two=True)
    for pts in ([(-8.5, -8.5), (-8.5, 8.5), (-2.3, 8.5), (-2.3, 14.5), (2.3, 14.5), (2.3, 8.5), (8.5, 8.5), (8.5, -8.5)],):
        s.railing(gd, pts, 1.0, gap=1.5, r=0.02, bars=0.3, mid=1)
        s.sweep(rw, rrect(0.1, 0.06, 0.02, 2), [(x, 1.03, z) for x, z in pts], closed=True)
    # stage
    s.box(Mat('dwood'), -8.5, 0, -8.8, 8.5, H, -8.5, 0)
    with s.at(0, 0, -8.5):
        s.curtain(cloth('#5a1018', 'velvet'), 0, 17, H, 0, 0.1, folds=40, depth=0.07)
        for sx in (-1, 1): s.column(gd, sx * 4.3, 0.3, 0.2, 5, kind='classic', n=16); s.curtain(cloth('#7a1a24', 'velvet'), sx * 3.7, 1.0, 5, 0.4, 0.5, folds=8, depth=0.08)
        s.box(gd, -4.7, 5.0, 0, 4.7, 5.6, 0.7, 0.03); s.curtain(cloth('#7a1a24', 'velvet'), 0, 8.4, 0.6, 4.4, 0.6, folds=24)
        s.sign('VINGTIÈME SIÈCLE', 0, 5.3, 0.4, z=0.7, fg='#f0d890', bg='#2a0a10', f='roman', e=1.0, d=0.01)
    s.box(rw, -4, 0, -8.5, 4, 0.4, -5.5, 0.02); s.lift(-4, -8.5, 4, -5.5, 0.4)
    s.led((-4, 0.36, -5.48), (4, 0.36, -5.48), '#ffc080', 3, 0.03, i=1.5, d=(0, 0, 1), key=False)
    s.spotmark('stage', 0, 0.4, -6.8)
    for sx in (-1, 1): s.key((sx * 3, 5.6, -1), (0, 1.2, -6.8), '#ffd8b0', 6, 40, vol=1.0)
    s.carpet(0, 0, 5, 5, '#4a1a20', 'carpetpat', '#a08040')
    for b in s.L['blocks'][:5]:
        s.put('dintable', b[0], 0, b[1], 0.4 if b[0] == 0 else R.uniform(0, 6), light=1.8)
        if b[0] == 0:
            for m in ('seat', 'seat2', 'seat3'): s.seatmark(m, 'giltchair', 0.1)
        else:
            for i in range(3):
                a = i * 2.1 + b[0]; x, z = b[0] + math.sin(a) * 1.15, b[1] + math.cos(a) * 1.15; s.put('giltchair', x, 0, z, a + PI)
                if i < 2: s.crowd_at(x, z, a + PI, 'sit')
    s.chandelier('chand', 0, 0, H, 2700, 10, 0.3, sc=1.8)
    for (x, z) in ((-5, 1), (5, 1)): s.chandelier('chand2', x, z, H, 2700, 5, 0.8, sc=1.3)
    # 3Jane's box
    s.box(rw, 5.3, 0, -8.4, 8.4, 0.02, -5.6, 0); s.floor(cloth('#6a1a24', 'carpet'), 5.3, -8.4, 8.4, -5.6, 0.025)
    s.put('couch_v', 7.0, 0, -7.9, 0, tint='#8a1a28'); s.railing(gd, [(5.3, -8.4), (5.3, -6.2)], 1.0, bars=0.2, mid=0)
    s.lamp(6.3, 2.6, -6.0, '#ffd0a0', 3, r=5); s.put('potpalm', 8.0, 0, -5.8, 1, 1.0)
    with s.at(-6.5, 0, -7.3): s.counter(-1.5, 1.5, 0.6, 1.05, rw, Mat('bmarble', mode='std'), strip=2600)
    with s.at(-6.5, 0, -8.35): s.backbar(-1.5, 1.5, 1.0, 3, glowc=2600, body=rw)
    for (x, z) in ((-8, 8), (8, 8), (-8, 1), (8, 1)): s.put('potpalm', x, 0, z, x + z, 1.2)
    s.lamp(0, 2.5, 12, '#8090ff', 2.5, r=8)
    for sx in (-1, 1): s.cyl(rw, sx * 2.3, 0, 14.5, 0.08, 1.6, 10); s.ball(lampglow('#ffc070', 5), sx * 2.3, 1.75, 14.5, 0.15, 12)
    for i in range(9):
        a = i / 9 * TAU + 0.3; d = R.uniform(40, 110); s.put('barge', math.cos(a) * d, -1, math.sin(a) * d, -a, R.uniform(0.9, 1.4), nocast=True)
    s.skyline(0, 0, 240, 340, 50, y=-2, h0=10, h1=50, on=0.5, beacon=False, e=1.4)
    s.probe(0, 2, 2, (-8.5, 0, -8.5, 8.5, H, 8.5))
    s.cams(((4, 2.2, 7.5), (-1, 1.5, -6)), ((1, 1.8, 13.5), (30, 3, 20)), ((-3, 1.7, -3), (5, 1.2, 4)))


@world('cells')
def cells(s):
    R = s.R; H = 2.8; s.sound('club', 'tense'); s.density = 10; s.cell = 0.25
    s.mood('tech', env='night', refl=0, reflK=0.6, fog=('#06081a', 0.03, 0.8), rim=['#4060ff', 0.25], vol=dict(d=0.02), skinGrey=0.5, grade=dict(bloom=0.1, contrast=1.08, sat=0.9)); s.xk = 0.55
    s.shell(Mat('polish', '#2a2a34', r=0.2), cloth('#3a3a50', 'velvet'), Mat('concrete', '#202028'), h=H, pad=0.3, areas=[(-1.4, -24, 1.4, 6)], join_=[(-1.4, 6, 1.4, 9)])
    n = 30
    for z in range(-2, -24, -3):
        for sx in (-1, 1):
            num = 35 if (z == -8 and sx > 0) else 43 if (z == -20 and sx < 0) else n
            if num == n:
                n += 1
                if n in (35, 43): n += 1
            c = '#4080ff' if num == 35 else '#ff3060'
            with s.at(sx * 1.7, 0, z, -sx * PI / 2):
                s.door(0, 1.0, 2.15, Mat('tufted', '#3a3a58'), chrome(r=0.3), 'metal', light=c)
                s.sign(str(num), 0, 2.5, 0.26, fg='#c0d0ff', bg='#101020', e=1.8, f='tech', d=0.02)
                s.box(chrome(r=0.3), 1.45, 0, 0, 1.55, H, 0.06, 0.01)
                if num == 35: s.box(glow('#4080ff', 6), -0.5, 0.0, 0.05, 0.5, 0.02, 0.06, 0); s.lamp(0, 0.3, 0.4, '#4080ff', 1.5, r=4)
    for i, z in enumerate(range(4, -24, -4)):
        c = '#5068ff' if i % 2 else '#8060ff'
        for sx in (-1, 1): s.led((sx * 1.66, 0.06, z), (sx * 1.66, 0.06, z - 3), '#3050ff', 4, 0.03, i=0.8, d=(-sx, 0.5, 0), key=False)
        s.plight(0, H, z, 0.6, 0.6, c, 3.5, e=3)
    with s.at(1.3, 0, 3, W_):
        s.counter(-1, 1, 0.4, 1.1, Mat('bmarble', mode='std'), chrome(r=0.3), kind='slats', rail=False, strip='#ff3060', over=0.03)
        s.put('mon2', 0.3, 1.1, -0.2, PI, 0.7)
    s.lamp(0.3, 2.2, 3, '#ff6080', 1.2, r=5)
    with s.at(-1.7, 0, 3, E_): s.neon('PRIVÉ', '#ff3080', 0, 1.9, 0.5, f='script', i=0.8); s.pic('media11', -1.8, 1.5, 1.2, frame='silver', e=0.5)
    # spiral stair
    s.floor(Mat('polish', '#2a2a34', r=0.2), -1.7, 6.3, 1.7, 9.3); s.wallq(cloth('#3a3a50', 'velvet'), 1.7, 9.3, -1.7, 9.3, 0, 8); s.wallq(cloth('#3a3a50', 'velvet'), -1.7, 9.3, -1.7, 6.3, 0, 8); s.wallq(cloth('#3a3a50', 'velvet'), 1.7, 6.3, 1.7, 9.3, 0, 8)
    s.wallq(cloth('#3a3a50', 'velvet'), -1.7, 6.3, 1.7, 6.3, H, 8); s.ceil(lampglow('#ff40a0', 0.8), -1.7, 6.3, 1.7, 9.3, 8)
    ir = brass('#8a7040', 0.4); s.cyl(ir, 0, 0, 7.8, 0.08, 8, 10); rail = []
    for i in range(30):
        a = i * 0.45; y = i * 0.22
        with s.at(0, y, 7.8, a): s.box(ir, -0.25, 0, 0.05, 0.25, 0.04, 1.3, 0); s.rod(ir, (0, 0, 1.28), (0, 0.9, 1.28), 0.012, 4)
        rail.append((math.sin(a) * 1.28, y + 0.9, 7.8 + math.cos(a) * 1.28))
    s.tube(ir, rail, 0.025, 6); s.lamp(0, 5, 7.8, '#c060ff', 3)
    s.probe(0, 1.5, -2, (-1.7, 0, -24.3, 1.7, H, 9)); s.probe(0, 1.5, -16, (-1.7, 0, -24.3, 1.7, H, 9))
    s.cams(((0.5, 1.6, 5.5), (0, 1.3, -15)), ((-0.5, 1.6, 0), (0.5, 1.8, 8)))
