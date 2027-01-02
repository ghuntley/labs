"""Writes games/shrek-2/assets/potion/CREDITS.md from the source tables."""
import os, re
from texlib import OUT, HERE
from scanlist import ATLASES
from textures2 import SRC2
from textures3 import SRC3
from foliage3 import LEAVES3
from paintings import MUSEUM
from textures4 import SRC4, ART4
from deco3 import ART3

ph = lambda k: f'[{k}](https://polyhaven.com/a/{k})'
acg = lambda k: f'[{k}](https://ambientcg.com/view?id={k})'
src = open(os.path.join(HERE, 'foliage2.py')).read()
lst = lambda n: re.findall(r"'(\w+)'", re.search(n + r' = \[(.*?)\]', src).group(1))
rows = [
    ('`tex/rubble*`', 'Poly Haven ' + ph('stone_wall')),
    ('`tex/flag*`', 'Poly Haven ' + ph('large_floor_tiles_02')),
    *[(f'`tex/{k}*`', 'Poly Haven ' + ph(v)) for k, v in SRC2.items()],
    *[(f'`tex/{k}*`' + (' and grain in `tex/roundel*`' if k == 'setts' else ''), ('ambientCG ' + acg(v[4:])) if v.startswith('acg:') else 'Poly Haven ' + ph(v)) for k, v in SRC3.items()],
    *[(f'`tex/{k}*`' if ' ' not in k else k.replace('grain in ', 'grain in `tex/') + '*`', ('ambientCG ' + acg(v[4:])) if v.startswith('acg:') else 'Poly Haven ' + ph(v)) for k, v in SRC4.items()],
    ('veining in `tex/checker*`, `tex/tiles*`, `tex/mosaic*`, `tex/paving*`', 'ambientCG ' + acg('Marble014')),
    ('`tex/leaves.webp`', 'ambientCG ' + ', '.join(map(acg, LEAVES3)) + '; Poly Haven ' + ph('weed_plant_02')),
    ('paintings, plates, textiles and painted skies in `tex/deco*.webp` and `tex/damask*`', 'Cleveland Museum of Art Open Access: ' + '; '.join(f'[{t}](https://www.clevelandart.org/art/{a})' for a, t in {**MUSEUM, **ART3, **ART4}.values())),
    ('`tex/leaves2.webp`', 'ambientCG ' + ', '.join(map(acg, lst('LEAVES2'))) + '; Poly Haven ' + ', '.join(map(ph, lst('PLANTS')))),
    *[(f'`tex/{a}*` and the scanned models using it', 'Poly Haven ' + ', '.join(map(ph, E))) for a, E in ATLASES.items()],
]
open(os.path.join(OUT, 'CREDITS.md'), 'w').write("""# Act 2 asset credits

Models, paintings, signs and procedural textures were generated for this project by the scripts in `tests/shrek-2/potion/art/`, except for the sources below. The painted portraits were made from renders of this game's own characters.
Most surfaces use the shared material library; see `assets/gfx/CREDITS.md`.

The following CC0 scans and models were adapted (simplified, recoloured and repacked):

| Used in | Source | Licence |
| --- | --- | --- |
""" + ''.join(f'| {a} | {b} | CC0 |\n' for a, b in rows) + """
Lettering in `tex/deco*.webp` was rasterised with the Noto Serif Display and Liberation fonts (SIL Open Font License).
""")
