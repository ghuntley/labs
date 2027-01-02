# python3 planet.py <cache> <out>
# Kern's World: an invented globe assembled from mirrored, rearranged public-domain NASA imagery.
import sys, os
from urllib import request
import numpy as np
from PIL import Image
from scipy import ndimage

C, OUT = sys.argv[1], sys.argv[2]; os.makedirs(C, exist_ok=True)

def gibs(layer, bbox, w, h, time='2004-08-01'):
    b = ','.join(map(str, bbox)); p = f'{C}/{layer}_{b}_{w}x{h}_{time}.jpg'
    if not os.path.exists(p):
        url = f'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS={layer}&SRS=EPSG:4326&BBOX={b}&WIDTH={w}&HEIGHT={h}&FORMAT=image/jpeg&TIME={time}&STYLES='
        open(p, 'wb').write(request.urlopen(request.Request(url, headers={'User-Agent': 'Mozilla/5.0 cot-art'}), timeout=180).read())
    return np.asarray(Image.open(p).convert('RGB'), np.float32)/255

def ss(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
def mix(a, b, t): return a+(b-a)*(t[..., None] if np.ndim(t) == 2 else t)
def spec(h, w, beta, seed, lo=1):
    r = np.random.default_rng(seed); fy = np.fft.fftfreq(h)[:, None]*h; fx = np.fft.fftfreq(w)[None]*w/2
    f = np.sqrt(fx**2+fy**2); f[0, 0] = 1; amp = 1/f**(beta/2); amp[f < lo] = 0
    n = np.fft.ifft2(np.fft.fft2(r.normal(size=(h, w)))*amp).real; return (n-n.mean())/n.std()
def save(a, n, q=82): Image.fromarray((np.clip(a, 0, 1)*255).astype(np.uint8)).save(f'{OUT}/{n}.webp', quality=q, method=5)

W, H = 2048, 1024
earth = gibs('BlueMarble_NextGeneration', (-180, -90, 180, 90), W, H)
# Rearranged continents: flip, roll and warp so the coastlines are new but keep real detail.
src = np.roll(earth[:, ::-1], 700, 1)
y, x = np.mgrid[0:H, 0:W].astype(np.float32)
wx, wy = spec(H, W, 3.4, 1, 1.5)*60, spec(H, W, 3.4, 2, 1.5)*40
lat = (y/H-0.5)*2
src = np.stack([ndimage.map_coordinates(src[..., i], [np.clip(y+wy, 0, H-1), (x+wx) % W], order=1, mode='wrap') for i in range(3)], -1)
r, g, b = src[..., 0], src[..., 1], src[..., 2]
L = src.mean(-1)
sea0 = ((b > r*1.15) & (b >= g*0.95) & (L < 0.35)).astype(np.float32)
field = ndimage.gaussian_filter(1-sea0, 5, mode='wrap') - 0.45 + spec(H, W, 3.0, 3, 2)*0.12 + spec(H, W, 2.2, 4, 20)*0.04
land = ss(-0.02, 0.03, field)
# land grain tiled (mirrored) from forested and mountainous regions
def grain(bbox, reps):
    t = gibs('BlueMarble_NextGeneration', bbox, 512, 512).mean(-1)
    t = np.clip(t/(ndimage.gaussian_filter(t, 24)+0.03), 0.55, 1.6)
    t = np.block([[t, t[:, ::-1]], [t[::-1], t[::-1, ::-1]]])
    return np.tile(t, reps)
gA = grain((-75, -20, -45, 10), (1, 2)); gB = grain((10, -10, 40, 20), (1, 2))
detail = gA*(1-ss(-0.3, 0.3, spec(H, W, 3, 12, 2))) + gB*ss(-0.3, 0.3, spec(H, W, 3, 12, 2))
veg = spec(H, W, 2.6, 5, 3)
forest = mix(np.broadcast_to(np.array([0.09, 0.20, 0.08]), src.shape), np.array([0.25, 0.37, 0.14]), ss(-1.2, 1.4, veg))
forest = mix(forest, np.array([0.40, 0.40, 0.26]), ss(1.0, 2.2, veg+np.abs(lat)-0.3)*0.65)
relief = np.clip(L/(ndimage.gaussian_filter(L, 20)+0.05), 0.6, 1.5)
lc = forest*(detail**1.3)[..., None]*(1+(relief-1)[..., None]*0.8*(1-ndimage.gaussian_filter(sea0, 4))[..., None])
lc = mix(lc, np.minimum(src, 0.6)*np.array([0.6, 0.9, 0.5]), 0.2*(1-ndimage.gaussian_filter(sea0, 4)))
depth = np.clip(-field, 0, 1)
plank = spec(H, W, 2.8, 6, 3)
ocean = mix(np.broadcast_to(np.array([0.09, 0.40, 0.30]), src.shape), np.array([0.02, 0.14, 0.15]), ss(0, 0.4, depth))
# phytoplankton swirls, drawn out along the currents
swirl = ndimage.map_coordinates(plank, [np.clip(y+wy*1.6, 0, H-1), (x+wx*1.6) % W], order=1, mode='wrap')
ocean = mix(ocean, np.array([0.06, 0.34, 0.21]), ss(0.0, 1.8, swirl)*0.75)
col = mix(ocean, lc, land)
ice = ss(0.95, 0.99, np.abs(lat)+spec(H, W, 2.5, 7, 4)*0.03)
col = mix(col, np.array([0.85, 0.9, 0.92]), ice)
save(col, 'planet', 78)

# clouds from real satellite passes
cl = gibs('VIIRS_SNPP_CorrectedReflectance_TrueColor', (-180, -60, 180, 60), W, 683, '2023-09-10')
l = cl.min(-1)*0.7+cl.mean(-1)*0.3
# what the ground looks like on a clear day, so deserts and ice do not pass for cloud
bare = earth[(H-683)//2:(H-683)//2+683]; bare = bare.min(-1)*0.7+bare.mean(-1)*0.3
bg = np.maximum(ndimage.gaussian_filter(bare, 2)*1.05, 0.16)
chroma = cl.max(-1)-cl.min(-1)
c = ss(0.18, 0.95, (l-bg)/np.maximum(1-bg, 0.2))*(1-ss(0.12, 0.3, chroma)*0.8)
# Leave out the overcast polar seas and stretch the rest over the globe, clearing broad reaches of sky.
c = c[40:683-60]
full = ndimage.map_coordinates(c, [y/(H-1)*(c.shape[0]-1), x], order=1)
weather = ss(-1.3, 1.0, spec(H, W, 3.0, 21, 3))
full = np.clip(full*(0.25+0.85*weather), 0, 1)*(1-0.6*ss(0.7, 0.95, np.abs(lat)))
full = np.roll(full, 300, 1)
lm = ndimage.gaussian_filter(land*(1-ice), 1.5); mask = np.stack([full, lm, lm], -1)
save(mask, 'planet_m', 60)

# grey fungus world and an icy moon from the same relief
d2 = np.roll(gB, 300, 1)
gy, gx = np.gradient(ndimage.gaussian_filter(spec(H, W, 2.4, 9, 6), 1))
grey = (0.42+0.06*spec(H, W, 3, 10, 2))*d2**0.8*np.clip(1+(gx+gy)*6, 0.7, 1.3)
save(np.stack([grey, grey, grey*0.98], -1)[::2, ::2], 'greyworld', 78)
moon = np.stack([grey*0.9+0.25, grey+0.32, grey+0.42], -1)
save(moon[::4, ::4], 'moon', 78)
# banded gas giant
yy = (y/H)[..., None][..., 0]; warp = spec(H, W, 3, 11, 2)
bands = np.sin((yy*38+warp*0.6))*0.5+0.5; b2 = np.sin(yy*90+warp*1.5)*0.5+0.5
gas = mix(np.broadcast_to(np.array([0.55, 0.45, 0.38]), src.shape), np.array([0.85, 0.78, 0.66]), bands*0.7+b2*0.3)
save(gas[::2, ::2], 'giant', 78)
