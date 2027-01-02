"""Builds the cast of The Dark Forest into games/the-dark-forest/assets/cast/.
   python build.py [kit] [maps] [wear] [people] [only=name,name] [redo=item,item] [rebake]"""
import sys, os, json, zlib, pickle, shutil, glob, re
import numpy as np, cv2
from geo import *
import roster


def hexof(c): return '#%02x%02x%02x' % tuple(int(round(v * 255)) for v in np.clip(c, 0, 1))


def scalp_of(style):
    import wear, topo, model, skin
    if not style: return None
    hm = wear.load('h', style)['hm']
    if hm.scalp is None: return None
    H = model.head(); vid = topo.head_topo().vid
    from scipy.spatial import cKDTree
    full = np.asarray(hm.scalp)[cKDTree(H.V[vid]).query(H.V)[1]]
    return full


def bake_opts(p):
    o = dict(fem=p['fem'], age=float(np.clip((p['age'] - 28) / 50, 0, 1)), **p.get('skin', {}))
    return o


def raw_bake(p, force=False):
    """The portrait baked into head UVs, cached."""
    import portrait
    o = bake_opts(p); src = o.get('src', p['name'])
    key = zlib.crc32((repr(o) + str(os.path.getmtime(f'{WORK}/fit/{src}.npz')) + open(os.path.join(HERE, 'portrait.py')).read() + 'd1').encode())
    f = f'{CACHE}/bake_{p["name"]}_{key}.npz'
    if os.path.exists(f) and not force:
        z = np.load(f); return {k: z[k] for k in z.files}
    for old in glob.glob(f'{CACHE}/bake_{p["name"]}_*.npz'): os.remove(old)
    r = portrait.bake(p['name'], o)
    r = dict(alb=(np.clip(r['alb'], 0, 1) * 255 + 0.5).astype(np.uint8), nrm=(np.clip(r['nrm'], 0, 1) * 255 + 0.5).astype(np.uint8), tone=r['tone'], iris=r['iris'], hair=r['hair'] if r['hair'] is not None else np.zeros(3))
    np.savez(f, **r); return r


def child_skin(p):
    """Painted, never photographed."""
    import skin
    alb, tone = skin.albedo(p['name'], p.get('tone', '#d8b49a'), True, 0.0, kid=True)
    b = skin.front_to_uv(skin.brow_strip(thick=0.9, arch=0.5, length=0.8, density=0.55, lift=0.003, seed=7), box=skin.BROW_BOX)
    alb = lerp(alb, hexc(p['hc']) * 1.6 + alb * 0.2, (np.clip(b, 0, 1) * 0.6)[..., None])
    return alb, tone


def finish_skin(p, alb, tone):
    """Scalp under the hair, stubble and grime, painted into this person's albedo."""
    import skin, portrait
    from portrait import to_lin, to_srgb
    F = skin.fields(); C = skin.common(); n = alb.shape[0]
    col = to_lin(alb); hc = to_lin(hexc(p['hc']))
    sc = scalp_of(p['hair'])
    if sc is not None:
        m = skin.hb(sc) * p.get('scalp', 0.85)
        st = skin.strand_noise(n, 3, 4, 0.5, 0.1)
        m = np.clip(m * (0.8 + 0.4 * st * (1 - m)), 0, 1)
        col = lerp(col, lerp(col * 0.5, hc + 0.006, 0.85), m[..., None])
    stub = p.get('stubble', 0)
    if stub:
        import beard
        P = F['P'].astype(float); e = beard.cheek_line(P, 0.004) + C['nz'][3] * 0.012
        full = ss(-0.004, 0.022, e) * (1 - np.clip(skin.blur(C['lips'], 3) * 1.8, 0, 1)) * (1 - F['inside']) * (1 - F['ears'])
        st = np.maximum(skin.strand_noise(n, 4, 3, 0.6, -0.3), skin.strand_noise(n, 5, 4, 0.5, 0.2))
        bc = to_lin(hexc(p.get('bc', p['hc'])))
        m = np.clip(full * stub * (0.6 + 0.5 * st), 0, 1)
        if p.get('carry'):  # only where the photograph's own beard runs out
            th = np.arctan2(np.abs(F['P'][..., 0]), F['P'][..., 2] - 0.02)
            m = m * np.maximum(ss(0.7, 1.15, th), ss(0.205, 0.18, F['P'][..., 1]))
        col = lerp(col, lerp(col * np.array([0.55, 0.54, 0.56]), bc + 0.008, 0.7), m[..., None])
    if p.get('grime'):
        g = ss(0.3, 1.8, C['sn'][0] * 0.6 + C['sn'][2] * 0.6) * p['grime'] * (1 - F['inside'])
        col = col * lerp(np.ones(3), np.array([0.6, 0.55, 0.5]), g[..., None])
    return to_srgb(col)


def used_items(p):
    out = {w['g'] for c in p['costumes'].values() for w in c}
    for k in ('hair', 'beard'):
        if p.get(k): out.add(p[k])
    return out


def person(name, force=False):
    import heads, kit, hair
    p = roster.CAST[name]; t = p['tier']
    pk = Pack(cast=2, height=p['height'], form=p['form'], tier=t, costumes=p['costumes'])
    for k in ('hair', 'hc', 'beard', 'bc', 'rest', 'aged', 'express', 'skinp', 'hairp', 'over', 'glasses', 'headless', 'marks', 'screen'):
        if p.get(k) is not None: pk.meta[k] = p[k]
    if p.get('headless'):
        save_img(np.full((8, 8, 3), 0.5), f'{name}.webp'); pk.save(f'{name}.bin'); return
    src = p.get('same', name); q = roster.CAST[src]
    hd = heads.make(src, q.get('shape', {}), q['fem'])
    kit.add_head(pk, hd)
    if src != name:
        shutil.copy(f'{OUT}/{src}.webp', f'{OUT}/{name}.webp')
        meta = json.load(open(f'{CACHE}/meta_{src}.json'))
    else:
        if q.get('shape', {}).get('child'):
            alb, tone = child_skin(q); nrm = None; iris = '#3a2416'
        else:
            r = raw_bake(q, force); alb, tone, nrm, iris = r['alb'] / 255, r['tone'], r['nrm'], hexof(r['iris'])
        alb = finish_skin(q, alb, tone)
        size, qual = [(2048, 84), (1024, 84), (768, 80), (512, 78)][t]
        if nrm is not None and t < 3:
            import detail
            o = bake_opts(q); ns = [2048, 1024, 512][t]
            a2, nrm = detail.enrich(alb, nrm / 255, o['age'], q['fem'], max(ns, 1024), o.get('pores', 1.0), o.get('lines', 1.0), bool(zlib.crc32(name.encode()) & 1))
            alb = a2
        save_img(alb, f'{name}.webp', qual, size if size != alb.shape[0] else None)
        meta = dict(tone=r4(tone, 3), iris=q.get('eyes', iris))
        if nrm is not None and t < 3:
            save_img(nrm, f'n/{name}.webp', [70, 72, 72][t], ns if ns != nrm.shape[0] else None); meta['nrm'] = f'n/{name}.webp'
        json.dump(meta, open(f'{CACHE}/meta_{name}.json', 'w'))
    pk.meta.update(meta)
    if 'eyes' in p: pk.meta['iris'] = p['eyes']
    if q['age'] > 40 and 'age' not in (p.get('skinp') or {}): pk.meta['skinp'] = {**(p.get('skinp') or {}), 'age': round(min(1, (q['age'] - 40) / 40) * 0.6, 2)}
    pk.save(f'{name}.bin')


def describe():
    """tests/the-dark-forest/people/cast.json"""
    import wardrobe
    out = {}
    for n, p in roster.CAST.items():
        e = dict(age=p['age'], sex='female' if p['fem'] else 'male', height=p['height'], build=p.get('build', p['form']), appearance=p['look'],
                 hair=dict(style=p['hair'] or 'none', colour=p['hc'], **({'beard': p['beard']} if p.get('beard') else {}), **({'stubble': p['stubble']} if p.get('stubble') else {})),
                 costumes={k or 'usual': [f"{w['g']} ({', '.join(w['m'])})" for w in c] for k, c in p['costumes'].items()})
        if p.get('when'): e['when'] = p['when']
        out[n] = e
    json.dump(out, open(os.path.join(HERE, '../cast.json'), 'w'), indent=1, ensure_ascii=False)


def main(args):
    opt = dict(a.split('=', 1) for a in args if '=' in a); steps = [a for a in args if '=' not in a and a != 'rebake'] or ['kit', 'maps', 'wear', 'people']
    only = opt['only'].split(',') if 'only' in opt else None
    import hair, wear
    if not os.path.exists(f'{WORK}/hair/cards.webp') or 'maps' in args: hair.atlas()
    if 'maps' in steps:
        import maps; maps.build()
    if 'kit' in steps:
        import kit, fabric
        kit.build(dict(fabric=fabric.main(), tiles=r4(hair.tiles(), 4))).save('kit/kit.bin')
    used = set().union(*[used_items(p) for p in roster.CAST.values()])
    known = {n for _, n in wear.jobs()}
    assert used <= known, used - known
    todo = wear.build(opt.get('redo', '').split(','))
    if 'wear' in steps: wear.pack(used, None if 'all' in opt.get('redo', '') else set(todo))
    if "wear" in steps:
        import credits; credits.main()
    if 'people' in steps:
        names = [n for n in roster.CAST if not only or n in only]
        names.sort(key=lambda n: 'same' in roster.CAST[n])
        first = [n for n in names if 'same' not in roster.CAST[n]]
        nj = int(os.environ.get('JOBS', 3))
        if len(first) > 2 and nj > 1:
            import subprocess
            env = {**os.environ, 'NUMBA_NUM_THREADS': '1', 'OMP_NUM_THREADS': '1', 'OPENBLAS_NUM_THREADS': '1'}
            ps = [subprocess.Popen([sys.executable, os.path.abspath(__file__), '--people', '1' if 'rebake' in args else '0'] + first[i::nj], env=env) for i in range(nj)]
            for pr in ps: assert pr.wait() == 0
        else:
            for n in first: person(n, 'rebake' in args)
        for n in names:
            if n not in first: person(n)
    describe()


if __name__ == '__main__':
    if sys.argv[1:2] == ['--people']:
        for n in sys.argv[3:]: person(n, sys.argv[2] == '1')
    else: main(sys.argv[1:])
