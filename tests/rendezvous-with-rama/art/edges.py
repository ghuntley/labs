# python3 edges.py <pack.bin>... : adds edge distances to packed models, in place.
# Each smooth region of a model is bounded by convex creases. Up to four of those creases become
# planes, and every vertex stores its distance to each. The shader reads them for edge wear,
# rounded micro-bevels and clipping the silhouette of parallax-mapped relief.
import sys, json, struct, zlib, math
from collections import defaultdict
import numpy as np

SKIP = {3, 6, 7, 8, 9, 12, 14, 15, 16, 18, 21, 24}  # soft, glowing or clear surfaces
CREASE = math.cos(math.radians(28))

def read(path):
    b = zlib.decompress(open(path, 'rb').read(), -15); n = struct.unpack('<I', b[4:8])[0]
    return json.loads(b[8:8 + n]), b[8 + n:]

def edges(P, I, M, reach):
    """P (n,3), I (t,3), M (n,4). Returns per-corner distances (t,3,4) in units of reach, or None."""
    T = P[I]; fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); area = np.linalg.norm(fn, axis=1)
    fn = fn / np.maximum(area, 1e-20)[:, None]
    q = np.round(P / (reach * .01)).astype(np.int64)
    _, W = np.unique(q, axis=0, return_inverse=True); W = W.ravel(); WI = W[I]
    ok = ~np.isin(M[I[:, 0], 3], list(SKIP)) & (M[I[:, 0], 2] == 0) & (area > 1e-12)
    E = defaultdict(list)
    for t in np.nonzero(ok)[0]:
        a, b, c = WI[t]
        for u, v, k in ((a, b, 0), (b, c, 1), (c, a, 2)): E[(u, v) if u < v else (v, u)].append((t, k))
    par = list(range(len(I)))
    def find(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    creases = []
    for key, L in E.items():
        if len(L) != 2: continue
        (s, i), (t, j) = L
        d = fn[s] @ fn[t]
        if d > CREASE: par[find(s)] = find(t); continue
        # convex when the far corner of one lies behind the other
        if (T[t, (j + 2) % 3] - T[s, i]) @ fn[s] < 0: creases.append((s, i)); creases.append((t, j))
    D = np.full((len(I), 3, 4), np.inf, np.float32)
    if not creases: return D
    charts = defaultdict(list); bound = defaultdict(list)
    for t in np.nonzero(ok)[0]: charts[find(t)].append(t)
    for t, k in creases: bound[find(t)].append((t, k))
    for c, B in bound.items():
        tris = np.array(charts[c]); V = T[tris].reshape(-1, 3)
        # gather crease segments into planes
        planes = []
        for t, k in B:
            a, b = T[t, k], T[t, (k + 1) % 3]; e = b - a; L = np.linalg.norm(e)
            if L < 1e-9: continue
            nrm = np.cross(fn[t], e / L); nrm /= np.linalg.norm(nrm) + 1e-12  # points into the triangle
            o = nrm @ a
            for p in planes:
                if p[0] @ nrm > .995 and abs(p[1] - o) < reach * .05: p[2] += L; break
            else: planes.append([nrm, o, L])
        planes.sort(key=lambda p: -p[2])
        keep = []
        for nrm, o, L in planes[:12]:
            d = V @ nrm - o
            if d.min() < -reach * .1 or d.max() < reach * .15: continue  # not a true boundary, or a sliver
            keep.append(d)
            if len(keep) == 4: break
        for i, d in enumerate(keep): D[tris, :, i] = (d / reach).reshape(-1, 3)
    return D

def process(path):
    head, blob = read(path)
    get = lambda t, r: np.frombuffer(blob, t, r[1], r[0])
    blobs, off = [], 0
    def put(a):
        nonlocal off
        a = np.ascontiguousarray(a).ravel(); b = a.tobytes(); pad = (-len(b)) % 4; blobs.append(b + b'\0' * pad); o = off; off += len(b) + pad; return [o, len(a)]
    grown = 0
    for name, Mo in head['models'].items():
        lo, ext = np.array(Mo['lo']), np.array(Mo['ext'])
        size = float(np.sort(ext)[1]); reach = float(np.clip(size * .04, .01, 1.5))
        Mo['reach'] = round(reach, 5)
        for p in Mo['parts']:
            n = p['n']
            A = {'p': get('<u2', p['p']).reshape(3, n).T, 'nr': get('i1', p['nr']).reshape(3, n).T, 'c': get('u1', p['c']).reshape(n, 4), 'm': get('u1', p['m']).reshape(n, 4)}
            if 'uv' in p: A['uv'] = get('<u2', p['uv']).reshape(2, n).T
            I = get('<u4' if p['big'] else '<u2', p['i']).reshape(-1, 3).astype(np.int64)
            P = lo + A['p'] / 65535 * ext
            D = edges(P, I, A['m'], reach) if not name.endswith('_lo') and name != 'horns' else np.full(I.shape + (4,), np.inf, np.float32)
            # 16 bits over 0..64 reaches; 65535 means no edge
            Q = np.where(np.isfinite(D), np.clip(np.round(D / 64 * 16383) * 4, 0, 65532), 65535).astype('<u2')
            # distances beyond the range would bend when clipped, so drop such planes per triangle
            over = (np.isfinite(D) & (D > 64)).any(1)
            Q[np.broadcast_to(over[:, None, :], Q.shape)] = 65535
            key = np.concatenate([I.reshape(-1, 1).astype(np.int64), Q.reshape(-1, 4)], 1)
            _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
            order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order))
            src = key[first[order], 0]; idx = rank[inv.ravel()]; grown += len(src) - n
            big = len(src) > 65535
            p['n'] = len(src); p['big'] = int(big)
            for k, a in A.items(): p[k] = put(a[src].T if k in ('p', 'nr', 'uv') else a[src])
            p['i'] = put(idx.astype('<u4' if big else '<u2'))
            p.pop('e', None)
            if (Q != 65535).any(): p['e'] = put(Q.reshape(-1, 4)[first[order]].T)
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * ((-len(h)) % 4)
    c = zlib.compressobj(9, zlib.DEFLATED, -15); z = c.compress(b'RMA1' + struct.pack('<I', len(h)) + h + b''.join(blobs)) + c.flush()
    open(path, 'wb').write(z); print(path, len(z) // 1024, 'KB', '+%d verts' % grown, flush=True)

if __name__ == '__main__':
    for f in sys.argv[1:]: process(f)
