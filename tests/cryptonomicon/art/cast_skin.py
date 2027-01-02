# Faces of the leads: each one's own bone structure and complexion, and the maps every
# face shares (pores, pre-integrated scattering). Used by cast_pack.py.
#   python3 tests/cryptonomicon/art/cast_skin.py <assets/ext/cast>
import sys, os, zlib
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree

def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lum(a): return a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11
def blur(a, s): return ndimage.gaussian_filter(np.asarray(a, np.float32), s)
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def seed(n): return zlib.crc32(n.encode()) % 100000

# Shape, in millimetres at full strength (1.0): jaw width, chin length, chin projection, cheekbone,
# cheek fullness, nose length, nose width, nose bridge, brow ridge, face length, jowls.
# Complexion: tan, flush, freckles, stubble, lines (age), weather, bags under the eyes, pores.
LOOKS = {
  'bobby':    dict(jaw=1.0, chin=.5, chinz=.8, bone=.8, fill=-.5, bridge=.5, brow=.8, tan=.5, flush=.4, stubble=.45, weather=.4, pores=1.1),
  'lawrence': dict(jaw=-.8, chin=.8, chinz=-.4, fill=-.8, nose=.8, nosew=-.5, long=.8, bone=.3, flush=.35, bags=.4, freckle=.15, pores=.9),
  'randy':    dict(jaw=.6, fill=1.2, jowl=.8, nosew=.5, flush=.5, bags=.6, lines=.2, pores=1.1),
  'avi':      dict(jaw=.2, fill=-1.0, bone=1.0, bridge=1.0, nose=.5, brow=.6, long=.4, tan=.3, bags=.5, lines=.25, pores=1.0),
  'goto':     dict(jaw=1.0, bone=.8, fill=.3, chin=.2, nosew=.3, tan=.6, flush=.3, stubble=.3, weather=.4, pores=1.0),
  'root':     dict(jaw=-.3, fill=-.6, bone=.8, long=.6, nose=.4, lines=.5, freckle=.4, flush=.3, weather=.3, pores=1.0),
  'oldroot':  dict(jaw=-.3, fill=-1.2, bone=1.0, long=.6, nose=.6, jowl=.4, lines=1.0, freckle=.5, spots=1.0, bags=.8, pores=1.1),
  'amy':      dict(jaw=.4, bone=.8, fill=-.5, chinz=.4, tan=.6, freckle=.35, flush=.25, weather=.25, pores=.8),
  'doug':     dict(jaw=1.0, brow=1.0, bridge=.6, nosew=.5, fill=.3, tan=.7, lines=.8, weather=.9, spots=.4, bags=.5, flush=.4, pores=1.3),
  'bischoff': dict(jaw=.8, bone=.7, chinz=.6, fill=-.3, stubble=.5, bags=.4, lines=.25, pores=1.0),
  'glory':    dict(fill=.5, bone=.3, chin=-.3, tan=.35, flush=.4, pores=.6),
  'alan':     dict(jaw=-.4, nose=.7, bridge=.5, long=.5, fill=-.5, stubble=.4, flush=.3, bags=.4, pores=1.0),
  'rudy':     dict(jaw=.5, bone=1.0, fill=-.8, long=.5, nosew=-.5, bridge=.5, chinz=.5, pores=.8, flush=.15),
  'mary':     dict(fill=.6, chin=-.3, nose=-.5, freckle=1.0, flush=.6, pores=.7),
  'cantrell': dict(fill=-.8, bone=.7, long=.4, bags=.6, lines=.2, pores=1.0),
  'tom':      dict(jaw=1.0, fill=1.0, jowl=.6, brow=.6, nosew=.5, stubble=.6, flush=.4, lines=.3, pores=1.2),
  'comstock': dict(jaw=.8, fill=1.2, jowl=1.2, nosew=.6, flush=1.0, lines=.6, bags=.7, pores=1.3),
  'julieta':  dict(bone=.8, fill=-.2, chinz=.3, flush=.35, pores=.7),
}

def g3(P, c, r): return np.exp(-(((P - np.asarray(c)) / np.asarray(r)) ** 2).sum(-1))

def sculpt(name, lm, asym=1.0):
    """A smooth displacement field over one face. -> f(points) -> moved points"""
    o = LOOKS.get(name)
    if not o: return lambda P: P
    eye, _, lip, nose, _ = lm
    o0 = np.array([0, eye[1], eye[2]]); ly = lip[1] - eye[1]; ny = nose[1] - eye[1]; nz = nose[2] - eye[2]; lz = lip[2] - eye[2]
    rng = np.random.default_rng(seed(name)); mm = .001
    side = rng.choice([-1, 1]); a1, a2, a3 = rng.uniform(.5, 1, 3) * asym
    g = lambda k: o.get(k, 0)
    def f(P):
        Q = P - o0; X, Y, Z = Q[:, 0], Q[:, 1], Q[:, 2]; sx = np.sign(X); M = np.c_[np.abs(X), Y, Z]
        D = np.zeros_like(Q)
        front = ss(-.13, -.07, Z)
        # jaw angle and width
        w = g3(M, (.055, ly - .01, -.05), (.035, .035, .05)); D[:, 0] += sx * w * g('jaw') * 5 * mm
        w = g3(M, (.04, ly - .02, .0), (.03, .03, .04)); D[:, 0] += sx * w * g('jaw') * 2.5 * mm
        # chin
        w = g3(M, (0, ly - .04, lz - .01), (.03, .022, .04)); D[:, 1] -= w * g('chin') * 5 * mm; D[:, 2] += w * g('chinz') * 5 * mm
        # cheekbones and the hollow beneath
        w = g3(M, (.05, -.022, -.005), (.02, .014, .03)); D[:, 0] += sx * w * g('bone') * 3 * mm; D[:, 2] += w * g('bone') * 2.5 * mm
        w = g3(M, (.042, ly + .012, .0), (.022, .022, .035)); D[:, 0] += sx * w * g('fill') * 4 * mm; D[:, 2] += w * g('fill') * 2.5 * mm
        w = g3(M, (.035, ly - .035, -.01), (.03, .025, .05)); D[:, 0] += sx * w * g('jowl') * 4 * mm; D[:, 1] -= w * g('jowl') * 4 * mm
        w = g3(M, (0, ly - .065, lz - .05), (.05, .025, .05)); D[:, 1] -= w * g('jowl') * 6 * mm
        # nose
        w = g3(M, (0, ny, nz), (.016, .016, .02)); D[:, 1] -= w * g('nose') * 3 * mm; D[:, 2] += w * g('nose') * 3 * mm
        w = g3(M, (.014, ny - .006, nz - .012), (.01, .01, .015)); D[:, 0] += sx * w * g('nosew') * 2.5 * mm
        w = g3(M, (0, -.014, nz - .015), (.01, .012, .02)); D[:, 2] += w * g('bridge') * 3 * mm
        # brow ridge
        w = g3(M, (.03, .022, .01), (.03, .01, .025)); D[:, 2] += w * g('brow') * 3 * mm
        # length of the lower face
        w = ss(-.01, ly - .04, Y) * ss(ly - .12, ly - .06, Y) * front; D[:, 1] -= w * g('long') * 6 * mm
        # nobody is symmetrical
        one = ss(-.01, .02, X * side)
        D[:, 0] += side * g3(M, (0, ny, nz), (.02, .025, .03)) * 1.6 * mm * a1
        D[:, 1] += one * g3(M, (.024, ly, lz - .01), (.015, .015, .03)) * 1.3 * mm * a2
        D[:, 1] += one * g3(M, (.035, .022, .01), (.02, .012, .03)) * 1.5 * mm * a3
        # keep the eyes round and the neck where it was
        keep = (1 - g3(M, (eye[0], 0, 0), (.02, .014, .03)) * .85) * ss(ly - .12, ly - .08, Y)
        return (P + D * keep[:, None]).astype(P.dtype)
    return f

# ---------------------------------------------------------------- noise in space, so it crosses texture seams
_G = np.random.default_rng(17).random((64, 64, 64)).astype(np.float32)
def n3(P, f, s=0, oct=3):
    out = 0; amp = 1; tot = 0
    for i in range(oct):
        c = (P * f + s * 7.31 + i * 13.7).T
        out = out + amp * ndimage.map_coordinates(_G, c, order=1, mode='grid-wrap'); tot += amp; amp *= .5; f *= 2.03
    return (out / tot - .5) * 2.2

def dots(P, spacing, r, s, where):
    """Scattered spots of radius about r."""
    rng = np.random.default_rng(s); idx = np.nonzero(where > .05)[0]; out = np.zeros(len(P), np.float32)
    if not len(idx): return out
    lo, hi = P[idx].min(0), P[idx].max(0); n = int(np.prod((hi - lo) / spacing)) + 1
    C = lo + rng.random((n, 3)) * (hi - lo); R = r * rng.uniform(.5, 1.6, n); A = rng.uniform(.4, 1, n)
    d, j = cKDTree(C).query(P[idx], k=1)
    out[idx] = ss(1.0, .3, d / R[j]) * A[j] * where[idx]
    return out

def complexion(name, col, nrm, rough, F, skin, lips, lm, fem):
    """Paint one person's complexion into the full-size maps. F: per-texel position and normal at any size."""
    o = LOOKS.get(name, {}); g = lambda k, d=0: o.get(k, d)
    S = col.shape[0]; k = S / 1024; s = seed(name)
    eye, _, lip, nose, _ = lm; ly = lip[1] - eye[1]; ny = nose[1] - eye[1]
    M = F.shape[0]; P = F[..., :3].reshape(-1, 3).astype(np.float64); N = F[..., 3:6].reshape(-1, 3)
    Q = P - [0, eye[1], eye[2]]; A = np.c_[np.abs(Q[:, 0]), Q[:, 1:]]
    up = lambda a: np.asarray(Image.fromarray(np.asarray(a, np.float32).reshape(M, M)).resize((S, S), Image.BILINEAR))
    front = ss(-.07, -.03, Q[:, 2])
    sk = skin[..., None]

    # take some of the painted shading out of the albedo; the renderer lights the form itself
    L = lum(col); w = blur(skin, 20 * k) + 1e-3
    broad = blur(L * skin, 20 * k) / w; mean = np.median(L[skin > .8]) if (skin > .8).any() else .5
    even = np.clip((mean / np.maximum(broad, .05)) ** .3, .85, 1.25)
    col = col * (1 + (even - 1)[..., None] * sk)
    # and bring out the fine grain that is really there
    fine = L - blur(L, 2.0 * k); mid = blur(L, 2.0 * k) - blur(L, 7 * k)
    face = up(ss(ly - .1, ly - .05, Q[:, 1]) * ss(-.12, -.07, Q[:, 2]))
    col = col + (np.clip(fine, -.05, .05) * .4 + np.clip(mid, -.06, .06) * .15)[..., None] * sk * face[..., None] * np.array([.9, 1, 1.05])

    tint = np.ones((len(P), 3))
    def mul(c, a):
        nonlocal tint; tint = tint * (1 + (np.asarray(c) - 1) * np.clip(a, 0, 1)[:, None])
    m1 = n3(P, 60, s); m2 = n3(P, 220, s + 1)
    # blood and pigment drift across the face
    mul((1.03, .95, .95), ss(-.2, .8, m1) * .8); mul((.96, .95, .94), ss(0, 1, m2) * .5 * ss(ly - .1, ly - .05, Q[:, 1]))
    mul((.88, .8, .72), g('tan') * (.75 + .25 * ss(-.3, .8, N[:, 1] + N[:, 2] * .5)))
    red = np.clip(g3(A, (.04, -.03, .0), (.022, .016, .04)) + g3(A, (0, ny, .04), (.014, .012, .03)) * .8 + g3(A, (.078, -.01, -.085), (.015, .03, .025)) + g3(A, (0, ly - .04, .03), (.02, .012, .03)) * .5, 0, 1)
    mul((1.04, .86, .86), red * (.35 + g('flush')) * (.7 + .5 * m2))
    mul((1.02, .99, .92), g3(A, (0, .05, .01), (.05, .02, .04)) * .8)   # the forehead runs yellower
    mul((.86, .82, .9), g3(A, (.032, -.016, .0), (.016, .007, .03)) * (.4 + g('bags')))
    beard = np.zeros(len(P))
    if not fem:
        ax = A[:, 0]
        top = np.interp(ax, [0, .012, .022, .03, .045, .058, .066, .075], [ly + .019, ly + .018, ly + .012, ly + .004, ly + .008, ly + .022, ly + .045, ly + .06])
        beard = ss(top + .01, top - .01, Q[:, 1] + m2 * .005) * ss(ly - .1, ly - .065, Q[:, 1]) * ss(-.09, -.07, Q[:, 2])
        beard *= 1 - np.clip(g3(A, (0, ly - .002, .035), (.03, .012, .03)) * 1.5, 0, 1)
        mul((.93, .94, .96), beard * (.4 + g('stubble')))
    mul((.93, .88, .84), g('weather') * ss(-.5, .8, m1 + .3) * front)
    T = np.dstack([up(tint[:, i]) for i in range(3)])
    col = col * (1 + (T - 1) * sk)

    # spots and stubble need the full resolution
    def full(fn, where):
        idx = np.nonzero((up(where) > .03) & (skin > .5)); 
        if not len(idx[0]): return np.zeros((S, S), np.float32)
        c = [(idx[0] + .5) * M / S - .5, (idx[1] + .5) * M / S - .5]
        pts = np.stack([ndimage.map_coordinates(F[..., i], c, order=1) for i in range(3)], 1)
        out = np.zeros((S, S), np.float32); out[idx] = fn(pts, up(where)[idx]); return out
    if g('freckle'):
        zone = np.clip(g3(A, (0, -.022, .02), (.06, .022, .05)) * 1.3 + g3(A, (0, .05, 0), (.06, .03, .05)) * .4, 0, 1) * front
        fr = full(lambda p, w: np.maximum(dots(p, .0042, .0011, s, w), dots(p, .009, .0017, s + 5, w) * .7), zone)
        col = col * (1 - (fr * .38 * g('freckle'))[..., None] * np.array([.6, 1, 1.25]))
    if g('spots'):
        zone = front * .8 + .2
        sp = full(lambda p, w: dots(p, .02, .003, s + 9, w), zone)
        col = col * (1 - (sp * .25 * g('spots'))[..., None] * np.array([.6, 1, 1.3]))
    H = np.zeros((S, S), np.float32)
    if g('stubble') and not fem:
        st = full(lambda p, w: dots(p, .0016, .00055, s + 3, w), beard)
        col = col * (1 - (st * .4 * g('stubble'))[..., None]); H += st * .25 * g('stubble')
    # lines of age and weather, drawn in the frontal plane
    age = g('lines') + g('weather') * .3
    if age > .05:
        rng = np.random.default_rng(s); R = 1024; box = .1
        cv = Image.new('L', (R, R), 0); dr = ImageDraw.Draw(cv)
        px = lambda x, y: ((x / box * .5 + .5) * R, (.5 - (y + .02) / box * .5) * R)
        def stroke(pts, v=1., wd=3):
            pts = np.asarray(pts); n = len(pts)
            for i in range(n - 1):
                t = np.sin(np.pi * (i + .5) / (n - 1)) ** .7
                dr.line([px(*pts[i]), px(*pts[i + 1])], fill=int(255 * v * t), width=max(1, int(wd * (.5 + .5 * t))))
        t = np.linspace(0, 1, 30)
        for i in range(4):   # forehead
            y = .036 + i * .009 + rng.normal(0, .001); hw = rng.uniform(.03, .045); ph = rng.uniform(0, 6)
            stroke(np.c_[(t * 2 - 1) * hw, y + .003 * np.cos((t * 2 - 1) * 3) + .0008 * np.sin(t * 9 + ph)], rng.uniform(.6, 1))
        for sx in (-1, 1):
            stroke(np.c_[sx * (.007 + .002 * t), .012 + t * .018], .8, 3)
            for a in (-.5, -.15, .2, .5):   # crow's feet
                a += rng.normal(0, .08); L_ = rng.uniform(.01, .016)
                stroke(np.c_[sx * (.05 + np.cos(a) * L_ * t), -.002 + np.sin(a) * L_ * t], .8, 2)
            stroke(np.c_[sx * (.018 + .026 * t), -.012 - .008 * np.sin(t * np.pi) + .004 * t], .7, 3)   # under the eye
            stroke(np.c_[sx * (.02 + .013 * t ** .7 + .004 * np.sin(t * 3)), ny - .006 + (ly - .004 - ny) * t], .6, 6)   # nasolabial fold
            stroke(np.c_[sx * (.026 + .003 * t), ly - .004 - .02 * t], .6, 3)
        cv = blur(np.asarray(cv, np.float32) / 255, 2.4)
        def lines(p, w):
            q = p - [0, eye[1], eye[2]]
            return ndimage.map_coordinates(cv, [(.5 - (q[:, 1] + .02) / box * .5) * R, (q[:, 0] / box * .5 + .5) * R], order=1, cval=0) * w
        ln = full(lines, ss(-.05, -.02, Q[:, 2]) * (np.abs(Q[:, 0]) < .075)) * min(age, 1.2) * skin
        col = col * (1 - ln[..., None] * np.array([.1, .15, .15])); H -= ln * 2.0
    # relief from the grain of the photograph and the lines
    H += (np.clip(fine, -.05, .05) * 10 + np.clip(mid, -.06, .06) * 6) * skin * face * g('pores', 1)
    H = blur(H, .6 * k)
    gy, gx = np.gradient(H)
    nrm = nrm.copy(); nrm[..., 0] = np.clip(nrm[..., 0] - gx * .5 * k * .5, 0, 1); nrm[..., 1] = np.clip(nrm[..., 1] + gy * .5 * k * .5, 0, 1)
    # roughness: oil on the T-zone, drier cheeks, wet lips, broken up by the grain
    oil = np.clip(g3(A, (0, .045, .01), (.035, .018, .04)) + g3(A, (0, -.02, .03), (.014, .03, .04)) + g3(A, (.04, -.022, 0), (.015, .01, .03)) * .6 + g3(A, (0, ly - .04, .03), (.015, .01, .03)) * .5, 0, 1)
    r = .52 - .13 * oil + .04 * m2 + g('weather') * .04 + beard * .08 * (g('stubble') + .3)
    r = up(r) - np.clip(fine, -.05, .05) * 1.2 * face
    r = r * (1 - lips) + .4 * lips
    rough = rough * (1 - skin) + r * skin
    return np.clip(col, 0, 1).astype(np.float32), nrm, np.clip(rough, .25, .9).astype(np.float32)

def scatter_maps(F, cov, face):
    """g: how tightly the surface curves (1/radius), which sets how far light spreads; b: openness of creases."""
    P, N = F[..., :3], F[..., 3:6]
    dp = np.gradient(P, axis=1); dn = np.gradient(N, axis=1); ep = np.gradient(P, axis=0); en = np.gradient(N, axis=0)
    c = ((dn * dp).sum(-1) + (en * ep).sum(-1)) / ((dp ** 2).sum(-1) + (ep ** 2).sum(-1) + 1e-10)
    ok = ndimage.binary_erosion(cov, iterations=3) & (np.linalg.norm(dp, axis=-1) < .004) & (np.linalg.norm(ep, axis=-1) < .004)
    c = np.where(ok, np.clip(c, -150, 150), 0); w = blur(ok, 4) + 1e-3; c = blur(c, 4) / w
    curv = np.clip(.25 + np.abs(c) / 90, 0, 1)
    cav = 1 - (1 - np.clip(1 + np.minimum(c, 0) / 220, .7, 1)) * face
    return curv, cav

# ---------------------------------------------------------------- shared maps
def worley(n, cells, s):
    rng = np.random.default_rng(s); pts = (np.stack(np.meshgrid(range(cells), range(cells)), -1).reshape(-1, 2) + rng.random((cells * cells, 2))) / cells
    y, x = (np.mgrid[:n, :n] + .5) / n
    d, i = cKDTree(pts, boxsize=1).query(np.c_[x.ravel(), y.ravel()], k=2)
    return (d[:, 0] * cells).reshape(n, n), (d[:, 1] * cells).reshape(n, n), i[:, 0].reshape(n, n)

def tnoise(n, s, sd, aniso=None):
    r = ndimage.gaussian_filter(np.random.default_rng(sd).standard_normal((n, n)), aniso or s, mode='wrap'); return r / r.std()

def pores(n=512):
    """Tiling micro relief of skin, about 3 cm across: rg normal, b cavity."""
    rng = np.random.default_rng(3)
    d1, _, i1 = worley(n, 30, 3); var = rng.uniform(.2, 1, 900)[i1]
    h = -np.exp(-(d1 / (.16 + .1 * var)) ** 2) * var
    e1, e2, _ = worley(n, 16, 4); f1, f2, _ = worley(n, 44, 5)
    # the fine crosshatch of skin furrows
    warp = tnoise(n, 20, 6)
    h -= np.exp(-((e2 - e1) / .08) ** 2) * .35 * ss(-.5, 1, warp)
    h -= np.exp(-((f2 - f1) / .12) ** 2) * .2
    h += tnoise(n, 6, 7) * .12 + tnoise(n, 1.2, 8) * .05
    h = ndimage.gaussian_filter(h, 1.0, mode='wrap')
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 1.6; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 1.6
    cav = np.clip(1 + (h - ndimage.gaussian_filter(h, 6, mode='wrap')) * .8, 0, 1)
    return np.dstack([.5 - gx * .5, .5 + gy * .5, cav])

def lut(w=128, h=64):
    """Pre-integrated diffuse scattering of skin (Penner): x = n.l, y = curvature."""
    prof = [(.0064, (.233, .455, .649)), (.0484, (.1, .336, .344)), (.187, (.118, .198, 0)), (.567, (.113, .007, .007)), (1.99, (.358, .004, 0)), (7.41, (.078, 0, 0))]
    th = np.arccos(np.linspace(-1, 1, w)); x = np.linspace(-np.pi, np.pi, 720, endpoint=False)
    out = np.zeros((h, w, 3))
    for j in range(h):
        r = 1 / (.04 + (j / (h - 1)) * .6)   # radius in mm, 25 down to 1.5
        d = np.abs(2 * r * np.sin(x / 2))
        for c in range(3):
            k = sum(wt[c] * np.exp(-d * d / (2 * v)) / np.sqrt(2 * np.pi * v) for v, wt in prof)
            out[j, :, c] = (np.maximum(np.cos(th[:, None] + x[None]), 0) * k).sum(1) / k.sum()
    return out

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    img(pores()).save(f'{out}/pores.webp', quality=88, method=6)
    img(lut()).save(f'{out}/scatter.png')
