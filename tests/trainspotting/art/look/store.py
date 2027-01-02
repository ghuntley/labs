"""Writing the files js/cast/look/ reads."""
import io, os
import numpy as np, cv2
from PIL import Image
from geo import *
from pack import Pack

Q = 16000  # positions: steps per metre about an origin


def webp(a, q=85, size=None, lossless=False):
    a = np.asarray(a, np.float32)
    if size and a.shape[1] != size: a = cv2.resize(a, (size, round(a.shape[0] * size / a.shape[1])), interpolation=cv2.INTER_AREA)
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6, lossless=lossless, exact=True)
    return np.frombuffer(b.getvalue(), np.uint8)


def save(a, name, q=85, size=None, lossless=False):
    b = webp(a, q, size, lossless); p = f'{OUT}/look/{name}'; os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'wb').write(b.tobytes()); return len(b)


def pos(pk, key, P, o):
    """Positions about origin `o`, stored as differences so that they pack small."""
    q = np.round((np.asarray(P) - o) * Q).astype(np.int64); assert np.abs(q).max() < 32000
    d = np.diff(q, axis=0, prepend=0); pk.add(key, d.T, 'i2')


def nrm(pk, key, N): pk.add(key, np.round(norm(N) * 127), 'i1')


def shapes(pk, key, S, least=0.00025):
    """Sparse displacements {name: (D, dN)} over a list of points. Returns their table."""
    table, I, D, N = [], [], [], []
    for name, (d, dn) in S.items():
        sel = np.where(np.abs(d).max(1) > least)[0]
        if not len(sel): continue
        sc = np.abs(d[sel]).max() / 127
        table.append([name, len(sel), float(sc)])
        I.append(np.diff(sel, prepend=0)); D.append(np.round(d[sel] / sc))
        N.append(np.round(np.clip(dn[sel], -1, 1) * 127) if dn is not None else np.zeros((len(sel), 3)))
    if table:
        pk.add(key + '.i', np.concatenate(I), 'u2'); pk.add(key + '.d', np.concatenate(D).T, 'i1'); pk.add(key + '.n', np.concatenate(N).T, 'i1')
    return table


def weights(pk, key, W):
    idx = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, idx, 1); w = w / np.maximum(w.sum(1, keepdims=True), 1e-6)
    w8 = np.round(w * 255).astype(int); w8[:, 0] += 255 - w8.sum(1); idx = np.where(w8 > 0, idx, 0)
    pk.add(key + '.j', idx, 'u1'); pk.add(key + '.w', w8, 'u1')
