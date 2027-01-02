"""Builds the cast described in roster.py into games/the-hangover/assets/people.
    python3 build.py [names...] [-j 4]"""
import json, os, shutil, sys, time, traceback
from multiprocessing import Pool
import numpy as np
from lib import *
from human import *
from mesh import *
import head as heads, wear, groom


def hair_atlas(): return groom.sheet()


def save_hair(img, name, q=80):
    """Grey in red, coverage in green: far smaller than an alpha channel."""
    g, a = img[..., 0], img[..., 3]
    return save(np.stack([g, a, g], -1), name, q)


def shared_hair(img, q=72):
    """Heads that borrow the same strands share one file."""
    import hashlib
    key = hashlib.sha1(u8(img[::4, ::4]).tobytes()).hexdigest()[:10]; name = f'hair/{key}.webp'
    if os.path.exists(f'{OUT}/{name}'): return name, 0
    tmp = f'{WORK}/{key}.{os.getpid()}.webp'; n = save_hair(img, tmp, q)
    os.makedirs(f'{OUT}/hair', exist_ok=True); shutil.move(tmp, f'{OUT}/{name}'); return name, n


def save_head(h, **kw):
    if hasattr(h, 'save'): return h.save()
    parts = h.build(); A = h.N
    extra = any(p.col is not None and p.name != 'skin' for p in parts)
    if extra:   # make room beside the face for whatever was added
        A2 = A + A // 4
        C, N = atlas(parts, A2)
    else:
        p = parts[0]; C = p.col; N = np.concatenate([.5 + .5 * np.clip(p.nrm, -1, 1), p.rough[..., None]], -1)
        for q in parts: q.auv = np.stack([q.uv[:, 0], 1 - q.uv[:, 1]], 1)
        A2 = A
    tier = getattr(h, 'tier', 0)
    size = save(C[..., :3], f'h/{h.name}.webp', 82 if h.hero else 78 if tier else 76)
    same = getattr(h, 'same', None)
    if not same: size += save(resize(N, A2 * 3 // 4 if h.hero else A2 // 2), f'h/{h.name}_n.webp', 76)
    else: h.meta['nTex'] = f'h/{same}_n.webp'
    pk = Pack(id=h.name, fit=h.fit(), hair=r4(h.haircol), beard=r4(getattr(h, 'beardcol', h.haircol)), tone=r4(h.necktone), **h.meta)
    pk.meta['mesh'] = [emit(pk, 'o', parts, h.shapes, .4 if h.hero else .3 if tier else .35)]
    cards = [c for c in h.cards if c is not None and len(c.t)]
    if cards:
        own = [c for c in cards if not getattr(c, 'shared', False)]; sh = [c for c in cards if getattr(c, 'shared', False)]
        if own:
            # a private sheet: each source's own cards, then the shared strands when both are used
            S = 768 if h.hero else 512 if tier else 320; tiles = []
            for c in own:
                lo, hi = np.clip(c.uv.min(0), 0, 1), np.clip(c.uv.max(0), 0, 1); H, W = c.col.shape[:2]
                x0, x1, y0, y1 = int(lo[0] * W), max(int(lo[0] * W) + 4, int(np.ceil(hi[0] * W))), int((1 - hi[1]) * H), max(int((1 - hi[1]) * H) + 4, int(np.ceil((1 - lo[1]) * H)))
                x1, y1 = min(x1, W), min(y1, H); x0, y0 = min(x0, x1 - 4), min(y0, y1 - 4)
                tiles.append(c.col[y0:y1, x0:x1]); c.auv = np.stack([(c.uv[:, 0] * W - x0) / (x1 - x0), ((1 - c.uv[:, 1]) * H - y0) / (y1 - y0)], 1)
            groups = [[c] for c in own]
            if sh: tiles.append(resize(hair_atlas(), S, S)); groups.append(sh)
            w = min(S, max(256, max(t.shape[1] for t in tiles))) if len(tiles) == 1 else S
            hs = [int(np.clip(t.shape[0] * w / t.shape[1], 64, S // len(tiles) if len(tiles) > 1 else S)) for t in tiles]; tot = sum(hs); y = 0
            for t, hh, g in zip(tiles, hs, groups):
                for c in g: c.auv = np.stack([np.clip(c.auv[:, 0], 0, 1), (y + np.clip(c.auv[:, 1], .002, .998) * hh) / tot], 1)
                y += hh
            img = np.concatenate([resize(t, w, hh) for t, hh in zip(tiles, hs)], 0)
            pk.meta['hairTex'], n = shared_hair(img, 72 if h.hero or tier else 60); size += n
        pk.meta['mesh'].append(emit_cards(pk, cards, h.shapes))
    return size + pk.save(f'h/{h.name}.bin')


def emit_cards(pk, cards, shapes):
    m = emit(pk, 'a', cards, shapes, 0)
    off = np.cumsum([0] + [len(c.v) for c in cards]); T = np.concatenate([c.t + o for c, o in zip(cards, off)])
    u, f = np.unique(T.ravel(), return_index=True); order = u[np.argsort(f)]; rank = np.zeros(off[-1], int); rank[order] = np.arange(len(order))
    L = []
    for c, o in zip(cards, off):
        if getattr(c, 'farI', None) is not None:
            if len(c.farI): L.append(c.farI + o)
        elif c.name == 'cards':
            keep = c.vtint[c.t[:, 0]] > 0
            if keep.sum() > 200: L.append(c.t[keep] + o)
        elif getattr(c, 'lodkeep', False): L.append(c.t + o)
        else: L.append((simplify(c.v, c.t, max(60, len(c.t) // 3), err=.2, flags=['Permissive']) if len(c.t) > 200 else c.t) + o)
    L = rank[np.concatenate(L)] if L else np.zeros((1, 3), int)
    pk.pack('a.l', L, 'u2' if m['n'] < 65536 else 'u4', 1); m['lod'] = len(L); m['alpha'] = 1; return m


def body_fit(o):
    """A coarse shell of the dressed torso, for straps, bags and the baby carrier, and a few girths."""
    b = o.b; J = b.J; y0, y1 = J['hips'][1] - .15 * b.u, J['neck'][1] + .02
    rows, cols = 12, 16; R = []
    # measured on the dressed surface itself, so that gaps in garments do no harm
    ti, _ = o.B.part('helper-tights'); pts = []
    for v, t, W in [(b.v, ti, b.W)] + [(c.p.v, c.p.t, c.p.W) for c in o.cloth if len(c.p.t)]:
        t = t[(wsum(W, ARMS + HANDS)[t] < .5).all(1)]
        if len(t): i, w = scatter(v, t, 20000, 1); pts.append(interp(v, t, i, w))
    Q = np.concatenate(pts); ang = ((np.arctan2(Q[:, 0], Q[:, 2] - o.cz) / (2 * np.pi)) % 1 * cols).round().astype(int) % cols; rad = np.hypot(Q[:, 0], Q[:, 2] - o.cz)
    step = (y1 - y0) / (rows - 1)
    for y in np.linspace(y0, y1, rows):
        m = np.abs(Q[:, 1] - y) < step * .6; r = np.zeros(cols); np.maximum.at(r, ang[m], rad[m]); ok = r > 0
        R.append(np.interp(np.arange(cols), np.where(ok)[0], r[ok], period=cols) if ok.any() else np.full(cols, .1))
    R = np.array(R)
    # the slope of the shoulders seen from above
    sh = J['upperArmL']; xs = np.linspace(.04, sh[0], 6); t = []
    for x in xs:
        m = (np.abs(Q[:, 0] - x) < .015) & (np.abs(Q[:, 2] - sh[2]) < .03) & (Q[:, 1] < J['neck'][1] + .03); t.append(Q[m, 1].max() if m.any() else sh[1] + .05)
    v = b.v[:NBODY]; c = J['handL'] - [.02 * b.u, 0, 0]; q = v[np.abs(v[:, 0] - c[0]) < .01]; wr = np.ptp(q, 0) / 2; wc = (q.min(0) + q.max(0)) / 2
    ring = mix(b.tip['ringL'], b.tip['ring2L'], .35)
    return dict(shell=dict(y0=round(float(y0), 4), y1=round(float(y1), 4), cz=round(float(o.cz), 4), r=[int(round(x * 1000)) for x in R.ravel()]),
                sh=[round(float(x), 3) for x in t], wrist=r4([c[0], wc[1], wc[2], wr[1], wr[2]]), ring=r4(ring))


def save_body(o, **kw):
    parts = o.build(**kw); A = 1280 if o.hero else 640
    if getattr(o, 'A', None): A = o.A
    C, N = atlas(parts, A)
    size = save(C[..., :3], f'b/{o.name}.webp', 80 if o.hero else 74) + save(resize(N, A * 5 // 8 if o.hero else A // 2), f'b/{o.name}_n.webp', 72)
    b = o.b; pk = Pack(id=o.name, J=r4([b.J[n] for n in BONES]), h=b.h, fit=body_fit(o), tone=r4(o.head.necktone) if getattr(o, 'head', None) else None, **o.meta)
    pk.meta['mesh'] = [emit(pk, 'o', parts, (), .25 if o.hero else .22)]
    size += pk.save(f'b/{o.name}.bin'); return size


def load_roster():
    import importlib
    if os.environ.get('CAST_ROSTER'): sys.path.insert(0, os.path.dirname(os.environ['CAST_ROSTER'])); return importlib.import_module(os.path.basename(os.environ['CAST_ROSTER'])[:-3])
    import roster; return roster


def job(name):
    roster = load_roster()
    t = time.time()
    try:
        used, size = roster.JOBS[name]()
        json.dump(sorted(set(used)), open(f'{WORK}/used_{name}.json', 'w'))
        return f'{name:22s} {size // 1024:5d} K {time.time() - t:5.1f}s'
    except Exception: return f'{name} FAILED\n{traceback.format_exc()}'


if __name__ == '__main__':
    roster = load_roster()
    a = sys.argv[1:]; j = 4
    if '-j' in a: i = a.index('-j'); j = int(a[i + 1]); del a[i:i + 2]
    tmp = f'{WORK}/hair_{os.getpid()}.webp'; save_hair(hair_atlas(), tmp, 80)
    if not os.path.exists(f'{OUT}/hair.webp') or open(tmp, 'rb').read() != open(f'{OUT}/hair.webp', 'rb').read(): shutil.copy(tmp, f'{OUT}/hair.webp')
    os.remove(tmp)
    names = [n for n in roster.JOBS if not a or any(n == x or (x.endswith('*') and n.startswith(x[:-1])) for x in a)]
    lib(); hair_atlas()
    if getattr(roster, 'REAL', None) and any(n.startswith('h_') for n in names):
        import strands, complexion; strands.save_sheet(); complexion.save_common()
    bad = 0
    def report(r):
        global bad; print(r, flush=True); bad += ' FAILED' in r
    if j > 1 and len(names) > 1:
        with Pool(j, maxtasksperchild=4) as p:
            for r in p.imap_unordered(job, names): report(r)
    else:
        for n in names: report(job(n))
    if bad: sys.exit(f'{bad} failed')
    roster.manifest()
