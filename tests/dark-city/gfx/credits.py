"""Writes assets/gfx/CREDITS.md from sources.py."""
import os
from sources import SCANS, EXTRA, HDRIS, FONTS
from texlib import OUT, HERE

used = set(SCANS.values())
for f in ('authored.py', 'build_tex.py', 'build_decals.py'):
    src = open(os.path.join(HERE, f)).read()
    used |= {e for e in EXTRA if f"'{e}'" in src}
ph = sorted(u for u in used if u[0].islower()); acg = sorted(u for u in used if u[0].isupper())
L = ['# Credits: gfx', '', 'Textures and environment maps are derived from CC0 1.0 sources. Wallpapers, damask, tiles, terrazzo, linoleum, carpet,',
     'paneling, limestone, curtain, foliage, alien surfaces and most decals were drawn procedurally for this game by `tests/dark-city/gfx/`.', '',
     '## Poly Haven (CC0 1.0) https://polyhaven.com/license', '', '### Textures', '']
L += [f'- [{a}](https://polyhaven.com/a/{a})' for a in ph]
L += ['', '### HDRIs', ''] + [f'- [{a}](https://polyhaven.com/a/{a})' for a in sorted(set(HDRIS.values()))]
L += ['', '## ambientCG (CC0 1.0) https://docs.ambientcg.com/license/', ''] + [f'- [{a}](https://ambientcg.com/view?id={a})' for a in acg]
L += ['', '## Typefaces rasterised into decals', '', 'No font files are shipped.', '']
for p in FONTS.values():
    lic = 'SIL Open Font License 1.1' if p.startswith('ofl') else 'Apache License 2.0'
    L.append(f'- [{os.path.basename(p).replace("%5B", "[").replace("%5D", "]")}](https://github.com/google/fonts/tree/main/{os.path.dirname(p)}), {lic}')
L += ['', '## Code', '', 'Parts of the relief, weathering and post-processing shaders are adapted from `games/children-of-men/js/gfx/` in this repository.',
      'The ACES fit is Stephen Hill\'s (Baking Lab, MIT licence).', '']
open(os.path.join(OUT, 'CREDITS.md'), 'w').write('\n'.join(L))
print('unused extras:', sorted(set(EXTRA) - used))
