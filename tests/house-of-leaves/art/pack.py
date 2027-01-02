# Container for packed meshes: zlib( 'HOL1' + u32 json length + json + 4-aligned blobs ).
import json, struct, zlib, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../../games/house-of-leaves/assets'))
CACHE = os.environ.get('HOL_CACHE', '/tmp/hol/src')

class Pack:
    def __init__(self): self.meta = {}; self.buf = bytearray()
    def add(self, a, dt):
        a = np.ascontiguousarray(a if dt is None else a.astype(dt))
        while len(self.buf) % 4: self.buf.append(0)
        r = [len(self.buf), a.size * (a.dtype.itemsize if a.dtype.names else 1)]
        self.buf += a.tobytes(); return r
    def save(self, path):
        j = json.dumps(self.meta, separators=(',', ':')).encode()
        while len(j) % 4: j += b' '
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, 'wb').write(zlib.compress(b'HOL1' + struct.pack('<I', len(j)) + j + bytes(self.buf), 9))

def read(path):
    b = zlib.decompress(open(path, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]
    return json.loads(b[8:8 + n]), b[8 + n:]

SKIN = np.dtype([('p', '<i2', 4), ('n', 'i1', 4), ('uv', '<u2', 2), ('j', 'u1', 4), ('w', 'u1', 4)])

def skin_verts(P, N, UV, J, W, tag=None, sc=2.0):
    v = np.zeros(len(P), SKIN)
    v['p'][:, :3] = np.round(P / sc * 32767)
    if tag is not None: v['p'][:, 3] = np.round(np.clip(tag, -1, 1) * 32767)
    N = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9)
    v['n'][:, :3] = np.round(N * 127)
    v['uv'] = np.round(np.clip(UV, 0, 1) * 65535)
    v['j'] = J
    w = np.round(W / W.sum(1, keepdims=True) * 255).astype(int)
    w[:, 0] += 255 - w.sum(1)
    v['w'] = np.clip(w, 0, 255)
    return v
