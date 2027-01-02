# Fetches OFL signage fonts from the google/fonts repository and packs them as small woff2 files.
#   python3 tests/spaceballs/gfx/fonts.py [cache dir]      (needs fonttools and brotli)
import os, sys, urllib.request
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib import instancer

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../../games/spaceballs/assets/gfx/fonts')
CACHE = os.path.join(sys.argv[1] if len(sys.argv) > 1 else '/tmp/spaceballs-src', 'fonts')
BASE = 'https://github.com/google/fonts/raw/main/ofl/'
# name: (folder, file, weight for variable fonts)
FONTS = {
    'tech': ('michroma', 'Michroma-Regular.ttf', None),
    'stencil': ('blackopsone', 'BlackOpsOne-Regular.ttf', None),
    'condensed': ('barlowcondensed', 'BarlowCondensed-Bold.ttf', None),
    'terminal': ('vt323', 'VT323-Regular.ttf', None),
    'royal': ('cinzel', 'Cinzel%5Bwght%5D.ttf', 700),
    'script': ('pacifico', 'Pacifico-Regular.ttf', None),
    'retro': ('shrikhand', 'Shrikhand-Regular.ttf', None),
}


def get(path):
    dst = os.path.join(CACHE, path.replace('/', '_'))
    if not os.path.exists(dst):
        os.makedirs(CACHE, exist_ok=True)
        open(dst, 'wb').write(urllib.request.urlopen(BASE + path, timeout=60).read())
    return dst


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    notes, body = [], ''
    for name, (folder, file, wght) in FONTS.items():
        lic = open(get(f'{folder}/OFL.txt'), encoding='utf-8').read()
        head, _, rest = lic.partition('This Font Software is licensed')
        notes.append(f'{name}.woff2 ({file.replace("%5B", "[").replace("%5D", "]")}): {" ".join(head.split())}')
        body = 'This Font Software is licensed' + rest
        f = TTFont(get(f'{folder}/{file}'))
        if wght: f = instancer.instantiateVariableFont(f, {'wght': wght})
        o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga']; o.name_IDs = ['*']; o.notdef_outline = True
        s = subset.Subsetter(o); s.populate(unicodes=list(range(0x20, 0x7f)) + list(range(0xa0, 0x100)) + [0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2026, 0x2122])
        s.subset(f); f.flavor = 'woff2'; f.save(os.path.join(OUT, name + '.woff2'))
    open(os.path.join(OUT, 'OFL.txt'), 'w').write('\n'.join(notes) + '\n\n' + body)
