# Packing helpers shared by the cast and model builders.
import numpy as np, cv2, io
from PIL import Image


def weld(cols, T):
    """cols: list of per-corner arrays. Returns unique vertex arrays and remapped triangles."""
    key = np.concatenate([np.round(c.reshape(len(c), -1) * 20000).astype(np.int64) for c in cols], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return [c[first] for c in cols], inv.reshape(-1)[T]


def top4(W):
    if W.shape[1] < 4: W = np.pad(W, ((0, 0), (0, 4 - W.shape[1])))
    W = W + 1e-9
    idx = np.argsort(-W, 1)[:, :4]
    w = np.take_along_axis(W, idx, 1)
    w = w / w.sum(1, keepdims=True)
    q = np.round(w * 255).astype(np.int32)
    q[:, 0] += 255 - q.sum(1)
    idx[q == 0] = 0
    return idx.astype(np.uint8), q.astype(np.uint8)


def pack_mesh(pk, V, N, UV, T, W=None, extra=None):
    """Quantised vertex streams. Positions are int16 over the bounding box."""
    lo, hi = V.min(0), V.max(0)
    ext = np.maximum(hi - lo, 1e-6)
    P = np.round((V - lo) / ext * 65535).astype(np.uint16)
    Nq = np.round(np.clip(N, -1, 1) * 127).astype(np.int8)
    U = np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16)
    m = {'lo': [round(float(x), 5) for x in lo], 'ext': [round(float(x), 5) for x in ext], 'n': len(V),
         'p': pk.add(P), 'nr': pk.add(Nq), 'uv': pk.add(U)}
    m['i'] = pk.add(T.astype(np.uint16 if len(V) < 65536 else np.uint32).ravel())
    if W is not None:
        j, w = top4(W)
        m['j'] = pk.add(j); m['w'] = pk.add(w)
    if extra:
        m.update(extra)
    return m


def raster_attr(UV, T, A, size):
    """Rasterise per-vertex attributes A (n,3) into UV space. Returns image and mask."""
    img = np.zeros((size, size, 3), np.float32)
    mask = np.zeros((size, size), np.uint8)
    px = np.stack([UV[:, 0] * size, (1 - UV[:, 1]) * size], 1)
    for t in T:
        p = px[t]
        x0, y0 = np.maximum(np.floor(p.min(0)).astype(int) - 1, 0)
        x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int) + 1, size - 1)
        if x1 < x0 or y1 < y0:
            continue
        a, b, c = p
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9:
            continue
        ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1] + 0.5
        w0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / d
        w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
        w2 = 1 - w0 - w1
        e = -1.0 / max(2, x1 - x0, y1 - y0)
        ins = (w0 >= e) & (w1 >= e) & (w2 >= e)
        if not ins.any():
            continue
        val = w0[ins, None] * A[t[0]] + w1[ins, None] * A[t[1]] + w2[ins, None] * A[t[2]]
        img[y0:y1 + 1, x0:x1 + 1][ins] = val
        mask[y0:y1 + 1, x0:x1 + 1][ins] = 1
    return img, mask


def dilate(img, mask):
    """Fill empty texels with the nearest filled one."""
    from scipy import ndimage
    if mask.all() or not mask.any():
        return img
    ind = ndimage.distance_transform_edt(mask == 0, return_distances=False, return_indices=True)
    return img[tuple(ind)]


def webp(a, path, q=80, budget=None):
    im = a if isinstance(a, Image.Image) else Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    while True:
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=5, exact=True)
        if not budget or b.tell() <= budget * im.width * im.height or q <= 40:
            break
        q -= 8
    open(path, 'wb').write(b.getvalue())
