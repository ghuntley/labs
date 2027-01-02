"""Surfaces inside the wet wall and in bathroom 608."""
from texlib import *


def nrm(src, n, lift=0.15):
    a = arr(scan(src, 'nor'), n)[..., :2] * 2 - 1; a = a - a.mean((0, 1)); return a * min(8, max(1, lift / max(a.std(), 1e-3)))


def crackle(n, seed, count, length=30, step=8):
    r = random.Random(seed); im, d = canvas(n, n, 0, 'L')
    for _ in range(count):
        x, y, a = r.uniform(0, n), r.uniform(0, n), r.uniform(0, 6.3); pts = [(x, y)]
        for _ in range(length): a += r.uniform(-0.6, 0.6); x += math.cos(a) * step; y += math.sin(a) * step; pts.append((x, y))
        wrapped(n, lambda ox, oy: d.line([(p + ox, q + oy) for p, q in pts], fill=255, width=2))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(0.6)), np.float32) / 255


def acgset(t, n, ao=True):
    f = lambda m: arr(acg(t, m), n)
    return f('Color'), f('NormalGL')[..., :2] * 2 - 1, f('Displacement')[..., 0], f('Roughness')[..., 0], f('AmbientOcclusion')[..., 0] if ao else None


# Square glazed wall tiles, crazed, chipped and streaked with decades of grime. Twelve tiles a side.
N = 1024
col, nn, d, ro, ao = acgset('Tiles133C', N)
col2, nn2, d2, ro2, ao2 = acgset('Tiles133B', N)
keep = ss(0.6, 0.7, noise(N, 3, 10, 3)) * 0.8   # most of the wall is whole
col, nn, d, ro, ao = mix(col2, col, keep), mix(nn2, nn, keep), mix(d2, d, keep), mix(ro2, ro, keep), mix(ao2, ao, keep)
grime = z(lum(arr(scan('worn_mossy_plasterwall'), N)))
streak = ss(0.5, 0.9, noise(N, 2, 12, 4, fx=24)) * ss(0.3, 0.7, noise(N, 3, 13, 3))
blot = ss(0.45, 0.85, noise(N, 4, 14, 5))
dirt = np.clip(0.6 * streak + 0.5 * blot + 0.12 * grime, 0, 1)
col = grade(col, sat=0.5, con=0.9, mean=0.68, tint=(1.0, 0.99, 0.9))
col = col * (1 + 0.04 * grime)[..., None]
col = mix(col, col * np.array([0.55, 0.54, 0.42], np.float32), dirt * 0.75)
hh = span(d, 0.5, 90)
write('cavity_tile', col, h=hh, nrm=unit(nn * 1.3), relief=True, rough=np.clip(0.12 + ro * 0.7 + 0.3 * dirt, 0, 1), ao=ao, kb=90, q=65)

# Floor of large worn tiles in a dull check, half buried under plaster dust and grit.
N = 1024
col, nn, d, ro, ao = acgset('Tiles012', N, False)
col = fit(np.tile(col, (2, 2, 1)), N); nn = fit(np.tile(nn, (2, 2, 1)), N); d = fit(np.tile(d, (2, 2)), N)
col = grade(col, sat=0.5, con=0.35, mean=0.42, tint=(1.0, 0.98, 0.86))
deb = arr(scan('concrete_debris'), N); dd = span(arr(scan('concrete_debris', 'disp'), N)[..., 0])
worn = z(lum(arr(scan('damaged_concrete_floor'), N)))
col = col * (1 + 0.12 * worn)[..., None]
cr = crackle(N, 22, 16, 24, 9)
col = col * (1 - 0.6 * cr)[..., None]
cover = ss(0.36, 0.66, noise(N, 3, 23, 5) + (dd - 0.5) * 0.35)
dust = ss(0.25, 0.8, noise(N, 5, 24, 5)) * 0.5
col = mix(col, C('#8a8472') * (1 + 0.1 * worn)[..., None], dust)
col = mix(col, grade(deb, sat=0.35, mean=0.48, con=1.1, tint=(1, 0.97, 0.88)), cover)
hh = (0.3 + 0.3 * span(d)) * (1 - cover) + cover * (0.5 + 0.5 * dd) - 0.3 * cr * (1 - cover)
n2 = normal(blur(hh, 1), 4)[..., :2] * 2 - 1
write('cavity_floor', fit(col, 768), h=np.clip(hh, 0, 1), nrm=unit(mix(n2 + nn, n2 * 0.5 + nrm('concrete_debris', N, 0.25), cover)), relief=True,
      rough=np.clip(0.3 + dust + cover, 0, 0.95), ao=cavity(hh, 1.5), kb=80, q=62)

# The back of a lath wall: rough-sawn strips with curls of plaster squeezed between them. 32 strips to 1.6 m.
N = 1024; rows = 32; y, x = grid(N); r = np.random.default_rng(31)
row = (y * rows).astype(int); v = (y * rows) % 1
wood = np.rot90(arr(scan('rough_wood'), N)); wn = np.rot90(nrm('rough_wood', N, 0.2))[..., ::-1] * [-1, 1]
shift = r.integers(0, N, rows); idx = (np.arange(N)[None] + shift[row]) % N; ii = np.arange(N)[:, None]
wood = wood[ii, idx]; wn = wn[ii, idx]
tone = (0.7 + 0.55 * r.random(rows))[row]; wid = (0.68 + 0.14 * r.random(rows))[row]
wob = (noise(N, 64, 32, 2, fx=8) - 0.5) * 0.08
strip = ss(0.0, 0.08, v + wob) * ss(wid, wid - 0.08, v + wob)
wc = grade(wood, sat=0.6, mean=0.3, con=1.3) * tone[..., None]
kn = noise(N, 64, 33, 3, fx=10); kn = np.take_along_axis(kn, idx, 1)
pl = arr(scan('white_rough_plaster'), N); pd = span(arr(scan('rubble', 'disp'), N)[..., 0])
gapc = (wid + 1) / 2; dist = np.minimum(np.abs(v - gapc), np.abs(v + 1 - gapc))
keys = np.clip(ss(0.45, 0.6, kn) * np.exp(-(dist / 0.24) ** 2) * 2.2 + (pd - 0.5) * 0.8 - 0.3, 0, 1)
keys = np.maximum(keys, ss(0.8, 0.86, noise(N, 6, 34, 5) + (pd - 0.5) * 0.2) * 0.9)
keys = ss(0.3, 0.6, keys)
pc = grade(pl, sat=0.5, mean=0.5, con=1.4, tint=(1, 0.97, 0.88)) * (0.7 + 0.5 * pd)[..., None]
col = mix(mix(np.broadcast_to(C('#14110d'), (N, N, 3)), wc, strip), pc, keys)
col = col * (0.7 + 0.5 * noise(N, 4, 35, 4))[..., None]
hh = np.clip(strip * 0.45 + keys * (0.35 + 0.4 * pd) * (1 - dist), 0, 1); hh = np.maximum(hh, keys * (0.5 + 0.4 * pd))
n2 = normal(blur(hh, 1.2), 5)[..., :2] * 2 - 1
write('cavity_lath', fit(col, 768), h=hh, nrm=unit(n2 + wn * (strip * (1 - keys))[..., None]), relief=True, rough=0.7 + 0.2 * keys, ao=0.35 + 0.65 * np.maximum(strip, keys), kb=90, q=60)

# Old studs and joists, furred with dust.
scanned('cavity_timber', 'rough_wood', px=512, grade=lambda a: grade(a, sat=0.55, con=1.2, mean=0.36), rough=(0.8, 0.1), lift=0.2, npx=256, q=65)
# Corroded cast iron.
scanned('cavity_iron', 'rusty_metal_04', px=512, grade=lambda a: grade(a, sat=0.55, con=1.2, mean=0.3), rough=(0.6, 0.15), metal=0.4, lift=0.18, npx=256, q=65)
# Stained vitreous china.
N = 256; s = arr(scan('cracked_concrete_wall'), N); st = ss(0.5, 0.9, noise(N, 3, 41, 4, fx=10))
col = mix(np.broadcast_to(C('#c8c6b4'), (N, N, 3)) * (0.9 + 0.1 * span(lum(s)))[..., None], C('#7a6c50'), st * 0.6)
write('cavity_china', col, h=noise(N, 16, 42, 3), k=0.6, rough=0.15 + 0.4 * st, ao=1.0, npx=128, opx=128)
