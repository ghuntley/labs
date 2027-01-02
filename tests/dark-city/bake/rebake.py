"""Rebuilds every baked light file.

  bash tests/dark-city/bake/rebake.sh [options]
    --only REGEX     just the sets or chapter/scene names matching; other files are kept
    --from STEP      reuse earlier steps: observe | capture | bake | pack   (default observe)
    --fast           fewer samples, for trying things
    --work DIR       scratch space (default $BAKE_HOME/work)
    --out DIR        where files go (default games/dark-city/assets/bake)
    --budget MB      total size allowed (default 13.5)
    --jobs N         browsers capturing side by side (default 2)
    --list           print the plan and stop
"""
import argparse, hashlib, json, os, pickle, re, shutil, subprocess, sys, time, traceback
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ROOT = os.path.abspath(os.path.join(HERE, '../../..'))
STEPS = ['observe', 'capture', 'bake', 'pack']


def run_node(args, log=None):
    return subprocess.Popen(['node', os.path.join(HERE, 'capture.mjs'), *args], cwd=ROOT, stdout=log, stderr=subprocess.STDOUT if log else None)


def fan(items, jobs, make, work, tag):
    """Runs capture.mjs over items in `jobs` browsers."""
    if not items: return
    jobs = max(1, min(jobs, len(items)))
    procs = []
    for j in range(jobs):
        part = items[j::jobs]; lf = os.path.join(work, f'{tag}{j}.log')
        procs.append((run_node(make(part, j), open(lf, 'w')), lf))
    pos = [0] * len(procs)
    while True:
        alive = any(p.poll() is None for p, _ in procs)
        for k, (_, lf) in enumerate(procs):
            with open(lf, errors='replace') as f:
                f.seek(pos[k]); txt = f.read(); cut = txt.rfind('\n') + 1
                if not alive: cut = len(txt)
                pos[k] += len(txt[:cut].encode())
                for line in txt[:cut].splitlines():
                    if line.startswith(('observed', 'captured', 'FAIL', 'pageerror')): print(' ', line[:300], flush=True)
        if not alive: break
        time.sleep(2)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only'); ap.add_argument('--from', dest='start', default='observe', choices=STEPS)
    ap.add_argument('--fast', action='store_true'); ap.add_argument('--list', action='store_true')
    ap.add_argument('--work', default=os.path.join(os.environ.get('BAKE_HOME', '/tmp/dcbake'), 'work'))
    ap.add_argument('--out', default=os.path.join(ROOT, 'games/dark-city/assets/bake'))
    ap.add_argument('--budget', type=float, default=13.5); ap.add_argument('--jobs', type=int, default=2)
    ap.add_argument('--look', default='{}')
    a = ap.parse_args()
    import plan
    W = a.work; os.makedirs(W, exist_ok=True); start = STEPS.index(a.start); t0 = time.time()

    sf = os.path.join(W, 'scenes.json')
    with open(sf, 'w') as f: subprocess.run(['node', os.path.join(HERE, 'scenes.mjs')], cwd=ROOT, stdout=f, check=True)
    scenes = json.load(open(sf)); O = plan.load_over()
    todo = [s for s in scenes if plan.wanted(O, s) and (not a.only or re.search(a.only, f"{s['set']} {s['ch']}/{s['sc']}"))]
    seen = lambda s: os.path.join(W, 'seen', f"{s['ch']}__{s['sc']}", 'seen.json')
    stale = lambda s: not os.path.exists(seen(s)) or not open(seen(s)).read(8).startswith('{"v":4')
    obs = [f"{s['ch']}/{s['sc']}" for s in todo if (start == 0 and not a.list) or stale(s)]
    if obs:
        print(f'watching {len(obs)} scenes', flush=True)
        fan(obs, a.jobs, lambda part, j: ['observe', os.path.join(W, 'seen'), *part], W, 'observe')

    E = plan.build(scenes, W, a.only)
    json.dump(E, open(os.path.join(W, 'plan.json'), 'w'))
    for e in E:
        st = e['states']
        print(f"{e['name']:26s} {len(st[0]['plan']['lamps']):3d} lamps {st[0]['plan']['groups'] - 1} switched  {' '.join(e['entry']['scenes'])}" + (f"  blend {e['extra']['blend']}" if 'blend' in e['extra'] else ''))
    if a.list: return

    # capture
    jobs = []; code = ''.join(open(os.path.join(HERE, f)).read() for f in ('stage.js', 'sample.js'))
    for e in E:
        for s in e['states']:
            j = s['job']; d = j['dir']; h = hashlib.sha1((json.dumps(j, sort_keys=True) + code).encode()).hexdigest()
            stamp = os.path.join(d, 'job.sha')
            fresh = os.path.exists(stamp) and open(stamp).read() == h and os.path.exists(os.path.join(d, 'scene.json'))
            if start <= 1 or not fresh:
                shutil.rmtree(d, ignore_errors=True); os.makedirs(d); j = dict(j, sha=h); jobs.append(j)
    if jobs:
        print(f'capturing {len(jobs)} states', flush=True)
        def mk(part, k):
            f = os.path.join(W, f'jobs{k}.json'); json.dump(part, open(f, 'w')); return ['capture', f]
        fan(jobs, a.jobs, mk, W, 'capture')
        for j in jobs:
            if os.path.exists(os.path.join(j['dir'], 'mesh.u32')): open(os.path.join(j['dir'], 'job.sha'), 'w').write(j['sha'])

    # bake
    import bake, pack
    good, failed = [], []
    for e in E:
        try:
            prev = None
            for s in e['states']:
                d = s['job']['dir']; p = dict(s['plan'])
                if os.path.isdir(d): open(os.path.join(d, 'sig.u8'), 'wb').write(bytes(e['sig']))
                if not os.path.exists(os.path.join(d, 'job.sha')): raise RuntimeError('capture missing')
                if prev is not None:
                    v = prev['vol']; p['grid'] = dict(cell=float(v['cell']), n=[int(x) for x in v['n']], lo=[float(x) for x in v['lo']]); p['bounds'] = [float(x) for x in prev['region']]
                    p['channels'] = [dict(p=l['p'], spot=l['spot'], ch=l['ch']) for l in prev['lamps'] if l.get('ch', -1) >= 0]
                pf, rf = os.path.join(d, 'plan.json'), os.path.join(d, 'raw.pkl')
                txt = json.dumps(p, sort_keys=True)
                same = os.path.exists(pf) and open(pf).read() == txt and os.path.exists(rf)
                open(pf, 'w').write(txt)
                prev = pickle.load(open(rf, 'rb')) if (start > 2 and same) else bake.run(d, p, a.fast)
            good.append(e)
        except Exception:
            traceback.print_exc(); failed.append(e['name'])

    # pack, within budget
    os.makedirs(a.out, exist_ok=True)
    mf = os.path.join(a.out, 'index.json')
    index = json.load(open(mf)) if (a.only and os.path.exists(mf)) else {'sets': {}}
    redone = {s for e in E for s in e['entry']['scenes']}
    for sid in list(index['sets']):
        keep = []
        for x in index['sets'][sid]:
            if redone & set(x.get('scenes', [])) or any(x['file'] == e['entry']['file'] for e in E):
                f = os.path.join(a.out, x['file'])
                if os.path.exists(f): os.remove(f)
            else: keep.append(x)
        index['sets'][sid] = keep
    if not a.only:
        for f in os.listdir(a.out):
            if f.endswith('.bin'): os.remove(os.path.join(a.out, f))
    other = sum(os.path.getsize(os.path.join(a.out, f)) for f in os.listdir(a.out) if f.endswith('.bin'))
    room = a.budget * 1e6 - other
    base = {**O.get('*', {}).get('look', {}), **json.loads(a.look)}
    squeeze = 0
    for attempt in range(4):
        sizes = {}
        for e in good:
            look = {**base, **e['look']}
            if squeeze: look['quality'] = max(40, look.get('quality', pack.LOOK['quality']) - squeeze); look['squeeze'] = squeeze
            sizes[e['name']] = pack.write(os.path.join(a.out, e['entry']['file']), [s['job']['dir'] for s in e['states']], look, e['extra'])
        total = sum(sizes.values())
        if total <= room or not total: break
        squeeze += max(6, int(60 * (1 - room / total)) + 4); print(f'{total / 1e6:.2f} MB is over budget; squeezing by {squeeze}')
    for e in good: index['sets'].setdefault(e['set'], []).append(e['entry'])
    index['sets'] = {k: v for k, v in sorted(index['sets'].items()) if v}
    index['v'] = 2
    json.dump(index, open(mf, 'w'), separators=(',', ':'))
    print(f"{len(good)} bakes, {(total + other) / 1e6:.2f} MB in all, {time.time() - t0:.0f}s" + (f"; FAILED: {' '.join(failed)}" if failed else ''))
    sys.exit(1 if failed else 0)


if __name__ == '__main__': main()
