"""Writes assets/cast/CREDITS.md from credits.json and the skins in use."""
import json, glob, os
from collections import defaultdict
from geo import HERE, SRC, OUT

HEAD = """# Cast credits

All files here are modified derivatives built by `tests/the-matrix/cast/build/`. Garments, hair and skins were refitted, decimated and retextured.

- **Google GNM v4** (head, body and OpenXR expression models), Copyright 2026 Google LLC, Apache-2.0. https://github.com/google/GNM. Meshes were decimated, re-rigged and reshaped. Licence text: `LICENSE-APACHE-2.0.txt`.
- **GNM Head Prediction** (google/glr-v4 and google/gmr-v4), Copyright 2026 Google LLC, Apache-2.0. Used to fit head shapes to portraits.
- **CharMorph Vitruvian** by Sean Buckley and Olaf Delgado-Friedrichs, CC0. https://github.com/Upliner/CharMorph-Vitruvian. Skin relief, roughness, eye detail and the unseen parts of heads were transferred from its maps.
- **Faces** in `face/` come from original portraits of invented adults, made for this game with the Grok Imagine image generator from written descriptions. No actor or other real person was depicted.
- **TrueGaze** `skin_transfer.npz` (UV lookup used to move skin textures), Apache-2.0. https://github.com/akshat333-debug/TrueGaze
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
    open(os.path.join(OUT, 'CREDITS.md'), 'w').write(out)


if __name__ == '__main__': main()
