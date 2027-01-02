"""Writes games/shrek/assets/gfx/CREDITS.md from the source tables."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import out, ph_info
from materials import T
from skies import H

L = ['# gfx credits', '', 'All third-party assets are CC0 1.0 (public domain). Everything not listed here was generated for this game.', '', '## Textures', '']
for k, (src, *_) in T.items():
    if src.startswith('gen:'): continue
    if src.startswith('acg:'): L.append(f'- {k}: ambientCG {src[4:]} (https://ambientcg.com/view?id={src[4:]}), CC0')
    else: L.append(f"- {k}: Poly Haven `{src}` by {', '.join(ph_info(src).get('authors', {}))} (https://polyhaven.com/a/{src}), CC0")
L += ['', '## HDRIs', '']
for k, src in H.items():
    L.append(f"- {k}: Poly Haven `{src}` by {', '.join(ph_info(src).get('authors', {}))} (https://polyhaven.com/a/{src}), CC0")
open(out('assets/gfx/CREDITS.md'), 'w').write('\n'.join(L) + '\n')
