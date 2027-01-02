"""Builds Blender models for one owner.

  blender -b --python tests/spaceballs/art/build.py -- tests/spaceballs/<owner>/models.py [name ...]

In models.py:
  from build import *          # kit primitives, M, glow, plain, gloss, metal, glass, model
  OWNER = 'world'
  @model(ao=1.0, ground=True)
  def crate(m): m.box(WOOD, 0, 0, 0, 1, 1, 1, b=.02)
writes games/spaceballs/assets/<OWNER>/crate.bin, loaded in game as 'world/crate'.
Blender axes: Z up, front faces -Y. In game that front is +Z and Blender +X stays +X.
"""
import sys, os, math, random, runpy, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

REG = {}
def model(ao=1.0, ground=True, name=None):
    def d(f): REG[name or f.__name__] = (f, ao, ground); return f
    return d

WOOD = M('wood'); MARBLE = M('marble'); HULL = M('metal'); RUST = M('rust'); CONC = M('concrete'); ROCK = M('rock'); CLOTH = M('cloth'); STONE = M('old')
GOLD = metal('#d4a64a'); STEEL = metal('#9aa0a8'); DARK = metal('#2a2c30'); CHROME = M('chrome', '#e8ecf0'); BLACK = plain('#0c0c0e'); EBONY = gloss('#0e0f12')

if __name__ == '__main__':
    import bpy, build
    bpy.ops.wm.read_factory_settings(use_empty=True)
    args = sys.argv[sys.argv.index('--') + 1:]
    src, want = os.path.abspath(args[0]), args[1:]
    sys.path.insert(0, os.path.dirname(src))
    g = runpy.run_path(src)
    owner = g.get('OWNER') or os.path.basename(os.path.dirname(src))
    bad = 0
    for n, (f, ao, ground) in build.REG.items():
        if want and n not in want: continue
        try:
            m = Model(f'{owner}/{n}', ao, ground); f(m); m.export()
        except Exception:
            bad += 1; print('FAILED', n); traceback.print_exc()
    sys.exit(1 if bad else 0)
