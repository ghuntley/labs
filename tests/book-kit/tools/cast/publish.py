"""Packs a folder into the shared library and updates catalog.json.
   publish.py <archive name> <folder> <items.json> [--lib dir] [--optional]"""
import argparse, hashlib, json, os, shutil, tarfile, tempfile
ap = argparse.ArgumentParser(); ap.add_argument('name'); ap.add_argument('folder'); ap.add_argument('items')
ap.add_argument('--lib', default=os.environ.get('CAST_LIB', '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul/library/cast'))
ap.add_argument('--optional', action='store_true'); ap.add_argument('--about', default='')
a = ap.parse_args()
os.makedirs(a.lib, exist_ok=True)
tmp = tempfile.mktemp(suffix='.tar')
with tarfile.open(tmp, 'w') as t:
    for f in sorted(os.listdir(a.folder)):
        if not f.startswith('.'): t.add(os.path.join(a.folder, f), f)
size = os.path.getsize(tmp); assert size < 80e6, f'{a.name} is {size/1e6:.0f} MB; split it'
rev = hashlib.sha1(open(tmp, 'rb').read()).hexdigest()[:10]
dst = os.path.join(a.lib, a.name + '.tar'); shutil.copyfile(tmp, dst + '.tmp'); os.replace(dst + '.tmp', dst); os.remove(tmp)
cp = os.path.join(a.lib, 'catalog.json')
cat = json.load(open(cp)) if os.path.exists(cp) else {'about': 'cast library. Fetch with: sh tests/book-kit/tools/cast/fetch.sh [ids]', 'archives': {}, 'items': []}
cat['archives'][a.name] = {'file': a.name + '.tar', 'bytes': size, 'rev': rev, 'default': not a.optional, 'about': a.about}
cat['items'] = [e for e in cat['items'] if e['archive'] != a.name] + [{**e, 'archive': a.name} for e in json.load(open(a.items))]
json.dump(cat, open(cp + '.tmp', 'w'), indent=1); os.replace(cp + '.tmp', cp)
print(f'{dst}: {size/1e6:.1f} MB')
