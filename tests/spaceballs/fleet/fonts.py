"""Fetches open fonts from github.com/google/fonts and subsets them to woff2 for in-world signage.
  python3 tests/spaceballs/fleet/fonts.py [cache dir]     (needs fonttools and brotli)
"""
import sys, os, io, urllib.request, urllib.parse
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib import instancer

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../../games/spaceballs/assets/fleet/fonts'))
CACHE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/spaceballs-src'
FONTS = {
    'wide': 'ofl/michroma/Michroma-Regular.ttf',
    'cond': 'ofl/barlowcondensed/BarlowCondensed-SemiBold.ttf',
    'marker': 'apache/permanentmarker/PermanentMarker-Regular.ttf',
    'serif': 'ofl/cinzel/Cinzel[wght].ttf',
    'retro': 'ofl/righteous/Righteous-Regular.ttf',
    'term': 'ofl/vt323/VT323-Regular.ttf',
    'script': 'ofl/greatvibes/GreatVibes-Regular.ttf',
}
os.makedirs(OUT, exist_ok=True); os.makedirs(CACHE + '/fonts', exist_ok=True)
for k, src in FONTS.items():
    p = f'{CACHE}/fonts/{k}.ttf'
    if not os.path.exists(p):
        open(p, 'wb').write(urllib.request.urlopen('https://raw.githubusercontent.com/google/fonts/main/' + urllib.parse.quote(src)).read())
    f = TTFont(p)
    if 'fvar' in f: f = instancer.instantiateVariableFont(f, {'wght': 700})
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga', 'calt']; o.name_IDs = [0, 1, 2, 13, 14]
    s = subset.Subsetter(o); s.populate(unicodes=list(range(32, 127)) + [0xa9, 0xb0, 0xb7, 0xe9, 0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2665, 0x2605])
    s.subset(f); f.flavor = 'woff2'; f.save(f'{OUT}/{k}.woff2')
    print(k, os.path.getsize(f'{OUT}/{k}.woff2') // 1024, 'K')
