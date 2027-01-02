"""Writes assets/awakening/CREDITS.md from the scans the generators use. python3 credits.py"""
import os, re, json, glob
import scans, propkits

HERE = os.path.dirname(os.path.abspath(__file__)); GAME = os.path.join(HERE, '../../../games/the-matrix')
src = ''.join(open(f).read() for f in glob.glob(os.path.join(HERE, '*.py')))
tex = sorted(set(re.findall(r"scans\.tex\('([\w]+)'", src)))
kits = [k for k in propkits.KITS if f"Kit('{k}'" in src]
mods = sorted({v[0] for k in kits for v in propkits.KITS[k][1].values()})


def row(i):
    a = json.load(open(scans.fetch(f'https://api.polyhaven.com/info/{i}', f'{scans.CACHE}/{i}.info.json')))
    return f"| [{a['name']}](https://polyhaven.com/a/{i}) | {', '.join(a.get('authors', {}))} | CC0 1.0 |"


out = ["# Act 1 asset credits", "",
       "Most models and textures in this folder were generated for this project by the scripts in `tests/the-matrix/awakening/`, including the decals and the tattoo mask. Surfaces named `lib_*` use the shared material library; see `assets/gfx/CREDITS.md`.", "",
       "## Scanned surfaces and props", "",
       "The following come from [Poly Haven](https://polyhaven.com) under CC0 1.0. They were reduced, regraded and packed into atlases by `scans.py`, `scansets.py` and `scanmesh.py`.", "",
       "| Asset | Author | Licence |", "| --- | --- | --- |", *[row(i) for i in tex + mods], "",
       "## Fonts", "", "Lettering baked into the generated textures and meshes was rendered with these fonts:", "",
       "| Font | Licence |", "| --- | --- |",
       "| Liberation Sans, Serif and Mono | SIL Open Font License 1.1 |",
       "| Noto Serif Display | SIL Open Font License 1.1 |",
       "| Inter | SIL Open Font License 1.1 |",
       "| DejaVu Sans (Blender's built-in font) | Bitstream Vera / DejaVu licence |", ""]
extra = os.path.join(HERE, 'credits-extra.md')
if os.path.exists(extra): out += [open(extra).read()]
open(os.path.join(GAME, 'assets/awakening/CREDITS.md'), 'w').write('\n'.join(out))
print(len(tex), 'surfaces,', len(mods), 'props')
