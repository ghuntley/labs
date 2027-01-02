# A hand of ripe bananas (CC0 scan), origin at the centre.
from _common import *
def make():
    import bake
    lo, hi = scan_bounds('bananas', ['bunch']); c = (lo + hi) / 2
    bake.ship_scan('banana', 'bananas', 512, 3000, Sc(1.5) @ T(*-c), ['bunch'], sss=[0xffd060, 0.4, 0.1, 0.05])
