"""Builds the cast assets.  python build.py [kit] [skin] [wear] [hair] [props]"""
import sys, os, json
import numpy as np
from geo import *


def kit():
    import kit, people, lashes
    bodies = {n: people.get_body(n) for n in people.BODIES}
    heads = {n: people.make_head(n) for n in people.HEADS}
    pk = kit.build(bodies, heads)
    import skin
    pk.meta['skins'] = {n: r4(hexc(t), 3) for n, (_, t, _) in skin.SKINS.items()}
    pk.save('kit.bin')
    lashes.texture()


if __name__ == '__main__':
    steps = sys.argv[1:] or ['kit', 'skin', 'wear']
    for s in steps:
        if s == 'kit': kit()
        else: __import__(s).main()
