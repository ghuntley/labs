"""Surfaces of the derelict Lafayette."""
from texlib import *

# Grimy, streaked plaster on the stairwell walls, flaking away in patches.
N = 1024
base = arr(scan('grey_plaster_02'), N); flake = arr(scan('rough_plaster_broken'), N); damp = arr(scan('worn_mossy_plasterwall'), N)
fd = span(arr(scan('rough_plaster_broken', 'disp'), N)[..., 0])
patch = ss(0.56, 0.62, noise(N, 3, 21, 5) + (fd - 0.5) * 0.25)
streak = ss(0.45, 0.85, noise(N, 2, 22, 4, fx=14))
col = neutral(base, 0.66, 1.6, 0.3)
col = mix(col, neutral(damp, 0.5, 1.3, 0.4), 0.25 + 0.5 * streak)
col = mix(col, grade(flake, sat=0.5, con=1.1, mean=0.52), patch)
col = grade(col, tint=(0.98, 1.0, 0.88), mean=0.6)
nb = arr(scan('grey_plaster_02', 'nor'), N)[..., :2] * 2 - 1; nf = arr(scan('rough_plaster_broken', 'nor'), N)[..., :2] * 2 - 1
h = 0.7 + 0.1 * (noise(N, 8, 23, 4) - 0.5) - patch * (0.35 + 0.3 * (1 - fd))
big = normal(blur(h, 2), 10)[..., :2] * 2 - 1
write('hotel_wall', fit(col, 768), h=np.clip(h, 0, 1), nrm=unit(big + mix(nb * 2.5, nf * 1.5, patch)), relief=True, rough=0.78 + 0.12 * patch + 0.05 * (noise(N, 6, 24) - 0.5), ao=cavity(h, 1.5), kb=80, q=55)
# Heaps of fallen plaster.
scanned('hotel_rubble', 'rubble', px=512, grade=lambda a: grade(a, sat=0.5, con=1.1, tint=(1.0, 0.97, 0.88), mean=0.5), rough=(0.9, 0.05), lift=0.2, npx=256)
# Dusty painted joinery.
scanned('hotel_join', 'wood_peeling_paint_weathered', px=512, grade=lambda a: neutral(a, 0.7, 0.6, 0.2), rough=(0.6, 0.12), lift=0.1, npx=256)

# Checkerboard marble, each square laid from four tiles, under years of dust.
N = 1024; T = 12; y, x = grid(N)
col, h, face, rnd = tiles(T, T, ['#c4c2ae', '#2a2c2a'], '#4a463c', gw=0.02, pick=lambda r, c: (r // 2 + c // 2) % 2, seed=3, var=0.08, dirt=0.3, bevel=0.04, n=N)
mb = lum(arr(scan('marble_01'), N)); mb = z(mb - blur(mb, 30))
dark = lum(col) < 0.3
col = col * (1 + np.where(dark, 0.25, 0.08) * mb)[..., None]
d1, d2, _ = cells(N, 14, 4); crack = ss(0.03, 0.0, d2 - d1) * (rnd[..., 0] > 0.9)
gone = (rnd[..., 1] > 0.985).astype(np.float32)
dust = ss(0.3, 0.85, noise(N, 3, 5, 5)) * 0.7 + 0.3 * noise(N, 24, 6, 3)
grit = z(lum(arr(scan('concrete_debris'), N)))
col = mix(col, C('#6a6252') * (1 + 0.15 * grit)[..., None], np.clip(dust * 0.4, 0, 1))
col = col * (1 - 0.6 * crack)[..., None]
col = mix(col, C('#5a5244') * (1 + 0.2 * grit)[..., None], gone)
hh = np.clip(h, 0, 1) * (1 - 0.5 * crack) * (1 - gone * 0.8) + gone * 0.1 * (grit + 2) / 4
write('hotel_floor', col, h=np.clip(hh, 0, 1), k=3.0, relief=True, rough=np.clip(0.25 + 0.45 * dust + 0.1 * rnd[..., 2] + gone, 0, 1) * face + 0.9 * (1 - face), ao=0.6 + 0.4 * face, kb=90)
