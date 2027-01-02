"""Surface sets built on CC0 photo scans (scans.py), graded and weathered for each set. Run through surfaces.py."""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import scans


def tiled(a, w, h, px, ox=0, oy=0):
    """Repeat a square scan `px` pixels wide over w x h."""
    im = np.stack([np.asarray(Image.fromarray(a[..., k].astype(np.float32)).resize((px, px), Image.BILINEAR)) for k in range(a.shape[2])], -1) if a.ndim == 3 else np.asarray(Image.fromarray(a.astype(np.float32)).resize((px, px), Image.BILINEAR))
    ys = (np.arange(h) + oy) % px; xs = (np.arange(w) + ox) % px
    return im[ys][:, xs]


def register(S):
    noise, blur, ss, mix, grid, col, mask, emit, surface, tx = S.noise, S.blur, S.ss, S.mix, S.grid, S.col, S.mask, S.emit, S.surface, S.tx
    F32 = np.float32
    lum = lambda c: c @ np.array([0.3, 0.59, 0.11], F32)

    def grade(c, target, sat=0.5, contrast=1.0):
        """Pull a scan toward a target colour while keeping its detail."""
        l = lum(c); m = l.mean()
        d = (l - m) * contrast + m
        chroma = (c - l[..., None]) / max(m, 1e-3)
        return np.clip(col(target) * (d / m)[..., None] + chroma * sat * lum(col(target)), 0, 1)

    @surface('hoarding', pom=0.012, shadow=0.8, cut=0, kind='wood')
    def hoarding(meta):
        """Pale painted boards (6.4 x 3.2 m) behind Trinity's desk, with the faded lettering of an old boarding house."""
        W, H = 2048, 1024; x, y = grid(W, H)
        t = scans.tex('distressed_painted_planks', '2k')
        px = 1300  # about 4 m per repeat: broad boards
        c, h, r, ao = (tiled(t[k], W, H, px, 130, 200) for k in ('c', 'h', 'r', 'ao'))
        lo, hi = np.quantile(h, [0.01, 0.99]); h = np.clip((h - lo) / (hi - lo), 0, 1)
        c = grade(c, '#b4b2a2', 0.2, 1.3)
        def sign(d):
            # The same small stamp repeated along the boards.
            for i, cx in enumerate((300, 780, 1260, 1740)):
                cy = 420 + (i % 2) * 12
                d.line([(cx - 125, cy - 55), (cx + 125, cy - 55), (cx + 125, cy + 55), (cx - 125, cy + 55), (cx - 125, cy - 55)], 8)
                d.text(cx, cy - 14, 'LODGINGS', 'sans', 42); d.text(cx, cy + 28, 'ROOMS TO LET', 'sans', 24)
        wear = noise(W, H, 30, 12, 5, 9)
        seam = ss(0.25, 0.45, h)
        m = mask(W, H, sign, False, 1) * np.clip(wear * 2.4 - 0.4, 0.3, 0.95) * seam
        streak = noise(W, H, 70, 1.5, 3, 74); blot = noise(W, H, 5, 3, 5, 21)
        dirt = np.clip((y - 0.55) * 2.4, 0, 1) * (0.5 + noise(W, H, 8, 4, 4, 5)) + np.clip(streak - 0.52, 0, 1) * 1.1 * (1.1 - y) + np.clip(blot - 0.58, 0, 1) * 1.0 + np.clip((0.15 - y) * 4, 0, 1) * 0.5
        c = c * (1 - 0.45 * np.clip(dirt, 0, 1))[..., None] * (0.92 + 0.16 * noise(W, H, 4, 2, 4, 3))[..., None]
        c = mix(c, col('#2a2c28'), m * 0.8)
        hgt = np.clip(h * 0.95 + 0.03 * m, 0, 1)
        return emit('hoarding', meta, c, hgt, np.clip(r * 0.9 + 0.05, 0.3, 1), ao, tile=(6.4, 3.2), bump=0.016, wrap=False, orm=768, nq=88, cq=84, nsize=1536)

    import propkits

    def paint(kit):
        S_, items = propkits.KITS[kit]; C = propkits.cells(kit)
        c = np.full((S_, S_, 3), 0.3, F32); n = np.zeros((S_, S_, 3), F32); n[..., 2] = 1; o = np.zeros((S_, S_, 3), F32); o[..., 0] = 1; o[..., 1] = 0.7
        load = lambda p, s: np.asarray(Image.open(p).convert('RGB').resize((s, s), Image.LANCZOS), F32) / 255
        for name, (pid, _, _, op) in items.items():
            for mi, m in propkits.materials(pid, op):
                x, y, s, _ = C[(name, mi)]
                if m['c']:
                    cc = load(m['c'], s); nn = load(m['n'], s) * 2 - 1 if m['n'] else np.dstack([np.zeros((s, s, 2), F32), np.ones((s, s), F32)])
                    oo = load(m['orm'], s) if m['orm'] else np.dstack([np.ones((s, s, 3), F32)])
                    if 'arm' not in (m['orm'] or ''): oo[..., 0] = 1
                else:
                    cc = np.ones((s, s, 3), F32) * np.array(m['base'][:3], F32) ** (1 / 2.2); nn = np.dstack([np.zeros((s, s, 2), F32), np.ones((s, s), F32)]); oo = np.ones((s, s, 3), F32)
                oo[..., 1] = np.clip(oo[..., 1] * m['rough'] * op.get('rough', 1), 0.08, 1); oo[..., 2] *= m['metal']
                l = lum(cc)[..., None]; cc = l + (cc - l) * op.get('sat', 1)
                if op.get('tint'): cc = mix(cc, grade(cc, op['tint'], 0.2), op.get('mix', 1.0))
                c[y:y + s, x:x + s] = np.clip(cc * op.get('gain', 1), 0, 1); n[y:y + s, x:x + s] = nn; o[y:y + s, x:x + s] = oo
        n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-3)
        return c, n, o

    import glob, os
    used = ''.join(open(f).read() for f in glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), '*.py')))
    for kit in propkits.KITS:
        if f"Kit('{kit}'" not in used: continue
        def make(meta, kit=kit):
            c, n, o = paint(kit)
            return emit(kit, meta, c, np.full(c.shape[:2], 0.5, F32), o[..., 1], o[..., 0], o[..., 2], wrap=False, orm=512, nq=85, cq=84, nsize=1024, nrm=n)
        surface(kit, solid=1, kind='painted')(make)
