"""Writer for the .slk container read by js/assets.js:
gzip( 'SLK1' | u32 json length | json header | padding | binary blobs )."""
import gzip, json, struct
import numpy as np

TYPES = {'f4': 'f32', 'i2': 'i16', 'u2': 'u16', 'u1': 'u8', 'i1': 'i8', 'u4': 'u32'}


class Pack:
    def __init__(self, **meta):
        self.meta = meta; self.views = {}; self.blobs = []; self.off = 0

    def add(self, name, arr, dtype=None):
        a = np.ascontiguousarray(arr, dtype=dtype or arr.dtype)
        a = a.astype(a.dtype.newbyteorder('<'), copy=False)
        b = a.tobytes()
        self.views[name] = [TYPES[a.dtype.str[1:]], self.off, a.size]
        pad = (-len(b)) % 4
        self.blobs.append(b + b'\0' * pad); self.off += len(b) + pad

    def quant(self, name, arr, scale=None):
        """int16 with a shared scale; returns nothing, records scale in meta."""
        a = np.asarray(arr, float)
        s = scale or max(np.abs(a).max(), 1e-6) / 32000
        self.add(name, np.round(a / s), 'i2'); self.meta.setdefault('scale', {})[name] = s

    def save(self, path):
        h = json.dumps({**self.meta, 'views': self.views}, separators=(',', ':')).encode()
        h += b' ' * ((-len(h)) % 4)
        raw = b'SLK1' + struct.pack('<I', len(h)) + h + b''.join(self.blobs)
        with open(path, 'wb') as f: f.write(gzip.compress(raw, 9, mtime=0))
        import os; print(f'{path}: {len(raw)/1e6:.2f} MB raw, {os.path.getsize(path)/1e6:.2f} MB')


def read(path):
    """Reads a pack back: (meta, {name: flat array})."""
    raw = gzip.decompress(open(path, 'rb').read()); n = struct.unpack_from('<I', raw, 4)[0]
    meta = json.loads(raw[8:8 + n]); inv = {v: k for k, v in TYPES.items()}
    views = {k: np.frombuffer(raw, '<' + inv[t], c, 8 + n + o) for k, (t, o, c) in meta.pop('views').items()}
    return meta, views
