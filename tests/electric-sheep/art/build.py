# blender -b --python build.py -- <out dir> [--preview] [--samples N] [--insert-only] set [set...]
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit, common, finish, sets_home, sets_city, sets_far
from mathutils import Vector

# Sets used for interviews get a sharper crop around the subject at mark 'a'.
CLOSE = {'rosen': 3.0, 'dressing': 2.6, 'mission': 3.0, 'office': 3.0, 'checkpoint': 3.0, 'squat': 2.8, 'hotel': 2.6, 'ruin': 2.8, 'opera': 5.0, 'car_day': 2.4, 'car': 2.4}

a = sys.argv[sys.argv.index('--') + 1:]
out = a.pop(0); preview = '--preview' in a; samples = 24; only = '--insert-only' in a
if preview: a.remove('--preview')
if only: a.remove('--insert-only')
if '--samples' in a: i = a.index('--samples'); samples = int(a[i + 1]); del a[i:i + 2]
for name in a or list(common.SETS):
    if os.environ.get('SKIP') and os.path.exists(f'{out}/{name}.done'): continue
    t = time.time(); kit.reset()
    try: views = common.SETS[name]()
    except Exception:
        import traceback; traceback.print_exc(); print('FAILED', name, flush=True); continue
    for vn, v in views.items():
        finish.apply(vn, v)
        v = dict(v); s = v.pop('samples', samples)
        if vn in CLOSE:
            m = kit.META['marks']['a']; x, y, z = m['p']
            v['close'] = ((x, -z, y + (1.22 if m.get('pose') else 1.55)), CLOSE[vn])
        if only:
            c = v['close']; kit.insert(out, vn, v['loc'], v['target'], v['hfov'], c[0], c[1], samples=s, exposure=v.get('exposure', 1.0))
        else: kit.shoot(out, vn, samples=s, preview=preview, **v)
        print(f'SHOT {vn} {time.time() - t:.0f}s', flush=True)
    if not preview: open(f'{out}/{name}.done', 'w').close()
