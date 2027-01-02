# Openly licensed fonts used to draw signage (SIL OFL / Apache 2.0, from github.com/google/fonts).
import os, functools
from common import SRC
import fetch

G = 'https://raw.githubusercontent.com/google/fonts/main/'
FONTS = {
    'tech': 'ofl/michroma/Michroma-Regular.ttf', 'orbit': 'ofl/orbitron/Orbitron%5Bwght%5D.ttf', 'cond': 'ofl/bebasneue/BebasNeue-Regular.ttf',
    'monoton': 'ofl/monoton/Monoton-Regular.ttf', 'jpbold': 'ofl/delagothicone/DelaGothicOne-Regular.ttf', 'jpbrush': 'ofl/yujisyuku/YujiSyuku-Regular.ttf',
    'dot': 'ofl/dotgothic16/DotGothic16-Regular.ttf', 'serif': 'ofl/playfairdisplay/PlayfairDisplay%5Bwght%5D.ttf', 'roman': 'ofl/cinzel/Cinzel%5Bwght%5D.ttf',
    'sans': 'ofl/oswald/Oswald%5Bwght%5D.ttf', 'marker': 'apache/permanentmarker/PermanentMarker-Regular.ttf', 'mono': 'ofl/sharetechmono/ShareTechMono-Regular.ttf',
    'stencil': 'ofl/blackopsone/BlackOpsOne-Regular.ttf', 'wide': 'ofl/audiowide/Audiowide-Regular.ttf', 'script': 'ofl/pacifico/Pacifico-Regular.ttf',
    'tube': 'ofl/tiltneon/TiltNeon%5BXROT,YROT%5D.ttf', 'jpround': 'ofl/zenmarugothic/ZenMaruGothic-Bold.ttf', 'type': 'apache/specialelite/SpecialElite-Regular.ttf',
    'jpline': 'ofl/rampartone/RampartOne-Regular.ttf', 'scrawl': 'apache/rocksalt/RockSalt-Regular.ttf',
}
SYS = {'jp': '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 'jpserif': '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'}

def path(k):
    if k in SYS: return SYS[k]
    u = FONTS[k]; n = os.path.basename(u).split('%5B')[0]
    if not n.endswith('.ttf'): n += '.ttf'
    return fetch.save(G + u, f'{SRC}/fonts/{n}')

@functools.lru_cache(None)
def font(k, size):
    from PIL import ImageFont
    f = ImageFont.truetype(path(k), int(size))
    if k in ('orbit', 'serif', 'roman', 'sans'):
        try: f.set_variation_by_axes([700])
        except Exception: pass
    return f

def is_cjk(t): return any(ord(c) > 0x2e80 for c in t)
