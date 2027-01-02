"""Container read by games/azad/js/gfx/assets.js:
gzip( 'AZD1' | u32 header length | json header | padding | blobs )."""
import gzip, json, struct, os
import numpy as np

TYPES = {'f4': 'f32', 'i2': 'i16', 'u2': 'u16', 'u1': 'u8', 'i1': 'i8', 'u4': 'u32'}
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('AZ_OUT', os.path.join(HERE, '../../../games/azad/assets'))
SRC = os.environ.get('AZ_SRC', '/tmp/az/src')
WORK = os.environ.get('AZ_WORK', '/tmp/az/work')
os.makedirs(WORK, exist_ok=True)


class Pack:
    def __init__(self, **meta):
        self.meta = meta; self.views = {}; self.blobs = []; self.off = 0

    def add(self, name, arr, dtype=None):
        a = np.ascontiguousarray(arr, dtype=dtype or np.asarray(arr).dtype)
        a = a.astype(a.dtype.newbyteorder('<'), copy=False)
        b = a.tobytes()
        self.views[name] = [TYPES[a.dtype.str[1:]], self.off, a.size]
        pad = (-len(b)) % 4
        self.blobs.append(b + b'\0' * pad); self.off += len(b) + pad

    def save(self, name):
        path = name if os.path.isabs(name) else os.path.join(OUT, name)
        h = json.dumps({**self.meta, 'views': self.views}, separators=(',', ':')).encode()
        h += b' ' * ((-len(h)) % 4)
        raw = b'AZD1' + struct.pack('<I', len(h)) + h + b''.join(self.blobs)
        with open(path, 'wb') as f: f.write(gzip.compress(raw, 9, mtime=0))
        print(f'{os.path.basename(path)}: {len(raw)/1e6:.2f} MB raw, {os.path.getsize(path)/1e6:.2f} MB')
os.makedirs(OUT, exist_ok=True)
