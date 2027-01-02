"""Container for packed meshes: u32 header length, JSON header, raw arrays; deflate-compressed."""
import json, struct, zlib
import numpy as np


class Pack:
    def __init__(self, **meta):
        self.meta = meta; self.bufs = {}; self.blob = bytearray()

    def add(self, name, arr, dtype):
        a = np.ascontiguousarray(arr, dtype=dtype)
        while len(self.blob) % 4: self.blob.append(0)
        self.bufs[name] = [len(self.blob), int(a.size), np.dtype(dtype).str[1:]]
        self.blob += a.tobytes()

    def mesh(self, key, pos, nrm, uv, idx, extra=None):
        """Quantised mesh. Returns its header entry."""
        pos = np.asarray(pos, np.float64)
        lo, hi = pos.min(0), pos.max(0); ext = np.maximum(hi - lo, 1e-6)
        q = np.round((pos - lo) / ext * 65535).astype(np.uint16)
        self.add(key + '.p', q, '<u2')
        n = np.asarray(nrm); n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        self.add(key + '.n', np.round(n * 127), 'i1')
        if uv is not None: self.add(key + '.t', np.round(np.clip(uv, 0, 1) * 65535), '<u2')
        for k, (arr, dt) in (extra or {}).items(): self.add(f'{key}.{k}', arr, dt)
        self.add(key + '.i', idx, '<u2' if len(pos) < 65536 else '<u4')
        return {'k': key, 'lo': [round(float(x), 5) for x in lo], 'ext': [round(float(x), 5) for x in ext]}

    def save(self, path):
        head = json.dumps({**self.meta, 'bufs': self.bufs}, separators=(',', ':')).encode()
        head += b' ' * (-len(head) % 4)
        c = zlib.compressobj(9, zlib.DEFLATED, -15)
        data = c.compress(struct.pack('<I', len(head)) + head + bytes(self.blob)) + c.flush()
        open(path, 'wb').write(data)
        print('wrote', path, len(data) // 1024, 'KB')


def weld(*cols):
    """cols: per-corner arrays. Returns (first index per unique vertex, indices)."""
    key = np.concatenate([np.round(np.asarray(c, np.float64).reshape(len(c), -1) * 20000).astype(np.int64) for c in cols], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return first, inv.reshape(-1)


def to_game(a):
    a = np.asarray(a)
    return np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)
