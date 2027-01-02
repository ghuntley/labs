# Rewrites assets/stage/CREDITS.md from the sources recorded in the shipped packs.   python credits.py
import os, sys, glob, json, zlib, struct, textwrap
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import OUT

def meta(f):
    b = zlib.decompress(open(f, 'rb').read()); return json.loads(b[8:8 + struct.unpack('<I', b[4:8])[0]])

src = {'ph': set(), 'acg': {'Smear002', 'Scratches003', 'SurfaceImperfections008'}}
for f in glob.glob(f'{OUT}/kit/*.bin') + glob.glob(f'{OUT}/set/*.bin'):
    m = meta(f)
    for s in [e.get('src') for e in m.get('tex', {}).values()] + m.get('meta', {}).get('src', []):
        for one in (s or '').split(','):
            k, _, i = one.partition(':')
            if k in src: src[k].add(i)
lst = lambda k: textwrap.fill(', '.join(sorted(src[k], key=str.lower)) + '.', 90, break_on_hyphens=False) if src[k] else 'None.'
open(f'{OUT}/CREDITS.md', 'w').write(f"""# Credits

The rebuilt act sets, their props, pictures and baked light were made for this game with the scripts in `tests/spaceballs/stage/`.

## Scanned surfaces and models

Poly Haven, https://polyhaven.com, CC0 1.0 Universal.

{lst('ph')}

ambientCG, https://ambientcg.com, CC0 1.0 Universal.

{lst('acg')}

Some surfaces are read at runtime from the renderer's shared library in `assets/gfx/tex/`; see `assets/gfx/CREDITS.md`.

## Lettering

Lettering in the textures was drawn with open fonts from https://github.com/google/fonts: Michroma, Barlow, Barlow Condensed, Cinzel, VT323, Black Ops One, Pacifico, Righteous and Shrikhand (SIL Open Font License 1.1), Permanent Marker and Special Elite (Apache License 2.0). No font files are included here.
""")
print({k: len(v) for k, v in src.items()})

# drop textures and pieces no shipped set uses any more
if '--prune' in sys.argv:
    used, kits = set(), set()
    for f in glob.glob(f'{OUT}/set/*.bin'):
        m = meta(f); used |= set(m.get('tex', {})); kits |= set(m.get('kit', []))
    for f in glob.glob(f'{OUT}/kit/*.bin'):
        if os.path.basename(f)[:-4] in kits: used |= set(meta(f).get('tex', {}))
        else: os.remove(f); print('pruned', f)
    keep = {u + s + '.webp' for u in used for s in ('', '_n', '_x')}
    for f in os.listdir(f'{OUT}/tex'):
        if f not in keep: os.remove(f'{OUT}/tex/{f}'); print('pruned', f)
