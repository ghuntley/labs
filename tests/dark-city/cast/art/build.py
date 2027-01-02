"""Builds the cast into games/dark-city/assets/cast.
python build.py [heads] [ghead] [faces] [wear] [hair] [tex] [kit] [only=name,name] [force]"""
import sys, os, json, zlib, glob, time, traceback
import numpy as np
from multiprocessing import get_context
from common import *

os.makedirs(f'{WORK}/meta', exist_ok=True)


def meta_path(kind, n): return f'{WORK}/meta/{kind}_{n}.json'
def put(kind, n, m): json.dump(m, open(meta_path(kind, n), 'w'))
def get(kind, n): return json.load(open(meta_path(kind, n))) if os.path.exists(meta_path(kind, n)) else None


def do_head(fr):
    from face import kit; from head import write_head; from frames import frame
    write_head(kit(), frame(fr), f'{OUT}/head_{fr}.bin')


def do_face(n):
    import roster, face
    try:
        import people
        src = people.ALT if os.environ.get('ALT') else people.G
        if n in src:
            import gface
            spec = dict(src[n], id=n); t = time.time()
            if 'style' in roster.FACES[n]: spec.setdefault('style', roster.FACES[n]['style'])
            put('f', n, gface.build(spec, f'{WORK}/prev_{n}.png' if os.environ.get('PREV') else None)); return f'face {n} {time.time() - t:.0f}s'
        spec = dict(roster.FACES[n], id=n); t = time.time(); m = face.build_face(spec, f'{WORK}/prev_{n}.png' if os.environ.get('PREV') else None)
        A = face.atlas(m['fr']); z = np.load(f'{WORK}/face_{n}.npz')
        pk = Pack(); pk.add('d', delta(np.round((z['P'] - A.P) * 20000))); pk.add('n', np.round(z['N'] * 127).T, 'i1'); pk.save(f'{OUT}/f/{n}.bin')
        put('f', n, m); return f'face {n} {time.time() - t:.0f}s'
    except Exception: return f'FAIL face {n}\n{traceback.format_exc()}'


def do_wear(n):
    import wardrobe
    from cloth import Garment
    from bake import finish, write_part, lowpoly, show
    from rig import wsum, CLOTH
    try:
        fr, res, fn, opt = wardrobe.WEAR[n]; t = time.time()
        g = Garment(n, fr, res); fn(g)
        occ = []
        if opt.get('head'):
            from face import kit; H = kit().H; occ = [(g.f.F.v[H.src], H.T)]
        d = finish(g, S=res, grime=opt.get('grime', .3), seed=zlib.crc32(n.encode()) % 100, occluders=occ, ao_reach=opt.get('reach', .18))
        assert np.isfinite(d['v']).all() and np.isfinite(d['n']).all(), 'nan'
        bad = d['W'].sum(1) < .5; assert not bad.any(), f'{bad.sum()} unweighted'
        pk = Pack(); lo = lowpoly(g)
        m = write_part(pk, 'g', d, lo); pk.meta.update(m); pk.save(f'{OUT}/g/{n}.bin')
        save(d['A'], f'g/{n}.webp', opt.get('q', 78)); save(d['B'], f'g/{n}_n.webp', opt.get('q', 78))
        info = {k: v for k, v in g.meta.items() if k != 'after'}
        info.update(fr=fr, res=res, **{k: v for k, v in opt.items() if k in ('on', 'skin', 'hide', 'hairk')})
        cl = wsum(d['W'], CLOTH) > .3
        if cl.any(): info['hem'] = round(float(d['v'][cl, 1].min()), 3)
        info['zones'] = sorted(set(int(z) for z in np.unique(d['zone'])))
        put('g', n, info)
        if os.environ.get('PREV'): show(d, f'{WORK}/prev_{n}.png', size=384)
        return f'wear {n} {m["nt"]} tris ({m.get("nlo", 0)}) {time.time() - t:.0f}s'
    except Exception: return f'FAIL wear {n}\n{traceback.format_exc()}'


def do_hair(n):
    import hair
    from bake import write_part
    try:
        fr, style = n.split('_', 1); d, src, tex = hair.build(fr, style)
        pk = Pack(); m = write_part(pk, 'h', d, d.get('lo')); pk.meta.update(m)
        if d.get('groom'): import groom; groom.write(pk, d['groom'])
        pk.save(f'{OUT}/h/{n}.bin'); put('h', n, dict(fr=fr, tex=src))
        path = f'{OUT}/h/{src}.webp'
        if not os.path.exists(path) or src == n:
            tmp = f'{OUT}/h/{src}.{os.getpid()}.webp'; save(tex, tmp, 80); os.replace(tmp, path)
        return f'hair {n} {m["nt"]} tris'
    except Exception: return f'FAIL hair {n}\n{traceback.format_exc()}'


def do_tex():
    from sources import FABRICS
    from cloth import MATS
    # tiling detail, one 256 cell per surface: rg normal, b shade. 4 x 4 cells.
    cell = {'wool': ('wool', 1.), 'tweed': ('tweed', 1.), 'cotton': ('linen', .8), 'leather': ('leather', 1.), 'satin': ('satin', .7), 'knit': ('knit', 1.),
            'felt': ('felt', .8), 'velvet': ('velvet', .8), 'denim': ('denim', 1.), 'fur': ('teddy', 1), 'plain': ('jersey', .6), 'straw': ('terry', 1.)}
    C = 256; atlas = np.zeros((C * 4, C * 4, 3), np.float32); atlas[..., :2] = .5; atlas[..., 2] = .5
    for i, m in enumerate(MATS):
        y, x = (i // 4) * C, (i % 4) * C
        if m == 'skin' or m == 'metal' or m not in cell or cell[m][0] not in FABRICS:
            if m == 'skin': h = noise(C, 1.2, 1) * .5 + noise(C, 4, 2) * .5; nm = bump(h, .5, True); sh = .5 + .05 * noise(C, 6, 3)
            elif m == 'fur': h = noise(C, (6, 1), 1); nm = bump(h, 1., True); sh = .5 + .2 * h
            elif m == 'straw':
                yy, xx = np.mgrid[0:C, 0:C] / C * 16; h = np.sin(xx * 6.283) * np.sign(np.sin(yy * 3.1416 + (xx // 1) * 3.1416)) ; nm = bump(ndimage.gaussian_filter(h, 1, mode='wrap'), 2, True); sh = .5 + .15 * h
            else: h = noise(C, (1, 12), 5); nm = bump(h, .15, True); sh = .5 + .06 * noise(C, 8, 6)
        else:
            k, s = cell[m]; d = f'{SRC}/ph/{FABRICS[k]}'
            nm = (load(f'{d}/nor.jpg', C)[..., :2] - .5) * 2 * s; L = lum(load(f'{d}/diff.jpg', C)); L = L - ndimage.gaussian_filter(L, 24, mode='wrap')
            sh = .5 + np.clip(L / (L.std() + 1e-4), -3, 3) * .1
        atlas[y:y + C, x:x + C] = np.dstack([nm * .5 + .5, sh])
    save(atlas, 'weave.webp', 88)


def do_kit():
    import roster, wardrobe
    from rig import BONES, PARENT, BIND, TRACKS, PANELS
    from cloth import MATS
    from form import form
    from scipy.spatial.transform import Rotation as Rot
    from head import SHAPES
    kit = dict(bones=BONES, parent=[BONES.index(PARENT[b]) if PARENT[b] else -1 for b in BONES], tracks=len(TRACKS), panels=PANELS, mats=MATS, shapes=list(SHAPES),
               bind={b: [round(float(x), 5) for x in Rot.from_matrix(BIND[b]).as_quat()] for b in BONES if not np.allclose(BIND[b], np.eye(3))}, frames={}, faces={}, wear={}, hair=[], cast={})
    for fr in 'mfk':
        f = form(fr); F = f.F
        kit['frames'][fr] = dict(h=round(F.h, 3), sex=F.sex, joints=[[round(float(x), 4) for x in F.J[b]] for b in BONES], eye=[round(float(x), 4) for x in F.eye])
    for n in roster.FACES:
        m = get('f', n)
        if m: kit['faces'][n] = m
    for n in wardrobe.used():
        m = get('g', n)
        if m: kit['wear'][n] = m
    kit['hair'] = {n: get('h', n)['tex'] for n in wardrobe.hair_list() if get('h', n)}
    for n, c in roster.CAST.items():
        if c['face'] not in kit['faces']: print('no face for', n); continue
        for w in c['wear']:
            if w[0] not in kit['wear']: print('missing', w[0], 'for', n)
            elif kit['wear'][w[0]]['fr'] != kit['faces'][c['face']]['fr']: print('FRAME MISMATCH', n, w[0])
        if c.get('hair') and c['hair'][0] not in kit['hair']: print('missing hair', c['hair'][0])
        kit['cast'][n] = c
    json.dump(kit, open(f'{OUT}/kit.json', 'w'), separators=(',', ':'))
    # drop whatever the kit no longer names
    live = {'f': set(kit['faces']), 'g': set(kit['wear']), 'h': set(kit['hair']) | set(kit['hair'].values())}
    for d, names in live.items():
        for p in glob.glob(f'{OUT}/{d}/*'):
            n = os.path.basename(p).split('.')[0]
            if n not in names and not (n.endswith(('_n', '_m')) and n[:-2] in names): os.remove(p)
    import credits, people; credits.write(set(kit['hair'].values()), {people.G[n]['photo'] for n in kit['faces'] if kit['faces'][n].get('g') and people.G.get(n, {}).get('photo')})
    tot = sum(os.path.getsize(p) for p in glob.glob(f'{OUT}/**/*', recursive=True) if os.path.isfile(p))
    print(f'kit: {len(kit["cast"])} cast, {len(kit["faces"])} faces, {len(kit["wear"])} garments, {len(kit["hair"])} hair; {tot / 1e6:.2f} MB')


if __name__ == '__main__':
    args = sys.argv[1:]; only = next((a[5:].split(',') for a in args if a.startswith('only=')), None); force = 'force' in args or only
    what = [a for a in args if '=' not in a and a != 'force'] or ['heads', 'tex', 'faces', 'wear', 'hair', 'kit']
    import roster, wardrobe
    pick = lambda kind, names: [n for n in names if (n in only if only else (force or not get(kind, n)))]
    if 'faces' in what and not os.environ.get('ALT'):
        import people, gnmfit
        todo = [people.G[n]['photo'] for n in pick('f', list(roster.FACES)) if people.G.get(n, {}).get('photo') and not os.path.exists(gnmfit.path(people.G[n]['photo']))]
        if todo:
            gnmfit.see(todo)
            for i in todo: gnmfit.run(i)
    with get_context('spawn').Pool(int(os.environ.get('JOBS', 4))) as pool:
        if 'heads' in what: pool.map(do_head, 'mfk')
        if 'ghead' in what:
            import gkit, gparts; gkit.write(); gparts.write()
        if 'tex' in what: do_tex()
        for w, kind, fn, names in (('faces', 'f', do_face, list(roster.FACES)), ('wear', 'g', do_wear, wardrobe.used()), ('hair', 'h', do_hair, wardrobe.hair_list())):
            if w in what:
                for r in pool.imap_unordered(fn, pick(kind, names)): print(r, flush=True)
    if 'kit' in what or only: do_kit()
