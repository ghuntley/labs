"""Portraits of invented adults from the Synthetic Identity Faces set (willalexm/synthetic-identity-faces, CC BY 4.0).
The images sit uncompressed in large parquet files; single images are read out of them by byte range.
python portraits.py index | get id[,id] [var,var]"""
import io, os, sys, json, struct, urllib.request
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('DC_SRC', '/tmp/src') + '/sif'
REPO = 'datasets/willalexm/synthetic-identity-faces'
BASE = f'https://huggingface.co/{REPO}/resolve/main/'
PNG, END = b'\x89PNG\r\n\x1a\n', b'IEND\xaeB`\x82'


def http(url, a=None, n=None):
    for i in range(6):
        try:
            h = {'User-Agent': 'Mozilla/5.0'}
            if a is not None: h['Range'] = f'bytes={a}-{a + n - 1}'
            with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=180) as r: return r.read(), r.geturl()
        except Exception:
            if i == 5: raise


class Remote(io.RawIOBase):
    def __init__(s, path, size): s.url = BASE + path; s.size = size; s.pos = 0; s.real = None
    def readable(s): return True
    def seekable(s): return True
    def tell(s): return s.pos
    def seek(s, o, w=0): s.pos = o if w == 0 else s.pos + o if w == 1 else s.size + o; return s.pos
    def get(s, a, n):
        try: d, s.real = http(s.real or s.url, a, n)
        except Exception: d, s.real = http(s.url, a, n)
        return d
    def read(s, n=-1):
        n = min(s.size - s.pos if n < 0 else n, s.size - s.pos)
        if n <= 0: return b''
        d = s.get(s.pos, n); s.pos += len(d); return d
    def readinto(s, b): d = s.read(len(b)); b[:len(d)] = d; return len(d)


def tree():
    p = f'{SRC}/tree.json'
    if not os.path.exists(p):
        os.makedirs(SRC, exist_ok=True); open(p, 'wb').write(http(f'https://huggingface.co/api/{REPO}/tree/main/data?limit=1000')[0])
        open(f'{SRC}/identities.jsonl', 'wb').write(http(BASE + 'identities.jsonl')[0])
    return json.load(open(p))


def people(): return {r['identity']: r for r in map(json.loads, open(f'{SRC}/identities.jsonl'))}


def index():
    p = f'{SRC}/index.json'
    if os.path.exists(p): return json.load(open(p))
    import pyarrow.parquet as pq
    os.makedirs(f'{SRC}/crop', exist_ok=True)
    def one(e):
        f = pq.ParquetFile(Remote(e['path'], e['size']), pre_buffer=True); out = []
        for g in range(f.metadata.num_row_groups):
            for i, r in enumerate(f.read_row_group(g, columns=['identity', 'var', 'edit_type', 'landmarks', 'crop', 'id_cosine_to_base']).to_pylist()):
                if r['var'] == 'base': open(f"{SRC}/crop/{r['identity']}.png", 'wb').write(r['crop']['bytes'])
                out.append([r['identity'], r['var'], r['edit_type'], e['path'], g, i, r['landmarks'], r['id_cosine_to_base']])
        return out
    idx = []
    with ThreadPoolExecutor(12) as ex:
        for o in ex.map(one, tree()): idx += o
    json.dump(idx, open(p, 'w')); return idx


def path(i, v='base'): return f'{SRC}/img/{i}/{v}.png'


def _pngs(d):
    out, k = [], 0
    while True:
        k = d.find(PNG, k)
        if k < 0: return out
        n = struct.unpack('<I', d[k - 4:k])[0]
        if k + n > len(d): return out
        if d[k + n - 8:k + n] == END: out.append((k, d[k:k + n])); k += n
        else: k += 8


def get(ids, vars=('base',)):
    """Fetches the named views of each person; returns {(id, var): path} for those that exist."""
    import pyarrow.parquet as pq
    size = {e['path']: e['size'] for e in tree()}
    want = {}
    for r in index():
        if r[0] in ids and r[1] in vars: want.setdefault((r[3], r[4]), []).append(r)
    def one(item):
        (p, g), rows = item
        todo = [r for r in rows if not os.path.exists(path(r[0], r[1]))]
        if not todo: return
        rem = Remote(p, size[p]); c = pq.ParquetFile(rem).metadata.row_group(g).column(0)
        assert c.compression == 'UNCOMPRESSED' and c.path_in_schema == 'image.bytes'
        a, n, nv = c.data_page_offset, c.total_compressed_size, c.num_values
        step = 16 << 20
        with ThreadPoolExecutor(6) as ex: d = b''.join(ex.map(lambda o: rem.get(a + o, min(step, n - o)), range(0, n, step)))
        imgs = _pngs(d); assert len(imgs) == nv, (p, g, len(imgs), nv)
        for r in rows:
            os.makedirs(os.path.dirname(path(r[0])), exist_ok=True); open(path(r[0], r[1]), 'wb').write(imgs[r[5]][1])
    with ThreadPoolExecutor(3) as ex: list(ex.map(one, want.items()))
    return {(r[0], r[1]): path(r[0], r[1]) for rows in want.values() for r in rows}


if __name__ == '__main__':
    if sys.argv[1] == 'index': tree(); print(len(index()))
    else: print(get(sys.argv[2].split(','), tuple(sys.argv[3].split(',')) if len(sys.argv) > 3 else ('base',)))
