"""Writes games/shrek-2/assets/arrival/CREDITS.md from the sources the builders use.   python3 credits.py"""
import os
import fetch, scans, scanned, prints

OUT = os.path.join(os.path.dirname(scans.OUT), 'CREDITS.md')
HEAD = """# Act 1 asset credits

All models in this folder were generated for this project by the Blender scripts in `tests/shrek-2/arrival/build/`,
except for the scanned props listed below.
Most textures in `tex/` (rug, checked tiles, foliage cards, decals, paintings, noise) were painted procedurally by `painted.py` in the same folder, as were the masonry, setts, slabs, roof scales and heraldic banners (`surfaces.py`). The rooms seen through windows (`tex/rooms.webp`) were modelled and path traced by `interiors.py`.
Signs, billboards and storybook pages are drawn at runtime with the device's own fonts.

Most surfaces use the shared material library; see `assets/gfx/CREDITS.md`.
"""


def art(i):
    a = fetch.artwork(i)[1]
    who = ', '.join(c['description'].split(' (')[0] for c in a.get('creators') or []) or ', '.join(a.get('culture') or [])
    return f"| [{a['title']}]({a['url']}) | {who} | {a.get('creation_date', '').strip()} |"


def main():
    models = sorted({v[0] for S in scans.SETS.values() for v in S.values()}, key=str.lower)
    works = [v[0] for v in scanned.RUGS.values()] + list(prints.ART.values())
    t = [HEAD,
         '## Scanned surfaces and props\n',
         'From [Poly Haven](https://polyhaven.com), released under CC0 1.0. Surfaces were recoloured and resized (`scanned.py`); '
         'props were simplified and packed into shared atlases (`scans.py`).\n',
         '| Source | Author |\n| --- | --- |', *[fetch.credit(s) for s in scanned.SOURCES + models], '',
         '## Carpets and paintings\n',
         'Photographs from the [Cleveland Museum of Art](https://www.clevelandart.org/open-access) open access collection, released under CC0 1.0. '
         'They were cropped and graded, and the carpets were given a woven surface.\n',
         '| Work | Maker or origin | Date |\n| --- | --- | --- |', *[art(i) for i in works], '',
         '## Lettering\n',
         'Lettering painted into `tex/prints.webp` was set in UnifrakturMaguntia, IM FELL English, IM FELL English SC, Pirata One and Almendra, '
         'all under the SIL Open Font License 1.1. The font files are not shipped.\n']
    open(OUT, 'w').write('\n'.join(t)); print(OUT)


if __name__ == '__main__': main()
