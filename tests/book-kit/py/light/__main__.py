"""python -m light bake <scene>... --out DIR [--quality preview|draft|final] [--variant a,b] [-j N] [--set key=value]
                     [--profile full|lite|volume] [--budget KB]
python -m light combine a.bin b.bin [name=c.bin] --id ID --out DIR [bake options]   one set sharing geometry across captures
python -m light layout <file.json>                                                 what s.layout() reads from a file
python -m light preview <scene> --out DIR [--variant v] [--size 640x360] [--spp 48]
python -m light info <set dir>
python -m light presets"""
import argparse, json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor


def main():
    ap = argparse.ArgumentParser(prog='light', description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=['bake', 'combine', 'preview', 'info', 'presets', 'layout'])
    ap.add_argument('scenes', nargs='*')
    ap.add_argument('--out', default='out')
    ap.add_argument('--quality', default=None)
    ap.add_argument('--variant', default=None)
    ap.add_argument('-j', '--jobs', type=int, default=1, help='scenes baked side by side')
    ap.add_argument('--set', action='append', default=[], help='override a bake setting, e.g. density=24')
    ap.add_argument('--size', default='640x360')
    ap.add_argument('--spp', type=int, default=48)
    ap.add_argument('--exposure', type=float, default=None)
    ap.add_argument('--profile', default=None, help='full, lite or volume')
    ap.add_argument('--budget', type=float, default=None, help='kilobytes of light per variant')
    ap.add_argument('--id', default=None)
    a = ap.parse_args()
    over = {}
    for kv in a.set:
        k, v = kv.split('=', 1)
        try:
            over[k] = json.loads(v)
        except ValueError:
            over[k] = v
    extra_flags = (['--profile', a.profile] if a.profile else []) + (['--budget', str(a.budget)] if a.budget else [])
    if a.profile:
        over['profile'] = a.profile
    if a.budget:
        over['budgetKB'] = a.budget
    if a.cmd == 'combine':
        from .combine import combine
        from .pipeline import bake
        bake(combine(a.scenes, a.id), a.out, a.quality, a.variant.split(',') if a.variant else None, **over)
    elif a.cmd == 'layout':
        from . import layout
        from .util import jsonable
        for s in a.scenes:
            L = layout.read(s, a.variant)
            print(json.dumps(jsonable({**{k: v for k, v in L.items() if k not in ('src', 'rooms', 'given')}, 'portals': L.portals()}), indent=1))
    elif a.cmd == 'presets':
        from .presets import PRESETS, PRACTICALS
        print('presets:', ' '.join(PRESETS)); print('practicals:', ' '.join(PRACTICALS))
    elif a.cmd == 'info':
        from . import util  # noqa
        import kitpack
        for s in a.scenes:
            man, _ = kitpack.load(os.path.join(s, 'set.bin'))
            print(json.dumps(man, indent=1)[:4000])
            print('cost', json.dumps(man.get('cost')), {k: v.get('kb') for k, v in man['variants'].items()})
            for v in man['variants'].values():
                m, arr = kitpack.load(os.path.join(s, v['light']))
                print(json.dumps({k: (x if k not in ('lights', 'keys') else len(x)) for k, x in m.items()}, indent=1)[:4000])
    elif a.cmd == 'preview':
        from .pipeline import preview
        w, h = map(int, a.size.split('x'))
        for s in a.scenes:
            preview(s, a.out, a.variant, w, h, a.spp, exposure=a.exposure)
    else:
        vs = a.variant.split(',') if a.variant else None
        if a.jobs > 1 and len(a.scenes) > 1:
            env = {**os.environ, 'KIT_THREADS': str(max(1, (os.cpu_count() or 4) // a.jobs))}
            env['PYTHONPATH'] = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + os.pathsep + env.get('PYTHONPATH', '')
            extra = (['--quality', a.quality] if a.quality else []) + (['--variant', a.variant] if a.variant else []) + [x for kv in a.set for x in ('--set', kv)] + extra_flags
            run = lambda s: subprocess.run([sys.executable, '-m', 'light', 'bake', s, '--out', a.out, *extra], env=env).returncode
            with ThreadPoolExecutor(a.jobs) as ex:
                sys.exit(1 if any(ex.map(run, a.scenes)) else 0)
        from .pipeline import bake
        for s in a.scenes:
            bake(s, a.out, a.quality, vs, **over)


main()
