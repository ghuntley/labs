"""Writes assets/<area>/CREDITS.md from the sources named in that area's build scripts.
python3 tests/the-hangover/afternoon/credits.py"""
import json, os, re, glob, sys, urllib.request
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
SRC = os.environ.get('HG_SRC', '/tmp/src')


def catalogue(kind):
    p = f'{SRC}/{kind}.json'
    if not os.path.exists(p):
        os.makedirs(SRC, exist_ok=True)
        d = urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/assets?t={ {"models": "models", "tex": "textures", "hdri": "hdris"}[kind]}', headers={'User-Agent': 'the-hangover-asset-build/1.0'})).read()
        open(p, 'wb').write(d)
    return json.load(open(p))


PH = {**catalogue('models'), **catalogue('tex'), **catalogue('hdri')}
EXTRA = {'homecoming': ['- `casino/cards.webp`: playing cards by Byron Knoll, public domain (vector-playing-cards), from the PNG set at https://github.com/hayeah/playing-cards-assets (MIT, copyright (c) 2018 Howard Yeh).']}

for area in ('afternoon', 'homecoming'):
    d = os.path.join(HERE, '..', area); used, acg = set(), set()
    scripts = sorted(f for f in glob.glob(d + '/*.py') if os.path.basename(f) not in ('art.py', 'pack.py', 'model.py', 'credits.py', 'build_kit.py'))
    for f in scripts:
        for s in re.findall(r"""['"]([A-Za-z0-9_]+)['"]""", open(f).read()):
            if s in PH: used.add(s)
            elif re.fullmatch(r'[A-Z][A-Za-z]+\d{3}[A-Z]?', s): acg.add(s)
    L = [f'# Credits: {area}', '', f'- `kit.glb`: original models built procedurally in Blender by `tests/the-hangover/{area}/build_kit.py`. They use the shared surface library from `assets/render/` (see its CREDITS.md).',
         '- `photos/`: snapshots rendered in-engine with `tests/the-hangover/afternoon/photos.mjs`.']
    if scripts:
        L.append('- Other models, signs and layouts were modelled and drawn for this game by ' + ', '.join(f'`tests/the-hangover/{area}/{os.path.basename(f)}`' for f in scripts) + '.')
    L += EXTRA.get(area, [])
    gens = sorted(os.path.basename(f)[:-5] for f in glob.glob(d + '/gen/*.webp'))
    if gens:
        L += ['', '## Generated artwork', '', f'Original images made for this game with an image generation model and kept in `tests/the-hangover/{area}/gen/`: ' + ', '.join(f'`{g}`' for g in gens) + '. No film frames were used as input.']
    if used or acg:
        L += ['', '## Scans', '', 'Every source below is dedicated to the public domain under CC0 1.0. They were reduced, regraded and repacked for the browser.', '']
        for s in sorted(used, key=str.lower): L.append(f'- [{s}](https://polyhaven.com/a/{s}) by {", ".join(PH[s].get("authors", {})) or "Poly Haven"}, Poly Haven, CC0')
        for s in sorted(acg): L.append(f'- [{s}](https://ambientcg.com/view?id={s}), ambientCG, CC0')
    open(os.path.join(REPO, 'games/the-hangover/assets', area, 'CREDITS.md'), 'w').write('\n'.join(L) + '\n')
    print(area, len(used), 'poly haven,', len(acg), 'ambientcg,', len(gens), 'generated')
