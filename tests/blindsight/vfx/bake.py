# Builds every texture in games/blindsight/assets/vfx.
#   . /tmp/bsenv/env.sh && pip install OpenEXR
#   python tests/blindsight/vfx/bake.py [workdir] [outdir]
# Needs g++ with OpenMP, numpy, scipy, Pillow, OpenCV and OpenEXR.
#
# Sources
#   vapour_a/b.webp  simulated here by fluid.cpp
#   blast.webp       Unity Labs Paris free VFX image sequences (CC0), downloaded on first run from
#                    https://unity3d.com/files/labs/downloads/vfx/assets01/<name>/<name>-sequence-exr.zip
#   noise.webp       procedural
#
# Layouts (frames run left to right, top to bottom; every sheet is opaque RGB)
#   vapour_a  8x8: light from +x, light from +y, alpha
#   vapour_b  8x8: light from -x, light from -y, light from behind
#             frames 0-23 dense smoke, 24-47 thin steam, 48-63 cold vapour creeping over a floor
#   blast     8x8: alpha, emission (1 - exp(-e / 1.6)), smoke light premultiplied by alpha
#             frames 0-39 round fireball, 40-63 rising blast
#   noise     512 tileable: R fbm, G ridged filaments, B billows
import glob, os, re, subprocess, sys, zipfile
import numpy as np, cv2
from PIL import Image
from scipy import ndimage

here = os.path.dirname(os.path.abspath(__file__))
work = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.environ.get('BS_WORK', '/tmp/bs/work'), 'vfx')
out = sys.argv[2] if len(sys.argv) > 2 else os.path.normpath(os.path.join(here, '../../../games/blindsight/assets/vfx'))
src = os.path.join(work, 'src')
for d in (work, src, out): os.makedirs(d, exist_ok=True)

def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def blur(a, s): return cv2.GaussianBlur(a, (0, 0), max(s, 0.1))

def atlas(frames, cols=8):
    R = frames[0].shape[0]; rows = (len(frames) + cols - 1) // cols
    o = np.zeros((rows * R, cols * R, 3), np.float32)
    for i, f in enumerate(frames): o[(i // cols) * R:(i // cols + 1) * R, (i % cols) * R:(i % cols + 1) * R] = f
    return o
def save(name, a, q=88):
    p = os.path.join(out, name + '.webp')
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB').save(p, quality=q, method=6)
    print(name, os.path.getsize(p) // 1024, 'KB')
def disc(R, a=0.97, b=0.78):
    yy, xx = np.mgrid[0:R, 0:R] / (R - 1) * 2 - 1
    return sstep(a, b, np.sqrt(xx ** 2 + yy ** 2) * 0.9 + 0.1 * np.maximum(abs(xx), abs(yy))).astype(np.float32)

# ------------------------------------------------------------------ vapour
def fill(rgb, a):
    m = a > 0.03
    if not m.any(): return rgb
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    f = rgb[idx[0], idx[1]]
    return np.where(m[..., None], rgb, blur(f, 4))

def vapour():
    R = 160; exe = os.path.join(work, 'fluid'); A, B = [], []
    for kind, n, seed, grid in [('smoke', 24, 11, 88), ('wisp', 24, 23, 80), ('creep', 16, 5, 80)]:
        fn = os.path.join(work, f'f_{kind}.f32')
        if not os.path.exists(fn):
            if not os.path.exists(exe): subprocess.run(['g++', '-O3', '-march=native', '-fopenmp', os.path.join(here, 'fluid.cpp'), '-o', exe], check=True)
            subprocess.run([exe, kind, str(R), str(n), fn, str(seed), str(grid)], check=True)
        fr = np.fromfile(fn, np.float32).reshape(-1, R, R, 7)
        mask = disc(R)
        if kind == 'creep':
            # centre the low bank in the frame
            rows = np.where(fr[..., 6].max((0, 2)) > 0.1)[0]; sh = int(R / 2 - (rows[0] + rows[-1]) / 2)
            fr = np.roll(fr, sh, axis=1)
            if sh < 0: fr[:, sh:] = 0
            else: fr[:, :sh] = 0
            yy, xx = np.mgrid[0:R, 0:R] / (R - 1) * 2 - 1
            mask = (sstep(0.97, 0.7, abs(xx)) * sstep(0.97, 0.8, abs(yy))).astype(np.float32)
        peak = np.percentile(fr[..., 6], 99.5)
        for f in fr:
            al = np.clip(f[..., 6] / max(peak, 0.3) * (0.85 if kind == 'wisp' else 1), 0, 1) * mask
            L = fill(f[..., :6], al)
            A.append(np.dstack([L[..., 0], L[..., 2], al])); B.append(np.dstack([L[..., 1], L[..., 3], L[..., 5]]))
    save('vapour_a', atlas(A)); save('vapour_b', atlas(B), 84)

# ------------------------------------------------------------------ blasts
def unity(name):
    d = os.path.join(src, name)
    if not glob.glob(d + '/**/*.exr', recursive=True):
        z = d + '.zip'
        if not os.path.exists(z): subprocess.run(['curl', '-fsSL', '--retry', '3', '-o', z, f'https://unity3d.com/files/labs/downloads/vfx/assets01/{name}/{name}-sequence-exr.zip'], check=True)
        zipfile.ZipFile(z).extractall(d)
    return sorted(glob.glob(d + '/**/*.exr', recursive=True), key=lambda f: int(re.findall(r'(\d+)\.\w+$', f)[0]))
def exr(f):
    import OpenEXR
    p = list(OpenEXR.File(f).channels().values())[0].pixels.astype(np.float32)
    bg = p[2, 2, :3].copy(); a = p[..., 3]
    return np.maximum(p[..., :3] - bg * (1 - a[..., None]), 0), a

def blast(name, n, lref, nofire=None, R=192, a0=6, a1=88):
    fs = unity(name); fn = unity(nofire) if nofire else None
    idx = [int(round(a0 + (a1 - a0) * (i / (n - 1)) ** 1.35)) for i in range(n)]
    for i in range(1, n): idx[i] = max(idx[i], idx[i - 1] + 1)
    E, A, Lm, W = [], [], [], []
    for i in idx:
        c, a = exr(fs[i])
        if fn:
            c0, _ = exr(fn[i]); e = np.maximum(c[..., 0] - c0[..., 0], 0); sm = c0[..., 1]; w = a
        else:
            sm = c[..., 2]; e = np.maximum(c[..., 0] - np.minimum(sm, lref * a) * 1.15 - 0.004, 0); w = a * (1 - sstep(lref * 0.8, lref * 3, e))
        E.append(e); A.append(a); Lm.append(np.minimum(sm / np.maximum(a, 0.04) / lref, 1.2)); W.append(w)
    S = A[0].shape[0] / 400
    def level(e):
        m = e[e > max(e.max() * 0.03, 1e-4)]; return float(np.percentile(m, 80)) if m.size > 40 else 0
    lv = np.array([level(e) for e in E]); ok = lv > 0; base = np.median(lv[ok])
    lv = ndimage.gaussian_filter1d(np.log(np.where(ok, lv, base)), 1.5, mode='nearest')
    g = np.clip(np.exp(-(lv - np.log(base)) * 0.6), 0.03, 3) / base
    # frame each moment around its own extent, keeping part of the growth
    cen, rad = [], []
    for a in A:
        ys, xs = np.where(a > 0.15); cx, cy = xs.mean(), ys.mean()
        cen.append((cx, cy)); rad.append(np.percentile(np.hypot(xs - cx, ys - cy), 98))
    cen = ndimage.gaussian_filter1d(np.array(cen), 3, axis=0, mode='nearest'); rad = np.maximum.accumulate(ndimage.gaussian_filter1d(np.array(rad), 2, mode='nearest'))
    half = (rad ** 0.6) * (rad[-1] ** 0.4) * 1.18
    mask = disc(R, 0.98, 0.86); res = []
    for k, i in enumerate(idx):
        u = k / (n - 1); a = A[k]
        e = np.power(E[k] * g[k], 0.85) * (1 + 0.35 * (1 - sstep(6, 16, i))) * (1 - sstep(50, 68, i))
        l = np.log1p(e * 2); e = np.maximum(np.expm1(l + 0.4 * (l - blur(l, 6 * S))), 0) / 2
        w = W[k] + 1e-4; near = blur(Lm[k] * w, 10 * S) / blur(w, 10 * S)
        gy, gx = np.gradient(blur(a, 7 * S)); syn = np.clip(0.5 + (gy - 0.35 * gx) * 30 * S, 0, 1)
        conf = sstep(0.02, 0.3, blur(w, 10 * S)); t = sstep(0.05, 0.5, W[k])
        lt = Lm[k] * t + (near * conf + syn * (1 - conf)) * (1 - t)
        lt = np.clip(0.65 * lt + 0.35 * syn * (0.6 + 0.8 * lt), 0, 1)
        e = e + blur(np.minimum(e, 3), 9 * S) * 0.25 * a
        a = a * (1 - 0.5 * sstep(0.75, 1, u))
        img = np.dstack([a, np.minimum(1 - np.exp(-e / 1.6), 0.99), lt * a]).astype(np.float32)
        s = R / (2 * half[k]); M = np.float32([[s, 0, R / 2 - cen[k][0] * s], [0, s, R / 2 - cen[k][1] * s]])
        if s < 1: img = blur(img, 0.45 / s)
        res.append(cv2.warpAffine(img, M, (R, R), flags=cv2.INTER_LINEAR) * mask[..., None])
    return res

# ------------------------------------------------------------------ noise
def noise(N=512):
    r = np.random.default_rng(7)
    fy, fx = np.fft.fftfreq(N)[:, None] * N, np.fft.fftfreq(N)[None, :] * N; f = np.hypot(fx, fy)
    def band(lo, hi, beta=1.0):
        sp = np.fft.fft2(r.standard_normal((N, N))) * ((f >= lo) & (f <= hi)) / np.maximum(f, 1) ** beta
        v = np.fft.ifft2(sp).real; return (v - v.mean()) / v.std()
    def norm(v): lo, hi = np.percentile(v, [0.5, 99.5]); return np.clip((v - lo) / (hi - lo), 0, 1)
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    def warp(v, dx, dy): return cv2.remap(v.astype(np.float32), (xx + dx).astype(np.float32) % N, (yy + dy).astype(np.float32) % N, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    fbm = band(2, 200, 1.6)
    wx, wy = band(2, 12) * 28, band(2, 12) * 28
    rid = sum((1 - np.minimum(abs(warp(band(b, b * 2.5), wx / (i + 1), wy / (i + 1))), 2) / 2) ** 5 * w for i, (b, w) in enumerate([(3, 1), (7, 0.6), (15, 0.35), (30, 0.2)]))
    pts = r.random((N, N))
    bil = np.zeros((N, N))
    for cells, w in [(8, 1), (16, 0.55), (32, 0.3), (64, 0.15)]:
        P = (np.stack(np.meshgrid(np.arange(cells), np.arange(cells)), -1).reshape(-1, 2) + r.random((cells * cells, 2))) * N / cells
        from scipy.spatial import cKDTree
        d, _ = cKDTree(P, boxsize=N).query(np.stack([xx.ravel(), yy.ravel()], 1))
        bil += w * (1 - np.clip(d.reshape(N, N) / (N / cells), 0, 1))
    bil = warp(bil, wx * 0.4, wy * 0.4)
    save('noise', np.dstack([norm(fbm), norm(rid), norm(bil)]), 90)

if __name__ == '__main__':
    only = os.environ.get('ONLY', 'noise,blast,vapour').split(',')
    if 'noise' in only: noise()
    if 'blast' in only: save('blast', atlas(blast('Explosion02HD', 40, 0.03) + blast('Explosion01-light', 24, 0.4, 'Explosion01-light-nofire')), 90)
    if 'vapour' in only: vapour()
