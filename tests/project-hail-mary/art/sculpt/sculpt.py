"""Turns a sculpt written against sculpt.h into a textured model for js/gfx/hero.js.
  python3 sculpt.py <name> [--size 2048] [--out dir/name] [--scan polyhaven_id ...] [--emit]
  python3 sculpt.py <name> look <part> [yaw pitch]      a quick preview in /tmp/hm/sculpt
Writes <out>.bin (meshes with tangents), <out>_a.webp (albedo), <out>_n.webp (normal xy, roughness)
and <out>_m.webp (occlusion, metalness, mask)."""
import os, sys, subprocess, argparse, struct
import numpy as np
from PIL import Image
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE))
from pack import Pack, OUT
WORK = os.environ.get('SCULPT_WORK', '/tmp/hm/sculpt'); os.makedirs(WORK, exist_ok=True)


def scan(a, n=1024):
    """A Poly Haven scan as raw colour and height."""
    p = f'{WORK}/scan_{a}.raw'
    if os.path.exists(p): return p
    import fetch
    f = fetch.files(a)
    def img(k, mode='RGB'):
        e = f[k]['1k']; ext = 'png' if k == 'Displacement' and 'png' in e else 'jpg' if 'jpg' in e else 'png'
        im = Image.open(fetch.get(e[ext]['url'], f'{a}_{k}.{ext}'))
        if mode == 'F':
            x = np.asarray(im, np.float32); x = x[..., 0] if x.ndim == 3 else x
            return np.asarray(Image.fromarray(x, 'F').resize((n, n), Image.BILINEAR))
        return np.asarray(im.convert(mode).resize((n, n), Image.LANCZOS), np.float32) / 255
    dk = 'Diffuse' if 'Diffuse' in f else [k for k in f if k.lower().startswith(('diff', 'col'))][0]
    c = img(dk) ** 2.2
    h = img('Displacement', 'F') if 'Displacement' in f else np.zeros((n, n), np.float32)
    if np.ptp(h) == 0: h = fetch.relief_from_normals(img('nor_gl') * 255)
    h = h - 0.6 * ndimage.gaussian_filter(h, n / 16, mode='wrap')
    lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / (hi - lo), 0, 1)
    with open(p, 'wb') as fh: fh.write(struct.pack('i', n)); fh.write(np.dstack([c, h]).astype('<f4').tobytes())
    return p


def build(name, scans):
    src = os.path.join(HERE, name + '.cpp'); exe = f'{WORK}/{name}'
    if not os.path.exists(exe) or os.path.getmtime(exe) < max(os.path.getmtime(src), os.path.getmtime(os.path.join(HERE, 'sculpt.h'))):
        subprocess.check_call(['g++', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-std=c++17', src, '-o', exe])
    env = dict(os.environ, SCANS=':'.join(scan(s) for s in scans))
    return lambda *a: subprocess.run([exe, *map(str, a)], env=env, check=True, capture_output=True, text=True).stdout


def normals(P, F):
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P)
    for i in range(3): np.add.at(N, F[:, i], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def tangents(P, N, UV, F):
    e1, e2 = P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]; d1, d2 = UV[F[:, 1]] - UV[F[:, 0]], UV[F[:, 2]] - UV[F[:, 0]]
    r = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; r = np.where(np.abs(r) < 1e-14, 1e-14, r)
    t = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / r[:, None]; b = (e2 * d1[:, :1] - e1 * d2[:, :1]) / r[:, None]
    T = np.zeros_like(P); B = np.zeros_like(P)
    for i in range(3): np.add.at(T, F[:, i], t); np.add.at(B, F[:, i], b)
    T = T - N * (N * T).sum(1, keepdims=True); l = np.linalg.norm(T, axis=1, keepdims=True)
    alt = np.cross(N, [0.3, 0.9, 0.3]); T = np.where(l < 1e-12, alt / np.linalg.norm(alt, axis=1, keepdims=True), T / np.maximum(l, 1e-12))
    w = np.where((np.cross(N, T) * B).sum(1) < 0, -1.0, 1.0)
    return np.column_stack([T, w])


def clean(P, F):
    """Drop specks and unused vertices."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]]]); _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(P), len(P))), directed=False)
    cnt = np.bincount(lab[F[:, 0]]); F = F[cnt[lab[F[:, 0]]] >= 24]
    u, inv = np.unique(F, return_inverse=True); return P[u], inv.reshape(-1, 3)


def dilate(img, ok):
    _, (iy, ix) = ndimage.distance_transform_edt(~ok, return_indices=True); return img[iy, ix]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('name'); ap.add_argument('rest', nargs='*'); ap.add_argument('--size', type=int, default=2048)
    ap.add_argument('--out'); ap.add_argument('--scan', nargs='*', default=[]); ap.add_argument('--ss', type=int, default=1); ap.add_argument('--q', type=int, default=86)
    a = ap.parse_args(); run = build(a.name, a.scan)
    parts = [(l.split()[0], int(l.split()[1]), float(l.split()[2])) for l in run('list').splitlines()]
    if a.rest and a.rest[0] == 'look':
        k = [p[0] for p in parts].index(a.rest[1]); views = [tuple(map(float, v.split(','))) for v in a.rest[2:]] or [(0.5, 0.4), (2.5, 0.1)]
        ims = []
        for i, (y, p) in enumerate(views): run('look', k, f'{WORK}/l{i}.ppm', y, p, 512); ims.append(Image.open(f'{WORK}/l{i}.ppm'))
        S = Image.new('RGB', (512 * len(ims), 512)); [S.paste(im, (512 * i, 0)) for i, im in enumerate(ims)]
        S.save(f'{WORK}/{a.name}_{a.rest[1]}.jpg', quality=90); print(f'{WORK}/{a.name}_{a.rest[1]}.jpg'); return
    import fast_simplification, xatlas
    atlas = xatlas.Atlas(); meshes = []
    for k, (nm, tris, dens) in enumerate(parts):
        f = f'{WORK}/{a.name}_{nm}.mesh'; run('mesh', k, f); raw = open(f, 'rb').read(); nv, nt = struct.unpack('2i', raw[:8])
        P = np.frombuffer(raw, '<f4', nv * 3, 8).reshape(-1, 3).astype(float); F = np.frombuffer(raw, '<i4', nt * 3, 8 + nv * 12).reshape(-1, 3).astype(np.int64)
        P, F = clean(P, F)
        if len(F) > tris: P, F = fast_simplification.simplify(P.astype(np.float32), F.astype(np.int32), target_reduction=1 - tris / len(F))
        P, F = clean(np.asarray(P, float), np.asarray(F, np.int64)); N = normals(P, F)
        meshes.append((P, F, N)); atlas.add_mesh((P * dens).astype(np.float32), F.astype(np.uint32), N.astype(np.float32))
        print(nm, nt, '->', len(F))
    co = xatlas.ChartOptions(); co.max_iterations = 2; po = xatlas.PackOptions(); po.resolution = a.size; po.padding = max(4, a.size // 256); po.bilinear = True
    atlas.generate(co, po)
    assert atlas.atlas_count == 1, atlas.atlas_count
    allv, alli, out, base = [], [], [], 0
    for k, (P, F, N) in enumerate(meshes):
        vm, I, UV = atlas[k]; vm = vm.astype(np.int64); I = I.astype(np.int64); UV = UV.astype(float)
        p, n = P[vm], N[vm]; t = tangents(p, n, UV, I)
        allv.append(np.column_stack([p, n, t, UV, np.full(len(p), k)])); alli.append(I + base); base += len(p); out.append((p, n, t, UV, I))
    V, I = np.concatenate(allv).astype('<f4'), np.concatenate(alli).astype('<i4')
    with open(f'{WORK}/{a.name}.in', 'wb') as fh: fh.write(struct.pack('2i', len(V), len(I))); fh.write(V.tobytes()); fh.write(I.tobytes())
    W = a.size * a.ss; run('bake', f'{WORK}/{a.name}.in', f'{WORK}/{a.name}.out', W)
    O = np.fromfile(f'{WORK}/{a.name}.out', '<f4').reshape(W, W, 11); ok = O[..., 10] > 0
    O = dilate(O, ok)
    w = ok.astype(np.float32); O[..., 6] = ndimage.gaussian_filter(O[..., 6] * w, 1.5 * a.ss) / np.maximum(ndimage.gaussian_filter(w, 1.5 * a.ss), 1e-3)
    O[..., 6] = dilate(O[..., 6], ok)
    if a.ss > 1: O = O.reshape(a.size, a.ss, a.size, a.ss, 11).mean((1, 3))
    dst = os.path.join(OUT, a.out or a.name); os.makedirs(os.path.dirname(dst), exist_ok=True)
    u8 = lambda x: (np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)
    c = np.clip(O[..., :3], 0, 1); c = np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)
    Image.fromarray(u8(c)).save(dst + '_a.webp', quality=a.q, method=6)
    Image.fromarray(u8(np.dstack([O[..., 3] * 0.5 + 0.5, O[..., 4] * 0.5 + 0.5, O[..., 5]]))).save(dst + '_n.webp', quality=a.q, method=6)
    m = Image.fromarray(u8(np.dstack([O[..., 6], O[..., 7], np.maximum(O[..., 8], O[..., 9])])))
    m.resize((a.size // 2, a.size // 2), Image.LANCZOS).save(dst + '_m.webp', quality=a.q, method=6)
    pk = Pack(parts={})
    for (nm, _, _), (p, n, t, uv, i) in zip(parts, out):
        lo, hi = p.min(0), p.max(0); ctr = (lo + hi) / 2; ext = float(max((hi - lo).max() / 2, 1e-4))
        pk.meta['parts'][nm] = {'c': ctr.round(5).tolist(), 'e': ext, 'lo': lo.round(4).tolist(), 'hi': hi.round(4).tolist()}
        pk.add(nm + '.p', np.round((p - ctr) / ext * 32767), '<i2'); pk.add(nm + '.n', np.round(n * 127), 'i1'); pk.add(nm + '.t', np.round(t * 127), 'i1')
        pk.add(nm + '.uv', np.round(uv * 65535), '<u2'); pk.add(nm + '.i', i, '<u2' if len(p) < 65536 else '<u4')
    pk.save(dst + '.bin')
    print(' '.join(f'{s} {os.path.getsize(dst + s) / 1e6:.2f}MB' for s in ('_a.webp', '_n.webp', '_m.webp')), f'fill {ok.mean():.2f}')


main()
