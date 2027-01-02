"""Cuts the lettering used by the act 1 pictures down to Latin subsets. python3 fonts.py"""
import os, re
from texlib import FONTS, SRC, OUT, fetch
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

PICK = {'hand': ('pen', 500), 'scrawl': ('scrawl', None), 'serif': ('serifb', None), 'cond': ('cond', None), 'script': ('brush', None), 'child': ('child', None), 'cursive': ('hand', None)}
chars = ''.join(chr(c) for c in range(32, 127)) + '¢£éè½·—–’“”'
lic = []
for out, (name, w) in PICK.items():
    path, credit = FONTS[name]
    base = 'https://raw.githubusercontent.com/google/fonts/main/'
    src = fetch(base + path, f'{SRC}/fonts/{name}.ttf')
    f = TTFont(src)
    if w and 'fvar' in f: f = instancer.instantiateVariableFont(f, {'wght': w})
    o = subset.Options(); o.flavor = 'woff'; o.layout_features = ['kern', 'liga']; o.name_IDs = [0, 1, 2, 3, 4, 6, 13, 14]; o.hinting = False
    s = subset.Subsetter(o); s.populate(text=chars); s.subset(f)
    fam = 'A1' + out.capitalize()
    for r in f['name'].names:
        if r.nameID in (1, 4, 6, 16): r.string = fam
        if r.nameID == 3: r.string = fam + '-subset'
    f.flavor = 'woff'; p = f'{OUT}/{out}.woff'; f.save(p)
    d = os.path.dirname(path); lf = 'OFL.txt' if d.startswith('ofl') else 'LICENSE.txt'
    t = open(fetch(base + d + '/' + lf, f'{SRC}/fonts/{name}.lic')).read()
    open(f'{SRC}/fonts/{out}.txt', 'w').write(t)
    print(out, credit, os.path.getsize(p) // 1024, 'K |', t.strip().splitlines()[0][:150])
