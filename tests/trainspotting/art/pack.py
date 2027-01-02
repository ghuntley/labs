"""Container read by games/trainspotting/js/gfx/assets.js:
gzip('COM1' | u32 header length | JSON header | pad | binary views)."""
import gzip, json, os, struct
import numpy as np

TYPES = {'f4': 'f32', 'i2': 'i16', 'u2': 'u16', 'u1': 'u8', 'i1': 'i8', 'u4': 'u32'}


class Pack:
    def __init__(self, **meta):
        self.meta, self.views, self.blobs, self.off = meta, {}, [], 0

    def add(self, name, arr, dtype=None):
        a = np.asarray(arr)
        a = np.ascontiguousarray(a, dtype=dtype or a.dtype).astype(np.dtype(dtype or a.dtype).newbyteorder('<'), copy=False)
        b = a.tobytes()
        self.views[name] = [TYPES[a.dtype.str[1:]], self.off, a.size]
        pad = (-len(b)) % 4
        self.blobs.append(b + b'\0' * pad); self.off += len(b) + pad

    def save(self, path):
        h = json.dumps({**self.meta, 'views': self.views}, separators=(',', ':')).encode()
        h += b' ' * ((-len(h)) % 4)
        raw = b'COM1' + struct.pack('<I', len(h)) + h + b''.join(self.blobs)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f: f.write(gzip.compress(raw, 9, mtime=0))
        print(f'{os.path.basename(path)}: {len(raw)/1e3:.0f}K raw, {os.path.getsize(path)/1e3:.0f}K')


DT = {v: k for k, v in TYPES.items()}


def load(path):
    """Reads a pack back: (meta, {view: array})."""
    raw = gzip.open(path).read(); n = struct.unpack('<I', raw[4:8])[0]
    meta = json.loads(raw[8:8 + n]); base = 8 + n
    return meta, {k: np.frombuffer(raw, '<' + DT[t], c, base + o) for k, (t, o, c) in meta['views'].items()}
