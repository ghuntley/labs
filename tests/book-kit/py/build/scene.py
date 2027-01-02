"""A set under construction: architecture, placed props, lights, marks and cameras.

    s = Scene('study')
    room = arch.room(s, [-3, -2.5, 3, 2.5], 3.0, 'victorian', openings=[...])
    s.put('desk_oak', x=1, z=-2)
    s.save('out/study')          # scene.json for py/light, scene.bin for build.scene()
"""
import os, math, json, shutil, hashlib, contextlib
import numpy as np
import kitgeo, kitpack
from . import geo, mat as Mt, surfaces, props, lights as Lt
from .common import r3, jdump, jclean, lin, lightc, srgb2lin, lin2srgb, save_img, seed_of
from .geo import Geo, A, norm, xf, tp, td


class Placed:
    def __init__(s, scene, id, M, **o):
        s.scene, s.id, s.M, s.o = scene, id, M, o; s.info = props.info(id)
    @property
    def pos(s): return s.M[:3, 3].copy()
    @property
    def yaw(s): f = s.M[:3, 2]; return math.atan2(f[0], f[2])
    @property
    def scale(s): return float(np.linalg.norm(s.M[:3, 0]))
    @property
    def size(s): return A(s.info['size']) * s.scale
    @property
    def bounds(s):
        b = s.info['bounds']; c = tp(s.M, [(x, y, z) for x in (b[0], b[3]) for y in (b[1], b[4]) for z in (b[2], b[5])]); return c.min(0), c.max(0)
    def point(s, x=0, y=0, z=0): return tp(s.M, (x, y, z))
    def top(s, u=0.0, v=0.0, i=0):
        """World point on top surface i; u, v in -1..1 across it."""
        t = (s.info.get('tops') or [dict(y=s.info['bounds'][4], rect=[s.info['bounds'][k] for k in (0, 2, 3, 5)])])[i]
        r = t['rect']; return s.point((r[0] + r[2]) / 2 + u * (r[2] - r[0]) / 2, t['y'], (r[1] + r[3]) / 2 + v * (r[3] - r[1]) / 2)
    def socket(s, name): return tp(s.M, s.info['sockets'][name])
    def __repr__(s): return f'<Placed {s.id} at {r3(s.pos, 2)}>'


class Scene(Geo):
    def __init__(s, id, seed=1, style='modern', indoor=True):
        super().__init__(seed_of(seed) if seed != 1 else seed_of(id))
        s.id, s.style, s.indoor = id, style, indoor
        s.bev = 0.01; s.cameras = {}; s.portals = []; s.probes = []; s.wear = []; s.occ = []; s.rooms = []
        s.sun_ = None; s.sky_ = None; s.environment = {}; s.look = None; s.settings = {}; s.play = None; s.lay = {}; s.data = {}
        s.weather = True   # per-vertex wear masks on architecture; dict(wet=0.5) adds wetness or moss
        s.volumes = []; s.extra = []   # pre-baked models placed as static meshes: (Model, M, opts)

    # ---------------------------------------------------------------- facts
    def mark(s, name, pos, yaw=0.0, **k): s.marks[name] = dict(pos=r3(s.w(pos)), yaw=round(yaw + s.yaw(), 4), **k); return s
    def camera(s, name, pos, target, fov=50): s.cameras[name] = dict(pos=r3(s.w(pos)), target=r3(s.w(target)), fov=fov); return s
    def portal(s, pos, normal, size, **k): s.portals.append(dict(pos=r3(s.w(pos)), normal=r3(s.wd(normal)), size=r3(size), up=[0, 1, 0], **k))
    def probe(s, pos, box=None): s.probes.append(dict(pos=r3(pos), **({'box': r3(box)} if box is not None else {})))
    def sun(s, dir, color=5500, intensity=4.0, **k): s.sun_ = dict(dir=r3(norm(dir)), color=r3(lightc(color)), intensity=intensity, **k); return s
    def sky(s, preset=None, **k):
        for c in ('zenith', 'horizon', 'ground', 'tint'):
            if c in k: k[c] = r3(lin(k[c]))
        s.sky_ = dict(k, **({'preset': preset} if preset else {})); return s
    def env(s, sun=None, sky=None, look=None, **k):
        if sun is not None: s.sun(**sun) if sun else setattr(s, 'sun_', False)
        if sky is not None: s.sky(**sky) if isinstance(sky, dict) else s.sky(sky) if sky else setattr(s, 'sky_', False)
        if look is not None: s.look = look
        s.environment.update(k); return s
    def bake(s, **k): s.settings.update(k); return s
    def layout(s, d):
        """Adopt a game layout (same shape as the runtime dress description)."""
        if isinstance(d, str): d = json.load(open(d))
        s.lay.update(d)
        for k, v in d.get('marks', {}).items(): s.marks[k] = v if isinstance(v, dict) else dict(pos=list(v), yaw=0)
        return s.lay
    def occluder(s, x0, y0, z0, x1, y1, z1):
        """Invisible box that blocks light in the bake."""
        s.occ.append(geo.rbox(x1 - x0, y1 - y0, z1 - z0).xf(s.M @ geo.T((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)))
    def group(s, tag): return s.mode(grp=tag)
    def level(s, n):
        """Geometry added inside shows only from tier level n up."""
        return s.mode(lod=n)
    def wear_path(s, points, width=1.0, y=0.0): s.wear.append(dict(kind='wear_path', path=[r3(p, 3) for p in points], width=width, y=y))

    # ---------------------------------------------------------------- props
    def put(s, id, x=0.0, y=0.0, z=0.0, yaw=0.0, scale=1.0, pitch=0.0, roll=0.0, on=None, at=None, top=0, tint=None, light=1.0, tag=None, fit=None, detail=0, m=None, **o):
        """Place a library prop. on=<Placed> rests it on that prop; at=(u, v) in -1..1 across its top."""
        if isinstance(x, (tuple, list, np.ndarray)): x, y, z = x
        info = props.info(id)
        if fit: scale = fit / info['size'][1]
        if on is not None:
            p = on.top(*(at or (0, 0)), i=top); M = xf(p[0], p[1] + y, p[2], on.yaw + yaw, pitch, roll, scale)
        else: M = s.M @ (xf(x, y, z, yaw, pitch, roll, scale) if m is None else m)
        if tint is not None: o['tint'] = r3(lin(tint), 3)
        if light != 1.0: o['light'] = light
        if tag or s.grp: o['tag'] = tag or s.grp
        if detail or s.lod: o['detail'] = detail or s.lod
        it = Placed(s, id, M, **o); s.insts.append(it); return it

    def model(s, g, name=None, res=1024, **k):
        """Bake a one-off Geo with unique textures and add it to the set as static geometry."""
        from . import bake
        from .common import WORK
        import pickle
        name = name or f'{s.id}_{len(s.extra)}'
        h = hashlib.md5(repr((res, sorted(k.items()))).encode())
        for p in g.parts: h.update(np.round(p.mesh.P, 4).tobytes()); h.update(p.mat.key.encode())
        h.update(repr(g.decals).encode()); h.update(open(bake.__file__, 'rb').read())
        f = f'{WORK}/models/{name}.{h.hexdigest()[:10]}.pkl'
        if os.path.exists(f): mdl = pickle.load(open(f, 'rb'))
        else:
            mdl = bake.finish(g, name, res=res, lods=False, mount=k.pop('mount', 'none'), **k)
            for t in mdl.tex.values(): t.masks = None
            os.makedirs(os.path.dirname(f), exist_ok=True); pickle.dump(mdl, open(f, 'wb'))
        s.extra.append((mdl, s.M.copy(), dict(tag=s.grp, detail=s.lod)))
        s.lights += [Lt.moved(L, s.M) for L in g.lights]
        s.fxs += [dict(f_, pos=r3(tp(s.M, f_['pos']))) for f_ in g.fxs]
        return mdl

    def collider_mesh(s, *placed, floor=True):
        """Geometry of placed props (plus the floor) for cloth simulation."""
        ms = []
        for it in placed:
            k = props.load(it.id, False).mesh; I = k.lods[0] if k.lods else k.idx
            ms.append(geo.Mesh(tp(it.M, k.pos), td(it.M, k.nrm), np.zeros((len(k), 2)), I))
        g = geo.join(ms)
        if floor:
            lo, hi = g.bounds(); c = (lo + hi) / 2; g = geo.join([g, geo.rbox(8, 0.1, 8).move(c[0], lo[1] - 0.05, c[2])])
        return g

    def drape(s, m, over, at, w=0.7, d=1.4, yaw=0.0, folds=0.02, seed=1, sim=False, **k):
        """Lay a cloth (throw, runner, tablecloth) over placed props. `at` is its centre; d runs along the yaw direction."""
        from . import model, trace
        from scipy import ndimage
        over = over if isinstance(over, (list, tuple)) else [over]
        col = s.collider_mesh(*over); lo, hi = col.bounds(); F = xf(at[0], 0, at[2], yaw)
        if sim:
            k.setdefault('jitter', 0.05); k.setdefault('thick', 0.008)
            c = model.cloth(w, d, tuple(round(float(v), 3) for v in at), [col], yaw=yaw, **k); s.add(m, c, lit='vertex'); return c
        B = trace.plain(col.P, col.I)
        st = 0.025; nu, nv = max(8, int(w / st)), max(8, int(d / st))
        # walk outward from the centre line along each column, spending cloth length on every rise and fall
        span = np.arange(-d, d + st, st); us = np.linspace(-w / 2, w / 2, nu + 1)
        U, Vv = np.meshgrid(us, span); Q = tp(F, np.c_[U.ravel(), np.full(U.size, hi[1] + 0.5), Vv.ravel()])
        h = B.cast(Q, np.tile([0, -1.0, 0], (len(Q), 1)), 20); Y = (hi[1] + 0.5 - h[:, 0]).reshape(U.shape)
        Y = ndimage.gaussian_filter(ndimage.maximum_filter(Y, 3), 1.5) + 0.012
        # cloth bridges hollows and falls at a slope
        for j in range(1, len(span)): Y[j] = np.maximum(Y[j], Y[j - 1] - st * 5)
        for j in range(len(span) - 2, -1, -1): Y[j] = np.maximum(Y[j], Y[j + 1] - st * 5)
        L = np.vstack([np.zeros(nu + 1), np.cumsum(np.hypot(np.diff(Y, axis=0), st), 0)]); L -= L[len(span) // 2]
        ts = np.linspace(-d / 2, d / 2, nv + 1)
        Z = np.stack([np.interp(ts, L[:, i], span) for i in range(nu + 1)], 1); H = np.stack([np.interp(ts, L[:, i], Y[:, i]) for i in range(nu + 1)], 1)
        H = ndimage.gaussian_filter(H, 1.0, mode='nearest'); Z = ndimage.gaussian_filter(Z, 1.0, mode='nearest')
        X, T_ = np.meshgrid(us, ts)
        P = np.stack([X, H, Z], -1); g0 = geo.grid(P, flip=True); N = g0.N.reshape(P.shape)
        steep = np.clip(1 - N[..., 1], 0, 1)
        rip = np.sin(X * 38 + geo.fbm(np.stack([X * 3, T_ * 2, X * 0 + seed], -1), 2, seed) * 9) * folds * (0.35 + 1.2 * steep)
        P = P + N * (rip + folds)[..., None]
        P[..., 0] *= 1 - 0.12 * steep
        c = model._thick(geo.grid(P, np.stack([X + w / 2, T_ + d / 2], -1), flip=True), 0.008).xf(F)
        s.add(m, c, lit='vertex'); return c

    def all_lights(s):
        L = list(s.lights)
        for it in s.insts:
            k = it.o.get('light', 1.0)
            if k: L += [Lt.moved(l, it.M, k) for l in it.info.get('lights', [])]
        return L

    def all_fx(s):
        F = list(s.fxs)
        for it in s.insts:
            for f in it.info.get('fx', []): F.append({**{k: v for k, v in f.items() if k != 'socket'}, 'pos': r3(tp(it.M, f['pos']))})
        return F

    # ---------------------------------------------------------------- export
    def extent(s):
        if s.play is not None: return A(s.play)
        bs = [s.bounds()] if s.parts else []
        bs += [it.bounds for it in s.insts]
        return np.r_[np.min([b[0] for b in bs], 0), np.max([b[1] for b in bs], 0)]

    def meshes(s, folder):
        """Static geometry as [(record, kitgeo.Mesh)] with textures written under folder."""
        W = Writer(folder); buckets = {}
        for p in s.parts:
            if not len(p.mesh.I): continue
            key = (p.grp or '', p.lod or 0, p.lit or 'auto', p.mat.mode in ('glass', 'unlit', 'cutout', 'decal', 'flame', 'emissive') or bool(p.mat.get('image')) or bool(p.mat.get('flat')))
            buckets.setdefault(key, []).append(p)
        out = []
        for (tag, lvl, lit, own), ps in buckets.items():
            rec = dict(id=(tag if tag and all(r['id'] != tag for r, _ in out) else f'{tag or "shell"}{len(out)}'), cast=True, static=True)
            if tag: rec['tag'] = tag
            if lvl: rec['detail'] = lvl
            if lit != 'auto': rec['lit'] = lit
            out.append((rec, W.mesh(ps)))
        for mdl, M, o in s.extra:
            rec = dict(id=mdl.id, cast=True, static=True, **{k: v for k, v in o.items() if v})
            out.append((rec, W.model(mdl, M)))
        s._surfaces = W.used
        if s.weather and out:
            from . import weather
            pick = [i for i, (rec, m) in enumerate(out) if rec.get('lit') not in ('none', 'vertex') and all(a != 'prop' for a, _ in m.materials)]
            if pick:
                done = weather.apply([out[i][1] for i in pick], s.wear, float(s.extent()[1]), wet=s.weather.get('wet', 0.0) if isinstance(s.weather, dict) else 0.0)
                for i, m in zip(pick, done): out[i] = (out[i][0], m)
        return out

    def describe(s):
        d = dict(kind='build-scene', v=1, id=s.id, indoor=s.indoor, bounds=r3(s.extent(), 3), meshes=[], instances=[], lights=list(s.lights),
                 sun=s.sun_ if s.sun_ is not None else False, sky=s.sky_ if s.sky_ is not None else False,
                 portals=s.portals, probes=s.probes, marks=s.marks, colliders=s.cols, fx=s.fxs, decals=s.wear, cameras=s.cameras,
                 env=s.environment, bake=s.settings)
        if s.look: d['look'] = s.look
        if s.volumes: d['fogVolumes'] = s.volumes
        lay = dict(s.lay) or (s.rooms[0].layout() if s.rooms else {})
        if lay: lay = dict(lay, marks={k: v['pos'] for k, v in s.marks.items()})
        d['layout'] = lay; d['data'] = dict(s.data, layout=lay, decals=s.wear)
        return d

    def save(s, folder, copy_props=True):
        """Write scene.json + meshes (read by py/light) and scene.bin (read by build.scene)."""
        os.makedirs(folder, exist_ok=True); d = s.describe()
        for rec, m in s.meshes(folder):
            f = f'meshes/{rec["id"]}.bin'; kitgeo.save(m, os.path.join(folder, f)); d['meshes'].append(dict(rec, file=f))
        for it in s.insts:
            d['instances'].append(dict(prop=it.id, file=f'props/{it.id}.bin', matrix=r3(it.M.T.ravel(), 5), **{k: v for k, v in it.o.items() if k in ('tint', 'light', 'tag', 'detail', 'lit')}))
        if copy_props:
            os.makedirs(os.path.join(folder, 'props'), exist_ok=True)
            for i in sorted({it.id for it in s.insts}):
                for f in props.files_of(i):
                    dst = os.path.join(folder, f)
                    if not os.path.exists(dst) or os.path.getmtime(dst) < os.path.getmtime(os.path.join(props.LIB, f)): shutil.copyfile(os.path.join(props.LIB, f), dst)
        d = jclean(d); jdump(d, os.path.join(folder, 'scene.json'))
        b = dict(d, lights=jclean(s.all_lights()), fx=jclean(s.all_fx()), surfaces={i: surfaces.export(i, folder, 512) for i in sorted(s._surfaces)})
        kitpack.Pack(**b).save(os.path.join(folder, 'scene.bin'))
        return os.path.join(folder, 'scene.json')

    def to_light(s, target=None, folder=None):
        """Hand this scene to py/light. Returns a light.Scene."""
        import light
        from .common import WORK
        folder = folder or f'{WORK}/scenes/{s.id}'; s.save(folder)
        src = light.Scene.load(folder)
        if target is None: return src
        for k, v in src.desc.items():
            if k in ('id', 'kind'): continue
            cur = target.desc.get(k)
            if isinstance(cur, list) and isinstance(v, list): cur.extend(v)
            elif isinstance(cur, dict) and isinstance(v, dict): cur.update(v)
            elif v not in (None, False, [], {}) or k not in target.desc: target.desc[k] = v
        return target

    def preview(s, folder, **k):
        """Bake preview lighting with the built-in tracer and write a lit scene.bin."""
        from . import preview
        return preview.bake(s, folder, **k)


class Writer:
    """Converts authored parts to kit meshes, writing any textures they need."""
    def __init__(s, folder): s.folder, s.cache, s.used = folder, {}, set()

    def material(s, m):
        if m.key in s.cache: return s.cache[m.key]
        if m.kind == 'surface':
            r = (m.surface, dict(m.get('over') or {})); s.used.add(m.surface)
        elif m.mode == 'glass':
            r = ('prop', dict(kind='glass', color=r3(m.color, 3), roughness=m.rough, metalness=0, opacity=m.get('opacity', 0.18), cast=False, avg=r3(m.color, 3)))
        elif m.get('image'):
            from .bake import _image
            im = _image(m.get('image')); stem = 'tex/' + hashlib.md5(m.get('image').encode()).hexdigest()[:10]
            a = lin2srgb(im['c']); p = dict(color=r3(m.color, 3), roughness=m.rough, metalness=m.metal, map=f'../{stem}_a.webp', avg=r3(im['c'].reshape(-1, 3).mean(0) * m.color, 3))
            if 'a' in im: a = np.dstack([a, im['a']])
            if not os.path.exists(f'{s.folder}/{stem}_a.webp'): save_img(a, f'{s.folder}/{stem}_a.webp', 86)
            if 'n' in im and m.mode != 'unlit':
                if not os.path.exists(f'{s.folder}/{stem}_n.webp'): save_img(im['n'] * 0.5 + 0.5, f'{s.folder}/{stem}_n.webp', 88)
                p['normalMap'] = f'../{stem}_n.webp'
            if m.emit: p.update(emissive=[1, 1, 1], emissiveIntensity=m.emit, emissiveMap=p['map'])
            if m.mode != 'opaque': p['kind'] = m.mode
            if m.mode in ('cutout', 'foliage'): p.update(alphaTest=0.5, doubleSide=True)
            if m.mode == 'decal': p['opacity'] = m.get('opacity', 1.0)
            if m.get('two'): p['doubleSide'] = True
            if not m.cast or m.get('nocast'): p['cast'] = False
            if m.get('noemit'): p['emit'] = False
            if m.get('transmission'): p['transmission'] = m.get('transmission')
            r = ('prop', p)
        elif m.emit > 0:
            r = ('prop', dict(kind='emissive', color=r3(m.color, 3), roughness=0.5, metalness=0, emissive=r3(m.color, 3), emissiveIntensity=m.emit, cast=False))
            if m.get('noemit') or m.mode == 'flame': r[1]['emit'] = False
        elif m.get('flat'):
            r = ('prop', dict(color=r3(m.color, 3), roughness=m.rough, metalness=m.metal, avg=r3(m.color, 3)))
        else:
            sid = surfaces.nearest(m); s.used.add(sid)
            o = dict(recolor=r3(m.color, 3), rough=round(m.rough, 2))
            if m.get('wear') is not None: o['wear'] = m.get('wear')
            if m.get('two'): o['side'] = 'double'
            r = (sid, o)
        s.cache[m.key] = r; return r

    def mesh(s, parts):
        table, idx, P, N, UV, I, T, K, C = [], {}, [], [], [], [], [], [], []
        off = 0; anyk = any(p.mesh.K is not None for p in parts); anyc = any(p.mesh.C is not None for p in parts)
        for p in parts:
            g = p.mesh; mid, prm = s.material(p.mat); key = mid + json.dumps(prm, sort_keys=True)
            if key not in idx: idx[key] = len(table); table.append((mid, prm))
            n = len(g.P); P.append(g.P); N.append(g.N); I.append(g.I + off); T.append(np.full(len(g.I), idx[key])); off += n
            UV.append(np.c_[g.UV[:, 0], -g.UV[:, 1]] if mid != 'prop' else np.c_[g.UV[:, 0], 1 - g.UV[:, 1]])
            if anyk: K.append(g.K if g.K is not None else np.tile([0, 0, 0, 1.0], (n, 1)))
            if anyc: C.append(g.C[:, :3] if g.C is not None else np.ones((n, 3)))
        P, N, UV, I, T = map(np.concatenate, (P, N, UV, I, T))
        a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]; ok = np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-10
        bad = np.linalg.norm(N, axis=1) < 0.5; N[bad] = (0, 1, 0)
        I, T = I[ok], T[ok]; order = np.argsort(T, kind='stable'); I, T = I[order], T[order]
        cnt = np.bincount(T, minlength=len(table)); start = np.r_[0, np.cumsum(cnt)]
        groups = [dict(start=int(start[i]) * 3, count=int(c) * 3, material=table[i][0], params=table[i][1]) for i, c in enumerate(cnt) if c]
        return kitgeo.Mesh(P, I, nrm=N, uv=UV, groups=groups, mask=np.concatenate(K).astype(np.float32) if anyk else None,
                           col=np.concatenate(C).astype(np.float32) if anyc else None)

    def model(s, mdl, M):
        m = mdl.mesh.transformed(M); mats = []
        for i, (mid, p) in enumerate(m.materials):
            p = dict(p); k = p.pop('tex', None)
            if k is not None:
                t = mdl.tex[k]; files = t.save(os.path.join(s.folder, 'tex'), f'{mdl.id}{i or ""}')
                p.update({a: '../tex/' + f for a, f in files.items()}); p['avg'] = r3(t.avg(), 3)
            mats.append((mid, p))
        m.materials = mats; return m
