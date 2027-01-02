"""Decal records and atlas packing for build_decals.py."""
import json, os
import numpy as np
from texlib import *

DECALS = []


class D:
    """One decal. c: sRGB colour (or multiplier in stain modes), a: coverage, n: GL normal, r: roughness."""

    def __init__(self, c, a, n=None, r=0.8):
        self.a = np.clip(a, 0, 1).astype(np.float32)
        h, w = self.a.shape
        c = hexc(c) if isinstance(c, (str, tuple, list)) else np.asarray(c, np.float32)
        self.c = np.broadcast_to(c, (h, w, 3)).astype(np.float32).copy()
        self.n = flatn(h, w) if n is None else n.astype(np.float32)
        self.r = np.broadcast_to(np.asarray(r, np.float32), (h, w)).astype(np.float32).copy()

    @property
    def shape(self):
        return self.a.shape

    def crop(self, b=None, thr=0.03):
        y0, x0, y1, x1 = b or bbox(self.a, thr)
        return D(self.c[y0:y1, x0:x1], self.a[y0:y1, x0:x1], self.n[y0:y1, x0:x1], self.r[y0:y1, x0:x1])

    def fit(self, px):
        """Resize so the longer side is px."""
        h, w = self.a.shape; k = px / max(h, w)
        H, W = max(8, int(round(h * k))), max(8, int(round(w * k)))
        c = dilate(self.c, self.a)
        n = resize(self.n, H, W); n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-4)
        return D(resize(c, H, W), resize(self.a, H, W), n, resize(self.r, H, W))

    def over(self, o):
        """Composite another decal of the same size on top."""
        a = o.a + self.a * (1 - o.a)
        t = np.where(a > 1e-4, o.a / np.maximum(a, 1e-4), 0)
        n = mix(self.n, o.n, t); n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-4)
        return D(mix(self.c, o.c, t), a, n, mix(self.r, o.r, t))

    def rot(self, k=1):
        n = np.rot90(self.n, k).copy()
        for _ in range(k % 4):  # counter-clockwise: x' = -y, y' = x
            n = np.dstack([-n[..., 1], n[..., 0], n[..., 2]])
        return D(np.rot90(self.c, k), np.rot90(self.a, k), n, np.rot90(self.r, k))

    def flip(self):
        n = self.n[:, ::-1].copy(); n[..., 0] *= -1
        return D(self.c[:, ::-1], self.a[:, ::-1], n, self.r[:, ::-1])


def scan(sid, r=None):
    s = acg(sid)
    a = s['a'] if s['a'] is not None else np.ones(s['c'].shape[:2], np.float32)
    c = s['c']
    if s['ao'] is not None:
        c = c * (0.55 + 0.45 * s['ao'][..., None])
    return D(c, a, s['n'], s['r'] if r is None else r)


def pieces(sid, k=4, min_px=3000, grow=6):
    d = scan(sid); out = []
    for (y0, x0, y1, x1), m in islands(d.a, min_px, 0.2, grow)[:k]:
        p = d.crop((y0, x0, y1, x1)); p.a = p.a * m; out.append(p)
    return out


def add(name, d, page, size, on='any', mode='over', px=256, group=None, metal=0.0, **kw):
    """Register a decal. size: width in metres. on: floor wall ceil any.
    mode: over (lit paint), stain (multiplies the surface), gloss (stain plus sheen).
    kw: anchor 'top'|'bottom', hard (needs a flat, whole surface), spin, op (default opacity),
        gloss, relief, layer, tint (may be recoloured), surf (surfaces it suits)."""
    d = d.fit(px)
    h, w = d.shape
    meta = dict(size=[round(size, 3), round(size * h / w, 3)], on=on, mode=mode, group=group or name.rstrip('0123456789_'))
    if metal:
        meta['metal'] = metal
    meta.update(kw)
    DECALS.append((name, page, d, meta))
    return d


def pack(items, W, H, pad=6, G=8):
    """Greedy skyline-free grid packer. Returns {name: (x, y, d)} or None."""
    occ = np.zeros((H // G, W // G), bool); out = {}
    for name, d in sorted(items, key=lambda t: (-max(t[1].shape), -t[1].a.size, t[0])):
        h, w = d.shape; gw, gh = -(-(w + 2 * pad) // G), -(-(h + 2 * pad) // G)
        # integral image for fast fit tests
        ii = np.zeros((occ.shape[0] + 1, occ.shape[1] + 1), np.int32); ii[1:, 1:] = occ.cumsum(0).cumsum(1)
        if gh > occ.shape[0] or gw > occ.shape[1]:
            return None
        s = ii[gh:, gw:] - ii[:-gh, gw:] - ii[gh:, :-gw] + ii[:-gh, :-gw]
        free = np.argwhere(s == 0)
        if not len(free):
            return None
        gy, gx = free[0]
        occ[gy:gy + gh, gx:gx + gw] = True
        out[name] = (gx * G + pad, gy * G + pad, d)
    return out


def build_pages(pages, preview=None):
    """pages: {name: (W, H, nscale)} (W, H unused: the page is sized to fit). Writes the atlases and returns the manifest."""
    man = {'pages': {}, 'decals': {}}
    total = 0
    for pi, (page, (W, H, ns)) in enumerate(pages.items()):
        items = [(n, d) for n, p, d, _ in DECALS if p == page]
        # the smallest page that holds everything at 85% scale or better
        for W, H in [(1024, 1024), (1536, 1024), (2048, 1024), (1536, 1536), (2048, 1536), (2048, 2048)]:
            k, res = 1.0, None
            while k > (0.84 if W * H < 2048 * 2048 else 0.3):
                scaled = items if k == 1 else [(n, d.fit(int(max(d.shape) * k))) for n, d in items]
                res = pack(scaled, W, H)
                if res:
                    break
                k *= 0.95
            if res:
                break
        C = np.zeros((H, W, 3), np.float32); A = np.zeros((H, W), np.float32)
        N = np.zeros((H, W, 3), np.float32); N[..., 0] = N[..., 1] = 0.5; N[..., 2] = 0.8
        pad = 6
        for name, p, _, meta in DECALS:
            if p != page:
                continue
            x, y, d = res[name]; h, w = d.shape
            c = dilate(d.c, d.a); r = dilate(d.r, d.a)
            n = np.dstack([d.n[..., 0] * 0.5 + 0.5, d.n[..., 1] * 0.5 + 0.5, np.clip(r, 0, 1)])
            a = d.a.copy(); a[0, :] = a[-1, :] = 0; a[:, 0] = a[:, -1] = 0
            sl = (slice(y - pad, y + h + pad), slice(x - pad, x + w + pad))
            C[sl] = np.pad(c, ((pad, pad), (pad, pad), (0, 0)), mode='edge')
            N[sl] = np.pad(n, ((pad, pad), (pad, pad), (0, 0)), mode='edge')
            A[y:y + h, x:x + w] = a
            man['decals'][name] = dict(page=pi, uv=[round(x / W, 5), round(y / H, 5), round((x + w) / W, 5), round((y + h) / H, 5)], **meta)
        # fill the gaps with a neutral value so mips stay sane
        total += save(np.dstack([C, A]), f'decals/{page}_c.webp', q=84, aq=88)
        Nn = resize(N, int(H * ns), int(W * ns)) if ns != 1 else N
        total += save(Nn, f'decals/{page}_n.webp', q=86)
        man['pages'][page] = [W, H]
        print(f'{page} {W}x{H}: {len(items)} decals, scale {k:.2f}, fill {sum(d.a.size for _, _, d in res.values()) / (W * H):.2f}')
        if preview:
            sheet(page, res, W, H, preview)
    print(f'decal atlases: {total / 1024:.0f} KiB')
    return man


def sheet(page, res, W, H, path):
    """Lit preview of a page over a mid-grey wall."""
    from PIL import Image, ImageDraw
    meta = {n: m for n, _, _, m in DECALS}
    bg = np.ones((H, W, 3), np.float32) * 0.32
    bg *= (0.85 + 0.3 * fbm(H, W, 3, 16, 6))[..., None]
    L = np.array([-0.5, 0.6, 0.62]); L /= np.linalg.norm(L)
    for name, (x, y, d) in res.items():
        h, w = d.shape; m = meta[name]; sl = (slice(y, y + h), slice(x, x + w))
        c = to_lin(d.c); a = d.a[..., None] * m.get('op', 1)
        sh = (np.clip((d.n * L).sum(-1), 0, 1) / L[2])[..., None]
        if m['mode'] == 'over':
            bg[sl] = bg[sl] * (1 - a) + c * sh * a
        else:
            bg[sl] = bg[sl] * (1 + (c - 1) * a) * (1 + (sh - 1) * a)
    im = Image.fromarray(to8(to_srgb(bg))); dr = ImageDraw.Draw(im)
    for name, (x, y, d) in res.items():
        dr.text((x + 2, y + 2), name, fill=(255, 255, 0))
    im.save(os.path.join(path, f'{page}.jpg'), quality=88)
