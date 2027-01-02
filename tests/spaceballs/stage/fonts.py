# Fonts used to draw lettering into textures. The same faces the game's signage already uses
# (see tests/spaceballs/gfx/fonts.py), fetched from github.com/google/fonts. Only rendered pixels ship.
import os, functools
from common import SRC
import fetch

G = 'https://raw.githubusercontent.com/google/fonts/main/'
FONTS = {
    'tech': 'ofl/michroma/Michroma-Regular.ttf', 'wide': 'ofl/michroma/Michroma-Regular.ttf', 'cond': 'ofl/barlowcondensed/BarlowCondensed-Bold.ttf',
    'sans': 'ofl/barlow/Barlow-SemiBold.ttf', 'bold': 'ofl/barlow/Barlow-ExtraBold.ttf', 'roman': 'ofl/cinzel/Cinzel%5Bwght%5D.ttf',
    'marker': 'apache/permanentmarker/PermanentMarker-Regular.ttf', 'mono': 'ofl/vt323/VT323-Regular.ttf', 'stencil': 'ofl/blackopsone/BlackOpsOne-Regular.ttf',
    'script': 'ofl/pacifico/Pacifico-Regular.ttf', 'tube': 'ofl/righteous/Righteous-Regular.ttf', 'retro': 'ofl/shrikhand/Shrikhand-Regular.ttf',
    'type': 'apache/specialelite/SpecialElite-Regular.ttf',
}

def path(k):
    u = FONTS[k]; n = os.path.basename(u).split('%5B')[0]
    if not n.endswith('.ttf'): n += '.ttf'
    return fetch.save(G + u, f'{SRC}/fonts/{n}')

@functools.lru_cache(None)
def font(k, size):
    from PIL import ImageFont
    f = ImageFont.truetype(path(k), int(size))
    if k == 'roman':
        try: f.set_variation_by_axes([700])
        except Exception: pass
    return f
