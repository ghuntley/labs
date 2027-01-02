# Builds the Earth sets and bakes their light.
#   python build.py [set ...] [-q draft|final] [-n] [-p]
#   -n only authors, -p renders path-traced previews to $EARTH_WORK/prev.
import sys, os, time, glob, importlib, subprocess, traceback, argparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import scene, kit, surf, export

def load_sets():
    for f in sorted(glob.glob(os.path.join(HERE, 'sets', '*.py'))):
        if not os.path.basename(f).startswith('_'): importlib.import_module('sets.' + os.path.basename(f)[:-3])

def author(id, v, b):
    S = scene.Set(id, v, b); t = time.time(); scene.SETS[id]['fn'](S)
    print(f'[build] {id}:{v} {S.tris()} tris, {len(S.insts)} pieces, {len(S.lights)} lights in {time.time() - t:.1f}s', flush=True); return S

def run(id, q, dry, prev):
    spec = scene.SETS[id]; vs = scene.PLACES[id][1]
    for b, group in ([(vs[0], vs)] if spec['share'] else [(v, [v]) for v in vs]):
        out = sig = None
        for v in group:
            S = author(id, v, b)
            if dry:
                for p in S.parts: surf.resolve(p.mat)
                continue
            if out is None: out = export.Out(id if spec['share'] else f'{id}_{b}', S); sig = (S.tris(), len(S.insts))
            elif sig != (S.tris(), len(S.insts)): raise RuntimeError(f'{id}:{v} geometry differs from {b}: {sig} vs {(S.tris(), len(S.insts))}')
            out.variant(v, S)
        if dry: continue
        path = out.save(); cmd = [sys.executable, os.path.join(HERE, '../light/bake.py'), path, '-q', q]
        if prev:
            for v in group: subprocess.run(cmd + ['-v', 'default' if v == group[0] else v, '--preview', f'{WORK}/prev/{id}_{v}.jpg'], check=True)
        else: subprocess.run(cmd, check=True)

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('sets', nargs='*'); ap.add_argument('-q', default='final'); ap.add_argument('-n', action='store_true'); ap.add_argument('-p', action='store_true')
    a = ap.parse_args(); load_sets(); bad = 0
    for id in a.sets or list(scene.SETS):
        try: run(id, a.q, a.n, a.p)
        except Exception: traceback.print_exc(); bad += 1; print('FAILED', id, flush=True)
    if not (a.n or a.p): export.index()
    sys.exit(1 if bad else 0)
