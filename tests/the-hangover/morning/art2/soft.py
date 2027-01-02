"""Upholstery, simulated cloth and furniture shared by the build scripts."""
from forge import *


def moved(bm, x=0, y=0, z=0, ry=0, rx=0, rz=0, s=1):
    b = bm.copy(); bmesh.ops.transform(b, matrix=T(x, y, z, ry, rx, rz, s), verts=b.verts); return b


def block(w, h, d, x=0, y=0, z=0, b=0.02, **r):
    """Collider box with its base at y."""
    bm = bm_box(w, h, d, b, 2); bmesh.ops.translate(bm, vec=(0, h / 2, 0), verts=bm.verts); return moved(bm, x, y, z, **r)


def bounds(bm):
    a = np.array([v.co[:] for v in bm.verts]); return Vector(a.min(0)), Vector(a.max(0))


def settle(bm, cx=True):
    lo, hi = bounds(bm); c = (lo + hi) / 2
    bmesh.ops.translate(bm, vec=(-c.x if cx else 0, -lo.y, -c.z if cx else 0), verts=bm.verts); return bm


def fitbox(bm, w, h, d):
    """Scale to a size, centred."""
    lo, hi = bounds(bm); c = (lo + hi) / 2; s = hi - lo
    for v in bm.verts: v.co = Vector(((v.co.x - c.x) / s.x * w, (v.co.y - c.y) / s.y * h, (v.co.z - c.z) / s.z * d))
    return bm


def pillow_bm(kind='sq', n=14):
    """An inflated pillow lying flat, unit-ish size 1 x 1, centred."""
    def make():
        asp = {'sq': 1.0, 'bed': 0.62, 'lumbar': 0.5}[kind]; nv = max(6, int(n * asp))
        bm = bmesh.new(); L = bm.loops.layers.uv.new('src')
        top = [[bm.verts.new(((i / n - .5), 0.01, (j / nv - .5) * asp)) for i in range(n + 1)] for j in range(nv + 1)]
        bot = [[top[j][i] if i in (0, n) or j in (0, nv) else bm.verts.new(((i / n - .5), -0.01, (j / nv - .5) * asp)) for i in range(n + 1)] for j in range(nv + 1)]
        for j in range(nv):
            for i in range(n):
                bm.faces.new((top[j][i], top[j + 1][i], top[j + 1][i + 1], top[j][i + 1]))
                bm.faces.new((bot[j][i], bot[j][i + 1], bot[j + 1][i + 1], bot[j + 1][i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        for v in bm.verts: v.co.y += nz(v.co, 5, 1) * 0.004
        r = cloth(bm, frames=30, pressure=8, shrink=0.0, stiff=8, bend=0.3, gravity=0, ground=False, mass=0.2)
        for _ in range(3): bmesh.ops.smooth_vert(r, verts=r.verts[:], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        return r
    return cached(f'pillow2_{kind}_{n}', make)


def pillow(m, mt, w, h, t, x, y, z, kind='sq', flat=False, squash=0.0, **r):
    bm = fitbox(puff_bm(kind), w, t * 1.15, h)
    if squash: warp(bm, lambda p: Vector((p.x, p.y - squash * t * math.exp(-((p.x / w) ** 2 + (p.z / h) ** 2) * 8) * (1 if p.y > 0 else 0), p.z)))
    if not flat: bmesh.ops.rotate(bm, verts=bm.verts[:], cent=(0, 0, 0), matrix=Matrix.Rotation(PI / 2, 3, 'X'))
    return m.add(bm, mt, T(x, y, z, **r), angle=85)


def sheet_bm(w, d, res=0.05, x=0, y=1, z=0, ry=0, rx=0, rz=0, wave=0.0, seed=0, gather=1.0):
    nu, nv = max(4, int(w / res)), max(4, int(d / res))
    def f(u, v):
        px, pz = (u - .5) * w, (.5 - v) * d
        return (px * gather, (nz((px, 0, pz), 3, seed) * wave) if wave else 0, pz * gather)
    return moved(bm_grid(nu, nv, f), x, y, z, ry, rx, rz)


def drape(key, w, d, at, colliders=(), res=0.05, frames=45, rot=(0, 0, 0), wave=0.03, seed=0, **k):
    """Cloth dropped over colliders. rot = (ry, rx, rz)."""
    return face(cached('drape_' + key, lambda: cloth(sheet_bm(w, d, res, *at, ry=rot[0], rx=rot[1], rz=rot[2], wave=wave, seed=seed), colliders, frames=frames, **k)))


def heap(key, w=1.4, d=1.2, res=0.05, seed=0, h=0.5, lump=0.15):
    """A crumpled heap: cloth falls in folds onto a hidden mound."""
    def make():
        r = random.Random(seed); nu, nv = int(w / res), int(d / res)
        def f(u, v):
            px, pz = (u - .5) * w, (.5 - v) * d
            return (px * 0.55 + math.sin(v * 9 + seed) * 0.05, h + math.sin(u * 14 + seed) * 0.12 + math.cos(v * 11) * 0.1 + u * 0.2, pz * 0.55)
        cols = []
        for i in range(4):
            b = bm_ico(lump * r.uniform(.8, 1.4), 2); cols.append(moved(b, r.uniform(-.25, .25) * w, 0, r.uniform(-.25, .25) * d, s=(1.3, .8, 1)))
        return settle(cloth(bm_grid(nu, nv, f), cols, frames=40, self_col=True, bend=1.0, stiff=10, quality=5))
    return cached('heap_' + key, make)


def folds(w, d, at, res=0.06, gather=0.75, amp=0.12, k=11, seed=0, ry=0.0):
    """A pre-gathered sheet that settles into deep folds."""
    def f(u, v):
        px, pz = (u - .5) * w, (.5 - v) * d
        return (px * gather + math.sin(v * 7 + seed) * .06, math.sin(u * k + seed) * amp + math.cos(v * k * .8 + seed * 2) * amp * .8, pz * gather)
    return moved(bm_grid(int(w / res), int(d / res), f), *at, ry=ry)


def clip(bm, x0=-9, z0=-9, x1=9, z1=9, floor=0.004):
    for v in bm.verts: v.co.x = min(x1, max(x0, v.co.x)); v.co.z = min(z1, max(z0, v.co.z)); v.co.y = max(floor, v.co.y)
    return bm


def piping(m, mt, w, d, y, r=0.06, t=0.006, x=0, z=0, M=None):
    pts = [(px, 0, pz) for px, pz in rrect(w, d, r, 3)]
    return m.add(bm_tube(pts, t, 4, closed=True, up=(0, 1, 0)), mt, (M or Matrix.Identity(4)) @ T(x, y, z), angle=90)


def cushion(m, mt, w, h, d, x, y, z, seed=0, pipe=False, r=0.05, n=None, crown=0.018, sag=0.0, wr=0.006, ry=0, rx=0, rz=0, c=False, **k):
    n = n or (max(6, int(w * 10)), 4, max(6, int(d * 10)))
    M = T(x, y if c else y + h / 2, z, ry, rx, rz)
    m.add(bm_soft(w, h, d, r, n=n, crown=crown, sag=sag, wr=wr, seed=seed, **k), mt, M, angle=85)
    if pipe:
        for s in (-1, 1): piping(m, mt, w - r * 0.5, d - r * 0.5, s * (h / 2 - r * 0.32), r * 1.2, M=M)
    return m


def sofa(m, body, w=3.3, d=1.05, seats=3, arm=0.22, seat=0.46, back=0.82, armh=0.62, base=None, legs=None, plinth=0.08, cush=None, mess=0, seed=1, loose=True, roll=False):
    """A modern track-arm sofa. mess > 0 shoves cushions about; mess 2 removes the middle one."""
    R = random.Random(seed); cush = cush or body; iw = w - 2 * arm; cw = iw / seats; bd = 0.2
    deck = seat - 0.17
    if legs:
        for sx in (-1, 1):
            for sz in (-1, 1): m.cyl(legs, 0.018, plinth + 0.01, sx * (w / 2 - 0.12), 0, sz * (d / 2 - 0.12), r2=0.03, seg=10)
    else: m.box(base or body, w - 0.16, plinth + 0.01, d - 0.16, 0, 0, 0, b=0.005)
    m.soft(body, iw + 0.04, deck - plinth, d - 0.04, 0, plinth, 0, r=0.03, n=(int(w * 6), 3, 6), crown=0.005)
    m.soft(body, w - 0.02, back - plinth - 0.08, bd, 0, plinth, -d / 2 + bd / 2, r=0.06, n=(int(w * 6), 6, 3), crown=0.01, wr=0.003, seed=seed)
    for s in (-1, 1):
        ax = s * (w / 2 - arm / 2)
        m.soft(body, arm, armh - plinth, d, ax, plinth, 0, r=0.07 if not roll else arm * 0.48, n=(4, 6, 10), crown=0.012, wr=0.004, seed=seed + s)
        if roll: m.tube(body, [(ax + s * 0.03, armh - 0.06, -d / 2 + 0.05), (ax + s * 0.03, armh - 0.06, d / 2 - 0.02)], arm * 0.55, seg=14)
    for i in range(seats):
        x = -iw / 2 + cw * (i + 0.5); j = (lambda a: R.uniform(-a, a) * mess)
        if not (mess >= 2 and i == seats // 2):
            cushion(m, cush, cw - 0.008, 0.18, d - bd - 0.0, x + j(0.03), deck - 0.01, bd / 2 + 0.01 + abs(j(0.12)), seed=seed * 10 + i, sag=0.012 + 0.01 * mess, ry=j(0.12), wr=0.006 + 0.006 * mess)
        if loose:
            if mess >= 2 and i == 0: cushion(m, cush, cw - 0.01, 0.2, 0.5, x + 0.1, seat + 0.02, 0.12, seed=seed * 10 + i + 5, ry=0.5, rz=0.08, r=0.08, crown=0.04, wr=0.012)
            else: cushion(m, cush, cw - 0.01, 0.2, back - seat + 0.12, x + j(0.04), seat + (back - seat) / 2 + 0.02 - abs(j(0.05)), -d / 2 + bd + 0.1 + abs(j(0.06)), seed=seed * 10 + i + 5, rx=PI / 2 - 0.2 - abs(j(0.3)), ry=j(0.15), rz=j(0.1), c=True, r=0.08, crown=0.045, wr=0.008 + 0.006 * mess, pipe=False)
    return m


def legs4(m, mt, w, d, h, r=0.02, r2=None, inset=0.05, splay=0.0, x=0, z=0, sq=False):
    for sx in (-1, 1):
        for sz in (-1, 1):
            px, pz = x + sx * (w / 2 - inset), z + sz * (d / 2 - inset)
            if sq: m.box(mt, r * 2, h, r * 2, px, 0, pz, b=0.004, seg=1)
            else: m.tube(mt, [(px + sx * splay, 0, pz + sz * splay), (px, h, pz)], r, r1=r2 or r, seg=10)


def case(m, body, w, h, d, y=0.0, cols=2, rows=3, front=None, pull=None, top=None, gap=0.006, t=0.02, kind='bar'):
    """A cabinet with drawers or doors on its +z face."""
    front = front or body
    m.box(body, w, h, d - t, 0, y, -t / 2, b=0.004)
    if top: m.box(top, w + 0.02, 0.03, d + 0.02, 0, y + h, 0, b=0.006)
    cw, ch = w / cols, h / rows
    for i in range(cols):
        for j in range(rows):
            cx, cy = -w / 2 + cw * (i + .5), y + ch * j
            m.box(front, cw - gap, ch - gap, t, cx, cy + gap / 2, d / 2 - t / 2, b=0.004, seg=1)
            if pull:
                py = cy + (ch / 2 if rows > 1 else ch * 0.75); px = cx if rows > 1 else cx + (cw * 0.38) * (1 if i % 2 == 0 else -1)
                if kind == 'knob': m.ball(pull, 0.016, px, py, d / 2 + 0.02, seg=10); m.cyl(pull, 0.007, 0.02, px, py, d / 2, rx=PI / 2, seg=6)
                elif rows > 1:
                    L = min(0.22, cw * 0.4); m.tube(pull, [(px - L / 2, py, d / 2), (px - L / 2, py, d / 2 + 0.025), (px + L / 2, py, d / 2 + 0.025), (px + L / 2, py, d / 2)], 0.006, seg=6)
                else: m.tube(pull, [(px, py - 0.1, d / 2), (px, py - 0.1, d / 2 + 0.025), (px, py + 0.1, d / 2 + 0.025), (px, py + 0.1, d / 2)], 0.006, seg=6)
    return m


def drum_shade(m, mt, r, h, y, r2=None, x=0, z=0, seg=32, pleat=0):
    r2 = r2 or r
    return m.lathe(mt, [(r, 0), (r2, h), (r2 - 0.006, h), (r - 0.006, 0)], x, y, z, seg=seg, flute=pleat, famp=0.03 if pleat else 0)


def table_lamp(m, base, shade, metal, h=0.62, r=0.2, style='drum'):
    if style == 'drum':
        m.lathe(metal, [(0, 0), (0.09, 0), (0.09, 0.015), (0.07, 0.02), (0, 0.02)])
        m.lathe(base, [(0, 0.02), (0.06, 0.02), (0.075, 0.05), (0.075, h * 0.5), (0.05, h * 0.56), (0, h * 0.56)], seg=28)
    elif style == 'urn':
        m.lathe(base, [(0, 0), (0.07, 0), (0.08, 0.02), (0.13, 0.12), (0.12, 0.22), (0.05, 0.3), (0.03, h * 0.56), (0, h * 0.56)], seg=28)
    m.cyl(metal, 0.01, h * 0.3, 0, h * 0.55, 0, seg=8)
    drum_shade(m, shade, r, h * 0.4, h * 0.6, r * 0.94)
    return m


BOTTLE = {
    'wine': [(0, 0), (0.036, 0), (0.038, 0.01), (0.038, 0.19), (0.03, 0.225), (0.015, 0.25), (0.014, 0.3), (0.016, 0.305), (0, 0.31)],
    'champ': [(0, 0), (0.042, 0), (0.045, 0.01), (0.045, 0.15), (0.036, 0.2), (0.018, 0.25), (0.016, 0.3), (0.019, 0.31), (0, 0.325)],
    'spirit': [(0, 0), (0.04, 0), (0.043, 0.01), (0.043, 0.2), (0.036, 0.225), (0.016, 0.24), (0.015, 0.28), (0.017, 0.285), (0.017, 0.31), (0, 0.31)],
    'beer': [(0, 0), (0.03, 0), (0.032, 0.008), (0.032, 0.13), (0.014, 0.18), (0.013, 0.23), (0, 0.232)],
}


def bottle(m, glass, label, foil, kind='wine', x=0, y=0, z=0, seg=12, **r):
    m.push(x, y, z, **r); P = BOTTLE[kind]; R = P[3][0]; top = P[-1][1]
    m.lathe(glass, P, seg=seg)
    if label: m.lathe(label, [(R + 0.0015, top * 0.18), (R + 0.0015, top * 0.48)], seg=seg, a0=-PI, a1=PI)
    if foil: m.lathe(foil, [(P[-4][0] + 0.002 if kind != 'spirit' else 0.018, top * 0.8 if kind != 'spirit' else 0.282), (0.0175 if kind != 'champ' else 0.02, top - 0.012), (0.012, top + 0.002), (0, top + 0.003)], seg=seg)
    m.pop(); return m


def can(m, body, alu, x=0, y=0, z=0, seg=12, crush=0.0, **r):
    m.push(x, y, z, **r)
    mod = (lambda p, a: Vector((p.x * (1 - crush * math.exp(-((p.y - .06) / .03) ** 2) * (0.6 + 0.4 * math.sin(a * 3))), p.y * (1 - crush * .3), p.z))) if crush else None
    m.lathe(body, [(0.027, 0.004), (0.033, 0.014), (0.033, 0.06), (0.033, 0.108), (0.028, 0.12)], seg=seg, mod=mod)
    m.lathe(alu, [(0.028, 0.12), (0.027, 0.122), (0.025, 0.117), (0, 0.117)], seg=seg, mod=mod); m.lathe(alu, [(0, 0.006), (0.027, 0.004)], seg=seg, mod=mod)
    m.pop(); return m


def cells(js):
    s = open(os.path.join(glb.REPO, 'games/the-hangover/js/story', js)).read(); return json.loads(s[s.index('{'):s.rindex('}') + 1])


def pic(name, path, cell, rough=0.5, **k):
    """A baked material showing one cell of an art sheet over the 'src' UVs."""
    full = os.path.join(glb.ASSETS, path)
    def build(g, col, vec):
        v = g.coords((cell[2] - cell[0], cell[3] - cell[1], 1), uv=True, off=(cell[0], cell[1], 0))
        return g.img(full, v, box=False, ext='EXTEND').outputs[0]
    return mat(name, rough=rough, build=build, **k)


def relax(bm, n=2, f=0.5):
    for _ in range(n): bmesh.ops.smooth_vert(bm, verts=bm.verts[:], factor=f, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    return bm


def puff_bm(kind='sq', n=14):
    """A plump pillow lying flat: two panels sewn at the rim, full in the middle, with creases running in from the corners."""
    asp = {'sq': 1.0, 'bed': 0.62, 'lumbar': 0.5}[kind]; nv = max(8, int(n * asp))
    bm = bmesh.new(); L = bm.loops.layers.uv.new('src'); seed = len(kind)
    def shape(u, v, s):
        a, b = u * 2 - 1, v * 2 - 1
        x = a * 0.5 * (1 - 0.06 * (1 - b * b)); z = b * 0.5 * asp * (1 - 0.06 * (1 - a * a))
        e = max(0, (1 - abs(a) ** 2.6)) * max(0, (1 - abs(b) ** 2.6))
        t = 0.2 * e ** 0.55
        # creases fanning from the corners and along the rim
        rim = 1 - e
        c = math.sin((a + b) * 14 + seed) * math.sin((a - b) * 9) * 0.012 * rim * min(1, e * 6)
        c += fbm((x, s * 0.3, z), 5, seed, 2) * 0.018 * min(1, e * 5)
        return (x, s * (t + c), z)
    top = [[bm.verts.new(shape(i / n, j / nv, 1)) for i in range(n + 1)] for j in range(nv + 1)]
    bot = [[top[j][i] if i in (0, n) or j in (0, nv) else bm.verts.new(shape(i / n, j / nv, -1)) for i in range(n + 1)] for j in range(nv + 1)]
    for j in range(nv):
        for i in range(n):
            for vs, q in (((top[j][i], top[j + 1][i], top[j + 1][i + 1], top[j][i + 1]), ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))),
                          ((bot[j][i], bot[j][i + 1], bot[j + 1][i + 1], bot[j + 1][i]), ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)))):
                f = bm.faces.new(vs)
                for l, (a, b) in zip(f.loops, q): l[L].uv = (a / n, b / nv)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bm


def crumple(key, w=1.4, d=1.2, seed=0, lump=0.12, squeeze=0.62, tris=1400, mask=None, thick=0.0, bend=2.0, res=None):
    """A soft heap of cloth: a gathered sheet settles over hidden mounds, is relaxed and reduced.
    mask(u, v) -> bool cuts a garment shape out of the sheet."""
    def make():
        r = random.Random(seed); rs = res or max(0.028, min(w, d) / 26); nu, nv = int(w / rs), int(d / rs)
        ph = [r.uniform(0, 6) for _ in range(4)]; k1, k2 = r.uniform(9, 13), r.uniform(7, 11)
        amp = 0.07 * min(1.4, max(0.6, w))
        def f(u, v):
            px, pz = (u - .5) * w, (.5 - v) * d
            y = 0.12 + lump + amp * (math.sin(u * k1 + ph[0] + v * 3) + 0.8 * math.sin(v * k2 + ph[1] - u * 4)) + 0.5 * amp * nz((px, 0, pz), 4, seed)
            return (px * squeeze + 0.04 * math.sin(v * 8 + ph[2]), y + amp, pz * squeeze + 0.04 * math.sin(u * 7 + ph[3]))
        bm = bm_grid(nu, nv, f)
        if mask:
            L = bm.loops.layers.uv['src']
            dead = [fc for fc in bm.faces if not mask(sum(l[L].uv.x for l in fc.loops) / 4, sum(l[L].uv.y for l in fc.loops) / 4)]
            bmesh.ops.delete(bm, geom=dead, context='FACES')
        cols = []
        for i in range(3):
            b = bm_ico(lump * r.uniform(.9, 1.5), 3); cols.append(moved(b, r.uniform(-.15, .15) * w, -lump * 0.2, r.uniform(-.15, .15) * d, s=(1.5, .75, 1.2), ry=r.random() * 3))
        out = cloth(bm, cols, frames=50, self_col=True, bend=bend, stiff=12, quality=6, thick=0.012, mass=0.4)
        relax(out, 3, 0.5)
        return settle(out)
    bm = face(cached('crumple_' + key, make))
    bm = decimate(bm, tris)
    if thick: bm = modify(bm, ('SOLIDIFY', {'thickness': thick, 'offset': 0}))
    return bm


def shirt(u, v):
    x = abs(u - .5)
    return (x < 0.27 and v < 0.95) or (x < 0.5 and 0.62 < v < 0.95 - x * 0.4)


def trousers(u, v):
    x = abs(u - .5)
    return x < 0.42 and (v > 0.68 or x > 0.04 + (0.68 - v) * 0.15)


def soft_drape(key, w, d, at, colliders, res=0.045, gather=0.85, amp=0.08, seed=0, ry=0.0, tris=2000, thick=0.0, **k):
    """A gathered sheet settled over furniture, relaxed and reduced."""
    k.setdefault('bend', 1.5); k.setdefault('stiff', 12); k.setdefault('thick', 0.02); k.setdefault('frames', 50)
    bm = cached('sd_' + key, lambda: relax(cloth(folds(w, d, at, res, gather, amp, seed=seed, ry=ry), colliders, **k), 2, 0.5))
    bm = decimate(face(bm), tris)
    if thick: bm = modify(bm, ('SOLIDIFY', {'thickness': thick, 'offset': 0}))
    return bm


def curtain_bm(key, w=1.2, h=3.1, pleats=7, amp=0.06, seed=0, tris=1600):
    """A hanging curtain centred on x, its top at y = h and its hem brushing the floor."""
    def make():
        r = random.Random(seed); nu, nv = pleats * 6, int(h / 0.09); ph = r.uniform(0, 6)
        def f(u, v):
            a = u * pleats * TAU + 0.6 * math.sin(u * 5 + ph)
            return ((u - .5) * w * (1 + 0.06 * (1 - v)), h - (1 - v) * h * 1.01, math.sin(a) * amp * (1 + 0.3 * math.sin(u * 11 + ph)))
        bm = bm_grid(nu, nv, f)
        out = cloth(bm, [], frames=30, pin=lambda p: 1.0 if p.y > h - 0.01 else 0.0, bend=0.8, stiff=15, mass=0.5)
        return relax(out, 1, 0.4)
    return decimate(face(cached('cur_' + key, make), (0, 0, 1)), tris)


def robe_bm(key='robe2'):
    """A bathrobe hanging from a hook at y 1.8 against a wall at z 0."""
    def make():
        def f(u, v):
            a = (u - .5) * 5.4; w = 0.05 + 0.2 * sstep(0, .18, v) + 0.04 * v
            return (math.sin(a) * w + 0.02 * math.sin(u * 23), 1.8 - v * 1.25, 0.14 + math.cos(a) * w * .55 + math.sin(u * 31) * .035)
        wall = block(3, 3, 0.2, 0, 0, -0.1)
        return relax(cloth(bm_grid(40, 36, f), [wall], frames=45, pin=lambda p: 1.0 if p.y > 1.78 else 0.0, bend=2.0, stiff=12, ground=False, thick=0.012), 2)
    return decimate(face(cached(key, make), centre=(0, 0.1)), 1600)


def robe(m, mt):
    m.add(robe_bm(), mt, angle=90)
    for s in (-1, 1):  # sleeves
        pts = spline([(s * 0.08, 1.68, 0.1), (s * 0.2, 1.52, 0.12), (s * 0.23, 1.2, 0.14), (s * 0.22, 0.98, 0.15)], 10)
        m.tube(mt, pts, 0.06, seg=10, radii=[0.045 + 0.02 * i / 10 for i in range(11)], flat=0.6)
    m.tube(mt, [(-0.24, 1.2, 0.14), (-0.12, 1.17, 0.27), (0.05, 1.16, 0.29), (0.24, 1.2, 0.14)], 0.018, n=10, flat=0.35)
    m.tube(mt, [(0.05, 1.16, 0.29), (0.07, 0.95, 0.3), (0.06, 0.78, 0.3)], 0.018, n=6, flat=0.35)
    m.tube(mt, [(0.05, 1.16, 0.29), (0.0, 0.98, 0.31), (-0.02, 0.86, 0.31)], 0.018, n=6, flat=0.35)


def hung(key, w=0.55, front=0.62, back=0.5, r=0.02, seed=0, tris=900):
    """A towel over a rail that runs along x through the origin."""
    def make():
        L = front + back + r * PI; nv = int(L / 0.03); nu = int(w / 0.03)
        def f(u, v):
            d = v * L; x = (u - .5) * w * 0.92; wob = 0.012 * math.sin(u * 13 + seed) + 0.006 * math.sin(u * 29 + seed * 2)
            R = r + 0.012
            if d < back: return (x, -(back - d), -R - abs(wob) * min(1, (back - d) * 4) - wob * 0.5 * min(1, (back - d) * 4))
            if d > back + r * PI: q = d - back - r * PI; return (x, -q, R + (abs(wob) + wob * 0.5) * min(1, q * 4))
            a = (d - back) / r; return (x, math.sin(a) * R, -math.cos(a) * R)
        rail = bm_tube([(-0.8, 1.3, 0), (0.8, 1.3, 0)], r, 12)
        out = cloth(moved(bm_grid(nu, nv, f), 0, 1.3, 0), [rail], frames=40, bend=0.4, stiff=15, thick=0.008, shrink=-0.03, pin=lambda p: 1.0 if p.y > 1.3 + r else 0.0)
        return moved(relax(out, 2), 0, -1.3, 0)
    return decimate(face(cached('hung_' + key, make), (0, 0, 1)), tris)


def face(bm, d=(0, 1, 0), centre=None):
    """Turn an open sheet so that its front looks along d, or away from a centre line."""
    bm.normal_update(); D = Vector(d); s = 0.0
    for f in bm.faces:
        if centre is not None:
            c = f.calc_center_median(); o = Vector((c.x - centre[0], 0, c.z - centre[1]))
            s += f.normal.dot(o) * f.calc_area()
        else: s += f.normal.dot(D) * f.calc_area()
    if s < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    return bm
