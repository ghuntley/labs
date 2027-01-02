"""Shapes traced light and writes the files js/bake/ reads.

  pack.py <out.bin> <capture dir> [<second state dir>] [--look json]
"""
import argparse, gzip, io, json, math, os, pickle, struct, sys
import numpy as np
from PIL import Image
from scipy import ndimage

LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)

LOOK = dict(
    level=0.85,       # delivered mean bounce relative to what the live solve gave
    anchor=0.7,       # 1 follows the live solve's level, 0 follows physics
    phys=0.45,        # gain on physical bounce where physics decides
    contrast=1.25,    # exponent on bounce around its median: >1 deepens the dark
    knee=3.0,         # multiples of the mean above which bounce rolls off
    sat=1.0,
    floor=0.0,
    ao_gamma=0.6,     # <1 lightens surface occlusion
    far_k=0.35,       # share of wide occlusion mixed in
    vis_floor=0.0,    # least visibility any shadowed lamp keeps
    vis_gamma=1.0,
    dir_k=1.0,
    quality=80,
    # shaping of direct lamp light, one factor shared by every lamp at a point
    pool=0.45,        # exponent: how far light away from the pools is drawn down
    pool_at=85,       # percentile of direct light that keeps its full strength
    pool_min=0.4,     # deepest that draw-down goes
    pool_ao=0.45,     # how much occlusion also dims direct light
    pool_keep=0.72,   # at least this share of all direct light survives the shaping
    day_pool=0.5,     # shaping in daylight looks, relative
)


class Pack:
    T = {'f4': 'f32', 'i2': 'i16', 'u2': 'u16', 'u1': 'u8', 'i1': 'i8', 'u4': 'u32'}

    def __init__(s, **meta): s.meta, s.views, s.blobs, s.off = meta, {}, [], 0

    def add(s, name, arr, dtype=None):
        a = np.asarray(arr); a = np.ascontiguousarray(a, dtype=dtype or a.dtype)
        a = a.astype(a.dtype.newbyteorder('<'), copy=False); b = a.tobytes()
        s.views[name] = [s.T[a.dtype.str[1:]], s.off, a.size]
        pad = (-len(b)) % 4; s.blobs.append(b + b'\0' * pad); s.off += len(b) + pad

    def save(s, path):
        h = json.dumps({**s.meta, 'views': s.views}, separators=(',', ':')).encode(); h += b' ' * ((-len(h)) % 4)
        raw = b'DCY1' + struct.pack('<I', len(h)) + h + b''.join(s.blobs)
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        data = gzip.compress(raw, 9, mtime=0)
        open(path, 'wb').write(data); return len(data)


def u8(a): return np.clip(np.round(np.asarray(a) * 255), 0, 255).astype(np.uint8)
def enc(E, mx): return u8(np.sqrt(np.clip(E / mx, 0, 1)))
def r(a, n=4): return [round(float(v), n) for v in np.ravel(a)]


def webp(img, q, lossless=False):
    b = io.BytesIO(); Image.fromarray(img).save(b, 'WEBP', quality=q, method=6, lossless=lossless); return np.frombuffer(b.getvalue(), np.uint8)


def renderer_gain(avg_l, meta):
    """The gain js/gfx/index.js applies to a supplied volume."""
    g = (meta['look'].get('bounce') or 1) * meta.get('bounceGain', 0.6)
    if meta['interior'] and (meta['look'].get('night') or 0) > 0.5: g /= 1 + avg_l * g / meta.get('bounceCap', 0.22)
    return g


def calibrate(raw, look, ref):
    """Scale from traced irradiance to delivered irradiance."""
    v, m = raw['vol'], raw['meta']
    E = sum(v['sh'][v['live'], g, 0] * ref[g] for g in range(raw['groups'])) @ LUM
    mean = max(float(E.mean()), 1e-5); med = max(float(np.median(E)), mean * 0.2)
    phys = mean * look['phys']
    live = m.get('live')
    if live and sum(live['avg']) > 1e-4:
        la = float(np.array(live['avg']) @ LUM); target = la * renderer_gain(la, m)
        # the live mean runs over the whole grid, empty cells included
        target *= min(1.6, 1 / max(0.5, v['live'].mean()) ** 0.5)
        want = math.exp(look['anchor'] * math.log(target) + (1 - look['anchor']) * math.log(phys))
    else: want = phys
    return want * look['level'] / mean, med, mean


def shape(E, k, med, mean, look):
    """Contrast around the median and a soft shoulder, keeping hue."""
    l = np.maximum(E @ LUM, 1e-7)
    x = l / med
    y = med * np.where(x < 1, x ** look['contrast'], 1 + (x - 1) * (1 + (look['contrast'] - 1) * 0.5))
    kn = mean * look['knee']; over = np.maximum(y - kn, 0); y = np.where(y > kn, kn + over / (1 + over / kn), y)
    out = E * (y / l)[..., None]
    if look['sat'] != 1: out = np.maximum(y[..., None] + (out - y[..., None]) * look['sat'], 0)
    return (out * k).astype(np.float32)


def l1(sh):
    """Shared direction of an L1 probe: E(n) = c0 * (1 + dot(d, n))."""
    c0 = np.maximum(sh[..., 0, :] @ LUM, 1e-6)
    d = (sh[..., 1:4, :] @ LUM) / c0[..., None]
    l = np.linalg.norm(d, axis=-1, keepdims=True)
    return d * np.minimum(1, 1.6 / np.maximum(l, 1e-6))


def half(a, n):
    """Halves a grid along each axis."""
    nx, ny, nz = n; a = a.reshape(nz, ny, nx, -1)
    pad = [(0, s % 2) for s in a.shape[:3]] + [(0, 0)]
    a = np.pad(a, pad, mode='edge')
    a = a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, a.shape[2] // 2, 2, -1).mean((1, 3, 5))
    return a


def delta(a, nx):
    """Differences along x compress better."""
    b = a.reshape(-1, nx, a.shape[-1]) if a.ndim > 1 else a.reshape(-1, nx, 1)
    d = b.copy(); d[:, 1:] = b[:, 1:] - b[:, :-1]
    return d.reshape(-1, b.shape[-1]).T.copy()  # planar


def quant(a, bits=8):
    s = 1 << (8 - bits); return (np.minimum(255, (a.astype(np.int32) + s // 2) // s * s)).astype(np.uint8)


def write_state(pk, pre, raw, look, cal, ref):
    v = raw['vol']; G = raw['groups']; n = [int(x) for x in v['n']]; nx = n[0]
    k, med, mean = cal
    sq = 1 if look.get('squeeze', 0) > 8 else 0
    sh = v['sh'].copy()
    tot = sum(sh[:, g] * ref[g] for g in range(G))
    # one shaping factor per probe, shared by all groups so that they still add up
    base = tot[:, 0]; shaped = shape(base, k, med, mean, look)
    f = (shaped @ LUM) / np.maximum(base @ LUM, 1e-7); f = np.where(base @ LUM > 1e-5, f, k)
    f = np.minimum(f, k * 2)
    groups = [sh[:, g, 0] * f[:, None] for g in range(G)]
    if look['sat'] != 1: groups = [np.maximum((g @ LUM)[:, None] + (g - (g @ LUM)[:, None]) * look['sat'], 0) for g in groups]
    dsum = sum(sh[:, g] * max(ref[g], 0.3) for g in range(G))
    d = l1(dsum) * look['dir_k']
    mx = float(max(np.percentile(groups[0].max(1), 99.5) * 1.1, 1e-3))
    st = dict(max=round(mx, 5), g=[])
    aux = v['aux']
    openn = np.clip(aux[:, 2], 0, 1)
    pk.add(pre + 'e', delta(quant(enc(groups[0], mx), 7 - sq), nx))
    pk.add(pre + 'd', delta(quant(u8(d / 3.2 + 0.5), 5), nx))
    pk.add(pre + 'o', delta(quant(u8(openn), 6), nx))
    # openness direction at half resolution
    od = aux[:, 4:7] * 3.0
    if not raw['meta']['interior']:
        pk.add(pre + 's', delta(quant(u8(np.clip(aux[:, 3] * 1.6, 0, 1)), 6), nx)); st['sky'] = 1
    h = half(od, n); pk.add(pre + 'b', delta(quant(u8(np.clip(h.reshape(-1, 3), -1, 1) * 0.5 + 0.5), 5), h.shape[2]))
    for g in range(1, G):
        e = groups[g]; l = e @ LUM; tint = e.sum(0) / max(float(l.sum()), 1e-9)
        gm = float(max(np.percentile(l, 99.5) * 1.1, 1e-4)); hg = half(l, n)
        pk.add(pre + f'g{g}', delta(quant(enc(hg.reshape(-1), gm), 7), hg.shape[2]))
        st['g'].append(dict(max=round(gm, 5), tint=r(tint, 3)))
    K = v['vis'].shape[1]; used = sorted({l['ch'] for l in raw['lamps'] if l.get('ch', -1) >= 0})
    nch = (max(used) + 1) if used else 0
    vis = shape_vis(v['vis'][:, :nch], look)
    if nch: pk.add(pre + 'v', delta(quant(u8(vis), 5 - sq), nx))
    st['ch'] = nch
    pool = pooling(raw, look)
    if pool:
        vo = np.clip(openn / 0.75, 0, 1) * 0.5 + 0.5
        pk.add(pre + 'p', delta(quant(u8(pool(v['direct'][:, 1], vo)), 6), nx)); st['pool'] = 1
    st['avg'] = r(sum(groups[g] * ref[g] for g in range(G)).mean(0), 5)

    s = raw.get('surf')
    if s is not None:
        npatch, T = s['irr'].shape[:2]
        per = int(math.ceil(math.sqrt(npatch * 1.0))); per = max(4, per); rows = int(math.ceil(npatch / per))

        def atlas(a):
            a = a.reshape(npatch, T, T, -1); img = np.zeros((rows * per, T, T, a.shape[-1]), a.dtype); img[:npatch] = a
            return img.reshape(rows, per, T, T, -1).transpose(0, 2, 1, 3, 4).reshape(rows * T, per * T, -1)
        E = sum(s['irr'][..., g, :] * ref[g] for g in range(G))
        E = shape(E, k, med, mean, look)
        smx = float(max(np.percentile(E.max(-1), 99.5) * 1.1, 1e-3))
        occ = s['occ']; ao = np.clip(occ[..., 3], 0, 1) ** look['ao_gamma']
        far = np.clip(occ[..., 6] / 0.6, 0, 1)
        ao = ao * (1 - look['far_k'] + look['far_k'] * far)
        if not raw['meta']['interior']: ao = ao * 0.5 + 0.5 * np.clip(occ[..., 4] * 1.3, 0, 1) * ao ** 0.5
        # direction: where light comes from, leaning on the bent normal where there is little light
        bent = occ[..., :3] / np.maximum(np.linalg.norm(occ[..., :3], axis=-1, keepdims=True), 1e-6)
        ld = s['dir']; w = np.clip((E @ LUM) / (mean * k * 0.5 + 1e-6), 0, 1)[..., None]
        dirv = ld * w + bent * 0.6 * (1 - w)
        sv = shape_vis(s['vis'][..., :4], look)
        q = look['quality']
        pk.add(pre + 'se', webp(atlas(enc(E, smx)), q))
        # direction and occlusion at half resolution would break aprons; keep full size, lower quality
        pk.add(pre + 'sd', webp(atlas(u8(np.clip(dirv, -1, 1) * 0.5 + 0.5)), max(50, q - 20)))
        pk.add(pre + 'sa', webp(atlas(np.repeat(u8(ao)[..., None], 3, -1)), q - 10))
        if nch: pk.add(pre + 'sv', webp(atlas(u8(sv[..., :3])), q - 6))
        if nch > 3 or pool:
            two = np.ones(sv.shape[:-1] + (3,), np.float32)
            if nch > 3: two[..., 0] = sv[..., 3]
            if pool: two[..., 1] = pool(s['direct'][..., 1], direct_occ(occ))
            pk.add(pre + 'sw', webp(atlas(u8(two)), q - 6))
        info = s['info']; cell = s['cell']
        pk.add(pre + 'si', info[:, :4].astype(np.uint16).T.copy())
        dd = np.clip((info[:, 4:6] / cell + 0.25) / 1.5, 0, 1)
        pk.add(pre + 'sz', np.c_[np.floor(dd[:, 0] * 255), np.ceil(dd[:, 1] * 255)].astype(np.uint8).T.copy())
        st['surf'] = dict(lo=r(s['lo']), cell=round(float(cell), 5), dims=[int(x) for x in s['dims']], R=int(s['R']), n=int(npatch), per=per, max=round(smx, 5))
    st['lamps'] = [dict(p=r(l['p'], 3), c=r(np.array(l['c']) * l['i'], 3), ch=int(l.get('ch', -1)), g=int(l.get('group', 0)),
                        **({'s': 1} if l['spot'] else {}), **({'tol': round(l['tol'], 2)} if l.get('tol') else {}), **({'x': 1} if l.get('x') else {}), **({'opt': 1} if l.get('opt') else {}), **({'w': round(l['power'], 4)} if l.get('power') else {}), r=round(l['range'], 2)) for l in raw['lamps']]
    return st


def pooling(raw, look):
    """Returns a function from direct light and occlusion to the factor lamps keep there."""
    v = raw['vol']; m = raw['meta']
    if 'focus' not in v or look['pool'] <= 0 and look['pool_ao'] <= 0: return None
    D = v['direct'][v['live'], 1]; w = v['focus'][v['live']]
    if D.max() <= 1e-4: return None
    o = np.argsort(D); cw = np.cumsum(w[o]); ref = float(D[o][min(len(o) - 1, np.searchsorted(cw, cw[-1] * look['pool_at'] / 100))])
    ref = max(ref, 1e-4)
    k = 1.0 if (m['look'].get('night') or 0) > 0.5 else look['day_pool']
    if not m['interior']: k *= 0.6

    def f(d, occ, s=1.0):
        x = np.clip(d / ref, 1e-3, 1)
        c = np.maximum(x ** (look['pool'] * s * k), 1 - (1 - look['pool_min']) * k)
        a = 1 - look['pool_ao'] * s * k * (1 - np.clip(occ, 0, 1))
        return c * a
    # never take more than the allowed share overall
    s = 1.0
    surf = raw.get('surf')
    if surf is not None and 'direct' in surf:
        d, occ = surf['direct'][..., 1].ravel(), direct_occ(surf['occ']).ravel()
    else: d, occ = D, np.ones_like(D)
    for _ in range(8):
        if (f(d, occ, s) * d).sum() >= look['pool_keep'] * d.sum() or d.sum() <= 0: break
        s *= 0.85
    return lambda d, occ: f(d, occ, s)


def direct_occ(occ):
    ao = np.clip(occ[..., 3] / 0.8, 0, 1); far = np.clip(occ[..., 6] / 0.45, 0, 1)
    return ao ** 0.8 * (0.75 + 0.25 * far)


def shape_vis(v, look):
    v = np.clip(v, 0, 1) ** look['vis_gamma']
    return look['vis_floor'] + (1 - look['vis_floor']) * v


def write(out, dirs, look=None, extra=None):
    look = {**LOOK, **(look or {})}
    raws = [pickle.load(open(os.path.join(d, 'raw.pkl'), 'rb')) for d in dirs]
    plans = [json.load(open(os.path.join(d, 'plan.json'))) if os.path.exists(os.path.join(d, 'plan.json')) else {} for d in dirs]
    v = raws[0]['vol']; m = raws[0]['meta']
    pk = Pack(fmt=2, set=m['set'], opts=m['opts'], look=m['look']['id'], interior=m['interior'], bounds=r(m['bounds'], 3),
              grid=dict(lo=r(v['lo']), cell=round(float(v['cell']), 5), n=[int(x) for x in v['n']]), **(extra or {}))
    states = []
    for i, (raw, plan) in enumerate(zip(raws, plans)):
        ref = plan.get('ref') or [1.0] * raw['groups']
        cal = calibrate(raw, look, ref)
        if i and look.get('share', True): cal = (cal0[0], cal0[1], cal0[2]) if plan.get('shareCal', True) else cal
        cal0 = cal if not i else cal0
        st = write_state(pk, f'{i}.', raw, look, cal, ref); st['ref'] = ref
        st['fixed'] = plan.get('fixed') or [round(min(0.8, raw.get('fixed', 0)), 3)]
        sig = os.path.join(dirs[i], 'sig.u8')
        if os.path.exists(sig): pk.add(f'{i}.sig', np.fromfile(sig, np.uint8))
        states.append(st)
    pk.meta['states'] = states
    # the mean at which the renderer's gain is taken: what the live solve had, or failing that our own
    live = m.get('live'); avg = float(np.array(live['avg']) @ LUM) if live and sum(live['avg']) > 1e-3 else 0.0
    if avg < 0.01: avg = max(0.05, float(np.array(states[0]['avg']) @ LUM) / max(renderer_gain(0.2, m), 0.05))
    avg = round(avg, 4)
    pk.meta['cal'] = dict(avg=avg, g0=round(renderer_gain(avg, m) * ((m.get('env') or {}).get('bounce', 1) if isinstance(m.get('env'), dict) else 1), 5))
    if m.get('sun'): pk.meta['sun'] = m['sun']
    size = pk.save(out)
    print(f'{os.path.basename(out)}: {size / 1e3:.0f} kB  ' + ' '.join(f"{k}:{c // 1000}k" for k, (t, o, c) in pk.views.items() if c > 4000))
    return size


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('dirs', nargs='+'); ap.add_argument('--look', default='{}')
    a = ap.parse_args(); write(a.out, a.dirs, json.loads(a.look))
