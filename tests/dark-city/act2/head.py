"""Bakes the colossal iron face of the chamber from the CC0 MakeHuman base mesh.
git clone --depth 1 https://github.com/makehumancommunity/mpfb2 /tmp/src/mpfb2
python3 tests/dark-city/act2/head.py"""
import os, sys, gzip, json
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

D = f'{SRC}/mpfb2/src/mpfb/data'
V, F = [], []
g = ''
for line in open(f'{D}/3dobjs/base.obj'):
    if line.startswith('v '): V.append([float(x) for x in line.split()[1:4]])
    elif line.startswith('g '): g = line.split()[1]
    elif line.startswith('f '): F.append((g, [int(t.split('/')[0]) - 1 for t in line.split()[1:]]))
V = np.array(V)
G = {k: np.concatenate([np.arange(a, b + 1) for a, b in r]) for k, r in json.load(open(f'{D}/mesh_metadata/basemesh_vertex_groups.json')).items()}
E = 'expression/units/caucasian/'
spec = {
    'macrodetails/caucasian-male-old': 0.25, 'macrodetails/caucasian-male-young': 0.75,
    'macrodetails/universal-male-young-maxmuscle-averageweight': 0.6,
    'head/head-age-incr': 0.4, 'head/head-fat-decr': 0.6, 'head/head-rectangular': 0.3, 'head/head-oval': 0.4,
    'cheek/*-cheek-bones-incr': 1.0, 'cheek/*-cheek-volume-decr': 0.9,
    'chin/chin-prominent-incr': 0.8, 'chin/chin-width-incr': 0.2, 'chin/chin-bones-incr': 0.6, 'chin/chin-height-incr': 0.3,
    'forehead/forehead-trans-forward': 0.6, 'forehead/forehead-nubian-incr': 0.6, 'forehead/forehead-temple-decr': 0.5,
    'nose/nose-scale-vert-incr': 0.6, 'nose/nose-greek-incr': 1.0, 'nose/nose-scale-depth-incr': 0.4, 'nose/nose-width2-incr': 0.5, 'nose/nose-width1-incr': 0.5,
    'mouth/mouth-angles-down': 0.7, 'mouth/mouth-scale-horiz-incr': 0.7, 'mouth/mouth-upperlip-volume-incr': 0.5, 'mouth/mouth-lowerlip-volume-incr': 0.8,
    'mouth/mouth-scale-depth-incr': 0.5,
    'eyes/*-eye-scale-incr': 0.6, 'eyes/*-eye-push1-in': 1.0, 'eyes/*-eye-corner2-up': 0.8,
    E + 'eyebrows-left-down': 1.0, E + 'eyebrows-right-down': 1.0, E + 'eyebrows-left-extern-up': 1.0, E + 'eyebrows-right-extern-up': 1.0,
    E + 'eye-left-opened-up': 0.2, E + 'eye-right-opened-up': 0.2, E + 'mouth-depression': 0.5,
}
for n, w in spec.items():
    for m in ([n.replace('*', 'l'), n.replace('*', 'r')] if '*' in n else [n]):
        a = np.array([l.split() for l in gzip.open(f'{D}/targets/{m}.target.gz', 'rt') if l.strip() and not l.startswith('#')], float).reshape(-1, 4)
        V[a[:, 0].astype(int)] += a[:, 1:] * w
J = lambda n: V[G[n]].mean(0)
eye, mouth, neck = J('helper-l-eye'), J('joint-mouth'), J('joint-neck')
body = V[G['body']]
top = body[:, 1].max()
# chin: lowest front point
front = body[(np.abs(body[:, 0]) < 0.05) & (body[:, 2] > eye[2] - 0.12) & (body[:, 1] > neck[1] - 0.5)]
chin = front[:, 1].min()
print('eye', eye, 'mouth', mouth, 'top', top, 'chin', chin, 'neck', neck)

# Map into a frame: x in -1..1, y in -1.25..1.25. Centre a little below the eyes.
H_ = top - chin
cy = chin + H_ * 0.49
S = 1.12 / (H_ / 2)
SX = 1.22  # broaden, as the film's mask is broad


def to(p):
    p = np.array(p, float)
    return np.stack([p[..., 0] * S * SX, (p[..., 1] - cy) * S, (p[..., 2] - eye[2] + 0.75) * S], -1)


W, H = 1024, 1280
X0, X1, Y0, Y1 = -1.0, 1.0, -1.25, 1.25
px = (X1 - X0) / W


def raster(groups):
    Z = np.full((H, W), -9.0)
    P = to(V)
    for gname, f in F:
        if gname not in groups: continue
        q = P[f]
        if q[:, 1].max() < Y0 - 0.1: continue
        for t in ([0, 1, 2], [0, 2, 3]) if len(f) == 4 else ([0, 1, 2],):
            a, b, c = q[t]
            ax, bx, cx = [(v[0] - X0) / px for v in (a, b, c)]; ay, by, cyy = [(Y1 - v[1]) / px for v in (a, b, c)]
            i0, i1 = max(0, int(min(ax, bx, cx))), min(W - 1, int(max(ax, bx, cx)) + 1)
            j0, j1 = max(0, int(min(ay, by, cyy))), min(H - 1, int(max(ay, by, cyy)) + 1)
            if i1 < i0 or j1 < j0: continue
            den = (by - cyy) * (ax - cx) + (cx - bx) * (ay - cyy)
            if abs(den) < 1e-9: continue
            xx, yy = np.meshgrid(np.arange(i0, i1 + 1) + 0.5, np.arange(j0, j1 + 1) + 0.5)
            w0 = ((by - cyy) * (xx - cx) + (cx - bx) * (yy - cyy)) / den; w1 = ((cyy - ay) * (xx - cx) + (ax - cx) * (yy - cyy)) / den; w2 = 1 - w0 - w1
            m = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
            z = w0 * a[2] + w1 * b[2] + w2 * c[2]
            sub = Z[j0:j1 + 1, i0:i1 + 1]; np.maximum(sub, np.where(m, z, -9), out=sub)
    return Z


cache = '/tmp/src/headz.npz'
if os.path.exists(cache) and '--fresh' not in sys.argv:
    c = np.load(cache); Z, ZE = c['Z'], c['ZE']
else:
    Z = raster({'body'}); ZE = raster({'helper-l-eye', 'helper-r-eye'}); np.savez(cache, Z=Z, ZE=ZE)
sh = (H, W)
yy, xx = np.mgrid[0:H, 0:W]
X = X0 + (xx + 0.5) * px; Y = Y1 - (yy + 0.5) * px; AX = np.abs(X)
ex, ey, _ = to(eye)
prof = Z[:, W // 2]
rows = lambda y: int((Y1 - y) / px)
nose_y = Y1 - (rows(-0.1) + np.argmax(prof[rows(-0.1):rows(-0.7)])) * px
a0 = rows(nose_y - 0.15); seg_ = prof[a0:rows(nose_y - 0.4)]
seg_ = nd.gaussian_filter1d(prof, 12)[a0:rows(nose_y - 0.4)] - seg_
mouth_y = Y1 - (a0 + np.argmax(seg_)) * px
chin_y = Y1 - (rows(-0.8) + np.argmax(prof[rows(-0.8):])) * px
print('eye', ex, ey, 'nose', nose_y, 'mouth', mouth_y, 'chin', chin_y)

# ---- silhouette: a mask cut along the jaw, without ears or neck
valid = Z > -9
# half width of the cranium above the ears
def halfw(y):
    r = np.where(valid[rows(y)])[0]; return (r.max() - r.min()) / 2 * px if len(r) else 0
wt = halfw(ey + 0.2)
ytop = Y1 - np.argmax(valid[:, W // 2]) * px
ybot = chin_y - 0.16
t = np.clip((Y - ybot) / (ytop - ybot), 0, 1)
# outline half-width as a function of height
def outline(y):
    u = (y - ey) / (ey - ybot)  # -1 at chin, 0 at eyes
    low = wt * np.clip(1 - np.clip(-u, 0, 1) ** 2.2, 0, 1) ** 0.62 * (1 - 0.12 * np.clip(-u, 0, 1))
    v = np.clip((y - ey) / (ytop - ey), 0, 1)
    up = wt * np.sqrt(np.clip(1 - v ** 2.6, 0, 1))
    return np.where(y < ey, low, up)
ow = outline(Y)
inside = (AX < ow) & (Y > ybot) & (Y < ytop) & valid
inside = nd.binary_opening(inside, iterations=6)
inside = nd.gaussian_filter(inside.astype(float), 6) > 0.5
dist = nd.distance_transform_edt(inside) * px

# ---- base form
eyem = (ZE > Z - 0.002) & (ZE > -9)
eyem = nd.binary_opening(eyem, iterations=2)
Zf = np.where(eyem, ZE, Z)
idx = nd.distance_transform_edt(~(inside & (Zf > -9)), return_distances=False, return_indices=True)
Zf = Zf[idx[0], idx[1]]
Zf = 0.5 * (Zf + Zf[:, ::-1])
# fill the mouth slit and smooth facets, keeping features crisper than the cranium
fine = nd.gaussian_filter(nd.grey_closing(Zf, size=(9, 9)), 3.5)
soft = nd.gaussian_filter(Zf, 14)
feat = np.exp(-((AX / 0.55) ** 4 + ((Y - (ey + mouth_y) / 2) / 0.55) ** 4))
base = mix(soft[..., None], fine[..., None], feat)[..., 0]
# flatten into a mask and roll the rim back
zmin = np.percentile(base[inside], 3)
base = np.maximum(base - zmin, 0) * 0.85
rim = ss(0, 0.22, dist)
base = base * (0.35 + 0.65 * np.sqrt(rim)) + 0.02

# exaggerate the large forms
broad = nd.gaussian_filter(base, 40)
base = base + (base - broad) * 0.6 * rim

def blob(cx, cy, sx, sy, ang=0):
    dx, dy = AX - cx, Y - cy; c, s_ = np.cos(ang), np.sin(ang)
    u, v = dx * c + dy * s_, -dx * s_ + dy * c
    return np.exp(-(u / sx) ** 2 - (v / sy) ** 2)

def curve_d(pts):
    """Distance to a polyline in mirrored coordinates, and the parameter along it."""
    im, d = canvas(sh, 1); d.line([((x - X0) / px, (Y1 - y) / px) for x, y in pts], fill=255, width=2)
    d_ = nd.distance_transform_edt(arr(im) < 0.5) * px
    return np.minimum(d_, d_[:, ::-1])

def bez(p0, p1, p2, n=40):
    p0, p1, p2 = map(np.array, (p0, p1, p2)); t_ = np.linspace(0, 1, n)[:, None]
    return (1 - t_) ** 2 * p0 + 2 * (1 - t_) * t_ * p1 + t_ ** 2 * p2

# heavy angled brow ridge
brow = bez((0.06, ey + 0.075), (ex * 0.9, ey + 0.12), (wt * 0.85, ey + 0.2))
bd = curve_d(brow)
bw = 0.02 + 0.045 * np.sin(np.clip((AX - 0.0) / (wt * 0.9), 0, 1) * np.pi) ** 0.8
ridge = ss(bw, bw * 0.2, bd) * ss(0.0, 0.05, dist)
# sockets sink, cheekbones rise
base -= 0.05 * blob(ex, ey - 0.005, 0.18, 0.1, 0.15)
base += 0.03 * blob(ex + 0.14, ey - 0.2, 0.16, 0.08, 0.3)
base -= 0.03 * blob(ex + 0.08, mouth_y + 0.08, 0.12, 0.14, -0.3)
base += 0.02 * blob(0, chin_y + 0.02, 0.16, 0.1)
# straight chiselled nose
nz = ss(ey + 0.08, ey - 0.05, Y) * ss(nose_y - 0.06, nose_y + 0.02, Y)
nw = 0.035 + 0.03 * ss(ey, nose_y, Y)
base += 0.025 * ss(nw * 1.6, nw * 0.6, AX) * nz
base += 0.05 * nd.gaussian_filter(ridge, 6)

n1, n2, n3, n4 = fbm(sh, 220, 6, 1), fbm(sh, 60, 5, 2), fbm(sh, 14, 3, 3), fbm(sh, (300, 18), 4, 4)
# ---- plates
rng = np.random.default_rng(7)
seams = np.zeros(sh)
# forehead keel and radiating plates
keel = np.abs(AX - (0.10 + 0.10 * ss(ey + 0.1, ytop, Y)))
up = ss(ey + 0.12, ey + 0.2, Y)
plate = np.zeros(sh)
plate += 0.012 * ss(0.01, -0.01, AX - (0.10 + 0.10 * ss(ey + 0.1, ytop, Y))) * up
seams = np.maximum(seams, ss(0.008, 0.002, keel) * up)
for k, (a, b, c) in enumerate([((0.14, ey + 0.45), (0.45, ey + 0.55), (0.9, ey + 0.45)), ((0.17, ey + 0.8), (0.4, ey + 0.85), (0.8, ey + 0.7)),
                               ((ex - 0.12, ey - 0.1), (ex + 0.05, ey - 0.2), (0.9, ey - 0.12)),
                               ((0.2, nose_y + 0.02), (0.36, nose_y - 0.15), (0.45, ybot + 0.1)),
                               ((0.3, ey - 0.17), (0.5, mouth_y), (0.75, mouth_y - 0.1)),
                               ((0.0, mouth_y - 0.13), (0.15, mouth_y - 0.14), (0.36, mouth_y - 0.2))]):
    d_ = curve_d(bez(a, b, c)); seams = np.maximum(seams, ss(0.006, 0.002, d_) * ss(0.3, 0.55, n1 + 0.1))
# rim band
seams = np.maximum(seams, ss(0.006, 0.002, np.abs(dist - 0.06)) * inside * ss(0.35, 0.6, n1))

# cheek gills
gill = np.zeros(sh)
for i in range(0):
    d_ = curve_d(bez((0.40 + i * 0.055, ey - 0.30 - i * 0.01), (0.43 + i * 0.05, ey - 0.42), (0.40 + i * 0.045, ey - 0.52 + i * 0.03)))
    gill = np.maximum(gill, ss(0.014, 0.006, d_))
gill *= ss(0.08, 0.12, dist)

# rivets along seams
riv = np.zeros(sh)
im, d = canvas(sh, 1)
for pts, off in [(brow, 0.0)]:
    for (x, y) in []:
        for sgn in (1, -1):
            cx, cy_ = (sgn * x - X0) / px, (Y1 - y) / px; d.ellipse([cx - 5, cy_ - 5, cx + 5, cy_ + 5], fill=255)
for y in np.arange(ey + 0.25, ytop - 0.1, 0.07):
    x = 0.10 + 0.10 * ss(ey + 0.1, ytop, y) + 0.025
    for sgn in (1, -1):
        cx, cy_ = (sgn * x - X0) / px, (Y1 - y) / px; d.ellipse([cx - 4, cy_ - 4, cx + 4, cy_ + 4], fill=255)
edge = np.argwhere((np.abs(dist - 0.04) < px) & inside)
for j, i in edge[::53]: d.ellipse([i - 4, j - 4, i + 4, j + 4], fill=255)
riv = nd.gaussian_filter(arr(im), 1.5)

# corrosion: torn holes in the cheeks and temples
rot = np.zeros(sh)
for cx, cy_, r in [(0.42, mouth_y + 0.02, 0.13), (-0.5, ey - 0.33, 0.11), (0.5, ey + 0.62, 0.12), (-0.36, ybot + 0.3, 0.09), (-0.25, ey + 0.85, 0.08), (0.62, ey + 0.05, 0.08)]:
    rot = np.maximum(rot, np.clip(1.3 - np.hypot(X - cx, (Y - cy_) * 0.75) / (r * 1.05), 0, 1.3))
rv = rot + ((n2 - 0.5) * 0.8 + (n3 - 0.5) * 0.35) * ss(0, 0.3, rot)
hole = ss(0.62, 0.68, rv) * ss(0.03, 0.08, dist)
scorch = ss(0.2, 0.65, rv)

# hammered dents
pts = rng.random((900, 2)) * [H, W]
dd, _ = cKDTree(pts).query(np.stack([yy.ravel(), xx.ravel()], 1)); dent = (dd.reshape(sh) / 30) ** 2
dent = nd.gaussian_filter(np.clip(dent, 0, 1.5), 2)

# lattice behind the holes
lat = np.maximum(ss(0.16, 0.06, np.abs(((X * 0.8 + Y) * 11) % 1 - 0.5)), ss(0.1, 0.04, np.abs(((X - Y * 0.6) * 7) % 1 - 0.5)))

detail = plate - seams * 0.008 - gill * 0.02 + riv * 0.006 + dent * 0.0012 + (n3 - 0.5) * 0.0015 - hole * (0.03 - 0.012 * lat)
# the split down the middle
split = ss(0.006, 0.001, AX)
detail -= split * 0.01

full = base + detail
# occlusion from cavities
cav = np.zeros(sh)
for s_, k in [(4, 50), (14, 22), (45, 9)]:
    cav += np.clip((nd.gaussian_filter(full, s_) - full) * k, 0, 1) * 0.5
ao = np.clip(1 - cav, 0.15, 1)
convex = np.clip((full - nd.gaussian_filter(full, 18)) * 30, 0, 1) * ss(0.12, 0.25, dist)

# ---- colour: dark bronze, gilt on the high places, verdigris in the hollows
bronze = np.array([0.13, 0.1, 0.06]); dark = np.array([0.05, 0.05, 0.045]); gold = np.array([0.5, 0.34, 0.14]); verd = np.array([0.05, 0.11, 0.1]); iron = np.array([0.07, 0.08, 0.09])
col = mix(dark, bronze, ss(0.25, 0.75, n1))
gilt = np.clip(convex * 1.2 + 0.8 * blob(ex + 0.12, ey - 0.2, 0.2, 0.09, 0.3) + 0.7 * blob(0, ey + 0.55, 0.3, 0.25) + 0.6 * blob(0, mouth_y, 0.25, 0.08) + 0.5 * blob(0, chin_y, 0.15, 0.1), 0, 1)
gilt = ss(0.45, 1.1, gilt + (n2 - 0.5) * 0.4 + (n3 - 0.5) * 0.15)
col = mix(col, gold, gilt * 0.85)
streak = nd.uniform_filter1d(np.clip(cav, 0, 1), 160, axis=0, origin=-70)
patina = ss(0.5, 0.9, n1 * 0.55 + n4 * 0.35 + (1 - ao) * 0.9 + streak * 0.8) * (1 - gilt * 0.7)
col = mix(col, verd, patina * 0.7)
col = mix(col, iron, nd.gaussian_filter(ridge, 5) * 0.6)
col = mix(col, gold, ss(0.85, 1.0, ridge) * 0.25)
col = mix(col, np.array([0.03, 0.025, 0.02]), scorch * 0.7)
col = mix(col, np.array([0.008, 0.008, 0.008]) + lat[..., None] * np.array([0.05, 0.035, 0.02]), hole)
col = mix(col, gold * 0.6, ss(0.56, 0.62, rv) * (1 - hole) * 0.5 * ss(0.03, 0.08, dist))
col = col * (0.35 + 0.65 * ao[..., None]) * (0.85 + 0.3 * n3[..., None])
col = mix(col, np.array([0.01, 0.01, 0.01]), np.maximum(gill, split) * 0.9)
# eyes: blank burnished gold
em = nd.gaussian_filter(eyem.astype(float), 1.5); em = np.maximum(em, em[:, ::-1])
er = np.hypot((AX - ex) / 0.13, (Y - ey) / 0.07)
col = mix(col, mix(np.array([0.6, 0.45, 0.2]), np.array([0.15, 0.09, 0.03]), ss(0.0, 0.9, er)), em)

rough = 0.42 - gilt * 0.15 + patina * 0.3 + (n3 - 0.5) * 0.15 - ridge * 0.2
rough = mix(rough[..., None], np.full(sh + (1,), 0.25), em)[..., 0]
metal = np.clip(0.75 - patina * 0.5 - hole * 0.5, 0, 1)

# normal map of the fine relief only; the mesh carries the broad form
GW, GH = 97, 121
coarse = nd.zoom(nd.gaussian_filter(base, 3), (GH / H, GW / W), order=1)
up_c = nd.zoom(coarse, (H / GH, W / GW), order=1)[:H, :W]
resid = (full - up_c) / px
resid = np.where(inside, resid, 0)
nm = normal_map(nd.gaussian_filter(resid, 0.7), 1.0)

save('head_c.webp', srgb(col), 88)
save('head_n.webp', nm, 90)
save('head_m.webp', np.stack([ao, np.clip(rough, 0.15, 1), metal], -1)[::2, ::2], 85)
glow = em * (0.15 + 0.85 * np.exp(-(er / 0.45) ** 2))
save('head_e.webp', (np.stack([glow, glow * 0.8, glow * 0.45], -1))[::4, ::4], 85)

# coarse grid sampled at vertices
gy, gx = np.meshgrid(np.linspace(0, H - 1, GH), np.linspace(0, W - 1, GW), indexing='ij')
zc = nd.map_coordinates(nd.gaussian_filter(base, 3), [gy, gx], order=1)
sd = (nd.distance_transform_edt(inside) - nd.distance_transform_edt(~inside)) * px
sc = nd.map_coordinates(sd, [gy, gx], order=1)
zc = np.where(sc < 0, np.minimum(zc, 0.05 + sc), zc)
pack('head.bin', {'z': np.round(zc * 10000).astype(np.int16), 'd': np.round(np.clip(sc, -1, 1) * 10000).astype(np.int16)},
     w=GW, h=GH, box=[X0, Y0, X1, Y1], eye=[float(ex), float(ey), float(base[rows(ey), int((ex - X0) / px)])])

if '--show' in sys.argv:
    n = normal_map(full / px, 1) * 2 - 1
    L = np.clip(n @ (np.array([-0.5, 0.5, 0.7]) / np.linalg.norm([-0.5, 0.5, 0.7])), 0, 1)
    img = srgb(col * (0.15 + 1.6 * L[..., None])) * inside[..., None]
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).resize((640, 800), Image.LANCZOS).save('/tmp/headshow.jpg')
