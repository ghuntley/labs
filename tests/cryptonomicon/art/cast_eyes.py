# Measures each head's eyes (radius, the opening between the lids, the colour of the iris)
# and paints the shared iris and sclera map read by js/gfx/cast/eyes.js.
#   python3 tests/cryptonomicon/art/cast_eyes.py
import os, sys, glob, json
import numpy as np
from PIL import Image
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from pack import load
GAME = os.path.join(HERE, '../../../games/cryptonomicon')

def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def read(path):
    m, d = load(path)
    g = lambda k, t, w: np.frombuffer(d[m[k][0]:m[k][0] + m[k][1] * np.dtype(t).itemsize], t).reshape(-1, w)
    return m, g('p', '<i2', 3) / 32767 * 2, g('uv', '<u2', 2) / 65535, g('i', '<u2', 3).astype(int)[:m['opaque'] // 3], g('c', 'u1', 1)[:, 0]

def depth(P, T, xs, ys):
    """Front-most depth of triangles over a grid, looking down -z."""
    Z = np.full((len(ys), len(xs)), -9.); dx, dy = xs[1] - xs[0], ys[1] - ys[0]
    for t in T:
        a, b, c = P[t]
        i0 = max(0, int((min(a[0], b[0], c[0]) - xs[0]) / dx)); i1 = min(len(xs), int((max(a[0], b[0], c[0]) - xs[0]) / dx) + 2)
        j0 = max(0, int((min(a[1], b[1], c[1]) - ys[0]) / dy)); j1 = min(len(ys), int((max(a[1], b[1], c[1]) - ys[0]) / dy) + 2)
        if i1 <= i0 or j1 <= j0: continue
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-12: continue
        X, Y = np.meshgrid(xs[i0:i1], ys[j0:j1])
        w0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den; w1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den; w2 = 1 - w0 - w1
        k = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
        z = np.where(k, w0 * a[2] + w1 * b[2] + w2 * c[2], -9.); Z[j0:j1, i0:i1] = np.maximum(Z[j0:j1, i0:i1], z)
    return Z

def measure(path):
    m, P, UV, T, C = read(path)
    tex = np.asarray(Image.open(path[:-4] + '.webp').convert('RGB')).astype(float) / 255
    out, cols = [], []
    for s in (0, 1):
        c = np.array(m['eyes'][s * 3:s * 3 + 3]); sg = 1 if s == 0 else -1
        ev = (C == 1) & (P[:, 0] * sg > 0); r = np.linalg.norm(P[ev] - c, axis=1).mean()
        near = T[np.linalg.norm(P[T].mean(1) - c, axis=1) < .04]
        xs = np.linspace(-.022, .022, 89); ys = np.linspace(-.014, .014, 57)
        Q = (P - c) * [sg, 1, 1]
        isE = C[near[:, 0]] == 1
        vis = depth(Q, near[isE], xs, ys) > depth(Q, near[~isE], xs, ys)
        lab, n = ndimage.label(vis)
        if n: vis = lab == (np.bincount(lab.ravel())[1:].argmax() + 1)
        jj, ii = np.nonzero(vis)
        x0, x1 = xs[ii.min()], xs[ii.max()]
        cols_ = np.unique(ii); top = np.array([ys[jj[ii == i].max()] for i in cols_]); bot = np.array([ys[jj[ii == i].min()] for i in cols_])
        k = np.argmax(top - bot)
        out.append([r, x0, x1, top.max(), bot.min(), xs[cols_[k]], (top[0] + bot[0] + top[-1] + bot[-1]) / 4])
        # colour of the painted iris: the ring around the pupil, found as the darkest point
        uv = UV[ev]; h, w = tex.shape[:2]
        a, b = (uv.min(0) * [w, h]).astype(int), (uv.max(0) * [w, h]).astype(int)
        crop = tex[a[1]:b[1], a[0]:b[0]]
        L = ndimage.gaussian_filter(crop.mean(-1), 2); L[:len(L) // 4] = 9; L[-len(L) // 4:] = 9; L[:, :L.shape[1] // 4] = 9; L[:, -L.shape[1] // 4:] = 9
        cy, cx = np.unravel_index(L.argmin(), L.shape); Y, X = np.mgrid[:crop.shape[0], :crop.shape[1]]
        d = np.hypot(X - cx, Y - cy) / crop.shape[1]
        ring = crop[(d > .07) & (d < .12)]; ring = ring[ring.mean(1) < np.percentile(ring.mean(1), 70)]
        cols.append(np.median(ring, 0))
    return np.mean(out, 0), np.mean(cols, 0)

def paint(n=512):
    """R iris shading (0.5 neutral), G share of the inner colour, B veins. Iris fills the inner half; pupil at 0.34 of it."""
    S = n * 2; rng = np.random.default_rng(11)
    c = (np.arange(S) + .5) / S - .5; u, v = np.meshgrid(c, -c); r, th = np.hypot(u, v), np.arctan2(v, u)
    IR, PR = .25, .085; t = np.clip((r - PR) / (IR - PR), 0, 1); bend = 0.
    def polar(nr, nt, br, bt):
        g = ndimage.gaussian_filter(rng.standard_normal((nr, nt)), (br, bt), mode=('nearest', 'wrap')); g /= g.std()
        return ndimage.map_coordinates(np.c_[g, g[:, :1]], [t * (nr - 1), ((th + bend + np.pi) / (2 * np.pi) % 1) * nt], order=1)
    bend = .025 * polar(10, 40, 1.5, 2.5)
    wav, jag = polar(4, 90, 0, 3.), polar(3, 150, 0, 1.)
    inner = 1 - ss(.18, .4, t + .1 * jag + .04 * wav)
    ropes = polar(30, 300, 6, 1.); fib = .6 * ropes + .4 * polar(60, 700, 10, .9)
    crypts = ss(.1, .9, -ropes) * ss(.1, 1, polar(20, 90, 1.2, 1.2)) * ss(.2, .38, t) * (1 - ss(.55, .8, t))
    coll = np.exp(-((t - .3 - .05 * wav) / .04) ** 2)
    fur = sum(np.exp(-((t - q - .02 * wav) / .02) ** 2) for q in (.62, .76, .88))
    shade = (1 + .35 * fib) * (1 - .45 * crypts) * (1 + .2 * coll) * (1 - .12 * fur) * (1 - .6 * (1 - ss(0, .06, t))) * (1 - .65 * ss(.7, 1, t))
    veins = np.zeros((S, S))
    for _ in range(60):
        walk = [(rng.choice([0, np.pi]) + rng.normal(0, .8), .5, rng.choice([1., .5, .4]))]; stop = IR + rng.uniform(.04, .14)
        while walk:
            a, rad, w = walk.pop(); turn = 0.
            while rad > stop:
                turn = .97 * turn + rng.normal(0, .0004); a += turn; rad -= .0008
                veins[int((.5 - rad * np.sin(a)) * S) % S, int((.5 + rad * np.cos(a)) * S) % S] += w
                if rng.random() < .004 and w > .4: walk.append((a + rng.choice([-1, 1]) * .05, rad, w * .6))
    core, halo = ndimage.gaussian_filter(veins, 1.2), ndimage.gaussian_filter(veins, 5)
    veins = np.clip(np.clip(core / np.quantile(core[core > 0], .97), 0, 1) * .7 + np.clip(halo / np.quantile(halo, .99), 0, 1) * .3, 0, 1) * ss(IR, IR + .08, r)
    a = np.dstack([np.clip(shade, .05, 2) * .5, inner, veins])
    return Image.fromarray((a * 255).astype(np.uint8)).resize((n, n), Image.LANCZOS)

# iris colours chosen for the leads (sRGB)
IRIS = {'bobby': (.36, .45, .52), 'lawrence': (.42, .5, .56), 'randy': (.36, .25, .15), 'avi': (.3, .2, .12), 'goto': (.24, .16, .11), 'root': (.42, .44, .36),
        'oldroot': (.45, .47, .42), 'amy': (.4, .36, .2), 'doug': (.4, .44, .42), 'glory': (.26, .17, .11), 'mary': (.36, .46, .34), 'alan': (.36, .44, .52),
        'rudy': (.45, .52, .58), 'bischoff': (.4, .46, .5), 'julieta': (.44, .52, .58), 'filipina': (.27, .18, .12), 'macarthur': (.27, .18, .12), 'lady7': (.3, .2, .13), 'oldgoto': (.3, .22, .17), 'comstock': (.38, .4, .36)}

if __name__ == '__main__':
    paint().save(f'{GAME}/assets/ext/cast/eye.webp', quality=90, method=6)
    rows = []
    for f in sorted(glob.glob(f'{GAME}/assets/cast/h_*.bin')):
        n = os.path.basename(f)[2:-4]; g, col = measure(f)
        col = np.array(IRIS.get(n, np.clip(col * 1.15, .15, .6)))
        rows.append(f"  {n}: {json.dumps([round(float(v), 4) for v in g] + [round(float(v), 3) for v in col])},")
        print(rows[-1])
    open(f'{GAME}/js/gfx/cast/eyedata.js', 'w').write('// Written by tests/cryptonomicon/art/cast_eyes.py. Per head, in metres from the centre of the eye with x outward:\n'
        '// radius, inner and outer corner, top and bottom of the opening, x of its widest point, height of the corners; then iris colour.\nexport const EYES = {\n' + '\n'.join(rows) + '\n};\n')
