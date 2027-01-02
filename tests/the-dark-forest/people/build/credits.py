"""Writes assets/cast/CREDITS.txt."""
import json, os
from collections import defaultdict
from geo import HERE, OUT, SRC

HEAD = """The Dark Forest: cast credits

Everything in this folder was built by tests/the-dark-forest/people/build. Meshes were refitted, reshaped,
decimated and re-rigged; textures were transferred and repainted.

- Google GNM v4 head and OpenXR expression models, and GNM Head Prediction used to fit them.
  Copyright 2026 Google LLC. Licensed under the Apache License 2.0 (text below). https://github.com/google/GNM
- TrueGaze skin_transfer.npz, a UV lookup used to place heads on bodies. Apache License 2.0.
  https://github.com/akshat333-debug/TrueGaze
- MakeHuman and MPFB2 base mesh, shape targets and system assets. CC0.
  https://static.makehumancommunity.org/assets/assetpacks.html
{extra}- Faces of adults come from original portraits of invented people, made for this game with an image generator
  from written descriptions. No real person is depicted. The child's face is built from the parametric models only.
"""
EXTRA = """- CharMorph Vitruvian by Sean Buckley and Olaf Delgado-Friedrichs (skin relief, pores, age lines, roughness, iris and sclera maps). CC0.
  https://github.com/Upliner/CharMorph-Vitruvian
"""


def main():
    rows = json.load(open(os.path.join(HERE, 'credits.json')))
    out = HEAD.format(extra=EXTRA)
    for lic, title in (('CC-BY', 'CC BY 4.0, https://creativecommons.org/licenses/by/4.0/'), ('CC0', 'CC0')):
        by = defaultdict(list)
        for n, a, l, s, p in rows:
            if l == lic and not p.startswith('makehuman_system'): by[a].append(n + (f' ({s})' if s and lic == 'CC-BY' else ''))
        if by:
            out += f'\nMakeHuman community assets, {title}:\n' + ''.join(f'- {a}: ' + ', '.join(sorted(by[a])) + '\n' for a in sorted(by, key=str.lower))
    out += '\n\n' + open(f'{SRC}/gnm/LICENSE').read().strip() + '\n'
    open(os.path.join(OUT, 'CREDITS.txt'), 'w').write(out)


if __name__ == '__main__': main()
