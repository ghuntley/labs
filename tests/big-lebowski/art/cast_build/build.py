"""Builds the cast assets.  python build.py [kit] [skin] [wear] [animals]"""
import sys, os, json
import numpy as np
from geo import *


def kit():
    import kit, people, lashes
    bodies = {n: people.get_body(n) for n in people.BODIES}
    import faces, multiprocessing
    faces.morphs()
    keys = {n: people.head_key(n) for n in people.HEADS}
    todo = [n for n in people.HEADS if not os.path.exists(f'{CACHE}/head_{n}_{keys[n]}.pkl')]
    with multiprocessing.get_context('fork').Pool(4) as pool:
        for n, h in zip(todo, pool.map(people.make_head, todo)): cached(f'head_{n}_{keys[n]}', lambda: h)
    heads = {n: people.head(n) for n in people.HEADS}
    pk = kit.build(bodies, heads)
    import skin
    pk.meta['skins'] = {n: r4(hexc(t), 3) for n, (_, t, _) in skin.SKINS.items()}
    import portrait
    for n in portrait.LOOKS:
        if not os.path.exists(f'{OUT}/skin/{n}.webp'): portrait.build(n)
        pk.meta['skins'][n] = r4(portrait.tone_of(n), 3)
    pk.save('kit.bin')
    lashes.texture()


if __name__ == '__main__':
    steps = sys.argv[1:] or ['kit', 'skin', 'wear', 'animals']
    for s in steps:
        if s == 'kit': kit()
        else: __import__(s).main()
