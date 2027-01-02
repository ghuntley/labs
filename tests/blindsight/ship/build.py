"""Builds and bakes the ship's sets.
  python build.py [theseus tent lair pens shuttle pod ...] [-q draft|final] [--preview] [--nobake] [--only part] [-v variant]
"""
import sys, argparse, importlib
import common, world

ap = argparse.ArgumentParser(); ap.add_argument('sets', nargs='*', default=['theseus']); ap.add_argument('-q', default='draft'); ap.add_argument('--preview', action='store_true')
ap.add_argument('--nobake', action='store_true'); ap.add_argument('--only'); ap.add_argument('-v', action='append'); ap.add_argument('--cam', action='append', default=[])
a = ap.parse_args()
for n in a.sets:
    S = (importlib.import_module(n).build if n == 'theseus' else importlib.import_module('cabins').BUILD[n])(a.only); path = world.export(S)
    extra = sum((['-v', v] for v in a.v or []), [])
    if a.preview: world.bake(path, a.q, '--preview', f'/tmp/prev_{n}.jpg', *extra, *sum((['--cam', c] for c in a.cam), []))
    elif not a.nobake:
        world.bake(path, a.q, *extra)
