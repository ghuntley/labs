"""python -m light bake <scene>... --out DIR [--quality preview|draft|final] [--variant a,b] [-j N] [--set key=value]
python -m light preview <scene> --out DIR [--variant v] [--size 640x360] [--spp 48]
python -m light info <set dir>
python -m light presets"""
import argparse, json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor


def main():
    ap = argparse.ArgumentParser(prog='light', description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=['bake', 'preview', 'info', 'presets'])
    ap.add_argument('scenes', nargs='*')
    ap.add_argument('--out', default='out')
    ap.add_argument('--quality', default=None)
    ap.add_argument('--variant', default=None)
    ap.add_argument('-j', '--jobs', type=int, default=1, help='scenes baked side by side')
    ap.add_argument('--set', action='append', default=[], help='override a bake setting, e.g. density=24')
    ap.add_argument('--size', default='640x360')
    ap.add_argument('--spp', type=int, default=48)
    ap.add_argument('--exposure', type=float, default=None)
    a = ap.parse_args()
    over = {}
    for kv in a.set:
        k, v = kv.split('=', 1)
        try:
            over[k] = json.loads(v)
        except ValueError:
            over[k] = v
    if a.cmd == 'presets':
        from .presets import PRESETS, PRACTICALS
        print('presets:', ' '.join(PRESETS)); print('practicals:', ' '.join(PRACTICALS))
    elif a.cmd == 'info':
        from . import util  # noqa
        import kitpack
        for s in a.scenes:
            man, _ = kitpack.load(os.path.join(s, 'set.bin'))
            print(json.dumps(man, indent=1)[:4000])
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
            extra = (['--quality', a.quality] if a.quality else []) + (['--variant', a.variant] if a.variant else []) + [x for kv in a.set for x in ('--set', kv)]
            run = lambda s: subprocess.run([sys.executable, '-m', 'light', 'bake', s, '--out', a.out, *extra], env=env).returncode
            with ThreadPoolExecutor(a.jobs) as ex:
                sys.exit(1 if any(ex.map(run, a.scenes)) else 0)
        from .pipeline import bake
        for s in a.scenes:
            bake(s, a.out, a.quality, vs, **over)


main()
