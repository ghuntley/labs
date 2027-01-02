"""Reads the runtime cast files written by assemble.py."""
import gzip, json, struct
import numpy as np
T = {'f4': '<f4', 'u2': '<u2', 'i2': '<i2', 'u1': 'u1', 'i1': 'i1', 'u4': '<u4'}

def load(path):
    b = open(path, 'rb').read()
    if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
    n = struct.unpack('<I', b[4:8])[0]; m = json.loads(b[8:8 + n]); base = 8 + n
    for k, (o, c, t) in m['bufs'].items(): m[k] = np.frombuffer(b, T[t], c, base + o)
    lo, hi = np.array(m['lo']), np.array(m['hi'])
    m['X'] = lo + m['pos'].reshape(-1, 3) / 65535 * (hi - lo); m['N'] = m['nrm'].reshape(-1, 3) / 127.0; m['UV'] = m['uv'].reshape(-1, 2) / 65535.0
    return m

def tris(m, kind):
    for k, s, c in m['parts']:
        if k == kind: return m['idx'][s:s + c].reshape(-1, 3).astype(np.int64)
    return np.zeros((0, 3), np.int64)
