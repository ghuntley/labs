"""Write the per-set credits kept in art/extra/*.json into assets/finale/CREDITS.md."""
import os, json, glob
HERE = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(HERE, '../../../../games/the-matrix/assets/finale/CREDITS.md')
A, B = '<!-- per-set credits: written by tests/the-matrix/finale/art/credits.py -->', '<!-- end of per-set credits -->'
link = lambda i, n=None: f"[{n or i.replace('_', ' ').title()}](https://polyhaven.com/a/{i})"
tex, models, made = [], [], []
for f in sorted(glob.glob(os.path.join(HERE, 'extra', '*.json'))):
    d = json.load(open(f)); name = os.path.basename(f)
    if name.endswith('.scans.json'):
        for i, m in sorted(d.items()): models.append(f"| `tex/{name[:-11]}_*` | {link(i, m.get('name'))} | {', '.join(m.get('authors', []))} | CC0 1.0 |")
        continue
    for t in sorted(d.get('tex', {})):
        if t in d.get('credits', {}): tex.append(f"| `tex/{t}_*` | {', '.join(link(i) for i in d['credits'][t])} | CC0 1.0 |")
        else: made.append(f'`{t}`')
out = [A, '## Per-set surfaces and props', 'Built by the per-set `tex_*.py` scripts and `scans.py`. All sources are from [Poly Haven](https://polyhaven.com) under [CC0 1.0](https://polyhaven.com/license).', '']
if tex: out += ['| Files | Source | Licence |', '| --- | --- | --- |', *tex, '']
if models: out += ['Scanned props, simplified and packed into shared atlases:', '', '| Files | Model | Authors | Licence |', '| --- | --- | --- | --- |', *models, '']
if made: out += [f"Generated in code: {', '.join(made)}.", '']
out.append(B)
s = open(P).read(); sec = '\n'.join(out)
if A in s: s = s[:s.index(A)] + sec + s[s.index(B) + len(B):]
else: s = s.replace('## Fonts rasterised', sec + '\n\n## Fonts rasterised')
open(P, 'w').write(s)
