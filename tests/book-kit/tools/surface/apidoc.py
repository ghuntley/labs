"""Writes the API reference with the id tables.  python tools/surface/apidoc.py [out.md]"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.abspath(os.path.join(HERE, '../..'))
cat = json.load(open(os.path.join(KIT, 'py/surface/catalog.json')))
head = open(os.path.join(HERE, 'api_head.md')).read()
n = sum(1 for s in cat['items'].values() if s['ready'])
out = [f'\n## 12. Surface ids\n\n{len(cat["items"])} ids, {n} built (marked ●). Others resolve to the nearest built id until they land. Sizes of unbuilt ids may shift slightly.\n']
for g, ids in cat['groups'].items():
    out.append(f'\n### {g}\n\n| id | | size m | depth mm | tags |\n| --- | --- | --- | --- | --- |')
    for i in ids:
        s = cat['items'][i]
        tags = ' '.join(t for t in s['tags'] if t not in (g,))
        out.append(f'| `{i}` | {"●" if s["ready"] else ""} | {s["sizeM"]:g} | {s["depthM"] * 1000:g} | {tags} |')
doc = head + '\n'.join(out) + '\n'
if len(sys.argv) > 1:
    open(sys.argv[1], 'w').write(doc)
body = doc[doc.index('# surface API'):]
open(os.path.join(KIT, 'runtime/surface/API.md'), 'w').write(body)
