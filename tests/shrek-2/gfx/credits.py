"""Writes assets/gfx/CREDITS.md from the sources the build scripts used."""
import sys, os, json, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import OUT, HERE, info, is_acg

used = json.load(open(os.path.join(HERE, 'sources.json')))
src = {}
for name, lst in used.items():
    for s in lst: src.setdefault(s, []).append(name)
src.setdefault('Moss002', []).append('decals')
probes = re.findall(r"'(\w+)': '(\w+)'", open(os.path.join(HERE, 'hdri.py')).read())
own = [n for n, l in used.items() if not l]
L = ['# Credits', '', 'Scanned materials and lighting probes come from [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com),',
     'both released under CC0 1.0. They were recoloured, resized and repacked for this game.', '',
     '## Materials', '', '| Source | Author | Used in |', '| --- | --- | --- |']
for s in sorted(src, key=str.lower):
    i = info(s); L.append(f"| [{i['name']}]({i['url']}) | {i['authors']} | {', '.join(sorted(set(src[s])))} |")
L += ['', '## Lighting probes', '', '| Source | Author | Used as |', '| --- | --- | --- |']
for n, s in probes:
    i = info(s); L.append(f"| [{i['name']}]({i['url']}) | {i['authors']} | {n} |")
L += ['', '## Original work', '', 'Generated procedurally for this game by the scripts in `tests/shrek-2/gfx/`: ' + ', '.join(own) + ',',
      'the decal atlas, the noise, wear and water maps, and the baked light in `bake/`.', '']
open(os.path.join(OUT, 'CREDITS.md'), 'w').write('\n'.join(L))
print(len(src), 'sources,', len(probes), 'probes')
