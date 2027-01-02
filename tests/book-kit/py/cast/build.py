"""Builds a whole cast from a recipe file.

    python py/cast/build.py cast.json --out games/<slug>/assets/kit/cast [--only a,b] [--jobs 3] [--bodies dir] [--fast]
           [--budget 10] [--sheet sheet.jpg] [--standalone]
--budget (MB) lowers the tiers of the least important figures until the cast is expected to fit.
--standalone writes self-contained packs without the shared rig.
"""
import argparse, hashlib, importlib, json, os, sys, time, traceback
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import numpy as np
import kitpack


def fname(id): return id.replace(':', '.')


class Ctx(dict):
    __getattr__ = dict.get

    def tex(self, name, img, **kw):
        from cast.geo import save_img
        rel = f'{fname(self["id"])}_{name}.webp'; save_img(img, os.path.join(self['out_dir'], rel), **kw); self['files'].append(rel); return rel

    def reuse(self, key, make):
        """Files made once per distinct `key` within one person, so costumes share them. make(tex) -> json-able result."""
        h = hashlib.sha1(json.dumps(key, sort_keys=True, default=str).encode()).hexdigest()[:8]
        stem = f"{self['person']}_{h}"; memo = os.path.join(self['memo'], stem + '.json')
        if os.path.exists(memo):
            res, files = json.load(open(memo))
            if all(os.path.exists(os.path.join(self['out_dir'], f)) for f in files): self['files'] += files; return res
        from cast.geo import save_img
        files = []
        def tex(name, img, **kw):
            rel = f'{stem}_{name}.webp'; tmp = os.path.join(self['out_dir'], f'{rel}.{os.getpid()}.webp'); save_img(img, tmp, **kw)
            os.replace(tmp, os.path.join(self['out_dir'], rel)); files.append(rel); return rel
        res = make(tex); tmp = f'{memo}.{os.getpid()}'; json.dump([res, files], open(tmp, 'w')); os.replace(tmp, memo)
        self['files'] += files; return res

    def shared(self, name, fn, **kw):
        from cast.geo import save_img
        rel = f'shared/{name}.webp'; p = os.path.join(self['out_dir'], rel)
        if not os.path.exists(p):
            tmp = f'{p}.{os.getpid()}.webp'; save_img(fn(), tmp, **kw); os.replace(tmp, p)
        return rel


def hooks(mod=None):
    for m in ([mod] if mod else ['attire.hooks', 'attire']):
        try: return importlib.import_module(m)
        except ImportError:
            if mod: raise
    return None


def attire_view(body):
    """The body in the form py/attire expects: T-pose, canonical joints."""
    from cast import skel
    t = body.in_pose('T'); L = dict(t.landmarks)
    L.update(nose=L['noseTip'], mouthL=L['mouthCornerL'], mouthR=L['mouthCornerR'], browL=L['browMidL'], browR=L['browMidR'],
             jawL=L['jawAngleL'], jawR=L['jawAngleR'], neckBase=(L['c7'] + L['suprasternal']) / 2)
    i, w = skel.top4(skel.fold(t.W)[:, :skel.NCANON])
    masks = {**t.masks, 'face': t.mask('face')}
    return dict(V=t.V, T=t.T, N=t.N, joints=np.array([t.JT[b] for b in skel.CANON]), J=i, W=w / 255.0, sex=t.meta['sexK'], age=t.meta['age'],
                height=t.meta['height'], minor=bool(t.meta.get('minor')), landmarks=L, masks=masks, shapes=t.morphs, id=t.meta['id'], measures=t.measures, body=t)


def build_one(job):
    r, o = job
    from cast import assemble, export, look, base
    try:
        t0 = time.time()
        ctx = Ctx(id=r['id'], costume=r.get('costume', ''), tier='extra' if r['tier'] == 'talk' else r['tier'], castTier=r['tier'], out_dir=o['out'], shared_dir=os.path.join(o['out'], 'shared'),
                  rng=np.random.default_rng(r['seed']), fast=o['fast'], files=[], person=r.get('person', r['id']), memo=o['memo'])
        H = hooks(o.get('attire')) if r.get('attire') else None
        from cast import recipe
        minor = recipe.is_minor(r)
        if H and hasattr(H, 'prepare'): H.prepare(r, ctx)
        if minor: r['minor'] = True; recipe.guard(r)
        p = assemble.assemble(r, morph_names=export.morph_set(r['tier']))
        body = assemble.fit_body(p)
        if o.get('bodies'):
            from cast import gltf
            stem = os.path.join(o['bodies'], fname(r['id'])); body.save(stem + '.body.bin'); gltf.export_body(body, stem)
        extra = {}
        if H and H.__name__ == 'attire':
            q = {'hero': 'hero', 'support': 'hero', 'talk': 'extra', 'extra': 'extra', 'crowd': 'crowd'}[r['tier']]
            res = H.dress(attire_view(body), r['attire'], o['out'], name=fname(r['id']), quality=q) or {}
            if res.get('file'):
                extra['fitted'] = res['file']; ctx['files'] += [res['file']] + list(res.get('files') or [])
                if res.get('hide') is not None: body.hide(np.asarray(res['hide'], bool), margin=0)
                if res.get('scalp') is not None: body.paint('scalp', np.asarray(res['scalp'], float), res.get('scalp_color'))
                extra['sockets'] = res.get('sockets') or {}
                if res.get('stubble') is not None: body.paint('stubble', np.asarray(res['stubble'], float), res.get('scalp_color'))
                if res.get('cover'): body.cover = dict(res['cover'])
        elif H:
            if hasattr(H, 'dress'): H.dress(body, r['attire'], ctx)
            if hasattr(H, 'finish'): H.finish(body, ctx)
        dressed = bool(extra.get('fitted')) or any(pt.slot not in ('hair', 'beard', 'brows', 'head', 'face') for pt in body.parts)
        if minor: r['minor'] = True; recipe.guard(r)
        lk = look.make(p, body, ctx); lk.update(extra); lk['base'] = not minor and not dressed
        # attire dresses at runtime when it is installed, so the cover goes under that too
        lk['worn'] = bool(H) and base.wears(r.get('attire'))
        rel = fname(r['id']) + '.bin'
        n, meta = export.write(p, body, lk, os.path.join(o['out'], rel), o.get('rig'))
        size = n + sum(os.path.getsize(os.path.join(o['out'], f)) for f in set(ctx['files']) if os.path.exists(os.path.join(o['out'], f)))
        tris = sum(export.tris(pt) for pt in meta['parts'])
        print(f"{r['id']}: {tris} tris, {size / 1e3:.0f} kB, {time.time() - t0:.1f}s", flush=True)
        return r['id'], dict(id=r['id'], file=rel, person=meta['person'], costume=meta['costume'], sex=r['sex'], age=r['age'], minor=minor, height=r['height'],
                             build=r['buildName'], tier=r['tier'], tags=r['tags'], bytes=size, tris=tris, files=sorted(set(ctx['files'])))
    except Exception:
        traceback.print_exc(); return r['id'], None


# Expected kilobytes per figure with the shared rig, and the order in which tiers give way.
COST = {'hero': 600, 'support': 250, 'talk': 130, 'extra': 70, 'crowd': 30}
LOWER = {'hero': 'support', 'support': 'talk', 'talk': 'extra'}


def fit_budget(todo, mb):
    """Lower tiers, cheapest loss first, until the estimate fits. Figures tagged 'keep' or with "pin": true stay."""
    def total():
        seen, kb = set(), 1200
        for _, r in todo:
            k = (r['person'], r['tier'], json.dumps(r['skin'], sort_keys=True, default=str), round(r['age']))
            kb += COST[r['tier']] * (0.35 if k in seen else 1); seen.add(k)
        return kb
    for tier in ('talk', 'support', 'hero'):
        for _, r in reversed(todo):
            if total() <= mb * 1000: return total() / 1000
            if r['tier'] == tier and not r.get('pin') and 'keep' not in r['tags']: r['tier'] = LOWER[tier]; print(f"budget: {r['id']} {tier} -> {r['tier']}")
    return total() / 1000


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('recipe'); ap.add_argument('--out', required=True); ap.add_argument('--only'); ap.add_argument('--jobs', type=int, default=3)
    ap.add_argument('--bodies', help='also save fitting bodies here'); ap.add_argument('--attire', help='module with dress hooks')
    ap.add_argument('--fast', action='store_true'); ap.add_argument('--sheet')
    ap.add_argument('--budget', type=float, help='megabytes for the whole cast'); ap.add_argument('--standalone', action='store_true')
    a = ap.parse_args(argv)
    from cast import recipe, export, topo, faces
    doc = recipe.read(a.recipe); todo = recipe.expand(doc)
    budget = a.budget or doc.get('budget') or doc.get('budget_mb')
    if budget: print(f'budget {budget} MB, estimate {fit_budget(todo, budget):.1f} MB')
    if a.only: keep = a.only.split(','); todo = [t for t in todo if t[0] in keep or t[1]['person'] in keep]
    os.makedirs(a.out, exist_ok=True)
    topo.head(); topo.body(); topo.mouth(); faces.morphs()   # warm shared caches before forking
    if not a.fast:
        from cast import skin, bodyskin, look
        skin.zones(1024)['P']; skin._wrinkles(); bodyskin.maps(1024); bodyskin.vertex_fields(); look.head_aux()
    from cast.geo import CACHE
    out = os.path.abspath(a.out); memo = os.path.join(CACHE, 'memo-' + hashlib.sha1(out.encode()).hexdigest()[:10]); os.makedirs(memo, exist_ok=True)
    o = dict(out=out, fast=a.fast, bodies=a.bodies, attire=a.attire, memo=memo)
    if not a.standalone:
        from cast import look
        o['rig'] = 'shared/rig.bin'; tiers = {r['tier'] for _, r in todo}; man = os.path.join(out, 'cast.bin')
        if a.only and os.path.exists(man): tiers |= {f['tier'] for f in kitpack.load(man)[0]['figures'].values()}
        tiers = sorted(tiers)
        export.write_rig(os.path.join(out, o['rig']), look.shared_aux(), tiers)
    jobs = [(r, o) for _, r in todo]
    if a.jobs > 1 and len(jobs) > 1:
        import multiprocessing
        with multiprocessing.get_context('fork').Pool(a.jobs) as pool: res = pool.map(build_one, jobs, 1)
    else: res = [build_one(j) for j in jobs]
    man = os.path.join(a.out, 'cast.bin')
    figs = kitpack.load(man)[0]['figures'] if a.only and os.path.exists(man) else {}
    figs.update({k: v for k, v in res if v})
    for k, v in figs.items(): v['costumes'] = [f['costume'] for f in figs.values() if f['person'] == v['person'] and f['costume']]
    kitpack.Pack(kind='cast', v=1, figures=figs, shared={}).save(man)
    size = lambda d: sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d) if os.path.isfile(os.path.join(d, f)))
    sh = os.path.join(out, 'shared')
    print(f"total {(sum(os.path.getsize(os.path.join(out, f)) for f in {x for v in figs.values() for x in [v['file'], *v.get('files', [])]} if os.path.exists(os.path.join(out, f))) + (size(sh) if os.path.isdir(sh) else 0)) / 1e6:.2f} MB for {len(figs)} figures")
    if a.sheet:
        import subprocess
        subprocess.run(['node', os.path.join(HERE, '../../tools/cast/sheet.mjs'), o['out'], a.sheet], check=False)
    bad = [k for k, v in res if not v]
    if bad: print('FAILED', ' '.join(bad)); sys.exit(1)


if __name__ == '__main__': main()
