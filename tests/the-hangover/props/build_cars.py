"""Builds every vehicle into assets/props/cars/. blender -b --python build_cars.py -- [names] [lite|full]"""
import os, sys, time, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import save, args, bl_clear
import cars, fleet

A = args(); only = [a for a in A if a not in ('lite', 'full')]
for name in ['classic', *cars.ALL]:
    if only and name not in only: continue
    for lite in (False, True):
        if lite and name == 'classic': continue
        if ('lite' in A and not lite) or ('full' in A and lite): continue
        t = time.time(); bl_clear()
        try:
            if name == 'classic':
                import classic; m = classic.build()
            else: m = cars.ALL[name](lite)
            print(name, 'lite' if lite else 'full', m.tris(), 'tris', f'{time.time() - t:.1f}s', flush=True)
            save(m, f'cars/{name}{"_lo" if lite else ""}.glb')
        except Exception:
            traceback.print_exc(); print('FAILED', name, flush=True)
