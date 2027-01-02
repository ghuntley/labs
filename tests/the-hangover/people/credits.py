"""Writes assets/people/CREDITS.md from what the build used, and clears files nothing refers to."""
import glob, json, os, re, struct, zlib
from lib import OUT, WORK, SRC
from human import credit, find


MIT = """Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE."""


def meta(path):
    raw = zlib.decompress(open(path, 'rb').read()); n = struct.unpack('<I', raw[4:8])[0]; return json.loads(raw[8:8 + n])


def prune(cast):
    keep = set()
    for looks in cast.values():
        for e in looks.values():
            for x in e if isinstance(e, list) else [e]:
                for k in 'hb':
                    for i in x[k] if isinstance(x[k], list) else [x[k]]:
                        keep |= {f'{k}/{i}.bin', f'{k}/{i}.webp', f'{k}/{i}_n.webp'}
                        m = meta(f'{OUT}/{k}/{i}.bin'); keep |= {m[t] for t in ('hairTex', 'nTex', 'cTex', 'tex') if t in m}
                        if 'real' in m: keep |= {'skin/wrinkle.webp', 'skin/pores.webp', 'hd/strands.webp', *m.get('hd', []), *m.get('files', []), m.get('fib', '')}
    for f in glob.glob(f'{OUT}/*/*'):
        if os.path.relpath(f, OUT) not in keep: os.remove(f); print('removed', os.path.relpath(f, OUT))


def write(jobs):
    used = set()
    for j in jobs:
        f = f'{WORK}/used_{j}.json'
        if os.path.exists(f): used |= set(json.load(open(f)))
    heads = sorted(u[3:] for u in used if u.startswith('rb:')); cc0, by = [], []
    for u in sorted(u for u in used if not u.startswith('rb:') and u != 'gnm'):
        c = credit(u) or {}; lic = c.get('license', ''); au = c.get('author', '')
        if not lic:
            txt = open(find(u), errors='ignore').read()[:3000]
            lic = 'CC0' if re.search(r'CC0|cc-zero|public domain', txt, re.I) else 'CC-BY' if re.search(r'CC[- ]?BY', txt, re.I) else ''
            m = re.search(r'author:?\s+(.+)', txt, re.I); au = m[1].strip() if m else ''
        if re.search(r'AGPL|NC|SA', lic) or not lic: raise SystemExit(f'{u}: licence "{lic}" is not acceptable')
        (cc0 if 'CC0' in lic.upper() else by).append(f"- `{u}` by {au or 'unknown'}" + (f", {c['source']}" if c.get('source') else ''))
    out = ['# Cast assets', '', 'Built by the scripts in `tests/the-hangover/people/`. Every source below was reshaped, recoloured, combined with others and repacked. Faces are original blends and reshapings; prints on clothing, glasses, bags and other worn gear are original work.', '']
    if 'gnm' in used:
        if os.path.exists(f'{SRC}/gnm/LICENSE'): open(f'{OUT}/LICENSE-APACHE.txt', 'w').write(open(f'{SRC}/gnm/LICENSE').read())
        out += ['## GNM: Generative aNthropometric Model (Apache 2.0)', '', 'Copyright 2026 Google LLC. https://github.com/google/GNM. GNM Head v4, its OpenXR expression set and the GNM Head Prediction models are licensed under the Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0). A copy of the licence is in `LICENSE-APACHE.txt`.', '',
                'The leading and principal supporting faces derive their shape, eyes, teeth and facial movement from GNM Head. Modified: fitted to portraits, adjusted, simplified, grafted onto bodies and repacked. Their skin comes from generated portraits of invented adults kept in `tests/the-hangover/people/faces/`; hair and beards are original.', '']
    out += [
           '## Microsoft Rocketbox Avatar Library (MIT)', '', 'Copyright (c) 2020 Microsoft. https://github.com/microsoft/Microsoft-Rocketbox. Released under the MIT License.', '',
           'Heads, facial shapes and hair derive from: ' + ', '.join(heads) + '.', '', 'Walking, idling, talking and other captured motion in `anims.bin` derives from the library\'s animation set.', '', MIT, '',
           '## MakeHuman and MPFB (CC0 1.0)', '', 'Bodies, body shapes, skin weights and skin textures come from MakeHuman (https://static.makehumancommunity.org) and MPFB 2 (https://github.com/makehumancommunity/mpfb2).', '']
    if by: out += ['## Community clothing under CC BY', '', 'From the MakeHuman asset packs (https://static.makehumancommunity.org/assets/assetpacks.html), licensed under Creative Commons Attribution (https://creativecommons.org/licenses/by/4.0/). Modified: refitted, simplified, recoloured and repainted.', ''] + by + ['']
    if cc0: out += ['## Community clothing under CC0 1.0', ''] + cc0 + ['']
    out += ['## Motion', '', '- Universal Animation Library 1 and 2 by Quaternius (https://quaternius.com), CC0 1.0.', '',
            '## Cloth detail', '', '- Fabric scans from Poly Haven (https://polyhaven.com), CC0 1.0: poly_wool_herringbone, terry_cloth, velour_velvet, rough_linen, cotton_jersey.', '']
    open(f'{OUT}/CREDITS.md', 'w').write('\n'.join(out))
