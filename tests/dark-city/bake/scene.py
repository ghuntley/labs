"""Turns a captured set into something the tracer understands."""
import json, math, os
import numpy as np
from scipy.spatial import cKDTree
from tracer import Tracer, light, LUM, T_TWO, T_NOSHADOW, T_EMITX, T_NOVIS, L_POS, L_COL, L_RANGE, L_DIR, L_RAD, L_NEAR, L_GROUP, L_LEAK, L_BOUNCE

DEFAULTS = dict(
    bounces=4,
    albedo=0.32,        # mean reflectance the transport albedo is drawn toward; the sets' own is very dark
    albedo_pull=0.75,   # how far toward it
    albedo_sat=0.8,     # saturation kept in bounced colour
    metal_k=0.55,       # share of a metal's colour that bounces
    emit=0.6,           # weight of glowing surfaces
    emit_near=1.2,      # glowing surfaces this close to a lamp are that lamp's fixture
    clamp=12.0,
    radius=0.10,        # source size for soft shadows, metres
    radius_k=0.025,     # plus this share of the lamp's range
    clear=0.30,         # fixtures within this distance of a lamp do not shade it
    back=0.0,
)


def load(d):
    m = json.load(open(os.path.join(d, 'scene.json')))
    P = np.fromfile(os.path.join(d, 'pos.f32'), np.float32).reshape(-1, 3, 3)
    A = np.fromfile(os.path.join(d, 'attr.f32'), np.float32).reshape(-1, 8)
    I = np.fromfile(os.path.join(d, 'mesh.u32'), np.uint32).astype(np.int64)
    return m, P, A, I


def geom(P):
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); a = np.linalg.norm(n, axis=1)
    return n / np.maximum(a, 1e-12)[:, None], a / 2, P.mean(1)


def box_tris(x, y, z, w, h, d, yaw):
    c, s = math.cos(yaw), math.sin(yaw)
    V = np.array([[sx * w / 2, sy * h, sz * d / 2] for sy in (0, 1) for sz in (-1, 1) for sx in (-1, 1)], np.float32)
    V = np.c_[V[:, 0] * c + V[:, 2] * s + x, V[:, 1] + y, -V[:, 0] * s + V[:, 2] * c + z]
    F = [(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)]
    T = V[np.array(F)]
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ctr = V.mean(0)
    flip = ((T.mean(1) - ctr) * n).sum(1) < 0
    T[flip] = T[flip][:, [0, 2, 1]]
    return T.astype(np.float32)


def lamp_record(l, gain, o, scale=1.0):
    c = np.array(l['c'], np.float32) * l['i'] * gain
    rng = l['range']
    rad = o['radius'] * scale + o['radius_k'] * min(rng, 40)
    near = l['near'] if l.get('near') is not None else (l['through'] + 0.15 if l.get('through') else o['clear'] * scale)
    if l.get('through'): rad = min(rad, 0.12 * scale)
    return light(1 if l['spot'] else 0, l['p'], c, rng, l['d'], rad, l.get('cos', -2), l.get('cosIn', 1), near, l.get('group', 0),
                 l.get('gobo', (0, 0, 0, 0)), l.get('leak', 0), l.get('bounce', 1))


class Scene:
    def __init__(s, d, o=None, lamps=None, groups=1):
        s.o = o = {**DEFAULTS, **(o or {})}
        s.dir = d
        s.m, P, A, I = load(d); m = s.m
        s.inside = bool(m['interior'])
        b = np.array(m['bounds'], np.float32); s.bounds = b
        ext = b[3:] - b[:3]
        s.scale = float(np.clip(max(ext[0], ext[2]) / 14, 1, 4)) if s.inside else 3.0
        M = m['meshes']
        n, area, ctr = geom(P)
        keep = (A[:, 3] > 0.03) & (area > 1e-7) & np.isfinite(P).all((1, 2))
        P, A, I, n, area, ctr = P[keep], A[keep], I[keep], n[keep], area[keep], ctr[keep]
        per = lambda f: np.array([f(q) for q in M] + [False])[I]
        glow = per(lambda q: q['kind'] == 'glow'); two = per(lambda q: q['two']); nos = per(lambda q: q['noshadow'])
        cut = per(lambda q: q['cut'] or q['kind'] == 'clear' or (bool(q['ext']) and not q['ext'].startswith('props'))); moving = per(lambda q: q['moving']); clutter = per(lambda q: q['clutter'])
        nocast = per(lambda q: not q['cast'])
        s.lamps = [dict(l) for l in (lamps if lamps is not None else m['lamps']) if l['i'] > 0]
        gain = m.get('gain') or 1
        s.L = np.array([lamp_record(l, gain, o, s.scale) for l in s.lamps], np.float32).reshape(-1, 28)

        # transport albedo
        alb = np.clip(A[:, :3], 0, 1); met = np.clip(A[:, 7], 0, 1)[:, None]
        alb = alb * (1 - met * (1 - o['metal_k']))
        inb = ((ctr > b[:3] - 0.5) & (ctr < b[3:] + 0.5)).all(1)
        w = area * (~glow) * (inb if inb.any() else 1)
        mean = float((alb @ LUM * w).sum() / max(w.sum(), 1e-6)); s.mean_albedo = mean
        target = mean + (o['albedo'] - mean) * o['albedo_pull'] if mean < o['albedo'] else mean
        # a gamma lift keeps the order of light and dark while raising the mean
        g = np.clip(math.log(max(target, 1e-3)) / math.log(max(min(mean, 0.95), 1e-3)), 0.35, 1.0)
        l0 = np.maximum(alb @ LUM, 1e-4)[:, None]; l1 = np.minimum(l0 ** g, 0.85)
        chroma = np.clip(alb / l0, 0, 4); chroma = 1 + (chroma - 1) * o['albedo_sat']
        talb = np.clip(chroma * l1, 0, 0.9)
        s.albedo_raw = alb

        # emission
        em = np.maximum(A[:, 4:7], 0) * o['emit']
        em[~inb & s.inside] *= 0.3
        if len(s.L):
            dist, _ = cKDTree(s.L[:, L_POS]).query(ctr)
            em[dist < o['emit_near'] * s.scale] *= 0.15
        em[np.maximum.reduce(em, 1) < 0.02] = 0

        cover = np.where(cut, np.clip(A[:, 3], 0, 1), 1.0); cover[cover > 0.9] = 1.0
        flags = np.where(two | cut, T_TWO, 0)
        flags = np.where(glow | nos, flags | T_NOSHADOW, flags)
        marea = np.bincount(I, area, len(M) + 1)[I]
        small = nocast & (marea < 2.0 * s.scale ** 2)
        flags = np.where(moving | clutter | (small & ~glow), flags | T_NOVIS, flags)
        T = np.zeros((len(P), 10), np.float32); T[:, :3] = talb; T[:, 3:6] = em; T[:, 6] = cover; T[:, 7] = flags
        T[glow, :3] = 0.02
        recv = ~(glow | moving | clutter | small | (cover < 0.6)) & per(lambda q: not q.get('mirror'))

        extra = []
        s.emitters, eg = s.cluster_emitters(ctr, n, area, em, (flags & T_TWO) > 0)
        T[eg, 7] = T[eg, 7].astype(int) | T_EMITX
        drop = glow  # unlit glow is carried by the emitters alone and must not block rays
        for c in m.get('city', []):
            if abs(c[0] - (b[0] + b[3]) / 2) < 120 and abs(c[2] - (b[2] + b[5]) / 2) < 120: extra.append(box_tris(*c[:7]))
        k = ~drop
        P, T, recv, n, area, ctr, I = P[k], T[k], recv[k], n[k], area[k], ctr[k], I[k]
        if extra:
            E = np.concatenate(extra); ET = np.zeros((len(E), 10), np.float32); ET[:, :3] = 0.25; ET[:, 6] = 1
            en, ea, ec = geom(E)
            P = np.concatenate([P, E]); T = np.concatenate([T, ET]); recv = np.concatenate([recv, np.zeros(len(E), bool)])
            n = np.concatenate([n, en]); area = np.concatenate([area, ea]); ctr = np.concatenate([ctr, ec]); I = np.concatenate([I, np.full(len(E), -1)])
        s.P, s.T, s.recv, s.n, s.area, s.ctr, s.I = P, T, recv, n, area, ctr, I
        s.tr = Tracer(P, T)
        s.groups = groups
        s.configure()

    def cluster_emitters(s, ctr, n, area, em, two):
        """Gathers glowing triangles into area lights that can be sampled directly."""
        flux = (em @ LUM) * area * np.pi
        idx = np.nonzero(flux > 1e-5)[0]; used = np.zeros(len(ctr), bool)
        if not len(idx): return np.zeros((0, 28), np.float32), used
        cell = 1.5 * s.scale
        for _ in range(6):
            ax = np.argmax(np.abs(n[idx]), 1); sg = (n[idx, ax] < 0).astype(int)
            key = np.c_[np.floor(ctr[idx] / cell).astype(int), ax * 2 + sg]
            _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
            if inv.max() < 160: break
            cell *= 1.5
        K = inv.max() + 1; f = flux[idx]
        tot = np.bincount(inv, f, K)
        order = np.argsort(-tot); total = tot.sum()
        out = []
        for k in order[:96]:
            if tot[k] < total * 0.002: break
            sel = idx[inv == k]; w = flux[sel]; W = w.sum()
            c = (ctr[sel] * w[:, None]).sum(0) / W
            nn = (n[sel] * w[:, None]).sum(0) / W; coh = np.linalg.norm(nn)
            col = (em[sel] * area[sel, None]).sum(0)  # intensity along the normal = radiance * area
            spread = np.sqrt((((ctr[sel] - c) ** 2).sum(1) * w).sum() / W + area[sel].sum() / 12)
            peak = float(col @ LUM)
            rng = float(np.clip(math.sqrt(peak / 0.01), 1.5, 12 * s.scale))
            if coh > 0.6:
                d = nn / coh; t = np.cross(d, [0, 1, 0] if abs(d[1]) < 0.9 else [1, 0, 0]); t /= np.linalg.norm(t); bt = np.cross(d, t)
                rel = ctr[sel] - c; su = max(0.03, np.abs(rel @ t).max()); sv = max(0.03, np.abs(rel @ bt).max())
                out.append(light(2, c + d * 0.03, col * coh, rng, d, max(spread, 0.1), near=0.05, gobo=(2 if two[sel].any() else 0, 0, 0, 0), u=t * su * 0.8, v=bt * sv * 0.8))
            else:
                r = max(spread, 0.05)
                out.append(light(2, c, col * 0.25, rng, (0, 1, 0), r, near=r + 0.05, gobo=(4, 0, 0, 0), u=(r * 0.5, 0, 0), v=(0, 0, r * 0.5)))
            used[sel] = True
        return np.array(out, np.float32).reshape(-1, 28), used

    def configure(s, groups=None):
        o = s.o; m = s.m
        if groups: s.groups = groups
        s.tr.opts(o['bounces'], o['clamp'] * o.get('clamp_k', 1), 1.0, m['fall'][1], m['fall'][0], o['back'], s.groups)
        b = s.bounds; pad = 8 * s.scale
        s.tr.lights(np.concatenate([s.L, s.emitters]), [*(b[:3] - pad), *(b[3:] + pad)], 2.0 * s.scale)
        if m.get('sun'): s.tr.sun(m['sun']['dir'], m['sun']['c'], 0.015, o.get('sun_group', 0))
        sky = m.get('sky')
        if sky and (not s.inside or o.get('sky_in')):
            s.tr.sky(np.array(sky['data'], np.float32).reshape(sky['h'], sky['w'], 3) * o.get('sky_k', 1.0), o.get('sky_group', 0))
