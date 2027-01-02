"""Write the per-set credits kept in art/extra/*.json into assets/finale/CREDITS.md."""
import os, sys, json, glob, ast, re
HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = ast.literal_eval(re.search(r'WEBFONTS = (\{.*?\n\})', open(os.path.join(HERE, 'texlib.py')).read(), re.S).group(1))
LIC = {'OFL': 'SIL Open Font License 1.1', 'Apache': 'Apache License 2.0'}
P = os.path.join(HERE, '../../../../games/the-matrix/assets/finale/CREDITS.md')
A, B = '<!-- per-set credits: written by tests/the-matrix/finale/art/credits.py -->', '<!-- end of per-set credits -->'
def link(i, n=None):
    if i.startswith('acg:'): return f"[{i[4:]}](https://ambientcg.com/view?id={i[4:]}) (ambientCG)"
    return f"[{n or i.replace('_', ' ').title()}](https://polyhaven.com/a/{i})"
tex, models, made, fonts = [], [], [], set()
for f in sorted(glob.glob(os.path.join(HERE, 'extra', '*.json'))):
    d = json.load(open(f)); name = os.path.basename(f)
    if name.endswith('.scans.json'):
        for i, m in sorted(d.items()): models.append(f"| `tex/{name[:-11]}_*` | {link(i, m.get('name'))} | {', '.join(m.get('authors', []))} | CC0 1.0 |")
        continue
    fonts |= set(d.get('fonts', []))
    for t in sorted(d.get('tex', {})):
        if t in d.get('credits', {}) and t in d.get('tex', {}): tex.append(f"| `tex/{t}_*` | {', '.join(link(i) for i in d['credits'][t])} | CC0 1.0 |")
        else: made.append(f'`{t}`')
out = [A, '## Per-set surfaces and props', 'Built by the per-set `tex_*.py` scripts and `scans.py`. Sources are from [Poly Haven](https://polyhaven.com) under [CC0 1.0](https://polyhaven.com/license) and, where marked, [ambientCG](https://ambientcg.com) by Lennart Demes under [CC0 1.0](https://docs.ambientcg.com/license/).', '']
if tex: out += ['| Files | Source | Licence |', '| --- | --- | --- |', *tex, '']
if models: out += ['Scanned props, simplified and packed into shared atlases:', '', '| Files | Model | Authors | Licence |', '| --- | --- | --- | --- |', *models, '']
if made: out += [f"Generated in code: {', '.join(made)}.", '']
if fonts: out += ['Lettering in these atlases also uses fonts from [Google Fonts](https://github.com/google/fonts):', '', '| Font | Licence |', '| --- | --- |', *[f"| [{FONTS[k][1]}](https://github.com/google/fonts/tree/main/{os.path.dirname(FONTS[k][0])}) | {LIC[FONTS[k][2]]} |" for k in sorted(fonts)], '']
out.append(B)
s = open(P).read(); sec = '\n'.join(out)
if A in s: s = s[:s.index(A)] + sec + s[s.index(B) + len(B):]
else: s = s.replace('## Fonts rasterised', sec + '\n\n## Fonts rasterised')
open(P, 'w').write(s)
