"""See fetch.sh."""
import json, os, shutil, sys, tarfile, zlib, struct

lib, dest, *args = sys.argv[1:]
to = None
if '--to' in args: i = args.index('--to'); to = args[i + 1]; del args[i:i + 2]
cat = json.load(open(os.path.join(lib, 'catalog.json')))
items = {e['id']: e for e in cat['items']}
want = set()
for a in args:
    if a in cat['archives']: want.add(a)
    elif a in items: want.add(items[a]['archive'])
    else: sys.exit(f'unknown cast item {a}; see {lib}/catalog.json')
if not args: want = {k for k, v in cat['archives'].items() if v.get('default', True)}
os.makedirs(dest, exist_ok=True)
for a in sorted(want):
    src = os.path.join(lib, cat['archives'][a]['file']); stamp = os.path.join(dest, f'.{a}')
    sig = f"{os.path.getsize(src)}:{cat['archives'][a].get('rev', '')}"
    if os.path.exists(stamp) and open(stamp).read() == sig: continue
    with tarfile.open(src) as t: t.extractall(dest, filter='data')
    open(stamp, 'w').write(sig); print('unpacked', a, '->', dest)


def meta(p):
    b = zlib.decompress(open(p, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]
    return json.loads(b[8:8 + n])['meta']


def save(p, m):
    h = json.dumps({'meta': m, 'arrays': {}}, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    open(p, 'wb').write(zlib.compress(b'BKT1' + struct.pack('<I', len(h)) + h, 9))


if to:
    src = os.path.join(dest, 'cast'); man = meta(os.path.join(src, 'cast.bin'))
    ids = [a for a in args if a in man['figures']] or list(man['figures'])
    os.makedirs(to, exist_ok=True)
    out = meta(os.path.join(to, 'cast.bin')) if os.path.exists(os.path.join(to, 'cast.bin')) else {'kind': 'cast', 'v': 1, 'figures': {}, 'shared': {}}
    for i in ids:
        e = man['figures'][i]; out['figures'][i] = e
        for f in [e['file'], *e.get('files', [])]:
            os.makedirs(os.path.dirname(os.path.join(to, f)), exist_ok=True); shutil.copy(os.path.join(src, f), os.path.join(to, f))
    if os.path.isdir(os.path.join(src, 'shared')): shutil.copytree(os.path.join(src, 'shared'), os.path.join(to, 'shared'), dirs_exist_ok=True)
    save(os.path.join(to, 'cast.bin'), out); print('copied', ', '.join(ids), '->', to)
