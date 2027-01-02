"""Writer for the .bin container read by games/anathem/js/gfx/assets.js:
deflate( u32 json length | json header | padding | binary blobs )."""
import zlib, json, struct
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
        raw = struct.pack('<I', len(h)) + h + b''.join(self.blobs)
        with open(path, 'wb') as f: c = zlib.compressobj(9, zlib.DEFLATED, -15); f.write(c.compress(raw) + c.flush())
        import os; print(f'{path}: {len(raw)/1e6:.2f} MB raw, {os.path.getsize(path)/1e6:.2f} MB')
