"""Builds the cast assets.  python build.py [kit] [skin] [wear] [animals]"""
import sys, os, json
import numpy as np
from geo import *


def kit():
    import kit, people, lashes
    bodies = {n: people.get_body(n) for n in people.BODIES}
    import faces, multiprocessing
    faces.morphs()
    import inspect, re
    src = inspect.getsource(people)
    keys = {m.group(1): people.hash_s(m.group(0)) for m in re.finditer(r"'(\w+)':\s*H_\(.*", src)}
    todo = [n for n in people.HEADS if not os.path.exists(f'{CACHE}/head_{n}_{keys[n]}.pkl')]
    with multiprocessing.get_context('fork').Pool(4) as pool:
        for n, h in zip(todo, pool.map(people.make_head, todo)): cached(f'head_{n}_{keys[n]}', lambda: h)
    heads = {n: cached(f'head_{n}_{keys[n]}', None) for n in people.HEADS}
    pk = kit.build(bodies, heads)
    import skin
    pk.meta['skins'] = {n: r4(hexc(t), 3) for n, (_, t, _) in skin.SKINS.items()}
    pk.save('kit.bin')
    lashes.texture()


if __name__ == '__main__':
    steps = sys.argv[1:] or ['kit', 'skin', 'wear', 'animals']
    for s in steps:
        if s == 'kit': kit()
        else: __import__(s).main()
