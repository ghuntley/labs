"""Write games/the-matrix/assets/dress/CREDITS.md from sources.json."""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.abspath(os.path.join(HERE, '../../../games/the-matrix'))
PH = {'plywood': ('Plywood', 'Rob Tuytel'), 'rough_wood': ('Rough Wood', 'Rob Tuytel'), 'rusty_painted_metal': ('Rusty Painted Metal', 'Amal Kumar')}

src = json.load(open(os.path.join(HERE, 'sources.json')))
use = {}
for tag, ids in src.items():
    for i in ids:
        use.setdefault(i, []).append({'decals': 'decals', 'kit': 'clutter'}.get(tag, tag))
lib = {}
for line in open(os.path.join(GAME, 'assets/gfx/CREDITS.md')):
    m = re.match(r'\|\s*([\w]+)\s*\|\s*(\[.*?\))\s*\|\s*(.*?)\s*\|\s*(.*?)\s*\|', line)
    if m:
        lib[m.group(1)] = m.group(2, 3, 4)

rows = {}
for i, u in sorted(use.items()):
    kind, name = i.split(':')
    if kind == 'acg':
        r = (f'[ambientCG: {name}](https://ambientcg.com/view?id={name})', 'ambientCG (Lennart Demes)', 'CC0 1.0')
    elif kind == 'ph':
        t, a = PH.get(name, (name, 'Poly Haven'))
        r = (f'[Poly Haven: {t}](https://polyhaven.com/a/{name})', a, 'CC0 1.0')
    elif name in lib:
        r = lib[name]
    else:
        continue  # procedural library texture
    rows.setdefault(r, set()).update(u)

out = ['# Credits: dress assets', '',
       'The clutter models in `kit.glb` are original work, modelled procedurally in Blender by the scripts in `tests/the-matrix/dress/`.',
       'Posters, flyers, signs, graffiti, labels and most decals are original procedural artwork with invented text.', '',
       'The scanned textures below are released under CC0 1.0 (public domain). They were cropped, recoloured and repacked into the atlases.', '',
       '| Source | Author | Used in | Licence |', '| --- | --- | --- | --- |']
out += [f'| {s} | {a} | {", ".join(sorted(u))} | {l} |' for (s, a, l), u in sorted(rows.items())]
out += ['', '## Typefaces', '',
        'Text in the textures was rasterised with these fonts. No font files are shipped.', '',
        '- Liberation Sans, Serif and Mono by Red Hat, SIL Open Font License 1.1',
        '- DejaVu Sans and Serif, Bitstream Vera licence (public domain changes)', '']
open(os.path.join(GAME, 'assets/dress/CREDITS.md'), 'w').write('\n'.join(out))
print(len(rows), 'sources credited')
