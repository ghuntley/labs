"""Contact sheet of built surfaces, each shown as a lit swatch beside a sphere.
  python tools/surface/sheet.py out.jpg <ids|globs|groups ...> [--cell 256] [--cols 6] [--reps 1]
Reads /tmp/kit/lib/surface directly, so it works before the catalogue is rewritten."""
import argparse, fnmatch, json, os, sys
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../py'))
from surface import LIB
from surface.texlib import to_lin, to_srgb, u8, unit, resize

ap = argparse.ArgumentParser()
ap.add_argument('out'); ap.add_argument('ids', nargs='*')
ap.add_argument('--cell', type=int, default=256); ap.add_argument('--cols', type=int, default=6); ap.add_argument('--reps', type=int, default=1)
a = ap.parse_args()


def rd(p, n):
    return resize(np.asarray(Image.open(p)).astype(np.float32) / 255, n)


def env(d, r):
    """A plain sky over dark ground, with one bright window."""
    y = d[..., 1:2]
    w = 0.05 + r * 0.8
    sky = np.clip(y / w + 0.5, 0, 1)
    c = np.array([0.10, 0.09, 0.08]) * (1 - sky) + np.array([0.55, 0.62, 0.72]) * sky
    k = np.maximum(d @ np.array([-0.55, 0.6, 0.58]), 0)[..., None]
    p = np.minimum(2 / (r ** 4 + 0.002), 400)
    return c + k ** p * p * 0.05 * np.array([1, 0.95, 0.88])


L = unit(np.array([-0.55, 0.6, 0.58]))


def shade(alb, n, r, m, ao, V):
    nl = np.clip(n @ L, 0, 1)[..., None]
    nv = np.clip((n * V).sum(-1, keepdims=True), 0.02, 1)
    R = 2 * nv * n - V
    m3, r3 = m[..., None], r[..., None]
    f0 = 0.04 * (1 - m3) + alb * m3
    F = f0 + (np.maximum(1 - r3, f0) - f0) * (1 - nv) ** 5
    diff = alb * (1 - m3) * (nl * 1.5 * np.array([1, 0.95, 0.88]) + 0.38 * ao[..., None])
    return diff + env(R, r3) * F * (0.4 + 0.6 * ao[..., None]) * 1.3


def cell(i):
    d = f'{LIB}/{i}/{i}_'
    s = json.load(open(f'{LIB}/{i}/info.json'))
    C = a.cell
    n = C // a.reps
    A, N, H = rd(d + 'a.webp', n), rd(d + 'n.webp', n), rd(d + 'h.webp', n)
    E = to_lin(rd(d + 'e.webp', n)[..., :3]) if os.path.exists(d + 'e.webp') else np.zeros((n, n, 3), np.float32)
    t = lambda x: np.tile(x, (a.reps, a.reps, 1))
    A, N, H, E = t(A), t(N), t(H), t(E)
    xy = N[..., :2] * 2 - 1
    nm = unit(np.dstack([xy, np.sqrt(np.maximum(1 - (xy ** 2).sum(-1), 0.02))]))
    alb, r, ao = to_lin(A[..., :3]), N[..., 2], H[..., 1]
    m = H[..., 2] if s['aux'] == 'metal' else np.full_like(r, s['metal'])
    yy, xx = (np.mgrid[0:C, 0:C].astype(np.float32) + 0.5) / C * 2 - 1
    V = unit(np.dstack([-xx * 0.5, yy * 0.5 - 0.3, np.ones_like(xx)]))
    img = shade(alb, nm, r, m, ao, V) + E * 2
    if A.shape[-1] == 4:
        bg = np.where(((xx * 8).astype(int) + (yy * 8).astype(int)) % 2, 0.5, 0.3)[..., None]
        img = img * A[..., 3:] + bg * (1 - A[..., 3:])
    # sphere in the corner
    S = C // 2
    v, u = (np.mgrid[0:S, 0:S].astype(np.float32) + 0.5) / S * 2.1 - 1.05
    q = u * u + v * v
    g = np.dstack([u, -v, np.sqrt(np.maximum(1 - q, 0))]).astype(np.float32)
    k = max(1.0, min(4.0, 1.6 / s['sizeM']))
    mx = ((np.arctan2(u, g[..., 2] + 1e-4) / np.pi * k * C) % C).astype(np.float32)
    my = ((np.arcsin(np.clip(v, -1, 1)) / np.pi * k * C) % C).astype(np.float32)
    smp = lambda x: cv2.remap(np.ascontiguousarray(x, np.float32), mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    T = unit(np.dstack([g[..., 2], np.zeros_like(u), -u]) + 1e-5)
    B = np.cross(g, T)
    tn = smp(nm)
    wn = unit(T * tn[..., :1] + B * tn[..., 1:2] + g * tn[..., 2:])
    sp = shade(smp(alb), wn, smp(r), smp(m), smp(ao), np.array([0, 0, 1.0])) + smp(E) * 2
    al = np.clip((1 - q) * S * 0.4, 0, 1)[..., None]
    img[C - S:, C - S:] = img[C - S:, C - S:] * (1 - al) + sp * al
    img = img / (1 + img * 0.25) * 1.15
    return Image.fromarray(u8(to_srgb(img))), f"{i}  {s['sizeM']:g}m {s['depthM'] * 1000:g}mm r{s['rough']:.2f}"


have = sorted(i for i in os.listdir(LIB) if os.path.exists(f'{LIB}/{i}/info.json'))
ids = [i for i in have if not a.ids or any(fnmatch.fnmatch(i, p) or json.load(open(f'{LIB}/{i}/info.json'))['group'] == p for p in a.ids)]
C, cols = a.cell, min(a.cols, max(1, len(ids)))
out = Image.new('RGB', (cols * C, ((len(ids) + cols - 1) // cols) * (C + 18)), (20, 20, 20))
dr = ImageDraw.Draw(out)
f = ImageFont.load_default(12)
for k, i in enumerate(ids):
    im, label = cell(i)
    x, y = k % cols * C, k // cols * (C + 18)
    out.paste(im, (x, y)); dr.text((x + 3, y + C + 2), label, fill=(230, 230, 230), font=f)
out.save(a.out, quality=88)
print(len(ids), 'surfaces ->', a.out)
