# Slothrop's ukulele (CC0 scan), lying on its back.
from _common import *
def make():
    import bake
    bake.ship_scan('ukulele', 'Ukulele_01', 512, 3500, T(0, 0.022, 0.26) @ Rx(-PI / 2))
