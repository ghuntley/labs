"""Builds the surfaces and picture sheets of the southern acts.
python3 south/make.py [name ...]     (no names builds everything)"""
import sys, importlib, os, glob
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import build
for f in sorted(glob.glob(os.path.join(HERE, 't_*.py'))): importlib.import_module(os.path.basename(f)[:-3])
for k in sys.argv[1:] or list(build.JOBS):
    print('building', k, flush=True); build.JOBS[k]()
