"""Rebuilds the cast assets.   python build.py [base] [heads] [shared] [wear] [crowd]
Run fetch.sh first. Faces come from portrait.py, clips from ../kit/anim/build.py, lip sync from ../lips.py."""
import sys, os
from geo import *


def base():
    import export; export.base()


def heads(only=None):
    import export, portrait
    for n in only or portrait.CAST:
        if os.path.exists(f'{portrait.PORTRAITS}/{n}.npz'): export.head(n)


def shared():
    import export, lashes, skin, detail, hands, fabric
    lashes.texture(); skin.mouth_tex(); export.shared_maps()
    detail.eye_tex(); detail.pore_tile(); detail.wrinkles()
    if not os.path.exists(f'{OUT}/skin/hands.webp'): hands.maps()
    if not os.path.exists(f'{OUT}/fabric/all.webp'): fabric.main()


def wear():
    import wear as w; w.main([])


def crowd():
    import crowd as c; c.main()


if __name__ == '__main__':
    for s in sys.argv[1:] or ['base', 'heads', 'shared', 'wear', 'crowd']: globals()[s]()
