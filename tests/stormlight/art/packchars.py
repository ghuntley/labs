"""Packs the Blender-built character kit with the eyes, lashes and hair grown for each head."""
import os, sys, json, glob
import numpy as np
from pack import Pack
from scipy.spatial import cKDTree
from kit import M, join, sstep, norm
import head as hd, hair, crown

OUT = sys.argv[1] if len(sys.argv) > 1 else '../../../games/stormlight/assets'
CH = os.environ.get('SL_CHARS', '/tmp/chars')


def lod(v, t, uv, frac):
    """Simplified index list over the same vertices, using only those `t` already uses."""
    used, inv = np.unique(t, return_inverse=True)
    return used[lod_of(v[used], inv.reshape(t.shape), uv[used], frac)]


def lod_of(v, t, uv, frac):
    import fast_simplification
    from scipy.spatial import cKDTree
    key = np.round(v * 20000).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    wv, wt = v[first], inv[t]; wt = wt[(wt[:, 0] != wt[:, 1]) & (wt[:, 1] != wt[:, 2]) & (wt[:, 0] != wt[:, 2])]
    sv, st = fast_simplification.simplify(wv.astype(np.float32), wt.astype(np.int32), 1 - frac)
    _, m = cKDTree(wv).query(sv); st = m[st]; st = st[(st[:, 0] != st[:, 1]) & (st[:, 1] != st[:, 2]) & (st[:, 0] != st[:, 2])]
    opts = {}
    for r, w in enumerate(inv): opts.setdefault(w, []).append(r)
    out = []
    for tri in st:
        c = [opts[a] for a in tri]
        if all(len(o) == 1 for o in c): out.append([o[0] for o in c]); continue
        best, bd = None, 9
        for a0 in min(c, key=len):
            pick = [min(o, key=lambda r: np.abs(uv[r] - uv[a0]).sum()) for o in c]; d = np.ptp(uv[pick], 0).sum()
            if d < bd: bd, best = d, pick
        if bd < 0.5: out.append(best)
    return np.array(out, int).reshape(-1, 3)


def far_head(v, t, uv, eye):
    """Distant head: the skin is simplified as one piece so no cracks open at the seams of the atlas."""
    def inside(i):
        x, y, w, hh = hd.isle_rect(i); c = uv[t].mean(1) * [hd.AW, hd.AH]
        return (c[:, 0] >= x) & (c[:, 0] <= x + w) & (c[:, 1] >= y) & (c[:, 1] <= y + hh)
    import fast_simplification
    st = t[~eye & ~inside(5) & ~inside(6)]
    used, inv = np.unique(st, return_inverse=True); inv = inv.reshape(-1, 3); P = v[used]
    _, first, w = np.unique(np.round(P * 20000).astype(np.int64), axis=0, return_index=True, return_inverse=True); w = w.ravel()
    wt = w[inv]; wt = wt[(wt[:, 0] != wt[:, 1]) & (wt[:, 1] != wt[:, 2]) & (wt[:, 0] != wt[:, 2])]
    sv, s2 = fast_simplification.simplify(P[first].astype(np.float32), wt.astype(np.int32), 0.7)
    _, m = cKDTree(P[first]).query(sv); s2 = m[s2]; s2 = s2[(s2[:, 0] != s2[:, 1]) & (s2[:, 1] != s2[:, 2]) & (s2[:, 0] != s2[:, 2])]
    lab = hd.islands(inv, len(P)); opts = {}
    for r, k in enumerate(w): opts.setdefault(k, []).append(r)
    trees = {l: (np.where(lab == l)[0], cKDTree(P[lab == l])) for l in np.unique(lab)}
    out = []
    for tri in s2:
        # every corner takes its uv from the island most of the triangle lies in
        votes = [lab[r] for k in tri for r in opts[k]]; l = max(set(votes), key=votes.count)
        out.append([next((r for r in opts[k] if lab[r] == l), None) for k in tri])
        for c, k in enumerate(tri):
            if out[-1][c] is None: out[-1][c] = trees[l][0][trees[l][1].query(P[first[k]])[1]]
    # from afar the front of each eye is enough
    front = eye & (np.linalg.norm(uv[t].mean(1) - 0.5, axis=1) < 0.4)
    return np.concatenate([used[np.array(out)], t[front]])


# Triangles each rebuilt piece may keep at a distance.
FAR = dict(shirt=600, tunic=520, tails=220, trousers=360, boots=300, belt=280, coat=1700, vest=1100, gown=2100, robe=1500, skirt=520, sash=260, cape=580, bracers=140,
           plate=2600, helm=320, carapace=1900, cuirass=800, cap=120, spines=320, train=380, hide=900, ridges=400, warcrest=500, cords=900)
FIELDS = ('v', 't', 'n', 'uv', 'w', 'slot', 'layer', 'shade', 'ao')
SKIN = ('head', 'hands', 'handR', 'forearms', 'upperarms')
# Pieces the builder makes for every body that nobody of that build wears.
UNUSED = {'m': {'gown', 'handR', 'skirt'}, 'f': {'cryptic'},
          'c': {'belt', 'bracers', 'cape', 'coat', 'crown', 'cryptic', 'fez', 'forearms', 'hat', 'hood', 'mask', 'robe', 'suit', 'upperarms', 'vest'}}
HEADB, NECKB, CHESTB = 5, 4, 3
BONES = 40  # 22 animated, 10 for cloth, 8 for fingers


def rigid(m, slot, layer, shade=1.0, ao=1.0):
    n = len(m.v); w = np.zeros((n, BONES)); w[:, HEADB] = 1; m.a['w'] = w
    m.a['slot'] = np.full(n, float(slot)); m.a['layer'] = np.full(n, float(layer))
    m.a.setdefault('shade', np.full(n, shade)); m.a.setdefault('ao', np.full(n, ao)); return m


def drape_w(m, h):
    """Hair below the jaw follows the shoulders."""
    lo = sstep(h.chin + 0.02, h.chin - 0.16 * h.u, m.v[:, 1]) * 0.85
    w = m.a['w']; w[:, HEADB] = 1 - lo; w[:, NECKB] = lo * 0.3; w[:, CHESTB] = lo * 0.7


def parts_of(key):
    """Every part of one body: the Blender kit plus eyes, lashes and grown hair."""
    z = np.load(f'{CH}/{key}.npz'); h = hd.Head(key); out = {}
    for n in sorted({k.split('|')[0] for k in z.files} - UNUSED[key]):
        g = {f: z[f'{n}|{f}'] for f in FIELDS}; g['cut'] = z[f'{n}|cut'] if f'{n}|cut' in z.files else np.zeros(len(g['v']))
        g['tan'] = z[f'{n}|tan'] if f'{n}|tan' in z.files else np.zeros((len(g['v']), 3))
        g['w'] = np.pad(g['w'], ((0, 0), (0, BONES - g['w'].shape[1])))
        m = M(g['v'], g['t'], g['n'], **{f: g[f] for f in (*FIELDS[3:], 'cut', 'tan')})
        if n in SKIN:
            m = m.sub(m.a['layer'][m.t[:, 0]] == 0); m.a['uv'] = hd.remap(m.a['uv'], m.t, n == 'head')
        out[n] = m
    out['head'] = join([out['head'], rigid(hd.eyes(h), 9, 6)])
    lm, _ = hd.lashes(h, hair.cell_rect(hair.LASH[key])); lm.n = norm(lm.v - h.c); lm.a['tan'] = np.tile([0, 0.3, 1.0], (len(lm.v), 1))
    out['lashes'] = rigid(lm, 204, 11, 0.5)
    sc = hair.Scalp(h)
    for n, make in hair.STYLES.items():
        if n not in hair.FOR[key]: continue
        m = rigid(make(sc), 6, 10)
        m.a['slot'] = np.round(np.clip(m.a.get('cover', np.ones(len(m.v))) / 1.25, 0, 1) * 255)  # cards keep their coverage here
        if n not in hair.BEARDS: drape_w(m, h)
        out[n] = m
    def worn(m, hang=False):
        slot, layer = m.a['slot'], m.a['layer']
        m = rigid(m, 0, 0); m.a['slot'], m.a['layer'] = slot, layer; m.a['uv'] = m.a.pop('hang')
        m.a['ao'] = 0.6 + 0.4 * np.clip(m.a['shade'], 0, 1)
        if hang: drape_w(m, h)
        return m
    if key != 'c':
        out['ridges'] = worn(crown.crest(sc))
        out['warcrest'] = worn(crown.crest(sc, True))
        out['cords'] = worn(crown.cords(sc, 0.34 if key == 'f' else 0.22), True)
    if key == 'f':
        m = rigid(hair.spikes(sc), 3, 3); m.a['uv'] = np.zeros((len(m.v), 2)); out['spikes'] = m
    return h, out


def chars(which='mfc'):
    for key in which:
        meta = json.load(open(f'{CH}/{key}.json')); h, parts = parts_of(key)
        meta['eye'] = [round(float(x), 5) for x in (*h.eye, h.eye_r)]
        cols = {f: [] for f in ('v', 't', 'n', 'uv', 'w', 'm', 'tan', 'cut')}; vo = io = 0
        for n in sorted(parts):
            m = parts[n]; g = lambda f: getattr(m, f) if f in ('v', 't', 'n') else m.a[f]
            v, t = g('v'), g('t'); card = int(g('layer')[0] >= 10)
            if n in ('hands', 'handR'): t = lod(v, t, g('uv'), 0.3)
            lo = t
            if n == 'head':
                lo = far_head(v, t, g('uv'), g('layer')[t[:, 0]] == 6)
            if getattr(m, 'coarse', None) is not None: lo = m.coarse
            elif card and 'lod' in m.a: lo = t[g('lod')[t[:, 0]] > 0.75]
            elif card and n == 'lashes': lo = t[:0]
            elif not card and len(t) > 500 and n != 'head':
                uv = g('uv') if n in SKIN else np.zeros((len(v), 2)); grp = (g('slot') * 16 + g('layer'))[t[:, 0]]
                # distant figures keep to a budget however finely the near ones are made
                frac, least = (min(0.35, FAR.get(n, 1500) / len(t)), 120) if n in FAR else (0.35, 300)
                lo = np.concatenate([lod(v, t[grp == k], uv, frac) if (grp == k).sum() > least and k != 9 * 16 + 6 else t[grp == k] for k in dict.fromkeys(grp.tolist())])
            assert len(v) < 65536, n
            meta['parts'][n] = [vo, len(v), io, t.size, card, io + t.size, lo.size]
            t = np.concatenate([t, lo])
            cols['v'].append(v); cols['t'].append(t); cols['n'].append(g('n')); cols['uv'].append(g('uv')); cols['w'].append(g('w'))
            cols['m'].append(np.stack([g('slot'), g('layer'), np.clip(g('ao'), 0, 1) * 255, np.clip(g('shade') / 2, 0, 1) * 255], 1))
            cols['cut'].append(m.a['cut'] if 'cut' in m.a else np.zeros(len(v)))
            cols['tan'].append(m.a['tan'] if 'tan' in m.a else np.zeros((len(v), 3)))
            vo += len(v); io += t.size
        C = {f: np.concatenate(x) for f, x in cols.items()}
        W = np.nan_to_num(C['w']); W[W.sum(1) < 1e-6, 0] = 1
        top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= tw.sum(1, keepdims=True)
        wq = np.round(tw * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)
        pk = Pack(kind='chars', **meta)
        pk.add('pos', np.round(C['v'] * 8000), 'i2'); pk.add('nrm', np.round(C['n'] * 127), 'i1'); pk.add('tan', np.round(C['tan'] * 127), 'i1')
        pk.add('uv', np.round(np.clip(C['uv'], 0, 1) * 65535), 'u2'); pk.add('j', top, 'u1'); pk.add('w', wq, 'u1'); pk.add('m', np.round(C['m']), 'u1')
        pk.add('cut', C['cut'], 'u1'); pk.add('idx', C['t'], 'u2')
        pk.save(f'{OUT}/body_{key}.slk')
        np.savez(f'{CH}/{key}.parts.npz', **{f'{n}|{f}': (getattr(m, f) if f in ('v', 't', 'n') else m.a[f]) for n, m in parts.items() if n in ('head', 'lashes', 'ridges', 'warcrest') or n in hair.BEARDS for f in ('v', 't', 'n', 'layer', 'src', 'uv') if f in ('v', 't', 'n') or f in m.a})


def hair_tex():
    from PIL import Image
    Image.fromarray((np.clip(hair.atlas(), 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/tex/hair.webp', quality=80, method=5, exact=True, alpha_quality=80)
    print('hair', os.path.getsize(f'{OUT}/tex/hair.webp') // 1024, 'KB')


if __name__ == '__main__':
    os.makedirs(f'{OUT}/tex', exist_ok=True)
    chars(next((a for a in sys.argv[2:] if set(a) <= set('mfc')), 'mfc'))
    if "notex" not in sys.argv: hair_tex()
