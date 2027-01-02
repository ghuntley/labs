"""Shared architecture and dressing helpers for the finale sets, on top of kit.py.
Also records colliders and light positions so the simulation layout matches the art."""
import os, sys, math, json, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

PI = math.pi
SCALE = {'board': 2.0, 'timber': 1.4, 'ply': 1.6, 'floor': 3.0, 'conc': 3.0, 'plaster': 2.6, 'paint': 3.0, 'peel': 2.4, 'brick': 1.6, 'brick2': 1.8, 'asphalt': 4, 'pave': 3.2,
         'rust': 1.5, 'plate': 0.8, 'shutter': 2.0, 'corr': 2.0, 'paper': 2.5, 'wood': 2.5, 'carpet': 1.5, 'lino': 2.0, 'cloth': 0.8, 'gravel': 2.0, 'slab': 3.0,
         'block': 2.4, 'tile': 1.6, 'fac1': 14, 'fac2': 24, 'fac3': 14, 'fac4': 12, 'roof': 30, 'grate': 0.6, 'fence': 0.5, 'awning': 1.2,
         'cobble': 2.0, 'ashlar': 3.6, 'bark': 1.0}
for _d in extras():
    for _n, _t in _d.get('tex', {}).items():
        if _t.get('scale'): SCALE[_n] = _t['scale']


class Arch(Kit):
    def __init__(self, name, seed=1):
        super().__init__(name, seed); self.cols = []; self.lights = []; self.data = {}; self.layer = 'base'; self.cheap = False; self.nocast = set(); self.mute = False
        self.tex('decal', 'decal', alpha='blend', tint='#c8c4b8')
        self.tex('sign', 'signs')
        self.tex('lit', 'signs', emit_k=1.2, rough=0.5)
        self.tex('dim', 'signs', emit_k=0.2, rough=0.25, tint='#a0a0a0')
        self.tex('neon', 'decal', alpha='blend', unlit=1, gain=2.5)
        for k, c, cl in [('black', '#141414', 'satin'), ('rubber', '#1a1a1a', 'gloss'), ('iron', '#2c2e2e', 'dull'), ('steel', '#8a8e90', 'metal'), ('chrome', '#c0c4c6', 'chrome'),
                         ('galv', '#9a9e9e', 'metal'), ('brass', '#a8843c', 'metal'), ('white', '#d8d6cc', 'satin'), ('cream', '#c8c0a4', 'matte'), ('grey', '#6a6c6a', 'matte'),
                         ('dgrey', '#3a3c3c', 'matte'), ('card', '#8a6c48', 'matte'), ('card2', '#a08458', 'matte'), ('timberc', '#6a5a44', 'matte'), ('dwood', '#3a2a1e', 'satin'),
                         ('red', '#8a2420', 'satin'), ('green', '#2e5040', 'satin'), ('blue', '#2a4468', 'satin'), ('yellow', '#c8a020', 'satin'), ('cable', '#161616', 'satin'),
                         ('void', '#0a0a0a', 'matte'), ('paperw', '#9a9688', 'matte'), ('copper', '#8a5a3a', 'metal'), ('olive', '#55583e', 'satin')]:
            self.col(k, c, cl)
        self.surf_of.update({'card': 'dcard', 'card2': 'dcard', 'timberc': 'dgrain', 'dwood': 'dgrain', 'rubber': 'dsack', 'sleeper': 'dgrain'})
        self.bev = 0.012; self.bev_min = 0.018; self.plain = ('void',); self.fine = None   # windows below this height get extra trim

    def m(self, key, name=None, tint=None, s=1.0, **ex):
        name = name or key
        if name in ('grate', 'fence'): ex.setdefault('alpha', 'test'); ex.setdefault('double', 1)
        if name == 'awning': ex.setdefault('double', 1)
        return self.tex(key, name, 1 / (SCALE.get(name, 2) * s), tint=tint, box=True, **ex)

    def c(self, hexcol, cl='matte', surf=None):
        key = hexcol + cl + (surf or '')
        if key not in self.mats: self.col(key, hexcol, cl, surf)
        return key

    # ------------------------------------------------------------ layout export
    def W(self, p): return (self.M[-1] @ np.r_[p, 1])[:3]
    def yawW(self): M = self.M[-1]; return math.atan2(M[0, 2], M[2, 2])

    def solid(self, x0, y0, z0, x1, y1, z1, mat='concrete', **o):
        """Record a collider in the current frame."""
        c = self.W(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); yaw = self.yawW()
        s = [abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)]
        d = {'box': [round(float(v), 3) for v in (*c, *s)], 'mat': mat, **o}
        if abs(yaw) > 1e-3: d['yaw'] = round(yaw, 4)
        if self.layer != 'base': d['layer'] = self.layer
        self.cols.append(d)

    def wallc(self, x0, y0, z0, x1, y1, z1, mat='concrete', **o): self.solid(x0, y0, z0, x1, y1, z1, mat, **o)

    def post(self, x, y, z, r, h, mat='concrete', **o):
        c = self.W((x, y, z)); d = {'cyl': [round(float(v), 3) for v in (*c, r, h)], 'mat': mat, **o}
        if self.layer != 'base': d['layer'] = self.layer
        self.cols.append(d)

    def ramp(self, x, y0, z, sx, rise, sz, yaw=0, mat='concrete', **o):
        c = self.W((x, y0, z)); d = {'ramp': [round(float(v), 3) for v in (*c, sx, rise, sz)], 'yaw': round(yaw + self.yawW(), 4), 'mat': mat, **o}
        if self.layer != 'base': d['layer'] = self.layer
        self.cols.append(d)

    def lamp(self, p, color='#ffe8c0', i=10, r=10, **o):
        self.lights.append({'pos': [round(float(v), 2) for v in self.W(p)], 'color': color, 'intensity': i, 'range': r, **o})

    def spot(self, p, target, color='#ffe8c0', i=30, r=10, angle=0.8, pen=0.6, **o):
        t = [round(float(v), 2) for v in self.W(target)]
        self.lamp(p, color, i, r, type='spot', target=t, angle=angle, penumbra=pen, **o)

    def rich(self, name='rich'):
        """Extra dressing drawn only on desktop `high` and `ultra`."""
        return self.within(name, rich=1, noshadow=1)

    @contextlib.contextmanager
    def within(self, name, **ex):
        """Build into another group while keeping the current frame."""
        prev = self.cur; self.group(name, **ex)
        try: yield self
        finally: self.cur = prev

    def done(self, **kw):
        bpy.context.scene['lights'] = json.dumps(self.lights)
        for k, v in self.data.items(): bpy.context.scene[k] = json.dumps(v)
        if self.cols:
            d = os.path.join(mxb.GAME, 'acts/finale/sets/gen'); os.makedirs(d, exist_ok=True)
            L = {}
            for c in self.cols: L.setdefault(c.pop('layer', 'base'), []).append(c)
            with open(os.path.join(d, self.name + '.js'), 'w') as f:
                f.write(f'// Generated by tests/the-matrix/finale/art/{self.name}.py\nexport default {{\n')
                for k, v in L.items(): f.write(f'  {k}: [\n' + ''.join('    ' + json.dumps(c, separators=(',', ':')) + ',\n' for c in v) + '  ],\n')
                if getattr(self, 'anchors', None): f.write('  anchors: ' + json.dumps(self.anchors, separators=(',', ':')) + ',\n')
                for q, v in getattr(self, 'extra', {}).items(): f.write(f'  {q}: ' + json.dumps(v, separators=(',', ':')) + ',\n')
                f.write('};\n')
        return self.export(**kw)

    # ------------------------------------------------------------ helpers
    def pick(self, a): return self.rnd.choice(a)

    def vary(self, base=1.0, amt=0.12):
        v = min(1, base * self.r(1 - amt, 1 + amt)); return '#%02x%02x%02x' % ((int(v * 255),) * 3)

    def face(self, a, b):
        """Local frame on a wall from a to b: x along the wall, +z out of the visible side."""
        d = np.subtract(b, a); return self.at(a[0], 0, a[1], math.atan2(-d[1], d[0]))

    def inward(self, a, b, inside):
        """Order (a, b) so the wall faces the point `inside`."""
        d = (b[0] - a[0], b[1] - a[1]); n = (-d[1], d[0])
        return (a, b) if n[0] * (inside[0] - a[0]) + n[1] * (inside[1] - a[1]) > 0 else (b, a)

    def sgn(self, name, c, w, h=None, yaw=0, mat='sign', **k):
        if mat == 'sign' and name in self.cellmat:
            t = self.cellmat[name]; mat = '_s' + t
            if mat not in self.mats: self.tex(mat, t)
        return self.decal(name, c, w, h, yaw, mat=mat, **k)
    def dec(self, name, c, w, h=None, yaw=0, **k): return self.decal(name, c, w, h, yaw, **k)
    def fdec(self, name, x, y, z, w, h=None, roll=None, mat='decal'):
        return self.decal(name, (x, y, z), w, h, 0, -PI / 2, self.r(0, TAU) if roll is None else roll, mat=mat, off=0.008)

    def panel(self, mat, x0, y0, x1, y1, z=0, cell=None):
        w, h = x1 - x0, y1 - y0
        if w < 1e-3 or h < 1e-3: return
        nx = max(1, round(w / cell)) if cell else 1; ny = max(1, round(h / cell)) if cell else 1
        self.add(mat, g_quad(w, h, nx=nx, ny=ny), T((x0 + x1) / 2, (y0 + y1) / 2, z))

    def fwall(self, mat, L, y0, y1, holes=(), depth=0.0, reveal=None, cell=None, z=0):
        """Wall in the current face frame spanning x 0..L."""
        self.wall(mat, (0, z), (L, z), y0, y1, holes, depth, reveal, cell)

    def room(self, x0, z0, x1, z1, h, wall, floor=None, ceil=None, y=0, holes=None, depth=0.2, cell=None, skip='', col=True, cmat='plaster', fmat='concrete', reveal=None):
        """Interior shell. holes: {'n'|'s'|'e'|'w': [(centre, width, v0, v1)]} with centre in world x or z."""
        holes = holes or {}
        sides = {'n': ((x0, z0), (x1, z0), lambda c: c - x0), 's': ((x1, z1), (x0, z1), lambda c: x1 - c),
                 'w': ((x0, z1), (x0, z0), lambda c: z1 - c), 'e': ((x1, z0), (x1, z1), lambda c: c - z0)}
        for s, (a, b, f) in sides.items():
            if s in skip: continue
            hs = sorted([(f(c) - w / 2, f(c) + w / 2, y + v0, y + v1) for c, w, v0, v1 in holes.get(s, [])])
            wm = wall[s] if isinstance(wall, dict) else wall
            self.wall(wm, a, b, y, y + h, hs, depth, reveal, cell)
            if col:
                L = math.dist(a, b)
                with self.face(a, b):
                    u = 0
                    for u0, u1, v0, v1 in hs:
                        if u0 > u: self.solid(u, y, -0.2, u0, y + h, 0, cmat)
                        if v0 > y + 0.05: self.solid(u0, y, -0.2, u1, v0, 0, cmat)
                        if v1 < y + h - 0.05: self.solid(u0, v1, -0.2, u1, y + h, 0, cmat)
                        u = u1
                    if u < L: self.solid(u, y, -0.2, L, y + h, 0, cmat)
        if floor: self.floor(floor, x0, z0, x1, z1, y, cell=cell)
        if ceil: self.floor(ceil, x0, z0, x1, z1, y + h, down=True, cell=cell)
        if col and ceil: self.solid(x0, y + h, z0, x1, y + h + 0.2, z1, cmat, tag='ceiling')
        return sides

    def trim(self, mat, L, y, hgt, out, gaps=(), b=0.0):
        u = 0
        for g0, g1 in sorted(gaps) + [(L, L)]:
            if g0 - u > 0.01: self.span(mat, u, y, 0, g0, y + hgt, out, b, skip='z')
            u = max(u, g1)

    def frame(self, mat, u, w, y0, y1, t=0.08, out=0.03, depth=0.2, sill=False):
        """Architrave around an opening centred at u in a face frame."""
        a, b = u - w / 2, u + w / 2
        self.span(mat, a - t, y0, -depth, a, y1, out, 0.008); self.span(mat, b, y0, -depth, b + t, y1, out, 0.008)
        self.span(mat, a - t, y1, -depth, b + t, y1 + t, out, 0.008)
        if sill: self.span(mat, a - t - 0.03, y0 - 0.05, -depth, b + t + 0.03, y0, out + 0.04, 0.008)

    def doorleaf(self, mat, w=1.0, h=2.2, t=0.05, panels=True, knob='brass', plate=None):
        """Door centred on x=0, base y=0, facing +z."""
        self.span(mat, -w / 2, 0, -t / 2, w / 2, h, t / 2, 0.008)
        for s in (1, -1):
            with self.at(yaw=0 if s > 0 else PI):
                if panels:
                    for (a, b) in ((0.2, h * 0.42), (h * 0.5, h - 0.18)):
                        for (l, r) in ((-w / 2 + 0.13, -0.06), (0.06, w / 2 - 0.13)): self.span(mat, l, a, t / 2, r, b, t / 2 + 0.012, 0.01, skip='z')
                kx = w / 2 - 0.08 if s > 0 else -(w / 2 - 0.08)
                self.cyl(knob, (kx, 1.0, t / 2), (kx, 1.0, t / 2 + 0.06), 0.012, n=6); self.ball(knob, (kx, 1.0, t / 2 + 0.07), 0.03, 8)
                if plate and s > 0: self.sgn(plate, (0, 1.62, t / 2 + 0.014), 0.14)

    def window(self, u, w, y0, y1, frame='dgrey', pane=None, depth=0.15, bars=(2, 2), sill='grey', mat='dim', glass=None):
        a, b = u - w / 2, u + w / 2
        if pane: self.sgn(pane, (u, (y0 + y1) / 2, -depth), w, y1 - y0, mat=mat, off=0)
        if glass: self.panel(glass, a, y0, b, y1, -depth)
        t = 0.05
        self.span(frame, a, y0, -depth, a + t, y1, -depth + 0.06, skip='z'); self.span(frame, b - t, y0, -depth, b, y1, -depth + 0.06, skip='z')
        self.span(frame, a, y1 - t, -depth, b, y1, -depth + 0.06, skip='z'); self.span(frame, a, y0, -depth, b, y0 + t, -depth + 0.06, skip='z')
        for i in range(1, bars[0]): x = a + w * i / bars[0]; self.span(frame, x - 0.02, y0, -depth, x + 0.02, y1, -depth + 0.04, skip='zyY')
        for i in range(1, bars[1]): y = y0 + (y1 - y0) * i / bars[1]; self.span(frame, a, y - 0.02, -depth, b, y + 0.02, -depth + 0.04, skip='zxX')
        if sill: self.span(sill, a - 0.06, y0 - 0.07, -depth, b + 0.06, y0, 0.07, skip='z')

    def stairs(self, mat, w, rise, run, n=None, nose=None, solid=True, open_=False, cmat='concrete', col=True, th=0.04):
        """Flight rising toward +z from the origin (bottom front centre)."""
        n = n or max(2, round(rise / 0.18)); r, t = rise / n, run / n
        for i in range(n):
            y = (i + 1) * r
            if open_: self.span(mat, -w / 2, y - th, i * t, w / 2, y, (i + 1) * t + 0.02)
            else: self.span(mat, -w / 2, 0 if solid else y - r - 0.15, i * t, w / 2, y, (i + 1) * t, skip='yZ' if solid else '')
            if nose: self.span(nose, -w / 2, y - 0.03, i * t - 0.015, w / 2, y + 0.004, i * t + 0.05, skip='y')
        if open_:
            for s in (-1, 1): self.beam(mat if mat in ('iron', 'steel') else 'iron', (s * w / 2, -0.05, 0), (s * w / 2, rise - 0.05, run), 0.04, 0.22)
        if col: self.ramp(0, 0, run / 2 - t / 2, w, rise, run, 0, cmat)

    def rail(self, mat, pts, h=1.0, r=0.022, gap=1.5, mid=1, bars=0, col=False):
        P = [np.array(p, float) for p in pts]; up = np.array([0, h, 0])
        self.tube(mat, [p + up for p in P], r, n=6)
        for k in range(mid): self.tube(mat, [p + up * (k + 1) / (mid + 1) for p in P], r * 0.7, n=4, caps=False)
        for a, b in zip(P, P[1:]):
            L = np.linalg.norm(b - a); n = max(1, round(L / gap))
            for i in range(n + 1):
                p = a + (b - a) * i / n; self.cyl(mat, p, p + up, r, n=5, caps=False)
            if bars:
                m = int(L / bars)
                for i in range(1, m): p = a + (b - a) * i / m; self.cyl(mat, p, p + up, r * 0.5, n=3, caps=False)
            if col:
                d = b - a; c = (a + b) / 2
                with self.at(c[0], min(a[1], b[1]), c[2], math.atan2(d[0], d[2])): self.solid(-0.05, 0, -math.hypot(d[0], d[2]) / 2, 0.05, h + abs(d[1]), math.hypot(d[0], d[2]) / 2, 'metal', clip=True)

    def pipe(self, mat, pts, r=0.05, n=8, joints=0):
        self.tube(mat, pts, r, n=n, caps=False)
        if joints:
            for a, b in zip(pts, pts[1:]):
                a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a); d = (b - a) / L
                for i in range(1, int(L / joints) + 1): p = a + d * i * joints * 0.999; self.cyl(mat, p - d * 0.03, p + d * 0.03, r * 1.3, n=n)

    def wire(self, a, b, drop=0.4, r=0.01, mat='cable', n=8): self.tube(mat, sag(a, b, drop, n), r, n=3, caps=False)

    def dangle(self, p, L=1.0, mat='cable', r=0.01):
        p = np.array(p, float); o = np.array([self.r(-.3, .3), 0, self.r(-.3, .3)])
        self.tube(mat, spline([p, p + o * 0.3 - (0, L * .4, 0), p + o - (0, L * .8, 0), p + o * 1.6 - (0, L, 0)], 7), r, n=3, caps=False)

    def duct(self, pts, r=0.18, mat='galv', n=40):
        P = spline(pts, n); rr = [r * (1.0 if i % 2 else 1.1) for i in range(n)]; self.tube(mat, P, rr, n=10, caps=False)

    def batten(self, p, yaw=0, L=1.2, glow='tube', hang=0):
        with self.at(*p, yaw):
            self.box('white', (0, 0.03, 0), (0.14, 0.05, L + 0.06)); self.box(glow, (0, -0.01, 0), (0.06, 0.035, L))
            if hang:
                for s in (-1, 1): self.cyl('cable', (0, 0.05, s * L * 0.4), (0, hang, s * L * 0.4), 0.006, n=3, caps=False)

    def bulb(self, p, drop=0.4, glow='bulb'):
        x, y, z = p; self.cyl('cable', (x, y, z), (x, y - drop, z), 0.006, n=3, caps=False); self.cyl('black', (x, y - drop, z), (x, y - drop - 0.05, z), 0.018, n=6)
        self.ball(glow, (x, y - drop - 0.1, z), 0.045, 8)

    # ------------------------------------------------------------ clutter
    def bag(self, p, s=0.35, mat='rubber'):
        g = g_ball(1, 9, 6); v = g.v.copy(); v[:, 1] = np.maximum(v[:, 1], -0.6)
        top = v[:, 1] > 0.6; v[top, 0] *= 0.35; v[top, 2] *= 0.35; v[top, 1] *= 1.25
        g = displace(Geo(v, g.n, g.uv, g.f), 0.16, 2.2, self.r(0, 50))
        with self.on('dsack'): self.add(mat, g, T(p[0], p[1] + s * 0.55, p[2]) @ R(self.r(0, 6)) @ S(s * self.r(.9, 1.2), s, s * self.r(.8, 1.1)))

    def carton(self, p, s=(0.5, 0.4, 0.4), yaw=None, open_=False):
        with self.at(*p, self.r(0, 6) if yaw is None else yaw):
            m = self.pick(['card', 'card2']); x, y, z = s
            if open_:
                self.box(m, (0, y / 2, 0), s, skip='Y'); self.box('dgrey', (0, y * 0.7, 0), (x * .96, 0.01, z * .96))
                for a in range(4):
                    with self.at(yaw=a * PI / 2):
                        e, l = (z / 2, x) if a % 2 == 0 else (x / 2, z)
                        self.box(m, (0, y + 0.06, e + 0.07), (l, 0.008, 0.2), pitch=-0.7 + self.r(-.5, .5))
            else:
                self.box(m, (0, y / 2, 0), s, 0.01); self.box('cream', (0, y + 0.002, 0), (x, 0.004, 0.06), skip='y')

    def bin(self, p, r=0.3, h=0.8, lid=True):
        with self.at(*p, self.r(0, 6)):
            self.lathe('galv', [(0, 0), (r * .82, 0), (r, h), (r * 1.04, h), (r * 1.04, h + .03), (r * .96, h + .03), (r * .8, 0.05)], n=14)
            for y in (0.3, 0.6): self.lathe('galv', [(r * (.82 + .18 * y) + .012, h * y), (r * (.82 + .18 * y) + .012, h * y + .03)], n=14)
            if lid: self.lathe('galv', [(r * 1.08, h + .02), (r * 1.08, h + .05), (r * .5, h + .12), (0, h + .13)], n=14)
            else: self.bag((0, h - 0.25, 0), r * 0.9)

    def dumpster(self, p, yaw=0, mat='green'):
        with self.at(*p, yaw):
            self.ext(mat, [(-0.6, 0.15), (0.6, 0.15), (0.7, 1.3), (-0.7, 1.15)], 1.9, plane='zy', b=0.02)
            for s in (-1, 1):
                self.box('black', (s * 0.48, 1.26, 0), (0.94, 0.04, 1.45), pitch=-0.1)
                for z in (-0.45, 0.45): self.cyl('black', (s * .8, 0.08, z - .03), (s * .8, 0.08, z + .03), 0.08, n=8)
                self.box(mat, (s * 1.0, 0.8, 0), (0.1, 0.2, 0.9))
            self.sgn('waste', (0, 0.75, 0.665), 0.7, pitch=0.087)
            with self.trimwork():
                for x in (-.75, -.5, .5, .75):
                    for s in (-1, 1): self.beam(mat, (x, .2, s * .62), (x, 1.1 if s < 0 else 1.25, s * .71), .06, .04, -1)
                self.cyl('iron', (-.95, 1.17, -.72), (.95, 1.17, -.72), .025, n=5)
            self.solid(-0.95, 0, -0.65, 0.95, 1.3, 0.65, 'metal', tag='cover')

    def pallet(self, p, yaw=0):
        with self.at(*p, yaw):
            for i in range(3): self.box('timberc', (-0.5 + i * 0.5, 0.06, 0), (0.08, 0.1, 1.0))
            for i in range(6): self.box('timberc', (0, 0.125, -0.45 + i * 0.18), (1.2, 0.025, 0.12))

    def tray(self, p, s, yaw=0, mat='timberc', fill=None, lod=0, back=False):
        """Lighter crate for repeated dressing."""
        with self.at(*p, yaw):
            x, y, z = s
            if lod:
                self.box(mat, (0, y / 2, 0), s, -1, skip='y' + ('' if not fill else 'Y') + ('z' if back else ''))
            elif y < 0.2:
                g = g_box(x, y, z, skip='yY'); M = T(0, y / 2, 0); self.add(mat, g, M); self.add(mat, Geo(g.v, -g.n, g.uv, g.f[:, ::-1]), M)
            else:
                for k in (-1, 1):
                    for j in range(2):
                        yy = y * (0.3 + 0.5 * j); hh = y * 0.36
                        self.box(mat, (0, yy, k * z / 2), (x, hh, 0.015), skip='xXyY'); self.box(mat, (k * x / 2, yy, 0), (0.015, hh, z), skip='zZyY')
                self.box(mat, (0, y / 2, 0), (x - .03, y, z - .03), skip='yY', tint=tuple(rgb('#3a3024')))
                if not fill: self.box(mat, (0, 0.02, 0), (x, 0.02, z), skip='yxXzZ')
            if fill: self.heap((0, y * 0.75, 0), x * .9, z * .9, fill, lod)

    def crate(self, p, s=(0.6, 0.3, 0.4), yaw=0, mat='timberc', fill=None):
        with self.at(*p, yaw):
            x, y, z = s; self.box(mat, (0, 0.01, 0), (x, 0.02, z))
            rows = 1 if y < 0.2 else 2
            for k in (-1, 1):
                for j in range(rows):
                    yy = y * (0.3 + 0.5 * j) if rows == 2 else y / 2; hh = y * 0.36 if rows == 2 else y
                    self.box(mat, (0, yy, k * z / 2), (x, hh, 0.015), skip='xXy'); self.box(mat, (k * x / 2, yy, 0), (0.015, hh, z), skip='zZy')
                if rows == 2:
                    for q in (-1, 1): self.box(mat, (k * (x / 2 - .02), y / 2, q * (z / 2 - .02)), (0.035, y, 0.035), skip='yY')
            if fill: self.heap((0, y * 0.75, 0), x * .9, z * .9, fill)

    FRUITC = {'apple': ('#8a1c14', .04), 'orange': ('#d07a18', .042), 'lemon': ('#d8c030', .036), 'lime': ('#5a8a20', .032), 'melon': ('#2e5a24', .13), 'cabbage': ('#7a9a50', .09),
                  'tomato': ('#b02a18', .036), 'potato': ('#8a6c48', .04), 'onion': ('#a07a50', .04), 'plum': ('#3a1a3a', .03), 'banana': ('#d0b030', .05)}

    def heap(self, p, w, d, kind='apple', lod=None):
        """Produce piled in a tray. lod 0 is a lighter near version, lod 1 a single mound."""
        col, r = self.FRUITC[kind]
        m = self.c(col, 'satin'); r = max(r, 0.055)
        if lod is not None: return self._heap(p, w, d, col, r, m, lod)
        self.add(m, g_box(w, r * 1.2, d, skip='y'), T(p[0], p[1] - r * .6, p[2]), tint=tuple(rgb(col) * .6))
        nx, nz = max(1, int(w / (r * 2.3))), max(1, int(d / (r * 2.3)))
        g = g_lathe([(r * 1.15, 0), (r * .8, r * .75), (0, r)], 5, hard=None)
        for i in range(nx):
            for j in range(nz):
                q = (p[0] + (i + .5) / nx * w - w / 2 + self.r(-.2, .2) * r, p[1] - r * .2 + self.r(0, .4) * r, p[2] + (j + .5) / nz * d - d / 2 + self.r(-.2, .2) * r)
                v = self.r(.75, 1.2); c = np.clip(rgb(col) * v, 0, 1)
                self.add(m, g, T(*q) @ R(self.r(0, 1)), tint=tuple(c))

    def _heap(self, p, w, d, col, r, m, lod):
        base = rgb(col)
        if lod:
            # a lumpy mound: alternating light and dark facets read as fruit from afar
            n = 4; P = np.zeros((n, n, 3)); C = np.ones((n, n, 3)) * lin(np.clip(base, 0, 1))
            for i in range(n):
                for j in range(n):
                    u, v = j / (n - 1) - .5, i / (n - 1) - .5; inner = 0 < i < n - 1 and 0 < j < n - 1
                    P[i, j] = (p[0] + u * w, p[1] + (r * 1.0 if inner else -r * .1), p[2] - v * d)
                    C[i, j] *= (1.25 if (i + j) % 2 else .8) if inner else (.95 if (i + j) % 2 else .6)
            g = grid(P); c = C.reshape(-1, 3)
            return self.add(m, g, tint=np.minimum(c, 1))
        self.add(m, g_box(w, r * 1.2, d, skip='yxXzZ'), T(p[0], p[1] - r * .6, p[2]), tint=tuple(base * .6))
        nx, nz = max(1, int(w / (r * 2.4))), max(1, int(d / (r * 2.4)))
        # eight-sided dome: four corners on the tray, four turned 45 degrees above them
        a = np.arange(4) * PI / 2; R0 = r * 1.3
        V = np.vstack([np.c_[np.cos(a) * R0, np.zeros(4), -np.sin(a) * R0], np.c_[np.cos(a + PI / 4) * R0 * .6, np.full(4, r * .9), -np.sin(a + PI / 4) * R0 * .6]])
        F = [[4, 5, 6], [4, 6, 7]]
        for i in range(4):
            j = (i + 1) % 4; F += [[i, j, 4 + i], [j, 4 + j, 4 + i]]
        N = norm((V - (0, -r * .1, 0)) * (1, 1.1, 1)); g = Geo(V, N, np.zeros((8, 2)), F)
        for i in range(nx):
            for j in range(nz):
                q = (p[0] + (i + .5) / nx * w - w / 2 + self.r(-.2, .2) * r, p[1] - r * .2 + self.r(0, .4) * r, p[2] + (j + .5) / nz * d - d / 2 + self.r(-.2, .2) * r)
                c = lin(np.clip(base * self.r(.75, 1.2), 0, 1)) * np.array([.85] * 4 + [1.05] * 4)[:, None]
                self.add(m, g, T(*q) @ R(self.r(0, 1.5)), tint=np.minimum(c, 1))

    def rubble(self, p, r=0.6, n=14, mat='grey', s=0.08):
        for _ in range(n):
            a, d = self.r(0, 6.3), abs(self.rnd.gauss(0, r * .5)); q = s * self.r(.4, 1.6)
            self.box(mat, (p[0] + math.cos(a) * d, p[1] + q * .3 + max(0, (r * .5 - d)) * .25, p[2] + math.sin(a) * d), (q * 1.5, q * .8, q), -1, yaw=self.r(0, 3), pitch=self.r(-.4, .4), roll=self.r(-.4, .4), skip='y')

    def planks(self, p, n=5, mat='timberc', L=1.6):
        for i in range(n): self.box(mat, (p[0] + self.r(-.3, .3), p[1] + 0.02 + i * 0.035, p[2] + self.r(-.3, .3)), (L * self.r(.6, 1.2), 0.03, 0.14), yaw=self.r(-.6, .6), roll=self.r(-.05, .05))

    def papers(self, x0, z0, x1, z1, y, n=10):
        for _ in range(n):
            x, z = self.r(x0, x1), self.r(z0, z1)
            if self.r() < 0.4: self.fdec('news', x, y + 0.004, z, 0.4, mat='sign')
            else: self.box(self.pick(['paperw', 'card2', 'card', 'grey']), (x, y + 0.006, z), (0.21, 0.004, 0.28), yaw=self.r(0, 3), skip='yxzXZ')

    def trash(self, p, n=5, r=0.8):
        for i in range(n):
            a, d = self.r(0, 6.3), self.r(0, r); q = (p[0] + math.cos(a) * d, p[1], p[2] + math.sin(a) * d)
            if self.r() < 0.7: self.bag(q, self.r(.25, .4))
            else: self.carton(q, (self.r(.3, .6), self.r(.25, .45), self.r(.3, .5)), open_=self.r() < .5)
        self.fdec('litter', p[0], p[1], p[2], r * 3.5)

    def chair(self, p, yaw=0, mat='dwood', seat=None):
        with self.at(*p, yaw):
            self.box(seat or mat, (0, 0.44, 0), (0.44, 0.04, 0.42), 0.01)
            for x in (-.19, .19):
                self.box(mat, (x, 0.22, 0.18), (0.035, 0.44, 0.035)); self.box(mat, (x, 0.46, -0.19), (0.035, 0.92, 0.035))
            self.box(mat, (0, 0.8, -0.19), (0.42, 0.16, 0.025), 0.008); self.box(mat, (0, 0.6, -0.19), (0.38, 0.04, 0.02))

    def table(self, p, s=(1.2, 0.75, 0.7), yaw=0, mat='dwood', col=True):
        with self.at(*p, yaw):
            x, y, z = s; self.box(mat, (0, y - 0.02, 0), (x, 0.04, z), 0.01); self.box(mat, (0, y - 0.09, 0), (x - .12, 0.1, z - .12))
            for i in (-1, 1):
                for j in (-1, 1): self.box(mat, (i * (x / 2 - .07), (y - .04) / 2, j * (z / 2 - .07)), (0.05, y - .04, 0.05))
            if col: self.solid(-x / 2, 0, -z / 2, x / 2, y, z / 2, 'wood', tag='vault')

    def grime(self, L, y0, y1, n=4, kinds=('stain0', 'stain1', 'stain2', 'leak0', 'leak1'), z=0.0, s=(0.8, 2.2)):
        for _ in range(n):
            k = self.pick(kinds); w = self.r(*s); u = self.r(min(w / 2, L / 2), max(L - w / 2, L / 2))
            if k.startswith('leak'): h = min(w * 1.5, y1 - y0); self.dec(k, (u, y1 - h / 2, z), w, h)
            else: w = min(w, y1 - y0); self.dec(k, (u, self.r(y0 + w / 2, y1 - w / 2), z), w, w, roll=self.r(0, 6))

    def skirt(self, L, y=0, h=0.7, z=0.0):
        n = max(1, round(L / 3))
        for i in range(n): self.dec('base', ((i + .5) * L / n, y + h / 2, z), L / n * 1.08, h)

    # ------------------------------------------------------------ street furniture
    def car(self, p, yaw=0, col='#5a6064', kind='sedan', wreck=False, collide=True, lite=False):
        import cars
        with self.at(*p, yaw), self.sharp():
            L = 4.6 if kind != 'van' else 5.0; hw = 0.9
            if kind == 'van': cars.van(self, col, lite)
            elif kind == 'bus': L, hw = 11, 1.25; cars.bus(self, col, lite)
            else: cars.sedan(self, col, kind, wreck, lite)
            if collide: self.solid(-hw, 0, -L / 2, hw, 1.4 if kind in ('sedan', 'taxi') else 2.5, L / 2, 'metal', tag='cover')

    def streetlamp(self, p, yaw=0, glow='sodium', h=7):
        with self.at(*p, yaw):
            self.cyl('iron', (0, 0, 0), (0, h, 0), 0.1, 0.06, n=8)
            self.lathe('iron', [(.2, 0), (.16, .1), (.13, .75), (.15, .82), (.1, .9)], n=8)
            self.box('iron', (0, .45, -.14), (.1, .25, .04), -1, skip='Z')
            self.tube('iron', spline([(0, h - .3, 0), (0, h + .2, .5), (0, h + .2, 1.8)], 6), 0.04, n=5)
            self.hull('iron', [(1.65, .08, h + .14, h + .24), (1.95, .17, h + .14, h + .3), (2.36, .08, h + .14, h + .2)], 6); self.box(glow, (0, h + .13, 2.05), (0.22, 0.03, 0.4))

    def hydrant(self, p):
        with self.at(*p):
            self.lathe('red', [(0, 0), (.16, 0), (.16, .05), (.11, .08), (.11, .55), (.14, .57), (.14, .6), (.1, .62), (.06, .72), (0, .74)], n=10); self.cyl('red', (-.2, .42, 0), (.2, .42, 0), .05, n=6)
            self.cyl('red', (0, .38, .08), (0, .38, .2), .07, n=8); self.cyl('steel', (0, .72, 0), (0, .78, 0), .025, n=5)
            for s in (-1, 1): self.cyl('steel', (s * .2, .42, 0), (s * .23, .42, 0), .025, n=5)

    def mailbox(self, p, yaw=0):
        with self.at(*p, yaw):
            self.box('blue', (0, 0.65, 0), (0.5, 0.7, 0.5), 0.02); self.cyl('blue', (-.25, 1.0, 0), (.25, 1.0, 0), 0.25, n=12)
            for x in (-.22, .22):
                for z in (-.22, .22): self.box('blue', (x, 0.15, z), (0.05, 0.3, 0.05))
            self.box('black', (0, 1.05, 0.24), (0.3, 0.05, 0.04))

    def booth(self, p, yaw=0, frame='steel', header='phone2', collide=True, glass='glass'):
        """Glass payphone kiosk, open toward +z."""
        with self.at(*p, yaw):
            w = 0.55
            for x in (-w, w):
                for z in (-w, w): self.box(frame, (x, 1.15, z), (0.06, 2.3, 0.06), 0.01)
            self.box(frame, (0, 2.42, 0), (1.22, 0.3, 1.22), 0.02); self.box(frame, (0, 2.6, 0), (1.1, 0.06, 1.1))
            for i in range(4):
                with self.at(yaw=i * PI / 2):
                    self.sgn(header, (0, 2.42, 0.612), 1.0, 0.24, mat='lit')
                    if i: self.panel(glass, -w, 0.25, w, 2.27, w); self.box(frame, (0, 0.2, w), (1.1, 0.08, 0.04)); self.box(frame, (0, 1.1, w), (1.1, 0.03, 0.03))
            self.payphone((0, 1.35, -w + 0.04))
            if collide:
                self.solid(-w - .03, 0, -w - .03, w + .03, 2.3, -w + .03, 'glass'); self.solid(-w - .03, 0, -w, -w + .03, 2.3, w, 'glass'); self.solid(w - .03, 0, -w, w + .03, 2.3, w, 'glass')

    def payphone(self, p, yaw=0, handset=True):
        with self.at(*p, yaw):
            self.box('steel', (0, 0, 0.02), (0.5, 0.8, 0.04)); self.box('steel', (0.03, 0.02, 0.12), (0.24, 0.56, 0.18), 0.015)
            self.sgn('keypad', (0.07, 0.08, 0.212), 0.13, 0.2); self.box('steel', (0, -0.36, 0.16), (0.46, 0.03, 0.26))
            self.box('black', (0.03, -0.17, 0.215), (0.1, 0.07, 0.01))
            if handset: self.handset((-0.13, 0.08, 0.2))
            self.tube('steel', spline([(-0.13, -0.05, 0.2), (-0.16, -0.4, 0.22), (-0.1, -0.5, 0.2), (-0.08, -0.2, 0.14)], 10), 0.008, n=4, caps=False)

    def handset(self, p):
        with self.at(*p):
            self.box('black', (0, 0, 0), (0.045, 0.2, 0.04), 0.012)
            for s in (-1, 1): self.box('black', (0, s * 0.09, -0.025), (0.065, 0.065, 0.06), 0.018)

    def fire_escape(self, w=4.0, d=1.3, levels=(0,), drop=3.4, mat='iron'):
        """Decorative fire escape on a face frame, centred at x=0, projecting +z."""
        for i, y in enumerate(levels):
            self.span('grate' if 'grate' in self.mats else mat, -w / 2, y - 0.04, 0, w / 2, y, d)
            self.span(mat, -w / 2, y - 0.12, d - 0.03, w / 2, y, d); self.rail(mat, [(-w / 2, y, 0), (-w / 2, y, d), (w / 2, y, d), (w / 2, y, 0)], 1.0, 0.02, 1.3, 1, 0.25)
            for s in (-1, 1): self.beam(mat, (s * w * .4, y - 0.9, 0), (s * w * .4, y - 0.05, d), 0.04)
            if i < len(levels) - 1:
                h = levels[i + 1] - y
                with self.at(-w / 2 + 0.5, y, d * 0.6, PI / 2): self.stairs(mat, 0.6, h, w - 1.2, open_=True, col=False)

    def tower(self, x0, z0, x1, z1, h, y=0, mat=None, cap=True, plant=True):
        """Background block with a tiled facade."""
        mat = mat or self.pick(['fac1', 'fac2', 'fac3', 'fac4'])
        t = self.vary(0.9, 0.15)
        self.span(mat, x0, y, z0, x1, y + h, z1, skip='yY', tint=t)
        self.floor('roof', x0, z0, x1, z1, y + h)
        if cap: self.span('dgrey', x0 - .3, y + h - .6, z0 - .3, x1 + .3, y + h + .5, z1 + .3, skip='Y')
        if plant:
            for _ in range(self.rnd.randint(1, 3)):
                cx, cz = self.r(x0 + 3, x1 - 3), self.r(z0 + 3, z1 - 3); s = self.r(2, 6); self.box('grey', (cx, y + h + s / 3, cz), (s, s / 1.5, s * .8), skip='y')

    def skyline(self, cx, cz, r0, r1, n=40, y=0, h=(30, 140), gap=None):
        for i in range(n):
            a = i / n * TAU + self.r(-.05, .05); r = self.r(r0, r1); s = self.r(14, 30)
            x, z = cx + math.cos(a) * r, cz + math.sin(a) * r
            if gap and gap(x, z): continue
            self.tower(x - s / 2, z - s / 2, x + s / 2, z + s / 2, self.r(*h), y, plant=False)

    def city_mats(self):
        for f in ('fac1', 'fac2', 'fac3', 'fac4'): self.m(f)
        self.m('roof')

    # ------------------------------------------------------------ props and toggles
    def prop(self, pid, **ex):
        """Geometry for prop `pid`, authored in the prop's own frame (origin at base centre).
        swing=radians rotates about `hinge` as state goes 0..1; slide=[x,y,z] translates."""
        ex = {k: (json.dumps(v) if isinstance(v, (list, tuple, dict)) else v) for k, v in ex.items()}
        return self.part('prop_' + pid, **ex)

    def toggle(self, key, on=False, **ex):
        """Geometry shown only while the beat state `key` is set (or hidden, with on=True)."""
        return self.part(('hide_' if on else 'show_') + key, **ex)

    def anchor(self, name, x, y, z, yaw=0):
        c = self.W((x, y, z)); self.anchors = getattr(self, 'anchors', {})
        self.anchors[name] = [round(float(v), 3) for v in (*c, yaw + self.yawW())]

    # ------------------------------------------------------------ more dressing
    def boards(self, L, y0, y1, mat='board', w=0.2, gaps=(), depth=0.03, jit=0.012, post=None, every=0, back='void'):
        """Vertical planking in a face frame. gaps: [(u0,u1,v0,v1)]."""
        self.fwall(back, L, y0, y1, gaps, z=-depth - 0.005)
        u = 0.0
        while u < L - 0.02:
            bw = min(L - u, w * self.r(0.8, 1.25)); a, b = u + 0.006, u + bw - 0.006; u += bw
            segs = [(y0, y1)]
            for g0, g1, v0, v1 in gaps:
                if b > g0 and a < g1:
                    if a < g0 - 0.03: b = g0
                    elif b > g1 + 0.03: a = g1
                    else: segs = [s for s0, s1 in segs for s in ((s0, min(s1, v0)), (max(s0, v1), s1)) if s[1] - s[0] > 0.05]
            t = self.vary(0.88, 0.14); z = self.r(-jit, jit)
            for s0, s1 in segs: self.span(mat, a, s0, -depth, b, s1, z, skip='zyY', tint=t)
        if post and every:
            n = max(1, round(L / every))
            for i in range(n + 1):
                p = min(L - 0.07, max(0.07, i * L / n))
                if any(g0 - 0.1 < p < g1 + 0.1 for g0, g1, *_ in gaps): continue
                self.span(post, p - 0.07, y0, -0.02, p + 0.07, y1, 0.08, 0.012, skip='z', tint=self.vary(0.85))

    def studs(self, L, y0, y1, mat='timber', every=0.45, gaps=()):
        n = max(1, round(L / every))
        for i in range(n + 1):
            p = i * L / n
            if any(g0 < p < g1 for g0, g1, *_ in gaps): continue
            self.span(mat, p - 0.025, y0, -0.1, p + 0.025, y1, 0, skip='yY', tint=self.vary(0.8))
        self.trim(mat, L, y0, 0.05, 0.01, [(g[0], g[1]) for g in gaps])

    def joists(self, x0, z0, x1, z1, y, mat='timber', every=0.6, along='x', h=0.18):
        if along == 'x':
            n = max(1, round((z1 - z0) / every))
            for i in range(n + 1): z = z0 + (z1 - z0) * i / n; self.span(mat, x0, y, z - 0.03, x1, y + h, z + 0.03, skip='YxX', tint=self.vary(0.8))
        else:
            n = max(1, round((x1 - x0) / every))
            for i in range(n + 1): x = x0 + (x1 - x0) * i / n; self.span(mat, x - 0.03, y, z0, x + 0.03, y + h, z1, skip='YzZ', tint=self.vary(0.8))

    def sheet(self, mat, a, b, top, bot, amp=0.06, n=10, m=4, seed=0):
        """Hanging cloth or plastic between two xz points."""
        a, b = np.array(a, float), np.array(b, float); d = b - a; L = np.linalg.norm(d); nrm = np.array([-d[1], d[0]]) / L
        P = np.zeros((m + 1, n + 1, 3))
        for j in range(m + 1):
            for i in range(n + 1):
                u, v = i / n, j / m; o = amp * math.sin(u * L * 9 + seed) * (1.2 - v * 0.6) + amp * 0.5 * math.sin(u * L * 23 + v * 3 + seed)
                q = a + d * u + nrm * o; P[j, i] = (q[0], bot + (top - bot) * v + (0.05 * math.sin(u * 7 + seed) if j == 0 else 0), q[1])
        self.surf(mat, P)

    def bucket(self, p, col='#b8b4a4'):
        with self.at(*p):
            self.lathe(self.c(col), [(0, 0), (.12, 0), (.15, .34), (.155, .36), (.14, .36), (.12, .25), (0, .25)], n=10)

    def ladder(self, p, yaw=0, h=2.4):
        with self.at(*p, yaw, pitch=-0.2):
            for s in (-.22, .22): self.box('galv', (s, h / 2, 0), (0.03, h, 0.07))
            for i in range(int(h / 0.3)): self.box('galv', (0, 0.25 + i * 0.3, 0), (0.44, 0.03, 0.04), skip='xX')

    def acunit(self, u, y):
        self.span('cream', u - .35, y, 0, u + .35, y + .45, .45, 0.01, skip='z'); self.sgn('ac', (u, y + .225, .45), .62, .4)

    def facade(self, a, b, y0, y1, mat='brick', floors=None, bay=3.2, win=(1.2, 1.8), start=1.0, fh=3.4, holes=(), cornice=True, lit=0.15, frame='dgrey', ac=0.1, depth=0.0, skipw=None):
        """Exterior wall with applied windows. Returns length."""
        L = math.dist(a, b)
        self.wall(mat, a, b, y0, y1, holes, depth, cell=4)
        with self.face(a, b):
            nb = max(1, int(L / bay)); nf = floors if floors is not None else int((y1 - y0 - start - 0.6) / fh)
            for f in range(nf):
                y = y0 + start + f * fh
                for i in range(nb):
                    u = (i + .5) * L / nb
                    if any(h[0] - win[0] / 2 - .2 < u < h[1] + win[0] / 2 + .2 and h[2] < y + win[1] and h[3] > y for h in holes): continue
                    if skipw and skipw(u, y): continue
                    pane = self.pick(['win2', 'win5']) if self.r() < lit else self.pick(['win0', 'win1', 'win3', 'win4', 'win0'])
                    self.fwin(u, win[0], y, y + win[1], pane, frame)
                    if self.r() < ac: self.acunit(u + 0.1, y - 0.5)
            if cornice:
                cm = 'conc' if 'conc' in self.mats else 'grey'
                if self.cheap: self.span(cm, 0, y1 - 0.5, 0, L, y1, 0.35, skip='z'); self.span('dgrey', 0, y1 - 0.7, 0, L, y1 - 0.5, 0.15, skip='z')
                else:
                    import clutter
                    with self.trimwork(): clutter.cornice(self, cm, L, y1, 1.0); self.span('dgrey', 0, y1 - 0.75, 0, L, y1 - 0.6, 0.08, -1, skip='zxX')
                    self.caster(xf(g_box(L, .5, .35, skip='z'), T(L / 2, y1 - .25, .175)))
        return L

    def fwin(self, u, w, y0, y1, pane='win0', frame='dgrey', sill='grey'):
        """Cheap applied window on a flat wall."""
        a, b = u - w / 2, u + w / 2
        self.sgn(pane, (u, (y0 + y1) / 2, 0), w, y1 - y0, mat='dim' if pane in ('win2', 'win5') else 'sign', off=0.01)
        t = 0.07
        if self.cheap:
            self.span(sill, a - t - .05, y0 - .1, 0, b + t + .05, y0, 0.14, skip='zxX'); return
        self.span(frame, a - t, y0, 0, a, y1, 0.08, skip='zyY'); self.span(frame, b, y0, 0, b + t, y1, 0.08, skip='zyY')
        self.span(sill, a - t - .05, y1, 0, b + t + .05, y1 + .16, 0.1, skip='z'); self.span(sill, a - t - .05, y0 - .1, 0, b + t + .05, y0, 0.14, skip='z')
        self.span(frame, a, (y0 + y1) / 2 - .03, 0, b, (y0 + y1) / 2 + .03, 0.04, skip='zxXY')
        if self.fine is not None and y0 < self.fine:
            with self.trimwork():
                self.span(sill, a - t - .08, y1 + .16, 0, b + t + .08, y1 + .21, .14, -1, skip='z')
                self.span(frame, u - .02, y0, 0, u + .02, y1, .035, -1, skip='zyY')
                for x in (a + .1, b - .1): self.span(sill, x - .05, y0 - .24, 0, x + .05, y0 - .1, .1, -1, skip='zY')

    def fdoor(self, u, y=0, w=1.1, h=2.2, pane='door0', frame='dgrey'):
        self.sgn(pane, (u, y + h / 2, 0), w, h, off=0.012)
        self.span(frame, u - w / 2 - .1, y, 0, u - w / 2, y + h, .1, skip='zy'); self.span(frame, u + w / 2, y, 0, u + w / 2 + .1, y + h, .1, skip='zy')
        self.span(frame, u - w / 2 - .1, y + h, 0, u + w / 2 + .1, y + h + .12, .12, skip='z')
        with self.trimwork():
            self.span(frame, u - w / 2 - .14, y + h + .12, 0, u + w / 2 + .14, y + h + .17, .16, -1, skip='z')
            self.box('steel', (u + w / 2 - .12, y + 1.05, .04), (.03, .16, .05), -1, skip='z')

    def block_(self, x0, z0, x1, z1, y0, y1, mat='brick', sides='nsew', col=True, roof='roof', **kw):
        """Exterior building mass. sides lists the faces that get windows; others are plain."""
        F = {'s': ((x0, z1), (x1, z1)), 'n': ((x1, z0), (x0, z0)), 'e': ((x1, z1), (x1, z0)), 'w': ((x0, z0), (x0, z1))}
        omit = kw.pop('omit', '')
        for s, (a, b) in F.items():
            if s in sides: self.facade(a, b, y0, y1, mat, **kw)
            elif s not in omit: self.wall(mat, a, b, y0, y1, cell=6)
        if roof and roof in self.mats: self.floor(roof, x0, z0, x1, z1, y1)
        if col: self.solid(x0, y0, z0, x1, y1, z1, 'brick')
        return F

    # ------------------------------------------------------------ baking
    def bake(self, groups=('static',), dist=1.2, ao=0.55, rays=10, lights=None, amb=0.55, gain=1.0, tint=None, shadow=True, occl=None):
        """Returns an ao callable for export(): ambient occlusion plus optional soft baked light pools.
        lights: list of (pos, '#hex', intensity, range). Result multiplies vertex colour (0..1)."""
        def opaque(mn):
            d = self.byname[mn]; return d['kind'] not in ('glow', 'glass') and not d.get('ex', {}).get('alpha')
        gs = [g for n in (occl or groups) if n in self.groups for mn, parts in self.groups[n]['parts'].items() if opaque(mn) for g, _ in parts if id(g) not in self.raw]
        A = merge(gs); bvh = BVHTree.FromPolygons(A.v.tolist(), A.f.tolist())
        i = np.arange(rays) + .5; ph = np.arccos(1 - i / rays * .9); th = i * 2.39996
        D = np.c_[np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)]
        LS = [(np.array(p, float), lin(rgb(c)), k, r) for p, c, k, r in (lights or [])]
        LP = np.array([l[0] for l in LS]) if LS else None
        ambv = np.array(amb if hasattr(amb, '__len__') else (amb,) * 3, float)

        def fn(name, G):
            if name not in groups: return None
            parts = [(mn, g) for mn, ps in G['parts'].items() for g, _ in ps]
            V = np.vstack([g.v for _, g in parts]); N = np.vstack([g.n for _, g in parts])
            key = np.round(np.c_[V / 0.08, N * 1.5]).astype(np.int64); _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
            res = np.ones((len(idx), 3)); rc = bvh.ray_cast
            if self.raw:
                need = np.concatenate([np.full(len(g.v), id(g) not in self.raw) for _, g in parts]); idx = np.where(need)[0]
                _, first, inv2 = np.unique(key[idx], axis=0, return_index=True, return_inverse=True); inv = np.zeros(len(V), int); inv[idx] = inv2.ravel(); idx = idx[first]; res = np.ones((len(idx), 3))
            for q, k in enumerate(idx):
                n = N[k]; t = np.cross(n, (0, 1, 0) if abs(n[1]) < .9 else (1, 0, 0)); t /= np.linalg.norm(t) + 1e-9; b = np.cross(n, t)
                o = V[k] + n * 0.02; org = Vector(o); occ = 0.
                for d in (D[:, :1] * t + D[:, 1:2] * b + D[:, 2:] * n).tolist():
                    h = rc(org, d, dist)
                    if h[0] is not None: occ += 1 - 0.7 * h[3] / dist
                a = 1 - ao * occ / rays
                if LS:
                    L = ambv * a
                    dv = LP - o; dd = np.linalg.norm(dv, axis=1)
                    for j, (p, c, kk, r) in enumerate(LS):
                        if dd[j] >= r: continue
                        l = dv[j] / (dd[j] + 1e-6); ndl = max(0, (n @ l) * 0.8 + 0.2)
                        if ndl <= 0: continue
                        f = (1 - dd[j] / r) ** 1.5 * ndl * kk * gain
                        if f < 0.01: continue
                        if shadow and dd[j] > 0.4 and rc(org, Vector(l), dd[j] - 0.3)[0] is not None: f *= 0.15
                        L = L + c * f * (0.5 + 0.5 * a)
                    res[q] = np.minimum(L, 1)
                else: res[q] = a
            out = res[inv.ravel()]
            if tint: out = np.clip(out * tint(V, N), 0, 1)
            o = 0
            for mn, g in parts:
                d = self.byname[mn]
                if d['kind'] in ('glow', 'glass') or d.get('ex', {}).get('unlit') or d.get('ex', {}).get('emit_k'): out[o:o + len(g.v)] = 1
                o += len(g.v)
            return out
        return fn

    # ------------------------------------------------------------ zones and shadow stand-ins
    def caster(self, g, double=False):
        """Extra geometry for the shadow stand-in, in the current frame."""
        w = xf(g, self.M[-1]); self.casters = getattr(self, 'casters', []); self.casters.append((w, double))
        if self.zone: self.zoned[id(w)] = self.zone

    def zones(self, pick, min_cast=0.35, skip=('signs', 'decal', 'grate', 'fence'), ground=None):
        """Split 'static' into groups zone_<name>, named by k.zone while building or else by pick(centre, lo, hi), and give each one merged
        shadow stand-in (shade_<name>) holding only the parts large enough to matter. Returns a post hook."""
        def post(ao):
            G = self.groups.pop('static'); a = ao('static', G) if ao else None; o = 0
            self.mats['_shade'] = dict(kind='glow', name='shade_only', c='#000000', k=0, ex={}, uv=1.0); self.byname['shade_only'] = self.mats['_shade']
            shade = {}
            def cast(z, g, double):
                L = shade.setdefault(z, []); L.append(g)
                if double: L.append(Geo(g.v - g.n * 0.02, -g.n, g.uv, g.f[:, ::-1]))  # offset, or Blender drops the twin faces
            for mn, parts in G['parts'].items():
                d = self.byname[mn]; ex = d.get('ex', {})
                solid = d['kind'] not in ('glow', 'glass') and not ex.get('alpha') and d.get('tex') not in skip
                for g, c in parts:
                    if a is not None:
                        if id(g) not in self.raw: c = (np.ones((len(g.v), 3)) if c is None else c) * a[o:o + len(g.v)]
                        o += len(g.v)
                    lo, hi = g.v.min(0), g.v.max(0); z = self.zoned.get(id(g)) or pick((lo + hi) / 2, lo, hi)
                    self.group('zone_' + z, noshadow=1); self.groups['zone_' + z]['parts'].setdefault(mn, []).append((g, c))
                    if not solid or id(g) in self.nocast: continue
                    ext = np.sort(hi - lo)
                    if (ext[1] < min_cast or ext[2] < min_cast * 1.5) and not (ext[2] > 3 and ext[0] > 0.08): continue
                    if ground is not None and hi[1] < ground: continue
                    px = self.proxy.get(id(g))
                    if px: g = xf(g_box(*px[1][0], 0, px[1][1]), px[2])
                    cast(z, g, bool(ex.get('double')))
            for g, double in getattr(self, 'casters', []):
                lo, hi = g.v.min(0), g.v.max(0); cast(self.zoned.get(id(g)) or pick((lo + hi) / 2, lo, hi), g, double)
            for z, L in shade.items():
                m = merge(L); key = np.round(m.v * 200).astype(np.int64); _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
                f = inv.ravel()[m.f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
                self.group('shade_' + z, shade=1); self.groups['shade_' + z]['parts']['shade_only'] = [(Geo(m.v[idx], m.n[idx], m.uv[idx], f), None)]
        return post

    def standins(self, groups, skip=('signs', 'decal', 'grate', 'fence'), ground=None):
        """Give each named group one merged shadow stand-in and stop the group itself casting.
        groups: {name: dict(wide, long, thin)}. Parts at least `wide` across cast, and so do slimmer ones
        longer than `long`; inside the box `thin` (x0, y0, z0, x1, y1, z1) every bar over half a metre casts."""
        self.mats['_shade'] = dict(kind='glow', name='shade_only', c='#000000', k=0, ex={}, uv=1.0); self.byname['shade_only'] = self.mats['_shade']
        cur = self.cur
        for name, o in groups.items():
            G = self.groups[name]; L = []; wide, long_, thin = o.get('wide', .3), o.get('long', 3), o.get('thin')
            for mn, parts in G['parts'].items():
                d = self.byname[mn]; ex = d.get('ex', {})
                if d['kind'] in ('glow', 'glass') or ex.get('alpha') or d.get('tex') in skip: continue
                for g, _ in parts:
                    if id(g) in self.nocast: continue
                    lo, hi = g.v.min(0), g.v.max(0); ext = np.sort(hi - lo)
                    if ground is not None and hi[1] < ground: continue
                    if ext[1] < wide and ext[2] < long_:
                        c = (lo + hi) / 2
                        if not (thin and ext[2] > .5 and (c > thin[:3]).all() and (c < thin[3:]).all()): continue
                    px = self.proxy.get(id(g))
                    if px: g = xf(g_box(*px[1][0], 0, px[1][1]), px[2])
                    elif len(g.f) > 60 and ext[2] < 2.5 and ext[0] > .15 and d['kind'] == 'col':
                        # sacks, bins and other rounded clutter cast as a box drawn in a little
                        s = (hi - lo) * (.8, .95, .8); g = xf(g_box(*s, 0, 'y'), T(*((lo + hi) / 2)))
                    L.append(g)
                    if ex.get('double'): L.append(Geo(g.v - g.n * 0.02, -g.n, g.uv, g.f[:, ::-1]))
            m = merge(L); key = np.round(m.v * 200).astype(np.int64); _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
            f = inv.ravel()[m.f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
            G['ex']['noshadow'] = 1
            self.group('shade_' + name, shade=1); self.groups['shade_' + name]['parts']['shade_only'] = [(Geo(m.v[idx], m.n[idx], m.uv[idx], f), None)]
            print(f'   shade_{name}: {len(f)}')
        self.cur = cur

    def flatten(self, pred=lambda n: True, into='static', raw=True):
        """Bake instances into a static group. raw keeps them out of the occlusion bake."""
        keep = []
        for n, m, p in self.insts:
            if not pred(n): keep.append((n, m, p)); continue
            for mn, parts in self.groups['proto_' + n]['parts'].items():
                for g, c in parts:
                    w = self.moved(g, m); self.groups[into]['parts'].setdefault(mn, []).append((w, c))
                    if id(g) in self.nocast: self.nocast.add(id(w))
                    if raw: self.raw.add(id(w))
                    if self.zone: self.zoned[id(w)] = self.zone
        self.insts = keep
        used = {n for n, _, _ in keep}
        for n in list(self.protos):
            if n not in used: del self.groups['proto_' + n]; del self.protos[n]

    # ------------------------------------------------------------ streets
    SHOPS = ['deli', 'liquor', 'laundry', 'pawn', 'cafe', 'noodle', 'shoes', 'bank', 'books', 'hardware', 'pharmacy', 'flowers']

    def shopfront(self, L, y=0, h=4.2, gaps=(), awn=0.4, shut=0.25, wall='conc'):
        """Row of shopfronts applied to a face frame."""
        u = 0.0
        cuts = sorted(gaps) + [(L, L)]
        for g0, g1 in cuts:
            seg = g0 - u; n = int(seg / 5.5)
            for i in range(n):
                w = seg / n; a = u + i * w + 0.4; b = a + w - 0.8; c = (a + b) / 2; sw = b - a
                self.span('dgrey', a - .15, y, 0, b + .15, y + 3.1, .06, skip='zy')
                if self.r() < shut:
                    self.span('shutter', a, y, 0, b, y + 3.0, .1, skip='zy', tint=self.vary(.85, .15))
                    if self.r() < .5: self.dec(f'graf{self.rnd.randint(0, 3)}', (c, y + 1.4, .11), min(3, sw))
                    if not self.cheap:
                        with self.trimwork():
                            self.span('iron', a - .05, y + 2.85, 0, b + .05, y + 3.1, .3, skip='z'); self.span('iron', a, y, .1, b, y + .07, .14, -1, skip='zy')
                            for x in (a, b - .06): self.span('iron', x, y, .1, x + .06, y + 2.85, .15, -1, skip='zyY')
                            self.box('steel', (c, y + .2, .13), (.12, .08, .04), -1, skip='z')
                else:
                    dw = 1.1; self.sgn('door3', (b - dw / 2, y + 1.2, .07), dw, 2.4)
                    k = max(1, round((sw - dw) / 3)); pw = (sw - dw - .1) / k
                    for j in range(k): self.sgn(f'shop{self.rnd.randint(0, 3)}', (a + (j + .5) * pw, y + 1.75, .07), pw - .1, 2.3, mat='dim')
                    self.span(wall, a, y, 0, b - dw - .1, y + .6, .16, skip='zy')
                    self.span('dgrey', a, y + 2.4 + .5, 0, b, y + 3.0, .12, skip='z')
                    if not self.cheap:
                        with self.trimwork():
                            # mullions, a sill and a door surround give the glazing depth
                            for j in range(k + 1): x = a + j * pw; self.span('dgrey', x - .05, y + .6, .06, x + .05, y + 2.9, .2, -1, skip='zyY')
                            self.span('dgrey', a, y + 2.4, .06, b, y + 2.48, .18, -1, skip='zxX')
                            self.span('dgrey', a - .02, y + .58, .06, b - dw - .08, y + .64, .24, -1, skip='z')
                            self.span('dgrey', a, y + 2.88, .06, b, y + 3.1, .24, -1, skip='z')
                            self.span('dgrey', b - .05, y, .06, b + .05, y + 2.9, .2, -1, skip='zyY')
                            self.span('void', b - dw, y + 2.48, .06, b, y + 2.9, .08, -1, skip='zxXyY')
                            self.box('steel', (b - .2, y + 1.05, .12), (.03, .4, .03), -1); self.span('grey', b - dw, y, .06, b, y + .14, .3, -1, skip='zy')
                name = self.pick(self.SHOPS); colr = self.c(self.pick(['#3a4a40', '#5a2a24', '#2a3444', '#4a4438', '#26282a']), 'satin')
                self.span(colr, a - .15, y + 3.1, 0, b + .15, y + 4.0, .25, 0.02, skip='z')
                self.sgn(name, (c, y + 3.55, .25), min(sw, 4.0), min(sw, 4.0) / 5.12)
                if not self.cheap:
                    with self.trimwork():
                        for x in (a - .3, b): self.span(colr, x, y, 0, x + .3, y + 3.1, .3, skip='zyY'); self.span('dgrey', x - .02, y, 0, x + .32, y + .3, .33, -1, skip='zy')
                        self.span(colr, a - .22, y + 4.0, 0, b + .22, y + 4.1, .36, -1, skip='z')
                if 'awning' in self.mats and self.r() < awn:
                    t = self.pick(['#5a8a60', '#a04840', '#48688a', '#b09050'])
                    self.awning(c, sw, (y + 3.18, .22), (y + 2.53, 1.68), t, not self.cheap)
            u = g1
        self.span(wall, 0, y + h, 0, L, y + h + .3, .3, skip='z')
        if not self.cheap: self.span(wall, 0, y + h + .3, 0, L, y + h + .38, .38, -1, skip='z')

    def awning(self, c, w, hi, lo, tint, full=True, drop=.3, cheeks=False, arms=True):
        """Canvas awning on a face frame from (y, z) at the wall to (y, z) at the front, sagging between its arms."""
        (y0, z0), (y1, z1) = hi, lo
        if not full:
            L = math.hypot(z1 - z0, y0 - y1); self.add('awning', g_quad(w, L), T(c, (y0 + y1) / 2, (z0 + z1) / 2) @ R(0, -PI / 2 + math.atan2(y0 - y1, z1 - z0)), tint=tint)
            self.add('awning', g_quad(w, drop), T(c, y1 - drop / 2, z1), tint=tint)
        else:
            nb = max(1, round(w / 1.8)); nx = nb * 2; P = np.zeros((3, nx + 1, 3)); V = np.zeros((2, nx + 1, 3))
            for i in range(nx + 1):
                u = i / nx; x = c - w / 2 + u * w; s = i % 2
                for j in range(3):
                    t = j / 2; P[2 - j, i] = (x, y0 + (y1 - y0) * t - .05 * s * math.sin(t * PI) - .015 * s * t, z0 + (z1 - z0) * t)
                V[1, i] = P[0, i]; V[0, i] = (x, y1 - drop - .03 * s, z1)
            for G, want in ((P, (0, 1, 0)), (V, (0, 0, 1))):
                g = grid(G)
                if (g.n @ want).mean() < 0: g = grid(G, flip=True)
                self.add('awning', g, tint=tint)
            if arms:
                with self.trimwork():
                    self.cyl('iron', (c - w / 2, y1, z1 - .02), (c + w / 2, y1, z1 - .02), .015, n=4, caps=False)
                    for s in (-1, 1): self.beam('iron', (c + s * (w / 2 - .05), y1 - .3, z0), (c + s * (w / 2 - .05), y1, z1 - .03), .025, bev=-1)
        if cheeks:
            for s in (-1, 1):
                x = c + s * w / 2; self.add('awning', flat(np.array([(x, y0, z0), (x, y1, z1), (x, y1, z0)]), [[0, 1, 2]]), tint=tint)

    def cityblock(self, x0, z0, x1, z1, h, sides, mat=None, y=0, shops=True, col=True, **kw):
        """Street block: detailed shopfronts and windows on `sides`."""
        mat = mat or self.pick(['brick', 'brick2', 'conc'])
        F = {'s': ((x0, z1), (x1, z1)), 'n': ((x1, z0), (x0, z0)), 'e': ((x1, z1), (x1, z0)), 'w': ((x0, z0), (x0, z1))}
        for s, (a, b) in F.items():
            L = math.dist(a, b)
            if s in sides:
                self.cheap = kw.get('cheap', False)
                self.facade(a, b, y, y + h, mat, start=5.4 if shops else 1.2, fh=3.5, bay=kw.get('bay', 3.4), win=(1.4, 1.9))
                with self.face(a, b):
                    if shops: self.shopfront(L, y, gaps=kw.get('gaps', ()))
                    else: self.skirt(L, y, 1.2)
                    self.cheap = False
                    self.grime(L, y + 4, y + h, int(L / 6), ('leak0', 'leak1'), s=(2, 4))
                    for f in range(2, int(h / 3.5), 3): self.span('conc', 0, y + f * 3.5 + 1.2, 0, L, y + f * 3.5 + 1.4, .12, skip='z')
            else: self.wall(mat, a, b, y, y + h)
        self.floor('roof', x0, z0, x1, z1, y + h)
        if col: self.solid(x0, y, z0, x1, y + h, z1, 'brick')

    def trafficlight(self, p, yaw=0, arm=5):
        with self.at(*p, yaw):
            self.cyl('iron', (0, 0, 0), (0, 6, 0), .12, .09, n=8); self.cyl('iron', (0, 5.6, 0), (0, 5.8, arm), .07, .045, n=6)
            with self.trimwork():
                self.lathe('iron', [(.22, 0), (.22, .08), (.16, .14), (.14, .6), (.12, .7)], n=8); self.cyl('iron', (0, 4.9, 0), (0, 5.68, arm * .35), .03, n=4, caps=False)
                self.box('yellow', (.14, 1.1, 0), (.08, .16, .1), -1)
            for z in (arm * .55, arm):
                self.box('dgrey', (0, 5.2, z), (.3, 1.0, .35), .02)
                with self.trimwork():
                    self.box('black', (-.1, 5.2, z), (.02, 1.25, .6), -1)
                    for i, c in enumerate(('#c02010', '#403010', '#103020')):
                        yy = 5.5 - i * .3; self.cyl(self.c(c, 'gloss'), (.15, yy, z), (.17, yy, z), .11, n=8)
                        self.box('black', (.25, yy + .13, z), (.2, .02, .26), -1, skip='x')

    def zebra(self, x, z, w, n=8, along='x', y=0.01):
        for i in range(n):
            o = (i - n / 2) * 1.1
            if along == 'x': self.box('paperw', (x + o, y, z), (.55, .01, w), skip='yxzXZ')
            else: self.box('paperw', (x, y, z + o), (w, .01, .55), skip='yxzXZ')

    def dashes(self, a, b, y=0.01, mat='edgey', L=3, gap=4):
        a, b = np.array(a, float), np.array(b, float); d = b - a; n = np.linalg.norm(d); d /= n; yaw = math.atan2(d[0], d[1]); t = 0
        while t < n:
            c = a + d * (t + L / 2); self.box(mat, (c[0], y, c[1]), (.14, .01, L), yaw=yaw, skip='yxzXZ'); t += L + gap

    def parked(self, kind, col, lite=False):
        """Instanced background car."""
        name = f'car_{kind}_{col[1:]}' + ('_l' if lite else '')
        if name not in self.protos:
            with self.proto(name): self.car((0, 0, 0), 0, col, kind, collide=False, lite=lite)
        return name

    def car_far(self, p, yaw, col, kind='sedan', mat=None):
        """Blocky car for the distance, or for casting shadows when mat is None."""
        L, hw, h = {'bus': (11, 1.25, 3.1), 'van': (5, .95, 2.1)}.get(kind, (4.6, .9, 1.4))
        with self.at(*p, yaw):
            if mat is None:
                if h > 2: self.caster(xf(g_box(hw * 1.9, h - .3, L * .98, skip='y'), T(0, (h + .3) / 2, 0)))
                else:
                    self.caster(xf(g_box(hw * 1.9, .6, L * .96, skip='y'), T(0, .6, 0))); self.caster(xf(g_box(1.3, .48, 1.9, skip='y'), T(0, 1.14, -.3)))
                    self.caster(xf(g_box(hw * 1.6, .3, L * .75, skip='y'), T(0, .15, 0)))
                return
            body = self.c(col, 'gloss'); gl = self.c('#141c1e', 'gloss')
            self.hull(body, [(-2.3, .8, .36, .84, 4), (-2.1, .9, .28, .94, 5), (1.0, .9, .26, .92, 5), (2.1, .86, .28, .8, 5), (2.3, .78, .36, .7, 4)], 8)
            self.hull(gl, [(-1.55, .74, .9, .93, 4), (-0.95, .68, .9, 1.38, 4), (0.35, .68, .9, 1.38, 4), (1.05, .76, .88, .93, 4)], 8)
            self.box(body, (0, 1.385, -0.3), (1.2, 0.04, 1.3), -1, skip='y')
            for z in (-1.4, 1.4): self.box('black', (0, .32, z), (1.8, .62, .6), -1, skip='yY')

    def place_car(self, p, yaw, kind='sedan', col='#5a6064', collide=True, lite=None):
        if lite is None: lite = bool(getattr(self, 'lite_cars', None) and self.lite_cars(p))
        if getattr(self, 'flatcars', False):
            self.car_far(p, yaw, col, kind)
            if not collide and kind == 'sedan':
                self.mute = True; self.car_far(p, yaw, col, kind, 'far'); self.mute = False
            else:
                self.inst(self.parked(kind, col, lite), *p, yaw)
                n, m, _ = self.insts.pop()
                for mn, parts in self.groups['proto_' + n]['parts'].items():
                    for g, c in parts:
                        w = self.moved(g, m); self.groups['static']['parts'].setdefault(mn, []).append((w, c)); self.raw.add(id(w)); self.nocast.add(id(w))
                        if self.zone: self.zoned[id(w)] = self.zone
        else: self.inst(self.parked(kind, col, lite), *p, yaw)
        if collide:
            L, hw, h = {'bus': (11, 1.25, 3), 'van': (5, .95, 2.1)}.get(kind, (4.6, .9, 1.4))
            with self.at(*p, yaw): self.solid(-hw, 0, -L / 2, hw, h, L / 2, 'metal', tag='cover')


# ------------------------------------------------------------ surfaces mapped from per-set sheets
def _skinmat(self, cell):
    t = self.cellmat[cell]; key = '_s' + t
    if key not in self.mats: self.tex(key, t)
    return key


def _celluv(self, cell, uv):
    u0, v0, u1, v1 = self.cell(cell); uv = np.clip(np.asarray(uv, float), 0, 1)
    return np.c_[u0 + (u1 - u0) * uv[:, 0], v0 + (v1 - v0) * uv[:, 1]]


def _skin(self, cell, g, m=None, mode='box', part=(0, 0, 1, 1), mat=None, tint=None, axes=None, scale=None, off=(0, 0)):
    """Add geometry wearing one cell of an opaque per-set atlas. mode 'box' fits the cell to each side of the
    piece's bounds, 'uv' fits the piece's own coordinates, 'flat' projects along `axes` (iu, iv). part crops the cell.
    scale (metres across the cell) keeps texel density instead of stretching, up to the size of the cell."""
    mat = mat or self.skinmat(cell)
    if mode == 'uv':
        lo, hi = g.uv.min(0), g.uv.max(0); uv = (g.uv - lo) / np.maximum(hi - lo, 1e-6)
    elif mode == 'box':
        g, idx = project(g, 1.0); uv = g.uv.copy()
        if idx is not None and tint is not None and np.ndim(tint) == 2: tint = np.asarray(tint)[idx]
        t = g.v[g.f]; fn = norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])) + .3 * g.n[g.f].mean(1)
        ax = np.abs(fn).argmax(1); side = ax * 2 + (fn[np.arange(len(fn)), ax] > 0); S_ = np.zeros(len(g.v), int); S_[g.f.ravel()] = np.repeat(side, 3)
        for s in np.unique(S_):
            k = S_ == s; lo, hi = uv[k].min(0), uv[k].max(0); e = np.maximum(hi - lo, 1e-6)
            if scale:
                r = np.minimum(e / scale, 1); o = (1 - r) * np.array(off); uv[k] = o + (uv[k] - lo) / e * r
            else: uv[k] = (uv[k] - lo) / e
    else:
        lo, hi = g.v.min(0), g.v.max(0); e = np.maximum(hi - lo, 1e-6); uv = ((g.v - lo) / e)[:, list(axes or (0, 1))]
    uv = np.c_[part[0] + (part[2] - part[0]) * uv[:, 0], part[1] + (part[3] - part[1]) * uv[:, 1]]
    return self.add(mat, Geo(g.v, g.n, self.celluv(cell, uv), g.f), m, world_uv=False, tint=tint)


def _sbox(self, cell, c, s, b=0.0, yaw=0, pitch=0, roll=0, skip='', **k):
    return self.skin(cell, g_box(*s, b, skip), T(*c) @ R(yaw, pitch, roll), **k)


def _sspan(self, cell, x0, y0, z0, x1, y1, z1, b=0.0, skip='', **k):
    x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); z0, z1 = sorted((z0, z1))
    return self.sbox(cell, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), b, skip=skip, **k)


def _mwall(self, mat, L, y0, y1, uvf, holes=(), depth=0.0, reveal=None, cell=None, z=0.0, x0=0.0):
    """Wall in a face frame whose texture coordinates come from uvf(u, v) -> (s, t)."""
    us = sorted({x0, L, *[min(L, max(x0, h[i])) for h in holes for i in (0, 1)]}); vs = sorted({y0, y1, *[min(y1, max(y0, h[i])) for h in holes for i in (2, 3)]})
    for i in range(len(us) - 1):
        for j in range(len(vs) - 1):
            u0, u1, v0, v1 = us[i], us[i + 1], vs[j], vs[j + 1]; cu, cv = (u0 + u1) / 2, (v0 + v1) / 2
            if u1 - u0 < 1e-4 or v1 - v0 < 1e-4 or any(h[0] <= cu <= h[1] and h[2] <= cv <= h[3] for h in holes): continue
            self.mpanel(mat, u0, v0, u1, v1, uvf, z, cell)
    if depth > 0:
        rm = reveal or mat
        for u0, u1, v0, v1 in holes:
            self.add(rm, g_quad(depth, v1 - v0), T(u0, (v0 + v1) / 2, z - depth / 2) @ R(PI / 2))
            self.add(rm, g_quad(depth, v1 - v0), T(u1, (v0 + v1) / 2, z - depth / 2) @ R(-PI / 2))
            if v1 < y1: self.add(rm, g_quad(u1 - u0, depth), T((u0 + u1) / 2, v1, z - depth / 2) @ R(0, PI / 2))
            if v0 > y0: self.add(rm, g_quad(u1 - u0, depth), T((u0 + u1) / 2, v0, z - depth / 2) @ R(0, -PI / 2))


def _mpanel(self, mat, u0, v0, u1, v1, uvf, z=0.0, cell=None, tint=None):
    w, h = u1 - u0, v1 - v0
    if w < 1e-4 or h < 1e-4: return
    nx = max(1, round(w / cell)) if cell else 1; ny = max(1, round(h / cell)) if cell else 1
    g = xf(g_quad(w, h, nx=nx, ny=ny), T((u0 + u1) / 2, (v0 + v1) / 2, z))
    return self.add(mat, Geo(g.v, g.n, uvf(g.v[:, 0], g.v[:, 1]), g.f), world_uv=False, tint=tint)


def _fitmap(self, cell, u0, v0, u1, v1):
    """uvf laying one atlas cell over a rectangle of a face frame."""
    return lambda u, v: self.celluv(cell, np.c_[(np.asarray(u) - u0) / (u1 - u0), (np.asarray(v) - v0) / (v1 - v0)])


def stripmap(w, h, off=0.0, base=0.0):
    """uvf for a sheet w x h metres that repeats along the wall and spans its height once."""
    return lambda u, v: np.c_[(np.asarray(u) + off) / w, np.clip((np.asarray(v) - base) / h, .002, .998)]


def softbox(s, r=.05, n=3, mid=1, puff=0.0):
    """Rounded block with smooth normals."""
    h = np.array(s, float) / 2; r = min(r, h.min() * .98); inner = h - r
    ang = np.linspace(0, PI / 4, n)
    def ticks(i):
        e = [r * math.tan(a) for a in ang[1:]]
        return np.array([-inner[i] - x for x in e[::-1]] + list(np.linspace(-inner[i], inner[i], mid + 2)) + [inner[i] + x for x in e])
    T3 = [ticks(i) for i in range(3)]; parts = []
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        A, B = np.meshgrid(T3[u], T3[w], indexing='ij')
        for sg in (-1, 1):
            P = np.zeros(A.shape + (3,)); P[..., ax] = sg * h[ax]; P[..., u] = A; P[..., w] = B
            Q = np.clip(P, -inner, inner); N = norm(P - Q)
            b = puff * np.clip(1 - (A / h[u]) ** 2, 0, 1) * np.clip(1 - (B / h[w]) ** 2, 0, 1)
            G = Q + N * (r + b)[..., None]
            g = grid(G, flip=sg > 0); parts.append(Geo(g.v, N.reshape(-1, 3), g.uv, g.f))
    return merge(parts)


def drape(caps, x, z, w, l, n=28, m=28, turn=0.0, gather=.8, floor=.01, steps=60, seed=0, top=None, boxes=(), bend=.15):
    """Cloth let fall over capsules [(a, b, r)] and boxes [(x0, y0, z0, x1, y1, z1)]. Returns a (m, n, 3) grid."""
    rr = np.random.default_rng(seed); sx, sz = w / (n - 1), l / (m - 1)
    ca, sa = math.cos(turn), math.sin(turn)
    I, J = np.meshgrid(np.linspace(-.5, .5, n), np.linspace(-.5, .5, m))
    lx, lz = I * w * gather, J * l * gather
    P = np.stack([x + lx * ca + lz * sa, np.zeros_like(lx), z - lx * sa + lz * ca], -1)
    C = [(np.array(a, float), np.array(b, float) - np.array(a, float), r) for a, b, r in caps]
    hi = max([max(a[1], a[1] + e[1]) + r for a, e, r in C] + [b[4] for b in boxes] + [floor])
    P[..., 1] = (top if top is not None else hi + .05) + .03 * np.sin(I * 17 + J * 7 + seed) + .02 * np.sin(J * 13 - I * 9 + seed * 2) + rr.normal(0, .004, I.shape)
    Q = P.copy()
    def link(A, B, L, k):
        d = B - A; dist = np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9; c = d * ((dist - L) / dist * .5 * k); A += c; B -= c
    def collide():
        F = P.reshape(-1, 3); hit = np.zeros(len(F), bool)
        for a, e, r in C:
            t = np.clip(((F - a) @ e) / max(e @ e, 1e-9), 0, 1); c = a + t[:, None] * e; d = F - c; dist = np.linalg.norm(d, axis=1)
            k = dist < r
            if k.any(): F[k] = c[k] + d[k] / (dist[k, None] + 1e-9) * r; hit |= k
        for b in boxes:
            lo, up = np.array(b[:3]), np.array(b[3:]); k = ((F > lo) & (F < up)).all(1)
            if k.any():
                q = F[k]; pen = np.c_[q - lo, up - q]; pen[:, 1] = 9; ax = pen.argmin(1); idx = np.arange(len(q))
                q[idx, ax % 3] = np.where(ax < 3, lo[ax % 3], up[ax % 3]); F[k] = q; hit |= k
        k = F[:, 1] < floor; F[k, 1] = floor; hit |= k
        G = Q.reshape(-1, 3); G[hit, 0] += (F[hit, 0] - G[hit, 0]) * .7; G[hit, 2] += (F[hit, 2] - G[hit, 2]) * .7
    dg = math.hypot(sx, sz)
    for _ in range(steps):
        V = (P - Q) * .95; Q = P.copy(); P = P + V; P[..., 1] -= .006
        for it in range(5):
            link(P[:, 0:-1:2], P[:, 1::2], sx, 1); link(P[:, 1:-1:2], P[:, 2::2], sx, 1)
            link(P[0:-1:2], P[1::2], sz, 1); link(P[1:-1:2], P[2::2], sz, 1)
            link(P[:-1, :-1], P[1:, 1:], dg, .3); link(P[:-1, 1:], P[1:, :-1], dg, .3)
            link(P[:, :-2], P[:, 2:], sx * 2, bend); link(P[:-2], P[2:], sz * 2, bend)
            if it % 2 == 0: collide()
    return P


def cloth(k, mat, P, cell=None, uv=None, shade=.5):
    """Add a draped grid facing up, darkened in its folds."""
    g = grid(P, uv=uv)
    if g.n[:, 1].mean() < 0: g = grid(P, uv=uv, flip=True)
    y = P[..., 1]; pad = np.pad(y, 3, mode='edge'); avg = sum(pad[3 + i:3 + i + y.shape[0], 3 + j:3 + j + y.shape[1]] for i, j in ((-3, 0), (3, 0), (0, -3), (0, 3))) / 4
    s = np.clip(1 - (avg - y) * 14 * shade * 2, .45, 1).ravel()
    base = k.mats[mat]['c'] if mat in k.mats and k.mats[mat].get('c') is not None else np.ones(3)
    col = np.clip(base * s[:, None], 0, 1) ** (1 / 2.2)
    if cell: return k.skin(cell, g, mode='uv', tint=col)
    return k.add(mat, g, world_uv=False, tint=col)


for _f in (_skinmat, _celluv, _skin, _sbox, _sspan, _mwall, _mpanel, _fitmap): setattr(Arch, _f.__name__[1:], _f)
