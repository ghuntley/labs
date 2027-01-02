#!/usr/bin/env python3
"""Path traces a captured set into a world-space light volume.

  trace.py <capture dir> <out.bin> [--spp 256] [--cells 60000] [--cell m] [--heroes 8] [--preview out.png]

The volume holds, per cell, the mean irradiance arriving from every side and the direction it leans from,
how much lamp light reaches the cell, how open it is, and masks for the few strongest lamps, whose direct
light the renderer works out per pixel. Layout is read by games/spaceballs/js/gfx/gi.js.
"""
import argparse, ctypes as C, json, math, os, struct, sys, time, zlib
import numpy as np

HOME = os.environ.get('BAKE_HOME', '/tmp/sb-bake')
LUM = np.array([.2126, .7152, .0722], np.float32)


def lib():
    L = C.CDLL(os.path.join(HOME, 'libbake.so'))
    P, I, F = C.c_void_p, C.c_int, C.c_float
    sig = {'new': (P, [I, P, P, P, I, P, P, I, P]), 'free': (None, [P]), 'sun': (None, [P, P, P, F]), 'sky': (None, [P, I, I, P]),
           'opts': (None, [P, I, F, F, P]), 'lights': (None, [P, I, P, P, F]), 'probes': (None, [P, I, P, I, I, I, I, P]),
           'place': (None, [P, I, P, F, P]), 'apart': (None, [P, I, P]), 'mask': (None, [P, I, P, I, P, I, P]),
           'view': (None, [P, P, P, F, I, I, I, P]), 'cast': (None, [P, I, P, P, F, P])}
    for k, (r, a) in sig.items(): f = getattr(L, 'bk_' + k); f.restype = r; f.argtypes = a
    return L


_hold = []
def ptr(a, t=np.float32):
    a = np.ascontiguousarray(a, t); _hold.append(a); del _hold[:-24]; return a.ctypes.data


def unit(v): v = np.asarray(v, np.float64); return v / (np.linalg.norm(v) + 1e-12)


def lamp(l, gain=1.0):
    """One record for bake.cpp."""
    p = np.array(l['pos'], float); to = np.array(l['to'], float) if l.get('to') else None
    c = np.array(l['color'], float) * gain
    stage = l.get('kind') == 'stage'
    r = np.zeros(24, np.float32)
    size = max(l.get('size') or (0.25 if stage else 0.2), 0.08)
    if to is not None and np.linalg.norm(to - p) > 0.02:
        r[0] = 3; r[1:4] = (p + to) / 2; r[12:15] = (to - p) / 2
    else: r[1:4] = p
    r[4:7] = c; r[7] = l['range']; r[11] = size
    r[8:11] = (0, -1, 0); r[15] = -2
    if l.get('dir'):
        r[8:11] = unit(l['dir']); co = math.cos(math.radians(min(170, l.get('cone') or (120 if stage else 90)) / 2)); r[15] = co; r[19] = co + (1 - co) * (0.6 if stage else 0.5)
    r[20] = 16 if stage else 8
    r[22] = l.get('clear', (max(0.25, min(size, 0.8)) if l.get('dir') or l.get('size') else 0.35) if stage else 0.25)
    r[23] = l.get('fall', 0.15) if stage else 1.6
    return r


def reach_of(r, G):
    """Unshadowed falloff of a game lamp at points G, and unit directions toward it."""
    c = r[1:4].astype(np.float64); u = r[12:15].astype(np.float64); u2 = u @ u
    q = c + np.clip(((G - c) @ u) / u2, -1, 1)[:, None] * u if r[0] == 3 and u2 > 0 else c
    d = q - G; d2 = (d ** 2).sum(1); r2 = r[7] ** 2; dist = np.sqrt(d2); d = d / np.maximum(dist, 1e-4)[:, None]
    if int(r[20]) & 16: k = np.clip(1 - d2 / r2, 0, 1); w = k * k / (1 + d2 * r[23])
    else: t = np.clip(1 - (d2 / r2) ** 2, 0, 1); w = t * t / np.maximum(dist, max(r[11], 0.3)) ** 1.6
    if r[15] > -1.5:
        t = np.clip((-(d @ r[8:11]) - r[15]) / (r[19] - r[15]), 0, 1); w = w * t * t * (3 - 2 * t)
    return w, d


def rect_lamp(l, gain=1.0):
    u, v = np.array(l['rect'][0], float), np.array(l['rect'][1], float)
    d = unit(l['dir']) if l.get('dir') else unit(np.cross(u, v))
    A = 4 * np.linalg.norm(np.cross(u, v))
    r = np.zeros(24, np.float32); r[0] = 2; r[1:4] = l['pos']; r[4:7] = np.array(l['color']) * gain / max(A, 1e-3); r[7] = l['range']
    r[8:11] = d; r[12:15] = u; r[16:19] = v
    return r


def emitters(P, T, lights, cell=1.2, gain=1.0, most=160):
    """Glowing triangles gathered into small sources, so that they are sampled without noise."""
    E = T[:, 3:6]; on = E.max(1) > 0.05
    if not on.any(): return []
    tri = P.reshape(-1, 3, 3)[on]; E = E[on]
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); a = np.linalg.norm(n, axis=1) / 2
    m = tri.mean(1); nn = n / (2 * a[:, None] + 1e-12)
    ax = np.argmax(np.abs(nn), 1); side = ax * 2 + (nn[np.arange(len(nn)), ax] < 0)
    key = np.concatenate([np.floor(m / cell).astype(np.int64), side[:, None]], 1)
    _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); K = inv.max() + 1
    w = a * (E @ LUM) + 1e-9
    acc = lambda x: np.stack([np.bincount(inv, x[:, i], K) for i in range(x.shape[1])], 1)
    W = np.bincount(inv, w, K); A = np.bincount(inv, a, K)
    pos = acc(m * w[:, None]) / W[:, None]; nor = acc(n * 0.5); flux = acc(E * a[:, None])  # intensity along the normal = radiance * area
    var = acc((m ** 2) * w[:, None]) / W[:, None] - pos ** 2
    out = []
    near = [np.array(l['pos']) for l in lights]
    for i in np.argsort(-W)[:most]:
        if W[i] * gain < 0.02: break
        d = unit(nor[i]); rad = float(np.clip(math.sqrt(max(var[i].sum(), 0)) + 0.05, 0.08, 0.6))
        # a declared lamp beside a glowing panel already stands for it
        k = gain * (0.25 if any(np.linalg.norm(q - pos[i]) < 1.5 for q in near) else 1.0)
        c = flux[i] * k; peak = float(c.max())
        r = np.zeros(24, np.float32); r[0] = 1; r[1:4] = pos[i] + d * 0.08; r[4:7] = c; r[7] = float(np.clip(math.sqrt(peak / 0.01), 1.5, 14))
        r[8:11] = d; r[11] = rad; r[15] = 0.05; r[19] = 1.0; r[22] = 0.1; r[23] = 0.3
        out.append(r)
    return out


def blur(v, ok, n=1):
    """Separable [1 2 1] smoothing over valid cells only."""
    w0 = ok.astype(np.float32)[..., None]
    for _ in range(n):
        s = v * w0; w = w0.copy()
        for ax in range(3):
            def sh(x, d):
                y = np.roll(x, d, ax); idx = [slice(None)] * 4; idx[ax] = 0 if d == 1 else -1; y[tuple(idx)] = 0; return y
            s = 2 * s + sh(s, 1) + sh(s, -1); w = 2 * w + sh(w, 1) + sh(w, -1)
        v = np.where(w > 0, s / np.maximum(w, 1e-9), v)
    return v


def fill(v, ok):
    """Spread valid values into the cells that had none."""
    v = v.copy(); ok = ok.copy(); v[~ok] = 0
    for _ in range(200):
        if ok.all() or not ok.any(): break
        w0 = ok.astype(np.float32)[..., None]; s = np.zeros_like(v); w = np.zeros_like(w0)
        for ax in range(3):
            for d in (1, -1):
                a = np.roll(v * w0, d, ax); b = np.roll(w0, d, ax); idx = [slice(None)] * 4; idx[ax] = 0 if d == 1 else -1
                a[tuple(idx)] = 0; b[tuple(idx)] = 0; s += a; w += b
        new = (~ok) & (w[..., 0] > 0); v[new] = s[new] / w[new]; ok |= new
    return v


def save(path, meta, blobs):
    buf = bytearray()
    for k, a in blobs.items():
        a = np.ascontiguousarray(a); buf += b'\0' * (-len(buf) % 4); meta[k] = [len(buf), a.nbytes]; buf += a.tobytes()
    j = json.dumps(meta, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    open(path, 'wb').write(zlib.compress(b'SBX1' + struct.pack('<I', len(j)) + j + bytes(buf), 9))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--spp', type=int, default=256); ap.add_argument('--cells', type=int, default=60000); ap.add_argument('--cell', type=float, default=0)
    ap.add_argument('--heroes', type=int, default=8); ap.add_argument('--preview'); ap.add_argument('--opts', default='{}'); ap.add_argument('--refit', type=float)
    A = ap.parse_args(); t0 = time.time()
    if A.refit:  # store the measured level in a finished bake
        raw = zlib.decompress(open(A.out, 'rb').read()); n = struct.unpack('<I', raw[4:8])[0]
        meta = json.loads(raw[8:8 + n]); meta['fit'] = round(A.refit, 3)
        j = json.dumps(meta, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
        open(A.out, 'wb').write(zlib.compress(b'SBX1' + struct.pack('<I', len(j)) + j + raw[8 + n:], 9)); return
    M = json.load(open(f'{A.src}/meta.json')); O = {**M.get('opts', {}), **json.loads(A.opts)}
    rd = lambda n, k: np.fromfile(f'{A.src}/{n}.f32', np.float32).reshape(-1, k)
    P, N, T = rd('P', 3), rd('N', 3), rd('T', 9)
    inside = M['inside']

    # ---- scene
    if inside:
        # dark finishes return little light; lift what bounces toward what a dressed stage returns
        tri = P.reshape(-1, 3, 3); area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1) / 2
        avg = float((T[:, :3] @ LUM * area).sum() / max(area.sum(), 1e-6))
        T = T.copy(); T[:, :3] *= O.get('albedo', float(np.clip(0.25 / max(avg, 0.02), 1, 1.8)))
    q = np.round(np.concatenate([T[:, :3] * 40, T[:, 6:7] * 4, T[:, 7:8], T[:, 8:9] * 10], 1)).astype(np.int32)
    uq, mi = np.unique(q, axis=0, return_inverse=True); mi = mi.ravel()
    mats = np.zeros((len(uq), 12), np.float32)
    mats[:, :3] = np.clip(uq[:, :3] / 40, 0.02, 0.85); mats[:, 3] = -1; mats[:, 7] = (uq[:, 4].astype(int) & 1); mats[:, 8] = uq[:, 5] / 10; mats[:, 9] = .5; mats[:, 10] = uq[:, 3] / 4
    L = lib(); nt = len(T)
    h = L.bk_new(len(P), ptr(P), ptr(N), ptr(np.zeros((len(P), 2))), nt, ptr(np.arange(nt * 3), np.int32), ptr(mi, np.int32), len(mats), ptr(mats))

    box = np.array(M['box'], float); lo, hi = box[:3], box[3:]; ext = hi - lo
    gain, bounce = O.get('gain', 1.0), O.get('bounce', 1.0)
    lights = [l for l in M['lights'] if max(l['color']) > 0 and l.get('rest', 1) > 0.02]
    for l in lights: l['color'] = [c * l.get('rest', 1) for c in l['color']]
    authored = bool(M.get('stage')) and any(l.get('dir') for l in lights)
    if inside:
        # Fill lamps were often hung outside the walls they light. Bring those just inside.
        mid = (lo + hi) / 2
        def cast(o, d, far):
            hit = np.zeros(5, np.float32); L.bk_cast(h, 1, ptr(o), ptr(d), float(far), ptr(hit)); return hit
        def pull(p):
            p = np.array(p, float); c = np.clip(p, lo + 0.6, hi - 0.6)
            if np.allclose(c, p): return p, False
            ax = int(np.argmax(np.abs(p - c))); d = np.zeros(3); d[ax] = np.sign(mid[ax] - p[ax])
            o = p.copy(); best = None
            # walk inward through the shell until open space lies ahead
            for _ in range(12):
                hit = cast(o, d, ext[ax] / 2)
                if hit[1] < 0: break
                o = o + d * (hit[0] + 0.02)
                if hit[2:] @ d > 0:  # leaving a wall: its face looks into the room
                    ahead = cast(o, d, 3.0); best = o + d * min(0.6, ahead[0] * 0.5); break
            return (best if best is not None else c), True
        for l in lights:
            if authored and l.get('kind') == 'stage': continue  # placed by hand against real fixtures
            a, moved = pull(l['pos'])
            b, moved2 = pull(l['to']) if l.get('to') else (None, False)
            if moved or moved2:
                shift = max(np.linalg.norm(a - l['pos']), np.linalg.norm(b - l['to']) if b is not None else 0)
                l['pos'] = a.tolist(); l['to'] = b.tolist() if b is not None else None
                l['range'] = max(2.0, l['range'] - shift * 0.7); l['color'] = [c * 0.7 for c in l['color']]
        # Lamps of the first release hang in mid air and shine every way. Those high in a room are aimed down,
        # so that light gathers in pools as it does under real fixtures.
        aim = O.get('aim', 0.0 if M.get('stage') else 1.0)
        for l in lights:
            if aim and l.get('kind') == 'point' and not l.get('dir') and not l.get('to') and not l.get('rect') and l['pos'][1] - lo[1] > max(2.6, 0.55 * ext[1]):
                l['dir'] = [0, -1, 0]; l['cone'] = O.get('cone', 140); l['color'] = [c * O.get('aimGain', 1.25) for c in l['color']]
                l['spill'] = O.get('spill', 0.18)
        # a fixture aimed down still spills a little onto the ceiling around it
        for l in lights:
            if authored and l.get('dir') and 'spill' not in l: l['spill'] = O.get('spill', 0.08)
        for name, k in O.get('lamps', {}).items():
            for l in lights:
                if l.get('name') == name or l['id'] == name or f"ch{l.get('ch')}" == name: l['color'] = [c * k for c in l['color']]
        tint = np.array(O.get('tint', [1, 1, 1]), float)
        if O.get('match', 1) and not M.get('stage'):
            # carry over the colour the look gave the room
            s = np.array(M['sun']['color']) * 0.3 + np.array(M['sky']['side']) * np.pi; s = s / max(s @ LUM, 1e-6)
            a = sum(np.array(l['color']) for l in lights) if lights else np.ones(3); a = a / max(a @ LUM, 1e-6)
            tint = tint * np.clip(s / np.maximum(a, 1e-3), 0.6, 1.6) ** O.get('match', 0.8)
        for l in lights: l['color'] = (np.array(l['color']) * tint).tolist()
    recs = [rect_lamp(l, gain) if l.get('rect') else lamp(l, gain) for l in lights]
    spill = [lamp({**l, 'dir': None, 'color': [c * l['spill'] for c in l['color']]}, gain) for l in lights if l.get('spill')]
    em = emitters(P, T, lights, gain=O.get('emit', 0.6) * gain, most=O.get('emitters', 120))
    allr = np.array(recs + spill + em, np.float32).reshape(-1, 24)
    L.bk_lights(h, len(allr), ptr(allr), ptr(np.concatenate([lo - 2, hi + 2])), 2.0)
    L.bk_opts(h, O.get('bounces', 3), 12.0, bounce, ptr([0, 0, 0]))

    sky = M['sky']; up, side, down = (np.array(sky[k]) for k in ('up', 'side', 'down'))
    if inside:
        # what comes in through windows and gaps
        sk = O.get('sky', 0.1 if authored else 0.25); L.bk_sky(h, 1, 1, ptr(side * sk))
    else:
        sk = O.get('sky', 1.0); hh = np.array(M['hemi']['up']); hd = np.array(M['hemi']['down'])
        y = np.cos((np.arange(16) + .5) / 16 * np.pi)[:, None]
        img = np.where(y > 0, side + (up - side) * y, side + (down - side) * np.minimum(1, -y * 3)) + hd + (hh - hd) * (y * .5 + .5)
        L.bk_sky(h, 4, 16, ptr(np.repeat(img[:, None] * sk, 4, 1)))
        L.bk_sun(h, ptr(M['sun']['dir']), ptr(np.array(M['sun']['color']) * O.get('sun', 1.0)), 0.02)

    # ---- grid
    cell = A.cell or O.get('cell') or max(0.16, (np.prod(ext) / A.cells) ** (1 / 3))
    dim = np.maximum(2, np.ceil(ext / cell).astype(int) + 1); step = ext / (dim - 1)
    gz, gy, gx = np.meshgrid(*[np.arange(d) for d in dim[::-1]], indexing='ij')
    G = (np.stack([gx, gy, gz], -1) * step + lo).reshape(-1, 3).astype(np.float32)
    shape = tuple(dim[::-1])
    # cells on the boundary sit in the walls: start them a little inside
    inset = np.clip(G, lo + step * 0.3, hi - step * 0.3).astype(np.float32)
    pl = np.zeros((len(G), 4), np.float32); L.bk_place(h, len(G), ptr(inset), float(step.max() * 0.9), ptr(pl))
    ok = pl[:, 3] > 0; Q = pl[ok, :3].copy()
    print(f'{M["set"]}: {nt} tris, {len(lights)} lamps, {len(em)} emitters, grid {dim.tolist()} ({cell:.2f} m), {ok.mean():.0%} open', flush=True)

    # ---- the strongest lamps keep their own mask
    heroes = []
    if inside and A.heroes > 0:
        cand = [i for i, l in enumerate(lights) if not l.get('rect')]
        # weigh each lamp by the light it actually delivers where people stand
        probe = Q[::max(1, len(Q) // 600)].astype(np.float64)
        def weight(i):
            l, r = lights[i], recs[i]; w, _ = reach_of(r, probe)
            return float(r[4:7] @ LUM * w.mean()) * (2 if l.get('shadow') else 1)
        cand.sort(key=weight, reverse=True)
        nch = 8 if O.get('channels', 8) > 4 and A.heroes > 4 else 4
        chans = [[] for _ in range(nch)]
        def reach(i): return recs[i][1:4], recs[i][7] + np.linalg.norm(recs[i][12:15])
        for i in cand:
            if len(heroes) >= A.heroes: break
            c, r = reach(i)
            for ch in sorted(range(nch), key=lambda k: len(chans[k])):
                if all(np.linalg.norm(c - reach(j)[0]) > r + reach(j)[1] for j in chans[ch]):
                    chans[ch].append(i); heroes.append((i, ch)); break
        if heroes: L.bk_apart(h, len(heroes), ptr([i for i, _ in heroes], np.int32))

    out = np.zeros((len(Q), 32), np.float32)
    L.bk_probes(h, len(Q), ptr(Q), A.spp, 24, 0, 1, ptr(out))
    good = out[:, 25] < 0.3
    idx = np.nonzero(ok)[0]; valid = np.zeros(len(G), bool); valid[idx[good]] = True
    V3 = valid.reshape(shape)

    def vol(x):
        x = x.reshape(len(Q), -1); v = np.zeros((len(G), x.shape[1]), np.float32); v[idx] = x; return v.reshape(*shape, -1)

    ind = blur(vol(out[:, 0:12]), V3, 1); dr = vol(out[:, 12:24])
    bk = O.get('indirect', (1.5 if authored else 1.2) if inside else 1.0)
    if inside and O.get('bounceSat', 0.8) != 1:  # repeated bounces off wood and brass oversaturate
        c = ind[..., 0:3]; y = (c @ LUM)[..., None]; ind = ind.copy(); ind[..., 0:3] = np.maximum(y + (c - y) * O.get('bounceSat', 0.8), 0)
    # Direct light keeps less of the gain the room needs than bounce does, so that pools stay gentle.
    dk_ = O.get('directK', 0.75 if authored else 1.0)
    tot = ind * bk + dr * dk_
    if inside and M.get('stage'):
        # the soft general light the set was dressed with, kept in part and shut out of crevices
        st = M['stage']; amb = (np.array(st['sky']) + np.array(st['gnd'])) * 0.5 * np.pi * O.get('ambient', 0.45)
        hue = sum(np.array(l['color']) for l in lights) if lights else np.ones(3); hue = hue / max(hue @ LUM, 1e-6)
        amb = amb @ LUM * (0.5 * hue + 0.5 * amb / max(amb @ LUM, 1e-6))
        reach = float(np.clip(ext.min() * 0.6, 1.0, 4.0)); op = np.clip(out[:, 26] / reach, 0, 1)
        tot = tot.copy(); tot[..., 0:3] += vol(amb[None] * (0.35 + 0.65 * op)[:, None]); tot[..., 6:9] += vol(amb[None] * (0.25 * op)[:, None])
        mean_amb = float((amb @ LUM) * (0.35 + 0.65 * op[good]).mean()) if good.any() else 0
    else: mean_amb = 0
    c0 = tot[..., 0:3]
    D = np.stack([tot[..., 3 + 3 * k:6 + 3 * k] @ LUM for k in range(3)], -1) / np.maximum(c0 @ LUM, 1e-6)[..., None]
    if inside and V3.any():
        # a soft knee over the hot spots right beside lamps
        y = c0 @ LUM; knee = max(float(np.median(y[V3])) * O.get('knee', 3.0), 1e-3)
        over_ = np.maximum(y - knee, 0); c0 = c0 * ((np.minimum(y, knee) + over_ / (1 + over_ / knee)) / np.maximum(y, 1e-6))[..., None]
    dl = np.linalg.norm(D, axis=-1, keepdims=True); D = D * np.minimum(1, 1.9 / np.maximum(dl, 1e-6))
    vis = vol(out[:, 27] if inside else out[:, 24]); free = vol(out[:, 26])
    ao = np.clip(free / O.get('aoReach', float(np.clip(ext.min() * 0.6, 1.0, 4.0))), 0, 1)

    nch = 8 if any(c > 3 for _, c in heroes) else 4
    mask = np.ones((*shape, nch), np.float32)
    if heroes:
        mk = np.zeros((len(Q), len(heroes)), np.float32)
        L.bk_mask(h, len(Q), ptr(Q), len(heroes), ptr([i for i, _ in heroes], np.int32), 16, ptr(mk))
        mv = vol(mk)
        for ch in range(nch):
            js = [j for j, (_, c) in enumerate(heroes) if c == ch]
            if not js: continue
            m = mv[..., js].max(-1); have = (m >= 0) & V3
            mask[..., ch] = fill(m[..., None], have)[..., 0] if have.any() else 1

    # level: how bright the room came out, so the renderer can hold it near what the place expects
    mean_ind = float((ind[..., 0:3][V3] @ LUM).mean()) if V3.any() else 0
    mean_dir = float((dr[..., 0:3][V3] @ LUM).mean()) if V3.any() else 0
    mean_hero = (float((out[good, 31] * out[good, 27] * 0.25).mean()) - mean_dir) * dk_ if good.any() else 0
    mean_dir *= dk_
    # what the hand-made fill of a shared set gave at the same points, unshadowed and with its wrap
    live = 0.0
    if M.get('stage') and good.any():
        wrap = M['stage'].get('shape', [0.2])[0]
        for i, l in enumerate(lights):
            if l.get('kind') != 'stage': continue
            r = recs[i]; w, _ = reach_of(r, Q[good].astype(np.float64))
            live += float(r[4:7] @ LUM * w.mean()) * ((1 - wrap) / 4 + wrap / 2)

    # typical light where people stand
    gy_ = G.reshape(*shape, 3)[..., 1] - (M.get('floor') or 0)
    band = V3 & (gy_ > 0.8) & (gy_ < 2.2)
    full = (c0 @ LUM) + vol(np.maximum(out[:, 31] * out[:, 27] * 0.25 - out[:, 12:15] @ LUM, 0))[..., 0] * dk_
    stand = float(np.median(full[band])) if band.sum() > 20 else float(np.median(full[V3])) if V3.any() else 0

    c0, D, vis, ao = (fill(x, V3) for x in (c0, D, vis, ao))

    # Hold the picture near the level the hand-made light had: compare the two on surfaces seen from inside.
    fit = None
    if inside and M.get('stage') and good.any():
        rng = np.random.default_rng(7); Gq = Q[good]
        eyes = Gq[(Gq[:, 1] - (M.get('floor') or 0) > 0.8) & (Gq[:, 1] - (M.get('floor') or 0) < 2.5)]
        if len(eyes) < 10: eyes = Gq
        eyes = eyes[rng.integers(0, len(eyes), 4000)].astype(np.float32)
        dirs = rng.normal(size=(4000, 3)); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
        hit = np.zeros((4000, 5), np.float32); L.bk_cast(h, 4000, ptr(eyes), ptr(dirs), 60.0, ptr(hit))
        ok2 = (hit[:, 1] >= 0) & ((hit[:, 2:] * dirs).sum(1) < 0)
        n = hit[ok2, 2:].astype(np.float64); p = eyes[ok2] + dirs[ok2] * hit[ok2, :1]
        inb = ((p > lo - 0.5) & (p < hi + 0.5)).all(1); n, p = n[inb], p[inb]
        if len(p) > 50:
            st = M['stage']; wrap, envk = st.get('shape', [0.2, 1])[:2]; amb_k = st.get('amb', 1) * envk
            tr = M.get('trim', {}) if not authored else {}
            up = n[:, 1] * 0.5 + 0.5
            was = (np.array(st['gnd']) @ LUM * (1 - up) + np.array(st['sky']) @ LUM * up) * np.pi * tr.get('grad', 1)
            for i, l in enumerate(lights):
                if l.get('kind') == 'stage':
                    w, d = reach_of(recs[i], p); was = was + w * (recs[i][4:7] @ LUM) * np.clip((n * d).sum(1) * (1 - wrap) + wrap, 0, 1) * tr.get('fill', 1)
            sk_ = {k: np.array(M['sky'][k]) @ LUM for k in ('up', 'side', 'down')}
            env = np.where(n[:, 1] > 0, sk_['side'] + (sk_['up'] - sk_['side']) * n[:, 1] * 0.6, sk_['side'] + (sk_['down'] - sk_['side']) * -n[:, 1] * 0.6)
            env = env + np.array(M['hemi']['down']) @ LUM * (1 - up) + np.array(M['hemi']['up']) @ LUM * up
            dk = st['direct'] * tr.get('direct', 1)
            was = was + env * np.pi * amb_k + dk * (np.array(M['sun']['color']) @ LUM * np.clip(n @ np.array(M['sun']['dir']), 0, 1) * 0.7 + M.get('counter', 0) * 0.2)
            for r_ in st.get('real', []):
                d = np.array(r_['pos']) - p; dist = np.linalg.norm(d, axis=1); t = np.clip(1 - (dist / r_['range']) ** 4, 0, 1)
                was = was + dk * r_['i'] * t * t / np.maximum(dist, 0.01) ** 1.6 * np.clip((n * d).sum(1) / np.maximum(dist, 1e-3), 0, 1)
            # the same points as the renderer will light them
            off = min(0.4, step.max() * 0.6); gi_ = np.clip(np.round((p + n * off - lo) / step).astype(int), 0, dim - 1)
            cc = c0[gi_[:, 2], gi_[:, 1], gi_[:, 0]] @ LUM; dd = D[gi_[:, 2], gi_[:, 1], gi_[:, 0]]
            now = cc * np.clip(1 + (dd * n).sum(1), 0.1, 3)
            for i, ch in heroes:
                w, d = reach_of(recs[i], p); now = now + dk_ * w * (recs[i][4:7] @ LUM) * mask[gi_[:, 2], gi_[:, 1], gi_[:, 0], ch] * np.clip((n * d).sum(1), 0, 1)
            # judge by the middle of the range, as the eye does
            fit = float(np.clip(np.exp(np.mean(np.log(was + 0.02)) - np.mean(np.log(now + 0.02))), 0.3, 4))
            print(f'  surfaces: live {np.median(was):.3f}, baked {np.median(now):.3f}, fit {fit:.2f}', flush=True)

    scale = float(max(np.percentile(c0, 99.7), 1e-3)) * 1.1
    enc = lambda x: np.clip(np.round(x * 255), 0, 255).astype(np.uint8)
    slabs = [enc(np.concatenate([np.sqrt(np.clip(c0 / scale, 0, 1)), vis], -1)), enc(np.concatenate([D / 4 + 0.5, ao], -1))]
    if heroes: slabs += [enc(mask[..., j:j + 4]) for j in range(0, nch, 4)]
    data = np.concatenate(slabs, 0)  # z, y, x, 4
    # delta along x, channel-major, compresses far better
    d8 = data.copy(); d8[:, :, 1:] = data[:, :, 1:] - data[:, :, :-1]
    packed = np.ascontiguousarray(np.moveaxis(d8, -1, 0))

    r4 = lambda a: [round(float(v), 4) for v in a]
    meta = {'v': 1, 'set': M['set'], 'variant': M['variant'], 'look': M['look'], 'inside': inside, 'lo': r4(lo), 'hi': r4(hi), 'dim': dim.tolist(), 'slabs': len(slabs),
            'scale': scale, 'sig': M['sig'], 'mean': r4([mean_ind * bk + mean_amb, mean_dir, max(mean_hero, 0), live]), 'mid': round(stand, 4), 'fit': O.get('fit') or (fit and round(fit, 3)), 'target': O.get('target'), 'k': O.get('k', 1.0),
            'lamps': [l['id'] for l in lights], 'rest': r4([l.get('rest', 1) for l in lights]), 'model': (M.get('stage') or {}).get('name'),
            'heroes': [{'id': lights[i]['id'], 'ch': ch, 'pos': r4(lights[i]['pos']), 'to': r4(lights[i]['to']) if lights[i].get('to') else None, 'color': r4(np.array(lights[i]['color']) * gain * dk_),
                        'range': lights[i]['range'], 'kind': lights[i].get('kind', 'point'), 'fall': lights[i].get('fall', 0.15), 'dir': r4(recs[i][8:11]) if recs[i][15] > -1.5 else None,
                        'cone': float(recs[i][15]), 'size': float(recs[i][11]), 'name': lights[i].get('name')} for i, ch in heroes]}
    save(A.out, meta, {'data': packed})
    print(f'  {len(heroes)} hero lamps, mean indirect {mean_ind:.3f} direct {mean_dir:.3f} hero {mean_hero:.3f} live {live:.3f}, {os.path.getsize(A.out) / 1024:.0f} KB, {time.time() - t0:.0f}s', flush=True)

    if A.preview and M.get('shots'):
        from PIL import Image
        L.bk_apart(h, 0, ptr([0], np.int32)); ims = []
        for s in M['shots'][:2]:
            w, hh_ = 320, 180; im = np.zeros((hh_, w, 3), np.float32)
            L.bk_view(h, ptr(s['pos']), ptr(s['at']), s['fov'], w, hh_, 32, ptr(im))
            im = im * M.get('exposure', 1); im = im / (1 + im); ims.append((np.clip(im, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))
        Image.fromarray(np.concatenate(ims, 1)).save(A.preview)
    L.bk_free(h)


if __name__ == '__main__': main()
