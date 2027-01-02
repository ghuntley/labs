"""Container shared by every kit asset. Read by runtime/core/pack.js."""
import json, os, struct, zlib
import numpy as np

TYPES = {'uint8': 'u8', 'int8': 'i8', 'uint16': 'u16', 'int16': 'i16', 'uint32': 'u32', 'int32': 'i32', 'float32': 'f32'}
BACK = {v: k for k, v in TYPES.items()}


class Pack:
    def __init__(self, **meta):
        self.meta, self.arrays, self.buf = dict(meta), {}, bytearray()

    def add(self, name, a, dtype=None):
        a = np.asarray(a)
        if dtype is not None:
            a = a.astype(dtype)
        elif a.dtype == np.float64:
            a = a.astype(np.float32)
        elif a.dtype == np.int64:
            a = a.astype(np.int32)
        elif a.dtype == bool:
            a = a.astype(np.uint8)
        a = np.ascontiguousarray(a.astype(a.dtype.newbyteorder('<'), copy=False))
        stride = int(np.prod(a.shape[1:])) if a.ndim > 1 else 1
        while len(self.buf) % 4:
            self.buf.append(0)
        self.arrays[name] = [TYPES[a.dtype.name], len(self.buf), int(a.size), stride]
        self.buf += a.tobytes()
        return name

    def save(self, path, level=9):
        h = json.dumps({'meta': self.meta, 'arrays': self.arrays}, separators=(',', ':')).encode()
        h += b' ' * (-len(h) % 4)
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        data = zlib.compress(b'BKT1' + struct.pack('<I', len(h)) + h + bytes(self.buf), level)
        with open(path, 'wb') as f:
            f.write(data)
        return len(data)


def load(path):
    b = zlib.decompress(open(path, 'rb').read())
    assert b[:4] == b'BKT1', path
    n = struct.unpack('<I', b[4:8])[0]
    head, body = json.loads(b[8:8 + n]), b[8 + n:]
    out = {}
    for k, (t, o, c, s) in head['arrays'].items():
        a = np.frombuffer(body, dtype='<' + np.dtype(BACK[t]).str[1:], count=c, offset=o)
        out[k] = a.reshape(-1, s) if s > 1 else a
    return head['meta'], out
