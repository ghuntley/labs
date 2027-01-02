"""Credits for the sources the baked props draw on. Appended to assets/props/CREDITS.md by ship.py."""
import os, json, glob

# Objaverse 1.0 models under CC BY 4.0, chosen where a real scan does what modelling cannot.
OBJA = {
    '29a5ed053eab46a7af308215600985a2': dict(path='000-006', name='Old Oxford Shoe', by='inciprocal (inciprocal.com)', lic='CC BY 4.0'),
}


def text(models, textures, src):
    L = ['', '## Baked props', '', 'The props in `b/` were modelled, simulated in Blender and baked by the scripts in `tests/dark-city/props/v2/`.', '']
    ph = sorted(k[3:] for k in models if k.startswith('ph:'))
    if ph:
        L += ['### Models: Poly Haven (CC0)', '']
        for a in ph:
            f = f'{src}/m/{a}/ok'; by = json.load(open(f)).get('by', []) if os.path.exists(f) else []
            L.append(f'- [{a}](https://polyhaven.com/a/{a})' + (f' by {", ".join(by)}' if by else ''))
        L.append('')
    ob = sorted(k[3:] for k in models if k.startswith('ob:'))
    if ob:
        L += ['### Scanned models under Creative Commons Attribution', '', 'Each was simplified, re-textured by baking and in places recoloured.', '']
        L += [f'- "{OBJA[a]["name"]}" by {OBJA[a]["by"]}, https://sketchfab.com/3d-models/{a}, licensed under [{OBJA[a]["lic"]}](https://creativecommons.org/licenses/by/4.0/)' for a in ob]
        L.append('')
    t1 = sorted(k[3:] for k in textures if k.startswith('ph:')); t2 = sorted(k[4:] for k in textures if k.startswith('acg:'))
    L += ['### Surface scans: Poly Haven (CC0)', '', ', '.join(f'[{a}](https://polyhaven.com/a/{a})' for a in t1), '']
    L += ['### Surface scans: ambientCG (CC0)', '', ', '.join(f'[{a}](https://ambientcg.com/view?id={a})' for a in t2), '']
    L += ['Mesh simplification uses meshoptimizer (MIT) and UV layout xatlas (MIT), at build time only.']
    return '\n'.join(L) + '\n'
