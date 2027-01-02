"""Writes assets/cast/CREDITS.md for the sources actually used."""
import glob, json, os
from common import SRC, OUT
from sources import PACKS, FABRICS


def write(hairs):
    info = {}
    for p in PACKS:
        for f in glob.glob(f'{SRC}/{p}/packs/*.json'): info.update(json.load(open(f)))
    L = ['# Cast credits', '',
         'Characters, faces, costumes and most animation were made for this game. They build on these freely licensed sources.', '',
         '## Bodies and faces', '',
         '- MakeHuman base mesh, morph targets, rig, skins, eyebrows, tongue and shoes (makehumancommunity.org, MPFB 2). CC0.',
         '- Face units and visemes by Mika Suominen (MakeHuman community packs faceunits01, visemes02). CC0.',
         '- Microsoft Rocketbox Avatar Library (github.com/microsoft/Microsoft-Rocketbox). MIT licence, Copyright (c) 2020 Microsoft. Skin detail blended into new faces, and motion capture.', '',
         '## Motion', '',
         '- Microsoft Rocketbox Avatar Library, as above. MIT.',
         '- Universal Animation Library 1 and 2 by Quaternius (quaternius.com). CC0.', '',
         '## Hair', '',
         'From the MakeHuman community asset packs, refitted, reshaped and recoloured.', '']
    for h in sorted(h for h in hairs if h in info):
        i = info.get(h, {}); a = i.get('author', 'MakeHuman'); a = 'MakeHuman team' if a == 'makehuman_system' else a
        lic = i.get('license', 'CC0'); lic = 'Creative Commons Attribution (CC BY), via static.makehumancommunity.org/assets/assetpacks/hair02.html' if lic == 'CC-BY' else lic
        L.append(f"- {h} by {a}. {lic}." + (f" {i['source']}" if i.get('source') else ''))
    L += ['', '## Cloth', '', '- Fabric and leather scans from Poly Haven (polyhaven.com): ' + ', '.join(sorted(FABRICS.values())) + '. CC0.', '']
    open(f'{OUT}/CREDITS.md', 'w').write('\n'.join(L))
