"""Paths shared by the craft pipeline. Borrows the generic modelling and ray tracing code of
tests/neuromancer/art/world (geo, bl, baker, lmap, gentex helpers)."""
import os, sys
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, '../../..'))
OUT = os.path.join(REPO, 'games/blindsight/assets/craft')
WORK = os.environ.setdefault('NM_WORK', '/tmp/bs/craft')
SRC = os.environ.get('BS_SRC', '/tmp/wit/src')
os.environ.setdefault('NUMBA_CACHE_DIR', WORK + '/nb')
for p in (os.path.join(REPO, 'tests/neuromancer/art/world'), os.path.join(HERE, '../art'), os.path.join(HERE, '../core'), HERE):
    if p in sys.path: sys.path.remove(p)
    sys.path.insert(0, p)
# `geo` and `kit` exist in both trees; the neuromancer ones win here.
sys.path.remove(os.path.join(REPO, 'tests/neuromancer/art/world')); sys.path.insert(1, os.path.join(REPO, 'tests/neuromancer/art/world'))
os.makedirs(OUT, exist_ok=True); os.makedirs(WORK, exist_ok=True)


def art(name):
    """A module of tests/blindsight/art whose name clashes with the neuromancer tree."""
    import importlib.util
    spec = importlib.util.spec_from_file_location('bs_' + name, os.path.join(HERE, '../art', name + '.py'))
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m
