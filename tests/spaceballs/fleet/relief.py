"""Bas-relief struck from scanned sculpture: coins, medallions and plaques with real depth.
  from relief import coin
  coin(m, (x, y, z), 1.0, (0, 0, -1), 'IN SKROOB WE TRUST', 'PRESIDENT FOR LIFE')
The depth of a CC0 scan is compressed into a shallow relief, baked to colour, normal and roughness maps,
and carried on a displaced disc. Image work runs in a Python with Pillow and scipy.
"""
import os, sys, math, json, hashlib, subprocess, urllib.request, urllib.parse
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scan

N = 768


def depth(src, yaw=-90, crop=(.3, 1.), n=512):
    """Orthographic depth of a scan seen from +z after turning it by yaw. crop keeps a band of its height."""
    parts, _ = scan.read_gltf(scan.fetch(src))
    off = np.cumsum([0] + [len(p['P']) for p in parts[:-1]])
    P = np.concatenate([p['P'] for p in parts]); I = np.concatenate([p['I'] + o for p, o in zip(parts, off)])
    a = math.radians(yaw); c, s = math.cos(a), math.sin(a)
    P = P @ np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]).T
    y0, y1 = P[:, 1].min(), P[:, 1].max(); lo, hi = y0 + crop[0] * (y1 - y0), y0 + crop[1] * (y1 - y0)
    keep = P[I][:, :, 1].max(1) > lo; I = I[keep]
    Q = P[np.unique(I)]; cx = (Q[:, 0].min() + Q[:, 0].max()) / 2; ext = max(np.ptp(Q[:, 0]), hi - lo) * 1.04
    X = ((P[:, 0] - cx) / ext + .5) * n; Y = (.5 - (P[:, 1] - (lo + hi) / 2) / ext) * n; Z = P[:, 2] / ext
    D = np.full((n, n), -9., np.float32)
    for t in I:
        x, y, z = X[t], Y[t], Z[t]
        x0, x1 = max(0, int(x.min())), min(n - 1, int(x.max()) + 1); r0, r1 = max(0, int(y.min())), min(n - 1, int(y.max()) + 1)
        if x1 < x0 or r1 < r0: continue
        den = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if abs(den) < 1e-9: continue
        gy, gx = np.mgrid[r0:r1 + 1, x0:x1 + 1] + .5
        w0 = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / den; w1 = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / den; w2 = 1 - w0 - w1
        ins = (w0 >= -.01) & (w1 >= -.01) & (w2 >= -.01); zz = w0 * z[0] + w1 * z[1] + w2 * z[2]
        sub = D[r0:r1 + 1, x0:x1 + 1]; np.maximum(sub, np.where(ins, zz, -9), out=sub)
    D[int((.5 - (lo - (lo + hi) / 2) / ext) * n):] = -9
    return D


def font(name='serif'):
    p = f'{scan.CACHE}/fonts/{name}.ttf'
    if not os.path.exists(p):
        src = {'serif': 'ofl/cinzel/Cinzel[wght].ttf', 'wide': 'ofl/michroma/Michroma-Regular.ttf', 'cond': 'ofl/barlowcondensed/BarlowCondensed-SemiBold.ttf'}[name]
        scan._get('https://raw.githubusercontent.com/google/fonts/main/' + urllib.parse.quote(src), p)
    return p


def strike(key, top, bottom, src='marble_bust_01', yaw=-90, crop=(.36, 1.), col='#b8bcc0', size=.68, dy=.01):
    """Bake the maps of one coin. Returns their paths and a coarse height field."""
    d = f'{scan.CACHE}/relief/{key}-{hashlib.md5(repr((top, bottom, src, yaw, crop, col, size, dy, 4)).encode()).hexdigest()[:8]}'
    out = {k: f'{d}/{k}.png' for k in ('c', 'n', 'arm')}
    if not os.path.exists(d + '/h.npy'):
        os.makedirs(d, exist_ok=True)
        subprocess.run([scan.python(), os.path.abspath(__file__), json.dumps(dict(d=d, top=top, bottom=bottom, src=src, yaw=yaw, crop=crop, col=col, size=size, dy=dy))], check=True)
    return out, np.load(d + '/h.npy')


def coin(m, p, r, normal=(0, 0, 1), top='', bottom='', key='coin', src='marble_bust_01', col='#b8bcc0', metal=.85, res=512, rimc=None, **k):
    """A great struck coin on a wall."""
    import mk
    maps, H = strike(key, top, bottom, src, col=col, **k)
    rim = mk.steel(rimc or col, .32, wear=.1, grime=.3)
    with m.at(M=mk.look(p, normal)):
        m.lathe(rim, [(r, 0), (r, r * .07), (r * .985, r * .095), (r * .955, r * .1), (r * .93, r * .085), (r * .925, r * .05)], 72, axis='z')
        if m.hi:
            g = mk.g_box(r * .018, r * .02, r * .065, skip='-z-x')
            for i in range(120):
                a = i / 120 * math.tau; m.add(g, rim.k(.85), mk.X((math.cos(a) * r, math.sin(a) * r, r * .035), (0, 0, math.degrees(a))))
        nr, na = (40, 96) if m.hi else (1, 32)
        R = r * .93; hn = H.shape[0]
        rr, aa = np.meshgrid(np.linspace(0, 1, nr + 1) ** .9 * R, np.linspace(0, math.tau, na + 1), indexing='ij')
        x, y = rr * np.cos(aa), rr * np.sin(aa); u, v = x / R * .5 + .5, y / R * .5 + .5
        z = H[np.clip(((1 - v) * hn).astype(int), 0, hn - 1), np.clip((u * hn).astype(int), 0, hn - 1)] * r * (.07 if m.hi else 0) + r * .05
        P = np.stack([x, y, z], -1); g = mk.g_grid(P, np.stack([u, v], -1), wrapu=True)
        if g.N[:, 2].mean() < 0: g = g.flip()
        scan.baked(m, g, 'coin-' + key, maps['c'], maps['n'], maps['arm'], col, metal, res, src)


# ------------------------------------------------------------------ image side
def _strike(d, top, bottom, src, yaw, crop, col, size, dy):
    from PIL import Image, ImageDraw, ImageFont
    from scipy import ndimage
    D = depth(src, yaw, crop); mask = D > -8
    rows = np.where(mask.any(1))[0]; n0 = D.shape[0]; gy, gx = np.mgrid[0:n0, 0:n0] / n0
    mask &= gy < rows[-1] / n0 - .02 - .9 * (gx - .52) ** 2   # the curved truncation of a coin portrait
    idx = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True); F = ndimage.gaussian_filter(D[idx[0], idx[1]], 1.8)
    F = F - np.percentile(F[mask], 2)
    # compress the broad form and keep the fine
    base = ndimage.gaussian_filter(F, 28); fine = F - base
    rel = (base / max(base[mask].max(), 1e-6)) * .55 + np.clip(fine * 7, -.5, .5) + .25
    edge = ndimage.gaussian_filter(mask.astype(np.float32), 2.5)
    rel = np.clip(rel, .05, 1.2) * np.clip(edge * 1.6 - .3, 0, 1)
    S = int(N * size); rel = np.asarray(Image.fromarray(rel.astype(np.float32)).resize((S, S), Image.BILINEAR))
    yy, xx = (np.mgrid[0:N, 0:N] + .5) / N * 2 - 1; R = np.hypot(xx, yy); A = np.arctan2(yy, xx)
    H = np.zeros((N, N), np.float32); o = (N - S) // 2; oy = o + int(dy * N)
    H[oy:oy + S, o:o + S] = rel
    H *= np.clip((.74 - R) * 40, 0, 1)
    # lettering
    im = Image.new('L', (N, N), 0); f = ImageFont.truetype(font('serif'), int(N * .062))
    try: f.set_variation_by_axes([800])
    except Exception: pass
    def arc(s, bottom_):
        ws = [f.getlength(ch) * 1.12 for ch in s]; rad = N * .415; tot = sum(ws) / rad; a = -tot / 2
        for ch, w in zip(s, ws):
            mid = a + w / rad / 2; a += w / rad
            t = Image.new('L', (N // 8, N // 8), 0); ImageDraw.Draw(t).text((N // 16, N // 16), ch, 255, f, anchor='mm')
            ang = (math.pi / 2 - mid) if bottom_ else (-math.pi / 2 + mid)
            t = t.rotate(math.degrees(mid) if bottom_ else -math.degrees(mid), Image.BICUBIC)
            cx, cy = N / 2 + math.cos(ang) * rad, N / 2 + math.sin(ang) * rad
            im.paste(255, (int(cx - N // 16), int(cy - N // 16)), t)
    arc(top, False); arc(bottom, True)
    dr = ImageDraw.Draw(im)
    for s in (-1, 1):
        cx, cy, q = N / 2 + s * N * .415, N / 2, N * .025
        dr.polygon([(cx + math.cos(i * math.pi / 5 - math.pi / 2) * q * (1 if i % 2 == 0 else .45), cy + math.sin(i * math.pi / 5 - math.pi / 2) * q * (1 if i % 2 == 0 else .45)) for i in range(10)], fill=255)
    L = ndimage.gaussian_filter(np.asarray(im, np.float32) / 255, 1.3)
    beads = np.clip(1 - np.hypot((R - .955) * 60, ((A * 110 / math.tau) % 1 - .5) * 3.2), 0, 1)
    ring = np.exp(-((R - .745) / .008) ** 2)
    H = H + L * .3 + beads * .3 + ring * .25
    r_ = np.random.default_rng(3); grain = ndimage.gaussian_filter(r_.standard_normal((N, N)), 1.2); mottle = ndimage.gaussian_filter(r_.standard_normal((N, N)), 30); mottle /= mottle.std()
    hh = H + grain * .004
    gx = ndimage.sobel(hh, 1); gy = ndimage.sobel(hh, 0); k = 5.
    n = np.dstack([-gx * k, gy * k, np.ones_like(hh)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    cav = np.clip((ndimage.gaussian_filter(H, 6) - H) * 5, 0, 1) * .7 + np.clip((ndimage.gaussian_filter(H, 20) - H) * 2, 0, 1) * .5
    cav = np.clip(cav, 0, 1)
    c = np.array([int(col[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    tone = (1 - cav * .6) * (1 + mottle * .05) * (.92 + .12 * np.clip(H, 0, 1))
    C = np.clip(c * tone[..., None], 0, 1)
    rough = np.clip(.5 - np.clip(H, 0, 1) * .12 + cav * .2 + mottle * .03, .1, 1)
    q = lambda v: Image.fromarray((np.clip(v, 0, 1) * 255 + .5).astype(np.uint8))
    q(C).save(d + '/c.png'); q(n * .5 + .5).save(d + '/n.png'); q(np.dstack([np.ones_like(H), rough, np.ones_like(H)])).save(d + '/arm.png')
    small = np.asarray(Image.fromarray(ndimage.gaussian_filter(np.clip(H, 0, 1.2), 6).astype(np.float32)).resize((128, 128), Image.BILINEAR))
    np.save(d + '/h.npy', small)


if __name__ == '__main__': _strike(**json.loads(sys.argv[1]))
