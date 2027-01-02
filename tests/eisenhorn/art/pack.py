"""Deflated asset packs: 'EIS1' + json length + json header + raw blobs."""
import json, struct, zlib, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, '../../..'))
OUT = os.path.join(REPO, 'games/eisenhorn/assets')
SRC = os.environ.get('EH_SRC', '/tmp/eh/src')
BASE = os.path.join(REPO, 'games/inception/assets')  # shared rig and retargeted bodies


def read(path):
    b = zlib.decompress(open(path, 'rb').read())
    n = struct.unpack('<I', b[4:8])[0]
    meta = json.loads(b[8:8 + n]); off = 8 + n
    def get(r, dt):
        return np.frombuffer(b, dt, r[1] if dt != np.uint8 else r[1], off + r[0]).copy()
    return meta, get


class Pack:
    def __init__(self, **meta):
        self.meta = meta; self.blobs = []; self.n = 0

    def add(self, a):
        a = np.ascontiguousarray(a); raw = a.tobytes()
        r = [self.n, int(a.size)]
        pad = (-len(raw)) % 4
        self.blobs.append(raw + b'\0' * pad); self.n += len(raw) + pad
        return r

    def save(self, name):
        h = json.dumps(self.meta, separators=(',', ':')).encode()
        h += b' ' * ((-len(h)) % 4)
        p = os.path.join(OUT, name); os.makedirs(os.path.dirname(p), exist_ok=True)
        data = zlib.compress(b'EIS1' + struct.pack('<I', len(h)) + h + b''.join(self.blobs), 9)
        open(p, 'wb').write(data)
        return len(data)


VDT = np.dtype([('p', '<i2', 4), ('n', 'i1', 4), ('uv', '<u2', 2), ('j', 'u1', 4), ('w', 'u1', 4)])


def body(name):
    m, get = read(f'{BASE}/cast/{name}.bin')
    v = get(m['v'], np.uint8).view(VDT); idx = get(m['i'], '<u2')
    r = m['r']
    return dict(J=np.array(m['J']).reshape(-1, 3), P=v['p'][:, :3] / 32767 * m['sc'], pw=v['p'][:, 3], N=v['n'][:, :3] / 127, nw=v['n'][:, 3],
                UV=v['uv'] / 65535, j=v['j'].copy(), w=v['w'] / 255, solid=idx[:r[0]].reshape(-1, 3), cut=idx[r[0]:r[0] + r[1]].reshape(-1, 3),
                lod=idx[r[0] + r[1]:r[0] + r[1] + r[2]].reshape(-1, 3), lodcut=idx[r[0] + r[1] + r[2]:].reshape(-1, 3), meta=m)
