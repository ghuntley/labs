"""Collects the CC0 sources each build used into sources.json and rewrites assets/<area>/CREDITS.md.
    python3 credits.py            (after running the build scripts)"""
import glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch, glb

HERE = os.path.dirname(os.path.abspath(__file__)); WORK = os.environ.get('HG_WORK', '/tmp/hgwork')
# build script -> the area its output ships in
AREA = {'villa': 'morning', 'wreck': 'morning', 'villa_tex': 'morning', 'city_tex': 'morning', 'roof': 'friday', 'roof_tex': 'friday'}
HEAD = {
    'morning': """# Credits: morning

- `kit.glb`: furniture, fittings, statuary and props modelled procedurally in Blender by `tests/the-hangover/morning/art/build_kit.py`.
- `victory.glb`: the winged Victory and her chariot on the forecourt, modelled procedurally in Blender by `tests/the-hangover/morning/art/build_victory.py`.
- `photos/`: snapshots rendered in the game engine by `tests/the-hangover/morning/photos.mjs`.
""",
    'friday': """# Credits: friday

The friday act also shares the furniture kit and some textures in `assets/morning/`.
""",
}
COMMON = """
Everything else here is built by the scripts in `tests/the-hangover/morning/art2/`: models made and baked in Blender,
textures composed from the CC0 scans listed below, and original artwork, backdrops and foliage cards made with an
image generation tool (sources and descriptions in `art2/gen/`). Lettering was drawn with open fonts from Google Fonts
(SIL Open Font License 1.1; Permanent Marker and Special Elite under Apache 2.0) and Liberation Sans and Serif (OFL 1.1).
"""

p = os.path.join(HERE, 'sources.json'); S = json.load(open(p)) if os.path.exists(p) else {}
for f in glob.glob(f'{WORK}/*.used.json'):
    tag = os.path.basename(f).split('.')[0]
    if tag in AREA: S[tag] = sorted(set(json.load(open(f))))
json.dump(S, open(p, 'w'), indent=1, sort_keys=True)
for area, head in HEAD.items():
    ids = sorted({i for t, l in S.items() if AREA.get(t) == area for i in l})
    out = head + COMMON
    if ids: out += '\n## CC0 sources\n\n' + ''.join(f'- {fetch.credit(i)}\n' for i in ids)
    open(os.path.join(glb.ASSETS, area, 'CREDITS.md'), 'w').write(out)
    print(area, len(ids))
