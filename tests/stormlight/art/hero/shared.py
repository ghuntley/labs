"""Maps every hero head shares, in the head's UV layout.

  python shared.py

regions.webp  r scalp, g beard, b grime
marks.webp    r Kaladin's brands, g the flush around them
eye.webp      iris fibres and sclera veins from the Vitruvian donor
"""
import numpy as np, cv2
from geo import *
import gnmhead as gnm, fields, portrait, vit
from portrait import blur, f32, L


def regions(n=1024):
    g = portrait.G(n); P = g['P'].astype(float); m = fields.hmap(n); pts = m.get(gnm.head().V, m.ST)
    ext = g['ext'] * (1 - np.clip(g['ears'] * 2, 0, 1))
    nz = m.img(fields.snoise(pts, 160, 3)); fine = m.img(fields.snoise(pts, 900, 4, 1))
    scalp = ss(-0.004, 0.016, fields.hairline(P, low=-0.002) + nz * 0.0015) * ext
    scalp = np.clip(scalp * (0.92 + 0.08 * fine), 0, 1)
    full, _, _ = fields.beard_fields(P, fields.fields(n), g['lips'].astype(float))
    beard = np.clip(blur(full, 6) * ext, 0, 1)
    grime = np.clip(m.img(fields.snoise(pts, 45, 8, 4)) * 0.6 + 0.2, 0, 1) * ext * (1 - g['lips'])
    save_img(np.stack([scalp, beard, grime], -1), 'regions.webp', 85, 512)



def eye_tex(n=512):
    """eye.webp, an eye seen from the front: r iris shading (0.5 neutral), g share of the inner colour, b veins. Iris edge at 0.25, pupil at 0.34 of it."""
    ic, ih, sc = vit.tex('Iris_Color', 1007), vit.tex('Iris_Height', 1007), vit.tex('Sclera_Color', 1005)
    S = n * 2; c = (np.arange(S) + 0.5) / S - 0.5; u, v = np.meshgrid(c, -c); r = np.hypot(u, v); d = np.stack([u, v], -1) / np.maximum(r, 1e-6)[..., None]
    IR, PR = 0.25, 0.085
    t = np.clip((r - PR) / (IR - PR), 0, 1)
    def at(img, rad):
        q = (0.5 + d * rad[..., None]).reshape(-1, 2)
        return sample(img, q).reshape((S, S) + img.shape[2:])
    rs = 0.15 + t * (0.46 - 0.15)
    col = at(ic, rs); h = at(ih, rs)
    lum = np.log(L(col) + 0.004)
    inside = (r > PR) & (r < IR)
    # shading with the broad falloff partly kept
    bins = np.minimum((t * 32).astype(int), 31)
    prof = np.array([lum[inside & (bins == b)].mean() for b in range(32)])
    broad = prof[bins]; fine = lum - broad
    hh = h - np.array([h[inside & (bins == b)].mean() for b in range(32)])[bins]
    det = 0.6 * fine / fine[inside].std() + 0.6 * hh / hh[inside].std()
    shade = np.exp(0.30 * np.tanh(det / 1.5) * 1.5 + 0.35 * (broad - prof[8:24].mean()))
    shade = np.clip(shade * (1 - 0.5 * ss(0.8, 1.0, t)), 0.05, 2.0) * 0.5
    warm = col[..., 0] / (col[..., 1] + 1e-3)
    inner = 1 - ss(0.25, 0.6, t + 0.08 * det)
    inner = np.clip(inner * 0.8 + 0.2 * ss(np.percentile(warm[inside], 30), np.percentile(warm[inside], 90), warm), 0, 1)
    # sclera: our map is an orthographic view of the eyeball, the donor's is angular
    ang = np.arcsin(np.clip(r * 2, 0, 1))
    s = at(sc, 0.16 + np.clip((ang - 0.42) / (1.57 - 0.42), 0, 1) * 0.26)
    red = (s[..., 0] - s[..., 1]) / (s[..., 0] + 1e-3)
    out = r > IR
    veins = np.clip((red - np.percentile(red[out], 10)) / (np.percentile(red[out], 97) - np.percentile(red[out], 10)), 0, 1)
    veins = np.clip(veins * 0.35 + np.clip((red - blur(red, 12)) * 6, 0, 1) * 0.7, 0, 1) * ss(IR, IR + 0.06, r)
    img = np.stack([shade, inner, veins], -1).astype(np.float32)
    save_img(cv2.resize(img, (n, n), interpolation=cv2.INTER_AREA), 'eye.webp', 92)


def marks(n=1024):
    """Kaladin's slave brands: two glyphs burned into the forehead."""
    r = np.random.default_rng(4); c = fields.Canvas(2048, (-0.04, 0.32, 0.04, 0.36), 1024); S = []
    u = np.linspace(0, 1, 12)[:, None]
    for cx in (-0.011, 0.011):
        o = np.array([cx, 0.342])
        for k in range(5):
            a = r.uniform(-1, 1, 2) * [0.007, 0.008]; b = r.uniform(-1, 1, 2) * [0.007, 0.008]; m = (a + b) / 2 + r.normal(0, 0.003, 2)
            S.append((o + (1 - u) ** 2 * a + 2 * u * (1 - u) * m + u ** 2 * b, 1.0))
        S.append((o + np.stack([np.zeros(12), np.linspace(-0.009, 0.009, 12)], 1), 1.0))
    c.strokes(S, 26, 3.0); c.a = blur(c.a, 8)
    b = c.uv(n); save_img(np.stack([b, np.clip(blur(b, 6) * 2, 0, 1), b * 0], -1), 'marks.webp', 85)


if __name__ == '__main__':
    regions(); eye_tex(); marks()
