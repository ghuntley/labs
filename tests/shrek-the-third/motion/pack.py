"""Writes the motion bank read by games/shrek-the-third/motion/bank.js."""
import gzip, json, os, struct
import numpy as np
from convert import CH, NCH


def step(c):
    b = c[:-1] if c[-1] in 'LR' else c
    if b in ('ex', 'ey', 'ez'): return 1 / 128
    if b in ('qx', 'qy', 'qz'): return 1 / 64
    if b in ('cu', 'pt', 'hw', 'kn', 'wb', 'wt', 'wd', 'fr', 'shrug', 'fwd'): return 1 / 256
    if b in ('fx', 'fy', 'fz', 'hx', 'hy', 'hz', 'gx', 'gy', 'gz'): return 1 / 2048
    if b in ('grx', 'gry', 'grz'): return 1 / 1024
    return 1 / 1024


def save(path, clips):
    """clips: {name: (X[n, NCH], meta)}"""
    q = np.array([step(c) for c in CH]); meta, blob, off = {}, [], 0
    for name, (X, m) in clips.items():
        assert np.isfinite(X).all(), name
        Z = np.round(X / q).astype(np.int64); n = len(Z)
        v = [int((Z[:, c] != Z[0, c]).any()) for c in range(NCH)]
        for c in range(NCH):
            if not v[c]: continue
            d = np.diff(Z[:, c], prepend=Z[0, c]); assert np.abs(d).max() < 32767, (name, CH[c])
            d = d.astype('<i2').view('u1').reshape(n, 2); blob += [d[:, 0].tobytes(), d[:, 1].tobytes()]
        meta[name] = {'o': off, 'n': n, **m, '_c': Z[0].tolist(), '_v': v}; off += n
    j = json.dumps({'ch': CH, 'q': q.tolist(), 'frames': off, 'clips': meta}, separators=(',', ':')).encode()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = gzip.compress(b'S3M1' + struct.pack('<I', len(j)) + j + b''.join(blob), 9, mtime=0)
    open(path, 'wb').write(data)
    print(f'{len(meta)} clips, {off} frames, {len(data) // 1024} KB -> {path}')
