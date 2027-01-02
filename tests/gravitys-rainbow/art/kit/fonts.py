# Openly licensed fonts used to draw lettering (SIL OFL / Apache 2.0, from github.com/google/fonts).
import os, functools
from common import SRC
import fetch

G = 'https://raw.githubusercontent.com/google/fonts/main/'
FONTS = {
    'cond': 'ofl/oswald/Oswald%5Bwght%5D.ttf', 'sans': 'ofl/oswald/Oswald%5Bwght%5D.ttf', 'tall': 'ofl/bebasneue/BebasNeue-Regular.ttf',
    'serif': 'ofl/playfairdisplay/PlayfairDisplay%5Bwght%5D.ttf', 'roman': 'ofl/cinzel/Cinzel%5Bwght%5D.ttf',
    'old': 'ofl/oldstandardtt/OldStandard-Bold.ttf', 'book': 'ofl/oldstandardtt/OldStandard-Regular.ttf', 'garamond': 'ofl/ebgaramond/EBGaramond%5Bwght%5D.ttf',
    'fraktur': 'ofl/unifrakturmaguntia/UnifrakturMaguntia-Book.ttf', 'deco': 'ofl/limelight/Limelight-Regular.ttf', 'fell': 'ofl/imfellenglish/IMFeENrm28P.ttf',
    'type': 'apache/specialelite/SpecialElite-Regular.ttf', 'mono': 'ofl/courierprime/CourierPrime-Regular.ttf', 'monob': 'ofl/courierprime/CourierPrime-Bold.ttf',
    'hand': 'ofl/caveat/Caveat%5Bwght%5D.ttf', 'script': 'apache/homemadeapple/HomemadeApple-Regular.ttf', 'chalk': 'ofl/kalam/Kalam-Regular.ttf',
    'slab': 'ofl/alfaslabone/AlfaSlabOne-Regular.ttf', 'fat': 'ofl/abrilfatface/AbrilFatface-Regular.ttf', 'stencil': 'ofl/stardosstencil/StardosStencil-Bold.ttf',
    'geo': 'ofl/josefinsans/JosefinSans%5Bwght%5D.ttf', 'ultra': 'apache/ultra/Ultra-Regular.ttf',
}
WEIGHT = {'cond': 600, 'sans': 500, 'serif': 700, 'roman': 700, 'hand': 600, 'geo': 700, 'garamond': 500}


def path(k):
    u = FONTS.get(k, FONTS['cond']); n = os.path.basename(u).split('%5B')[0]
    if not n.endswith('.ttf'): n += '.ttf'
    return fetch.save(G + u, f'{SRC}/fonts/{n}')


@functools.lru_cache(None)
def font(k, size):
    from PIL import ImageFont
    f = ImageFont.truetype(path(k), max(6, int(size)))
    if k in WEIGHT:
        try: f.set_variation_by_axes([WEIGHT[k]])
        except Exception: pass
    return f
