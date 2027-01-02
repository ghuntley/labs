"""Set-building kit on top of the fleet modeller. Runs inside Blender.

A Set is a Model whose static geometry is split into 'shell' (walls, floors, ceilings: never casts shadows)
and 'body' (furniture and dressing). Moving pieces are named parts. Lights, monitors and labels are
recorded alongside and realised by js/sets/stage.js.
"""
import sys, os, json, subprocess, math, random, time
from contextlib import contextmanager
HERE_S = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE_S, '../fleet'))
from shape import *
import mk

SET_LAYERS = load_layers(os.path.join(GAME, 'js/sets/layers.js'))

_layout = None
def layout(name):
    """Marks, props and walls as declared in js/sets/index.js."""
    global _layout
    if _layout is None:
        js = "import('./games/spaceballs/js/sets/index.js').then(m=>console.log(JSON.stringify(m.sets)))"
        _layout = json.loads(subprocess.check_output(['node', '-e', js], cwd=os.path.join(GAME, '../..')))
    return _layout[name]


# ------------------------------------------------------------------ materials
def M_(layer, c='#ffffff', rough=.6, metal=0., **k):
    d = dict(wear=.3, grime=.35, tile=2.)
    d.update(k); return Mat(layer, c, rough, metal, **d)

def wallm(c='#8a8c90', **k): return M_('wall', c, **{'rough': .55, 'metal': .1, 'tile': 3., **k})
def deckm(c='#6a6c70', **k): return M_('deck', c, **{'rough': .35, 'metal': .2, 'tile': 3., 'wear': .2, **k})
def soft(layer, c, **k): return M_(layer, c, **{'rough': .9, 'wear': 0, 'grime': .2, 'tile': .6, 'kind': 'soft', **k})
def woodm(c='#8a5a34', layer='wood', **k): return M_(layer, c, **{'rough': .5, 'wear': .2, 'grime': .25, 'tile': 1.2, **k})
def litm(layer, c='#ffffff', e=1.5, **k): return M_(layer, c, **{'rough': .4, 'emit': e, 'wear': 0, 'grime': 0, 'tile': 1., 'kind': 'lit', **k})
def keys(e=1.6, **k): return litm('buttons', '#ffffff', e, **{'tile': .7, 'chan': 2, **k})
def full(layer, **k): return M_(layer, '#ffffff', **{'rough': .7, 'wear': 0, 'grime': .15, 'tile': 1., **k})
def stone(c='#b0a898', layer='stone', **k): return M_(layer, c, **{'rough': .85, 'wear': .1, 'grime': .4, 'tile': 3., **k})
def marble(c='#e8e2d8', **k): return M_('marble', c, **{'rough': .2, 'wear': 0, 'grime': .1, 'tile': 3., **k})
def plaster(c='#d8d0c0', **k): return M_('plaster', c, **{'rough': .85, 'wear': .1, 'grime': .3, 'tile': 3., **k})
def giltm(**k): return M_('gilt', '#d8a848', .35, 1, **{'wear': .1, 'grime': .2, 'tile': .5, **k})
def hide(c='#5a3a28', **k): return M_('leather', c, **{'rough': .5, 'wear': .15, 'grime': .2, 'tile': .6, **k})
def lamp(c='#fff0dc', e=2.5, ch=1, **k): return glow(c, e, chan=ch, **k)
def leaf(c='#4a6a2a', **k): return M_('leaves', c, **{'rough': .8, 'wear': 0, 'grime': .1, 'tile': 1.5, 'kind': 'soft', **k})

BLACK = rubber('#18181a'); DARK = dark('#121316'); CHROME = chrome(); BRASS = gold(); IRON = steel('#3a3c40', .5)


def deg(r): return math.degrees(r)


class Set(Model):
    def __init__(self, name, lod=0, cell=.8, **k):
        super().__init__(name, lod, **k)
        self.layers = SET_LAYERS; self.cell = cell if lod == 0 else cell * 2
        self.lights = []; self.screens = []; self.shafts = []; self.blobs = []; self.stains = []; self.lib = {}
        self.clutter = 0

    # ---- records
    def light(self, p, c='#ffe0c0', i=1., r=6., to=None, real=0, ch=0, **k):
        """A fill light. With `to` it is a strip from p to to. real>0 also asks the renderer for a point light of that power.
        dir and cone (full angle in degrees) make it a spot; size is the source radius; name lets shot lighting refer to it."""
        if 'dir' in k: k['dir'] = r3(unit(self.wd(k['dir'])))
        e = {'p': r3(self.w(p)), 'c': [round(float(v), 3) for v in rgb(c)], 'i': i, 'r': r, **k}
        if to is not None: e['to'] = r3(self.w(to))
        if real: e['real'] = real
        if ch: e['ch'] = ch
        self.lights.append(e)

    def screen(self, name, p, w, h, normal=(0, 0, 1), up=(0, 1, 0), **k):
        """A live display drawn by the set's view."""
        F = look(p, normal, up)
        self.screens.append({'k': name, 'part': self.cur.name, 'p': r3(self.w(p)), 'x': r3(self.wd(F[:3, 0]) * w), 'y': r3(self.wd(F[:3, 1]) * h), **k})

    def label(self, key, p, w, h, normal=(0, 0, 1), up=(0, 1, 0), **k): self.decal(key, p, w, h, normal, up, **k)

    def shaft(self, a, b, r, c='#ffe0b0', k=.2, r2=None):
        self.shafts.append({'a': r3(self.w(a)), 'b': r3(self.w(b)), 'r': r, 'r2': r2 or r * 1.6, 'c': [round(float(v), 3) for v in rgb(c)], 'k': k})

    def blob(self, x, z, rx, rz=None, a=.5, yaw=0):
        p = self.w((x, 0, z)); d = self.wd((math.sin(yaw), 0, math.cos(yaw)))
        self.blobs.append([round(float(p[0]), 3), round(float(p[2]), 3), rx, rz or rx, a, round(math.atan2(d[0], d[2]), 3)])

    def stain(self, kind, p, s=1., normal=None, a=.7):
        e = {'k': kind, 'p': r3(self.w(p)), 's': s, 'a': a}
        if normal is not None: d = self.wd(normal); e['yaw'] = round(math.atan2(d[0], d[2]), 3)
        self.stains.append(e)

    # ---- parts
    def shell(self): return self.part('shell', noshadow=1)

    def proto(self, key, fn):
        """Register a reusable piece for instancing."""
        self.lib[key] = fn; return key

    def put(self, key, p, yaw=0, s=1, tint=1., rot=None):
        """Place an instance. yaw in degrees."""
        self.instance(key, X(p, rot or (0, yaw, 0), s), tint)

    def place(self, p, yaw=0, s=1):
        """with m.place((x,y,z), yaw_degrees): local frame, +z forward."""
        return self.at(p, (0, yaw, 0), s)

    def onmark(self, mk_, fwd=0., right=0., turn=0.):
        x, y, z, yaw = (list(mk_) + [0])[:4]
        s, c = math.sin(yaw), math.cos(yaw)
        return self.at((x + s * fwd - c * right, y, z + c * fwd + s * right), (0, deg(yaw) + turn, 0))

    # ---- surfaces
    def face(self, mt, a, b, c, d, cell=None, uv=None, edges=False):
        """Tessellated quad a-b-c-d (counter-clockwise seen from the front), so baked occlusion has vertices."""
        a, b, c, d = (np.asarray(q, float) for q in (a, b, c, d))
        w, h = np.linalg.norm(b - a), np.linalg.norm(d - a)
        if w < 1e-6 or h < 1e-6: return
        cell = cell or self.cell
        if mt.emit and mt.kind != 'lit': cell = 1e9
        nu, nv = max(1, min(60, round(w / cell))), max(1, min(60, round(h / cell)))
        u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)); u, v = u[..., None], v[..., None]
        P = (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v
        n = unit(np.cross(b - a, d - a))
        F = P.reshape(-1, 3); N = np.tile(n, (len(F), 1))
        if uv is None:
            W = (self.stack[-1] @ np.column_stack([F, np.ones(len(F))]).T).T[:, :3]; wn = unit(self.wd(n))
            UV = boxuv(W, np.tile(wn, (len(F), 1)))
            if abs(wn[1]) < .7 and abs(wn[0]) > .2 and abs(wn[2]) > .2: UV = np.column_stack([u.ravel() * w, F[:, 1]])
            off = (0, 0)
        else:
            UV = np.column_stack([uv[0] + u.ravel() * (uv[2] - uv[0]), uv[1] + v.ravel() * (uv[3] - uv[1])]) * mt.tile; off = (0, 0)
        E = None
        if edges: E = np.column_stack([u.ravel() * w, (1 - u.ravel()) * w, v.ravel() * h, (1 - v.ravel()) * h])
        return self.add(G(F, N, UV, gridI(nu, nv), E), mt, uvoff=off)

    def floor(self, mt, x0, z0, x1, z1, y=0, **k): return self.face(mt, (x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0), **k)
    def ceil(self, mt, x0, z0, x1, z1, y, **k): return self.face(mt, (x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1), **k)

    def wall(self, mt, a, b, y0, y1, holes=(), **k):
        """Wall from a to b (x, z). Faces left of the direction a->b... i.e. normal = (-dz, dx). holes: [(u0, u1, v0, v1)] in metres along and up."""
        a, b = np.asarray(a, float), np.asarray(b, float); L_ = np.linalg.norm(b - a); d = (b - a) / L_
        P = lambda u, y: (a[0] + d[0] * u, y, a[1] + d[1] * u)
        us = sorted({0, L_, *[min(L_, max(0, h[i])) for h in holes for i in (0, 1)]})
        for u0, u1 in zip(us, us[1:]):
            if u1 - u0 < 1e-4: continue
            mid = (u0 + u1) / 2; cuts = sorted((h[2], h[3]) for h in holes if h[0] <= mid <= h[1]); y = y0
            for v0, v1 in cuts + [(y1, y1)]:
                if v0 > y + 1e-4: self.face(mt, P(u0, y), P(u1, y), P(u1, min(v0, y1)), P(u0, min(v0, y1)), **k)
                y = max(y, v1)

    def room(self, x0, z0, x1, z1, h, fl, wl, cl=None, holes=None, y=0):
        """Inward-facing box. holes: {'n'|'s'|'e'|'w': [(c0, c1, v0, v1)]} in world x or z. n is +z, e is +x."""
        holes = holes or {}
        with self.shell():
            if fl: self.floor(fl, x0, z0, x1, z1, y)
            if cl is not False: self.ceil(cl or wl, x0, z0, x1, z1, y + h)
            H = lambda s, f: [(min(f(q[0]), f(q[1])), max(f(q[0]), f(q[1])), q[2], q[3]) for q in holes.get(s, [])]
            self.wall(wl, (x1, z1), (x0, z1), y, y + h, H('n', lambda c: x1 - c))
            self.wall(wl, (x0, z0), (x1, z0), y, y + h, H('s', lambda c: c - x0))
            self.wall(wl, (x1, z0), (x1, z1), y, y + h, H('e', lambda c: c - z0))
            self.wall(wl, (x0, z1), (x0, z0), y, y + h, H('w', lambda c: z1 - c))

    def rect(self, mt, p, w, h, normal=(0, 0, 1), up=(0, 1, 0), uv=None, **k):
        """Flat rectangle centred on p."""
        F = look(p, normal, up); X_, Y_, C = F[:3, 0] * w / 2, F[:3, 1] * h / 2, np.asarray(p, float)
        g = g_quad(C - X_ - Y_, C + X_ - Y_, C + X_ + Y_, C - X_ + Y_)
        if uv is not None: g.UV = np.array([[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]], float) * mt.tile; k['uvoff'] = (0, 0)
        return self.add(g, mt, **k)

    def framebox(self, mt, p, w, h, t, d, normal=(0, 0, 1), up=(0, 1, 0), b=0.):
        """Rectangular frame around an opening of w x h."""
        with self.at(M=look(p, normal, up)):
            self.box(mt, (0, h / 2 + t / 2, d / 2), (w + 2 * t, t, d), b); self.box(mt, (0, -h / 2 - t / 2, d / 2), (w + 2 * t, t, d), b)
            self.box(mt, (w / 2 + t / 2, 0, d / 2), (t, h, d), b); self.box(mt, (-w / 2 - t / 2, 0, d / 2), (t, h, d), b)

    def ring(self, mt, outer, inner, d, p=(0, 0, 0), b=0., **k):
        """Extruded outline with a hole, in local XY, toward +z."""
        return self.ext(mt, outer, d, p, plane='xy', b=b, holes=[inner], **k)

    def prism(self, mt, pts, y0, y1, b=0., **k):
        """Vertical prism over an (x, z) outline."""
        return self.ext(mt, pts, y1 - y0, (0, y0, 0), plane='top', b=b, **k)

    def profile(self, mt, pts, x0, x1, **k):
        """Extrude a (z, y) profile along x."""
        return self.ext(mt, pts, x1 - x0, (x0, 0, 0), plane='zy', **k)

    def bx(self, mt, x0, y0, z0, x1, y1, z1, b=0., **k):
        return self.span(mt, (x0, y0, z0), (x1, y1, z1), b, **k)

    def soft(self, mt, p, size, r=.05, rot=(0, 0, 0), puff=0.): return cushion(self, mt, p, size, r, rot, puff)

    def drape(self, mt, a, b, y0, y1, folds=8, depth=.06, gather=0., sway=0.):
        """Hanging cloth from a to b (x, z)."""
        a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L_ = np.linalg.norm(d); d = d / L_; n = np.array([-d[1], d[0]])
        nu = folds * (4 if self.hi else 2); nv = 6 if self.hi else 2
        ph = self.r.random() * 6
        def f(u, v):
            uu = u * (1 - gather * math.sin(v * math.pi) ** 2)
            o = math.sin(u * folds * TAU + ph) * depth * (.7 + .3 * math.sin(u * 7 + ph)) * (1 + gather * math.sin(v * math.pi))
            q = a + d * uu * L_ + n * (o + sway * (1 - v))
            return (q[0], lerp(y0, y1, v), q[1])
        g = g_grid(patch(f, nu, nv))
        g = tint(g, lambda P, N: .75 + .25 * np.abs(N @ np.array([n[0], 0, n[1]])))
        return self.add(g.two(), mt)

    def cable(self, mt, a, b, sag=.3, r=.015, n=8):
        a, b = np.asarray(a, float), np.asarray(b, float)
        return self.tube(mt, [a + (b - a) * t - (0, sag * 4 * t * (1 - t), 0) for t in np.linspace(0, 1, n if self.hi else 4)], r, 5, caps=False)

    def arch(self, w, h, kind='round', n=10, y0=0):
        """Outline of an arched opening in XY, base at y0."""
        n = n if self.hi else max(4, n // 2); r = w / 2
        if kind == 'round':
            s = h - r; top = [(r * math.cos(t), s + r * math.sin(t)) for t in np.linspace(0, math.pi, n + 1)]
        elif kind == 'point':
            s = h - r * 1.5; R_ = r * 1.6
            a1 = math.acos((R_ - r) / R_)
            right = [(r - R_ + R_ * math.cos(t), s + R_ * math.sin(t)) for t in np.linspace(0, a1, n // 2 + 2)]
            top = right + [(-x, y) for x, y in right[-2::-1]]
        elif kind == 'flat':
            s = h - r * .4; top = [(r * math.cos(t), s + r * .4 * math.sin(t)) for t in np.linspace(0, math.pi, n + 1)]
        else:
            c = w * .2; top = [(r, h - c), (r - c, h), (-r + c, h), (-r, h - c)]
        return [(r, y0)] + [(x, y + y0) for x, y in top] + [(-r, y0)]


def export_set(build, name, reach=1.5, lods=(0, 1), cell=.8, ground=False, strength=.8, owner='sets', layers=None, compact=0., **kw):
    """Writes assets/<owner>/<name>.bin. `layers` maps layer names to indices when the set uses its own pack."""
    layers = layers or SET_LAYERS; mk.COMPACT[0] = compact
    t0 = time.time(); pk = Pack(); meta = {'parts': {}, 'lods': len(lods)}; report = []
    path = f'{GAME}/assets/{owner}/{name}.bin'
    built = []
    for lod in lods:
        m = Set(name, lod, cell, **kw); m.layers = layers; build(m); libs = {}
        for key, f in m.lib.items():
            lm = Set(key, lod, cell); lm.layers = layers; lm.minfeat = m.minfeat; f(lm); libs[key] = lm
        built.append((m, libs))
    remap = scan_atlas([q for m, libs in built for q in (m, *libs.values())], path[:-4], meta)
    for li, (m, libs) in enumerate(built):
        lib = m.lib
        meshes = {k: remap(merge(p.items, m.layers)) for k, p in m.parts.items() if p.items}
        # instances occlude the static set
        occ = []
        libm = {key: (remap(merge(lm.cur.items, layers)), lm) for key, lm in libs.items()}
        if li == 0 or True:
            for (key, part), lst in m.inst.items():
                d = libm[key][0]
                if len(d['I']) * len(lst) > 400000: continue
                for Mx, _ in lst:
                    P = d['P'] @ Mx[:3, :3].T + Mx[:3, 3]; occ.append({'P': P, 'I': d['I'], 'A': d['A']})
        main = [d for k, d in meshes.items() if not m.parts[k].meta.get('solo')]
        if reach and main: bake_ao(main, reach, ground, 12 if m.hi else 6, strength, occ)
        for k, d in meshes.items():
            if m.parts[k].meta.get('solo') and reach: bake_ao([d], reach * .5, False, 8, strength)
        allP = np.concatenate([d['P'] for d in meshes.values()])
        if li == 0:
            meta.update(lo=r3(allP.min(0)), hi=r3(allP.max(0)), marks=m.marks, decals=m.decals, glows=m.glows, lights=m.lights, screens=m.screens, shafts=m.shafts, blobs=m.blobs, stains=m.stains, clutter=m.clutter, **m.meta)
            for k, p in m.parts.items():
                par = m.parts[p.parent].pivot if p.parent else np.zeros(3)
                meta['parts'][k] = {'at': r3(p.pivot - par), 'parent': p.parent, 'lod': [None] * len(lods), **{a: b for a, b in p.meta.items() if a != 'solo'}}
            meta['lib'] = {k: [] for k in lib}
            meta['libx'] = {k: {'decals': lm.decals, 'glows': lm.glows, 'screens': lm.screens} for k, (d, lm) in libm.items() if lm.decals or lm.glows or lm.screens}
        tris = 0
        for k, d in meshes.items():
            if k not in meta['parts']: continue
            meta['parts'][k]['lod'][li], t = write_mesh(pk, d, m.parts[k].pivot); tris += t
        for (key, part), lst in m.inst.items():
            pv = m.parts[part].pivot
            arr = np.array([np.concatenate([(T(-pv) @ Mx)[:3].T.ravel(), np.broadcast_to(rgb(tn) if not isinstance(tn, (float, int)) else [tn] * 3, 3)]) for Mx, tn in lst], np.float32)
            meta.setdefault('inst', []).append({'k': key, 'part': part, 'lod': li, 'n': len(lst), 'm': pk.add(arr, '<f4')})
            tris += len(libm[key][0]['I']) * len(lst)
        for key, (d, lm) in libm.items():
            if reach: bake_ao([d], min(reach, 1.), True, 10 if m.hi else 6, strength)
            meta['lib'].setdefault(key, [None] * li).append(write_mesh(pk, d)[0])
        report.append(tris)
    pk.save(path, meta)
    print(f'MODEL {name}: tris {report} {os.path.getsize(path) // 1024}K {time.time() - t0:.1f}s', flush=True)
    return meta


def js(module, expr):
    """Evaluate a JS expression against one of the set data modules (bound as `D`), or any module under js/ when given as '/acts/vega/sets.js'."""
    module = module[1:] if module.startswith('/') else 'sets/' + module
    code = f"import('./games/spaceballs/js/{module}').then(D=>console.log(JSON.stringify({expr})))"
    return json.loads(subprocess.check_output(['node', '-e', code], cwd=os.path.join(GAME, '../..')))


class Heights:
    """A sampled height field from a JS terrain function."""
    def __init__(self, module, fn, x0, z0, x1, z1, step=2.):
        self.x0, self.z0, self.s = x0, z0, step; self.nx, self.nz = int((x1 - x0) / step) + 1, int((z1 - z0) / step) + 1
        a = js(module, f"Array.from({{length:{self.nx * self.nz}}},(_,i)=>+D.{fn}({x0}+(i%{self.nx})*{step},{z0}+Math.floor(i/{self.nx})*{step}).toFixed(2))")
        self.H = np.array(a).reshape(self.nz, self.nx)
    def __call__(self, x, z):
        u = clamp((x - self.x0) / self.s, 0, self.nx - 1.001); v = clamp((z - self.z0) / self.s, 0, self.nz - 1.001); i, j = int(u), int(v); u -= i; v -= j
        H = self.H; return float((H[j, i] * (1 - u) + H[j, i + 1] * u) * (1 - v) + (H[j + 1, i] * (1 - u) + H[j + 1, i + 1] * u) * v)
