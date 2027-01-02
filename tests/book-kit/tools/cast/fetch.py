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
    os.makedirs(to, exist_ok=True)
    out = meta(os.path.join(to, 'cast.bin')) if os.path.exists(os.path.join(to, 'cast.bin')) else {'kind': 'cast', 'v': 1, 'figures': {}, 'shared': {}}
    done = []
    for mf in sorted({e.get('manifest', 'cast/cast.bin') for e in cat['items'] if e['archive'] in want}):
        if not os.path.exists(os.path.join(dest, mf)): continue
        src = os.path.dirname(os.path.join(dest, mf)); man = meta(os.path.join(dest, mf))
        ids = [a for a in args if a in man['figures']] or list(man['figures'])
        for i in ids:
            e = man['figures'][i]; out['figures'][i] = e; done.append(i)
            for f in [e['file'], *e.get('files', [])]:
                os.makedirs(os.path.dirname(os.path.join(to, f)), exist_ok=True); shutil.copy(os.path.join(src, f), os.path.join(to, f))
        sh = os.path.join(src, 'shared')
        for f in os.listdir(sh) if os.path.isdir(sh) else []:
            a, b = os.path.join(sh, f), os.path.join(to, 'shared', f); os.makedirs(os.path.dirname(b), exist_ok=True)
            # keep the rig that holds the finest levels
            if f == 'rig.bin' and os.path.exists(b) and min(p['first'] for p in meta(b)['parts']) <= min(p['first'] for p in meta(a)['parts']): continue
            shutil.copy(a, b)
    ids = done
    save(os.path.join(to, 'cast.bin'), out); print('copied', ', '.join(ids), '->', to)
