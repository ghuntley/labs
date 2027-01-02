"""python3 paint.py <work> <outdir> [names...]
Paints weathered PBR atlases from the baked buffers and writes packed meshes."""
import sys, os, json, glob, importlib
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
from palette import PAL
from pack import Pack, weld

ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def h3(i, j, k, s=0):
    x = (i.astype(np.int64) * 73856093) ^ (j.astype(np.int64) * 19349663) ^ (k.astype(np.int64) * 83492791) ^ (s * 2654435761)
    x = (x ^ (x >> 13)) * 1274126177; x ^= x >> 16
    return ((x & 0xffff) / 65535.0).astype(np.float32)


def noise(p, f, s=0):
    q = p * f + s * 17.31; i = np.floor(q); t = q - i; t = t * t * (3 - 2 * t); i = i.astype(np.int64)
    a = lambda x, y, z: h3(i[:, 0] + x, i[:, 1] + y, i[:, 2] + z, s)
    L = lambda u, v, w: u + (v - u) * w
    return L(L(L(a(0, 0, 0), a(1, 0, 0), t[:, 0]), L(a(0, 1, 0), a(1, 1, 0), t[:, 0]), t[:, 1]),
             L(L(a(0, 0, 1), a(1, 0, 1), t[:, 0]), L(a(0, 1, 1), a(1, 1, 1), t[:, 0]), t[:, 1]), t[:, 2])


def fbm(p, f, s=0, o=4):
    r, a, tot = 0, 1, 0
    for k in range(o): r = r + a * noise(p, f, s + k); tot += a; f *= 2.03; a *= 0.5
    return r / tot


def proj(p, n):
    ax = np.abs(n).argmax(1)
    u = np.where(ax == 0, p[:, 2], p[:, 0]); v = np.where(ax == 1, p[:, 2], p[:, 1])
    return u, v, ax


def panels(u, v, ax, cw, ch, seed=0):
    """Irregular rectangular panelling: distance to seam, id, local coords, size."""
    u = u + 100.37; v = v + 100.11
    ci, cj = np.floor(u / cw), np.floor(v / ch)
    lu, lv = u - ci * cw, v - cj * ch
    w, h = np.full_like(u, cw), np.full_like(u, ch)
    pid = h3(ci, cj, ax, seed)
    for d in range(2):
        r = (pid * 7.13 + d * 0.37) % 1; cut = 0.3 + 0.4 * ((pid * 13.7) % 1)
        horiz = r < 0.4; vert = (r >= 0.4) & (r < 0.75)
        c = np.where(horiz, w, h) * cut; l = np.where(horiz, lu, lv); on = horiz | vert; hi = l > c
        nl = np.where(hi, l - c, l); nw = np.where(hi, np.where(horiz, w, h) - c, c)
        lu = np.where(horiz, nl, lu); w = np.where(horiz, nw, w); lv = np.where(vert, nl, lv); h = np.where(vert, nw, h)
        pid = np.where(on, (pid * 31.7 + hi * 0.618 + 0.123) % 1, pid)
    d = np.minimum(np.minimum(lu, w - lu), np.minimum(lv, h - lv))
    return d, pid, lu, lv, w, h


def srgb(c):
    c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def paint(name, work, out, mod=None):
    g = np.load(f'{work}/{name}.npz'); meta = json.load(open(f'{work}/{name}.json')); cfg = meta['cfg']
    ids = g['id']; N = ids.shape[0]; mask = ids[..., 0] > 0.5
    mid = np.round(ids[..., 0][mask]).astype(int) - 1; part = np.round(ids[..., 1][mask]).astype(int); chunk = np.round(ids[..., 2][mask]).astype(int)
    p = g['gp'][mask] - 1000; n = g['gn'][mask] - 2; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
    # denoise AO inside islands
    def blur(a, s):
        w = ndimage.gaussian_filter(mask.astype(np.float32), s); return (ndimage.gaussian_filter(a * mask, s) / np.maximum(w, 1e-4))[mask]
    ao, ao2, edge = blur(g['ao'], 1.6), blur(g['ao2'], 1.0), blur(g['edge'], 0.7)
    V = g['V']; ext = float(np.ptp(V.reshape(-1, 3), 0).max())
    area = 0.5 * np.linalg.norm(np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]), axis=1).sum()
    tx = np.sqrt(area / mask.sum())
    sc = cfg.get('scale', 1.0)
    tab = [PAL[m] for m in meta['mats']]
    alb = np.array([t[0] for t in tab], np.float32)[mid]; rough = np.array([t[1] for t in tab], np.float32)[mid]
    metal = np.array([t[2] for t in tab], np.float32)[mid]; wear = np.array([t[4] for t in tab], np.float32)[mid]
    kinds = np.array([t[3] for t in tab])[mid]
    K = lambda k: kinds == k
    H = np.zeros(len(p), np.float32); glow = np.zeros(len(p), np.float32)
    u, v, ax = proj(p, n)
    if mod and hasattr(mod, 'proj_' + name): u, v, ax = mod.__dict__['proj_' + name](p, n, u, v, ax, part)
    f0 = 1.5 / sc
    big = fbm(p, f0 * 0.6, 1, 3); fine = fbm(p, min(f0 * 12, 0.25 / tx), 7, 3); mid_n = fbm(p, f0 * 3, 13, 3)
    lw = max(tx * 1.2, 0.006 * sc)
    cr = h3(chunk, chunk * 3, part, 5)

    # ---- hard panels
    s = K('panel')
    if s.any():
        cw, ch = cfg.get('cell', (1.4, 1.0))
        d, pid, lu, lv, w, h = panels(u[s], v[s], ax[s], cw * sc, ch * sc, 3)
        line = 1 - ss(lw * 0.5, lw * 1.5, d)
        r2 = (pid * 91.7) % 1; r3 = (pid * 57.3) % 1
        bigp = np.minimum(w, h) > 0.35 * sc
        hatch = (1 - ss(lw * 0.4, lw * 1.2, np.abs(d - 0.08 * sc))) * ((r2 < 0.2) & bigp)
        vent = ((r2 > 0.92) & bigp & (d > 0.1 * sc)) * (np.sin(lv / max(0.05 * sc, tx * 4) * 6.283) > 0)
        pitch = max(0.1 * sc, tx * 6)
        along = np.where(np.minimum(lu, w - lu) < np.minimum(lv, h - lv), lv, lu)
        riv = (1 - ss(0.08, 0.16, np.hypot((along / pitch) % 1 - 0.5, (d - 0.04 * sc) / pitch))) * (r3 < 0.4)
        tone = 0.93 + 0.12 * ((pid * 23.1) % 1)
        alb[s] *= (tone * (1 - 0.6 * line) * (1 - 0.4 * hatch) * (1 - 0.75 * vent) * (1 - 0.25 * riv))[:, None]
        rough[s] += (((pid * 41.3) % 1) - 0.5) * 0.12
        H[s] = -line - 0.6 * hatch - vent + 0.5 * riv
    s = K('plain') | K('panel') | K('hazard')
    alb[s] *= (0.95 + 0.1 * cr[s])[:, None]
    s = K('hazard'); st = ((u[s] + v[s]) / (0.2 * sc)) % 1 < 0.5; alb[s] = np.where(st[:, None], alb[s], 0.03)
    s = K('brushed')
    if s.any():
        b = noise(p[s] * [1, 40, 1], 6 / sc, 3); alb[s] *= (0.9 + 0.2 * b)[:, None]; rough[s] += (b - 0.5) * 0.15 + (mid_n[s] - 0.5) * 0.2
    s = K('foil')
    if s.any():
        q = p[s]; c1 = np.abs(noise(q, 9 / sc, 21) - 0.5) * 2; c2 = np.abs(noise(q, 23 / sc, 22) - 0.5) * 2; c3 = noise(q, 4 / sc, 23)
        hh = c1 * 0.6 + c2 * 0.4
        alb[s] *= (0.65 + 0.6 * hh)[:, None]; rough[s] = 0.18 + 0.3 * c3; H[s] = hh * 3
    s = K('weave')
    if s.any():
        k = max(0.012 * sc, tx * 3); wv = (np.floor(u[s] / k) + np.floor(v[s] / k)) % 2; alb[s] *= (0.8 + 0.5 * wv)[:, None]; H[s] = wv * 0.3
    s = K('tread')
    if s.any(): H[s] = fine[s] * 2; alb[s] *= (0.8 + 0.5 * fine[s])[:, None]
    s = K('canvas')
    if s.any():
        cw = cfg.get('seam', 1.6) * sc
        d, pid, lu, lv, w, h = panels(u[s], v[s], ax[s], cw, cw * 1.3, 9)
        seam = 1 - ss(0.02 * sc, 0.02 * sc + lw * 2, d)
        wr = fbm(p[s] * [1, 0.5, 1], 5 / sc, 31, 3); wr2 = np.abs(noise(p[s] * [1, 0.35, 1], 7 / sc, 33) - 0.5)
        alb[s] *= ((0.95 + 0.08 * pid) * (1 - 0.25 * seam) * (0.9 + 0.2 * wr))[:, None]
        H[s] = seam * 1.5 + wr * 6 - wr2 * 4
    s = K('cloth')
    if s.any():
        wr = fbm(p[s] * [0.6, 1.6, 0.6], 14 / sc * cfg.get('clothf', 1), 41, 3)
        alb[s] *= (0.85 + 0.3 * wr)[:, None]; H[s] = wr * 8
    s = K('solar')
    if s.any():
        k = max(cfg.get('cellsz', 0.16) * sc, tx * 6)
        a, b = (u[s] / k) % 1, (v[s] / k) % 1; cid = h3(np.floor(u[s] / k), np.floor(v[s] / k), ax[s], 4)
        e = np.minimum(np.minimum(a, 1 - a), np.minimum(b, 1 - b)); corner = (np.abs(a - .5) + np.abs(b - .5)) > 0.86
        gap = (e < max(0.04, tx / k)) | corner
        c = alb[s] * (0.7 + 0.8 * cid)[:, None]; c[:, 2] *= 0.8 + 0.5 * ((cid * 7) % 1)
        alb[s] = np.where(gap[:, None], [0.25, 0.25, 0.26], c); H[s] = gap * -0.5
    s = K('fins')
    if s.any():
        k = max(0.25 * sc, tx * 5); f = np.abs(((u[s] + v[s] * 0) / k) % 1 - 0.5) * 2; alb[s] *= (0.8 + 0.2 * f)[:, None]; H[s] = f * 2
    s = K('grate')
    if s.any():
        k = max(0.06 * sc, tx * 4); a, b = (u[s] / k) % 1, (v[s] / k) % 1; hole = (a > .3) & (b > .3)
        alb[s] *= np.where(hole, 0.35, 1.0)[:, None]; H[s] = hole * -1.0
    s = K('wood')
    if s.any():
        gr = noise(p[s] * [1, 30, 30], 3, 51) * 0.6 + noise(p[s] * [2, 90, 90], 3, 52) * 0.4; alb[s] *= (0.7 + 0.6 * gr)[:, None]
    s = K('soil')
    if s.any(): alb[s] *= (0.6 + 0.8 * fine[s])[:, None]; H[s] = fine[s] * 6
    s = K('leaf')
    if s.any(): alb[s] *= (0.7 + 0.6 * cr[s] * 0.5 + 0.4 * mid_n[s])[:, None]
    s = K('glow'); glow[s] = 1
    s = K('screen')
    if s.any():
        # per-chunk local frame for fake UI
        base = alb[s].copy(); uu, vv, cc = u[s], v[s], chunk[s]
        o = np.zeros_like(base) + base * 0.08
        for c in np.unique(cc):
            m = cc == c; a = (uu[m] - uu[m].min()) / (np.ptp(uu[m]) + 1e-6); b = (vv[m] - vv[m].min()) / (np.ptp(vv[m]) + 1e-6)
            rng = np.random.default_rng(int(c)); col = base[m][0]
            img = np.zeros((m.sum(), 3), np.float32) + col * 0.06
            img[(b > 0.88)] = col * 0.7
            for r in range(9):
                y = 0.8 - r * 0.08; L = rng.uniform(0.1, 0.45)
                img[(np.abs(b - y) < 0.018) & (a > 0.05) & (a < 0.05 + L)] = col * rng.uniform(0.5, 1.2) + 0.1
            ph = rng.uniform(0, 6)
            box = (a > 0.55) & (a < 0.95) & (b > 0.1) & (b < 0.8)
            img[box] = col * 0.15
            img[box & (np.abs(b - (0.45 + 0.2 * np.sin(a * 25 + ph))) < 0.025)] = [0.3, 1.0, 0.5]
            o[m] = img
        alb[s] = o; glow[s] = 1

    ctx = dict(p=p, n=n, u=u, v=v, alb=alb, rough=rough, metal=metal, H=H, kinds=kinds, part=part, mid=mid, mats=meta['mats'], parts=list(meta['parts']), glow=glow, wear=wear)
    if mod and hasattr(mod, 'decal_' + name): mod.__dict__['decal_' + name](ctx)

    hard = ~(K('glow') | K('screen') | K('glass') | K('leaf'))
    # ---- edge wear and grime
    wk = cfg.get('wear', 1.0)
    cvx = ss(0.985, 0.9, edge) * ss(0.55, 0.85, ao2)
    chip = ss(0.45, 0.7, cvx * (0.4 + 1.2 * fine)) * wear * wk * (metal < 0.5)
    alb = alb * (1 - chip[:, None] * 0.7) + np.array([0.32, 0.31, 0.30], np.float32) * chip[:, None] * 0.7
    metal = np.maximum(metal, chip * 0.8); rough = rough * (1 - chip) + 0.4 * chip
    grime = np.clip((1 - ao2) * 1.3 + (1 - ao) * 0.5, 0, 1) * (0.5 + mid_n) * cfg.get('grime', 0.6) * hard
    alb *= (1 - 0.45 * np.clip(grime, 0, 1))[:, None]
    alb[hard] *= (0.9 + 0.2 * big[hard] + 0.08 * (fine[hard] - 0.5))[:, None]
    rough[hard] += (mid_n[hard] - 0.5) * 0.16 + grime[hard] * 0.15
    # vertical streaks
    if cfg.get('streak', 0.5) and hard.any():
        stk = ss(0.55, 0.8, fbm(p * [8, 0.6, 8], 1.5 / sc, 61, 3)) * (np.abs(n[:, 1]) < 0.5) * hard * cfg.get('streak', 0.5)
        alb *= (1 - 0.25 * stk)[:, None]
    # ---- Martian dust
    dust = cfg.get('dust', 0.0)
    if dust:
        dh = cfg.get('dusth', 1.5)
        low = ss(dh, 0, p[:, 1] + (mid_n - 0.5) * dh * 0.8)
        up = ss(0.3, 0.95, n[:, 1]) * ss(0.35, 0.7, big * 0.6 + mid_n * 0.5)
        cav = ss(0.8, 0.4, ao2) * 0.6
        dm = np.clip((low * 0.9 + up * 0.55 + cav + ss(0.55, 0.8, fine) * 0.15) * dust, 0, 0.92)
        dm *= np.where(K('glow') | K('screen'), 0, np.where(K('solar') | K('glass'), 0.35, 1))
        dc = np.array([0.36, 0.17, 0.085], np.float32) * (0.8 + 0.4 * fine)[:, None]
        alb = alb * (1 - dm[:, None]) + dc * dm[:, None]; rough = rough * (1 - dm) + 0.92 * dm; metal = metal * (1 - dm); H = H * (1 - dm * 0.7)

    occ = np.clip(ao * 0.65 + ao2 * 0.35, 0, 1) ** cfg.get('aog', 1.0)
    occ = np.where(glow > 0, 1, 0.08 + 0.92 * occ)

    # ---- dilate and save
    _, (iy, ix) = ndimage.distance_transform_edt(~mask, return_indices=True)
    def img(vals):
        vals = np.asarray(vals, np.float32)
        if vals.ndim == 1: vals = vals[:, None]
        a = np.zeros((N, N, vals.shape[1]), np.float32); a[mask] = vals; return a[iy, ix]
    def save(a, suffix, q, half=False):
        im = Image.fromarray((np.clip(a[::-1], 0, 1) * 255 + 0.5).astype(np.uint8))
        if half: im = im.resize((N // 2, N // 2), Image.LANCZOS)
        im.save(f'{out}/{name}{suffix}.webp', quality=q, method=5)
    save(img(srgb(alb)), '', cfg.get('q', 82))
    save(img(np.column_stack([occ, np.clip(rough, 0.04, 1), np.clip(metal, 0, 1)])), '_m', 80, half=N >= 2048 and not cfg.get('fullm'))
    has_n = cfg.get('normal', True)
    if has_n:
        Hm = np.zeros((N, N), np.float32); Hm[mask] = H
        idm = np.where(mask, ids[..., 0] * 5000 + ids[..., 2], -1)
        def grad(axis):
            a, b = np.roll(Hm, -1, axis), np.roll(Hm, 1, axis)
            ok = (np.roll(idm, -1, axis) == idm) & (np.roll(idm, 1, axis) == idm)
            return np.where(ok, (a - b) * 0.5, 0)
        k = cfg.get('bump', 0.8)
        gx, gy = grad(1) * k, grad(0) * k
        nm = np.stack([-gx, -gy, np.ones_like(gx)], -1); nm /= np.linalg.norm(nm, axis=-1, keepdims=True)
        save(nm[iy, ix] * 0.5 + 0.5, '_n', 80)

    # ---- mesh
    UV = g['UV']; Nn = g['N']; P = g['part']
    gl = np.zeros(len(V), np.float32)
    if glow.any():
        _, j = cKDTree(np.argwhere(mask)[:, ::-1] + .5).query(UV.mean(1) * N); gl = glow[j]
    names = list(meta['parts'])
    if mod and hasattr(mod, 'pack_' + name): return mod.__dict__['pack_' + name](V, Nn, UV, P, names, gl, f'{out}/{name}.bin')
    pk = Pack(marks=meta['marks'], normal=bool(has_n), parts=[])
    for i, (pn, piv) in enumerate(meta['parts'].items()):
        s = P == i
        if not s.any(): continue
        pv = np.array(piv, np.float32)
        pos = (V[s] - pv).reshape(-1, 3); nr = Nn[s].reshape(-1, 3); uv = UV[s].reshape(-1, 2)
        first, idx = weld(pos, nr, uv); ex = {}
        if gl[s].any(): ex['g'] = ((np.repeat(gl[s], 3)[first] * 255).astype(np.uint8), 'u1')
        e = pk.mesh(f'm{i}', pos[first], nr[first], uv[first], idx, ex); e.update(name=pn, at=[round(float(c), 4) for c in pv]); pk.meta['parts'].append(e)
    pk.save(f'{out}/{name}.bin')


if __name__ == '__main__':
    work, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
    mod = importlib.import_module('decals') if os.path.exists(os.path.join(os.path.dirname(__file__), 'decals.py')) else None
    for n in sys.argv[3:] or [os.path.basename(f)[:-5] for f in sorted(glob.glob(f'{work}/*.json'))]: paint(n, work, out, mod)
