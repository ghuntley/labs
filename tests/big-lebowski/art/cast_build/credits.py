"""Writes assets/credits/cast.md from credits.json and the skins in use."""
import json, glob, os
from collections import defaultdict
from geo import HERE, SRC, OUT

HEAD = """# Cast credits

The files in `assets/cast/` and `assets/anims.bin` are modified derivatives built by `tests/big-lebowski/art/cast_build/` and `tests/big-lebowski/art/build_anims.py`. Garments, hair and skins were refitted, decimated and retextured; motion was retargeted and trimmed. Faces are original: statistical faces, or faces fitted to generated portraits of invented people. The hand textures (`skin/hand*.hi.webp`) derive from a generated photograph of an adult hand. Strand grooms (`groom/`) are grown procedurally.

- **Google GNM v4** (head, body and OpenXR expression models), Copyright 2026 Google LLC, Apache-2.0. https://github.com/google/GNM. Meshes were decimated, re-rigged and reshaped. Licence text: `assets/cast/LICENSE-APACHE-2.0.txt`.
- **GNM Prediction** (GLR and GMR models and fitter), Copyright 2026 Google LLC, Apache-2.0. https://github.com/google/GNM/tree/main/gnm/prediction. Used offline to fit head shapes to generated portraits of invented adults, from which the individual face textures (`skin/dude*`, `skin/walter*`) were projected and de-lit.
- **TrueGaze** `skin_transfer.npz` (UV lookup used to move skin textures), Apache-2.0. https://github.com/akshat333-debug/TrueGaze
- **Microsoft Rocketbox** motion capture, MIT. https://github.com/microsoft/Microsoft-Rocketbox
- **Quaternius Universal Animation Library 1 and 2**, CC0. https://quaternius.com
- **meshoptimizer** decoder (`js/cast/fig/meshopt.js`), Copyright (c) 2016-2025 Arseny Kapoulkine, MIT. https://github.com/zeux/meshoptimizer
- **MakeHuman / MPFB2** base mesh, targets and system assets, CC0. https://static.makehumancommunity.org/assets/assetpacks.html
"""


def main():
    import skin
    rows = [tuple(r) + ('',) * (5 - len(r)) for r in json.load(open(os.path.join(HERE, 'credits.json')))]
    for src in sorted({v[0] for v in skin.SKINS.values()}):
        for f in glob.glob(f'{SRC}/skins0*/packs/*.json'):
            e = json.load(open(f)).get(src)
            if e:
                assert e['license'] in ('CC0', 'CC-BY'), src
                rows.append((src, e['author'], e['license'], e.get('source', ''), os.path.basename(f)[:-5]))
    out = HEAD
    for lic, title in (('CC-BY', 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)'), ('CC0', 'CC0')):
        by = defaultdict(list)
        for n, a, l, s, p in rows:
            if l == lic and p != 'makehuman_system_assets': by[a].append(f'`{n}`' + (f' ({s})' if s and lic == 'CC-BY' else ''))
        if by:
            out += f'\n## MakeHuman community assets, {title}\n\n'
            for a in sorted(by, key=str.lower): out += f'- **{a}**: ' + ', '.join(sorted(by[a])) + '\n'
    d = os.path.join(os.path.dirname(OUT), 'credits'); os.makedirs(d, exist_ok=True)
    open(os.path.join(d, 'cast.md'), 'w').write(out)


if __name__ == '__main__': main()
