"""Hair: authored MakeHuman styles (CC0 and CC-BY, see sources.HAIRS) fitted to each frame and restyled.
Each source keeps one greyscale texture, tinted per person at runtime."""
import os
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from common import *
from rig import *
from form import form
from hats import skull
from mh import proxy, fit, split
from raster import occlusion, dense, sample
from sources import HAIRS


def texture(src, S=512):
    """RGBA: r shade (0.5 is the mean), g slow variation, b fine relief, a coverage."""
    p = proxy(src); path = p['tex']['diffuseTexture']
    im = Image.open(path); S = min(S, im.size[0]); a = load(path, S, 'RGBA')
    L = lum(a[..., :3]); al = a[..., 3]; m = al > .5
    if not m.any(): m = al > .1
    L = fill(L, al > .3) if (al > .3).any() else L
    med = max(np.median(L[m]), .02)
    rel = np.log(np.maximum(L, med * .15) / med)
    sd = rel[m].std() + 1e-3
    rel = rel / sd * min(sd, .32)   # tame harsh baked highlights
    shade = np.clip(.5 * np.exp(rel), .12, 1)
    var = np.clip(.5 + .25 * noise(S, S / 40, 3), 0, 1)
    fine = np.clip(.5 + (L - ndimage.gaussian_filter(L, 3)) / med * .8, 0, 1)
    if (al < .5).mean() > .02: al = np.clip(al * 1.3, 0, 1)
    return np.dstack([shade, var, fine, al]).astype(np.float32)


def flow(tex):
    """Direction of the strands in texture space, as a doubled-angle field."""
    L = resize(tex[..., 0], 256); gy, gx = np.gradient(L)
    xx, yy, xy = (ndimage.gaussian_filter(q, 6) for q in (gx * gx, gy * gy, gx * gy))
    return np.dstack([xx - yy, 2 * xy])


class Wig:
    def __init__(s, fr, src):
        s.f = f = form(fr); s.S = S = skull(f); s.k = S.k; s.src = src
        p = s.p = proxy(src); F = f.F
        s.v = F.f(fit(p, F.raw)); s.T = p['T'].copy(); s.U = p['U'].copy()
        s.keep = np.ones(len(s.T), bool)

    def rel(s, v=None): return ((s.v if v is None else v) - s.S.e) / s.k
    def put(s, q): s.v = s.S.e + q * s.k

    def _sph(s):
        d = s.v - s.S.o; r = np.linalg.norm(d, axis=1); d = d / r[:, None]
        az = np.arctan2(d[:, 0], d[:, 2]); el = np.arcsin(np.clip(d[:, 1], -1, 1))
        return d, r, az, el, s.S.rad(az, el)

    def shell(s, off=.004):
        """Lifts the whole style clear of the skull without disturbing its layers."""
        d, r, az, el, R = s._sph(); S = s.S
        ia = ((az % (2 * np.pi)) / (2 * np.pi) * S.na).astype(int) % S.na; ie = np.clip(((el + np.pi / 2) / np.pi * S.ne).astype(int), 0, S.ne - 1)
        need = np.zeros_like(S.R); np.maximum.at(need, (ie, ia), np.clip(R + off * s.k - r, 0, .02 * s.k))
        need = ndimage.gaussian_filter(ndimage.maximum_filter(need, 5, mode=('nearest', 'wrap')), 1.5, mode=('nearest', 'wrap'))
        i = np.clip((el + np.pi / 2) / np.pi * S.ne - .5, 0, S.ne - 1); j = (az % (2 * np.pi)) / (2 * np.pi) * S.na - .5
        up = ndimage.map_coordinates(need, [i, j], order=1, mode='grid-wrap') * sstep(-.14, -.08, s.rel()[:, 1])
        s.v = s.v + d * up[:, None]; return s

    # ---- restyling, in adult metres about the eyes
    def volume(s, k, where=None):
        """Scales how far the hair stands off the skull."""
        d, r, az, el, R = s._sph(); w = 1. if where is None else where(s.rel())
        b = R + .004 * s.k; h = np.maximum(r - b, 0); kk = mix(1., k, w * sstep(-.16, -.06, s.rel()[:, 1]))
        s.v = s.S.o + d * np.where(r > b, b + h * kk, r)[:, None]; return s

    def lift(s, amt, c=(0, .09, -.02), rad=(.06, .05, .06), d=None):
        q = s.rel(); w = np.exp(-(((q - c) / rad) ** 2).sum(1))[:, None]
        dirn = norm(s.v - s.S.o) if d is None else np.asarray(d, float)
        s.v = s.v + dirn * w * amt * s.k; return s

    def length(s, k, y0=-.06):
        """Stretches or shortens whatever hangs below y0."""
        q = s.rel(); lo = q[:, 1] < y0; q[lo, 1] = y0 + (q[lo, 1] - y0) * k; s.put(q); return s

    def waves(s, amp=.006, freq=70., y0=.02, seed=0):
        q = s.rel(); o = norm((q - [0, 0, -.08]) * [1, 0, 1]); a = np.arctan2(q[:, 0], q[:, 2] + .08)
        w = np.sin(q[:, 1] * freq + a * 2 + seed) * amp * sstep(y0, y0 - .08, q[:, 1])
        s.put(q + o * w[:, None]); return s

    def mess(s, amt=.006, scale=.03, seed=1):
        q = s.rel(); n = np.stack([noise3(q / scale, seed + i) for i in range(3)], 1)
        s.put(q + n * amt); return s

    def recede(s, amt=1.):
        """Draws the front hairline back over the temples."""
        q = s.rel(); a = np.abs(np.arctan2(q[:, 0], q[:, 2] + .075))
        w = sstep(1.3, .3, a) * sstep(.02, .05, q[:, 1]) * sstep(-.14, -.02, q[:, 2])
        w = w * (.7 + .5 * np.exp(-((a - .55) / .3) ** 2))
        d = s.v - s.S.o
        ang = -w * amt * .32   # rotate up and back about the x axis
        c, sn = np.cos(ang), np.sin(ang)
        y, z = d[:, 1] * c - d[:, 2] * sn, d[:, 1] * sn + d[:, 2] * c
        s.v = s.S.o + np.stack([d[:, 0], y, z], 1); return s

    def part(s, w=.055, k=1., y=.06):
        """Sweeps hair clear of the face."""
        q = s.rel(); x = np.abs(q[:, 0]); m = sstep(-.09, -.03, q[:, 2]) * sstep(y + .03, y - .02, q[:, 1]) * k
        # compress the span [0, 1.8w] into [w, 1.8w]
        R = w * 1.8; t = np.minimum(x / R, 1); tgt = np.where(x < R, w + (R - w) * t, x)
        q[:, 0] = np.sign(q[:, 0] + 1e-6) * mix(x, tgt, m); s.put(q); return s

    def cut(s, fn):
        """Removes triangles whose centre fn(q) selects."""
        s.keep &= ~fn(s.rel()[s.T].mean(1)); return s

    def mirror(s):
        s.v = s.v * [-1, 1, 1]; s.T = s.T[:, ::-1]; s.U = s.U[:, ::-1]; return s

    def clear(s, off=.003, body=.012):
        """Keeps hair outside the head and off the shoulders."""
        from face import kit
        H = kit().H; F = s.f.F; f = s.f
        hv, hn = dense(F.v[H.src], H.T[(H.part[H.T] < 2).all(1)], 2, [F.n[H.src]])
        m = f.tv[:, 1] > f.chest - .15; tv, tn = dense(f.tv, f.tt[m[f.tt].all(1)], 3, [f.tn])
        O = np.concatenate([hv, tv]); ON = norm(np.concatenate([hn, tn])); isb = np.arange(len(O)) >= len(hv)
        tree = cKDTree(O); A = adjacency(s.T, len(s.v)); push = np.zeros_like(s.v)
        for _ in range(3):
            d, i = tree.query(s.v + push); h = ((s.v + push - O[i]) * ON[i]).sum(1)
            need = np.where(isb[i], body, off) * s.k
            st = ON[i] * (np.maximum(need - h, 0) * (d < .06))[:, None]
            push = push + smooth(st, A, 3) * 1.5 + st * .5
        s.v = s.v + push; return s

    def finish(s, tex, sway=1., tris_=12000):
        from face import kit
        H = kit().H; F = s.f.F
        T, U = s.T[s.keep], s.U[s.keep]
        N0 = normals(s.v, T)
        src, uv, t = split(T, U, s.p['vt'])
        V = s.v[src]; N0 = N0[src]
        if len(t) > tris_: t = decimate(V, t, tris_)
        u_, t = subset(t); V, N0, uv = V[u_], N0[u_], uv[u_]
        # shading normals: mostly those of the mass, so that cards read as one head of hair
        c = s.S.o; r = V - c; low = sstep(c[1], c[1] - .12 * s.k, V[:, 1])[:, None]
        out = norm(mix(norm(r), norm(r * [1, .15, 1] + [0, 0, 1e-6]), low))
        N0 = np.where(((N0 * out).sum(1) < 0)[:, None], -N0, N0)
        tree = cKDTree(V); _, nb = tree.query(V, k=min(24, len(V)))
        N = norm(N0[nb].mean(1) * .6 + out * .4)
        # strand direction
        fl = flow(tex); e1, e2 = V[t[:, 1]] - V[t[:, 0]], V[t[:, 2]] - V[t[:, 0]]
        d1, d2 = uv[t[:, 1]] - uv[t[:, 0]], uv[t[:, 2]] - uv[t[:, 0]]
        det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det = np.where(np.abs(det) < 1e-10, 1e-10, det)[:, None]
        Tu = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det; Tv = (e2 * d1[:, :1] - e1 * d2[:, :1]) / det
        g = sample(fl, uv[t].mean(1)); ang = .5 * np.arctan2(g[:, 1], g[:, 0]) + np.pi / 2
        tan = norm(Tu * np.cos(ang)[:, None] + Tv * np.sin(ang)[:, None])
        tan = np.where((tan[:, 1] > 0)[:, None], -tan, tan)
        acc = np.zeros_like(V)
        for i in range(3): np.add.at(acc, t[:, i], tan)
        acc = np.where(np.linalg.norm(acc, axis=1)[:, None] < 1e-6, [0, -1, 0], acc); tan = norm(acc[nb[:, :8]].mean(1) + 1e-6)
        # occlusion
        hv = F.v[H.src]
        ao = occlusion(V, N, np.concatenate([hv, V]), np.concatenate([H.T, t + len(hv)]), cell=.007, reach=.07, k=32, bias=.012)
        ao = ao[nb[:, :8]].mean(1); A = .35 + .65 * ao
        # weights
        q = s.rel(V); W = np.zeros((len(V), NB_))
        k = sstep(-.03, -.16, q[:, 1]) * sway
        side = sstep(.02, .07, np.abs(q[:, 0])) * sstep(-.16, -.08, q[:, 2])
        W[:, BI['hairB']] = k * (1 - side); W[:, BI['hairL']] = k * side * (q[:, 0] > 0); W[:, BI['hairR']] = k * side * (q[:, 0] <= 0)
        W[:, BI['head']] = 1 - k
        ch = sstep(-.2, -.32, q[:, 1]) * .7; W *= (1 - ch)[:, None]; W[:, BI['upperChest']] = ch
        lo = None
        return dict(v=V, n=N, uv=np.clip(uv, 0, 1), t=t, W=W, attrs={'ao': A}, tan=tan, lo=lo)


top = lambda q: sstep(.03, .08, q[:, 1])
front = lambda q: sstep(-.1, -.02, q[:, 2]) * sstep(.03, .07, q[:, 1])

# style -> (source, restyling, sway)
STYLES = {
    # men
    'wavy': ('elvs_maxwell_hair', lambda w: w.volume(.6).recede(.25).mess(.0015, .05), 0),
    'wavy2': ('elvs_maxwell_hair', lambda w: w.mirror().volume(.5).recede(.4), 0),
    'parted': ('short02', lambda w: w.volume(1.1).lift(.005, (0, .1, -.03)), 0),
    'crop': ('short02', lambda w: w.volume(.75), 0),
    'slick': ('short04', lambda w: w.volume(1.2).lift(.005, (0, .1, -.03)), 0),
    'quiff': ('culturalibre_hair_02', lambda w: w.volume(1.1), 0),
    'wild': ('culturalibre_hair_02', lambda w: w.volume(1.5).mess(.005, .06, 4), 0),
    'receding': ('short04', lambda w: w.recede(.9).volume(1.3), 0),
    'thin': ('short04', lambda w: w.recede(1.3).volume(1.3), 0),
    'fringe': ('short04', lambda w: w.cut(lambda q: (q[:, 1] > .07 - .2 * np.maximum(q[:, 2] + .12, 0)) | ((q[:, 2] > -.06) & (np.abs(q[:, 0]) < .055))).volume(1.3), 0),
    'wet': ('elvs_maxwell_hair', lambda w: w.volume(.4).recede(.1).lift(.01, (0, .09, -.01), (.06, .05, .06), d=(0, -.8, .6)), 0),
    'boyish': ('short02', lambda w: w.volume(1.2).mess(.002, .05, 2), 0),
    # women
    'shoulder': ('elvs_wavy_bob', lambda w: w.volume(.62).length(1.6, -.03).part(.055).clear(body=.02), .8),
    'curls': ('elvs_wavy_bob', lambda w: w.mirror().volume(.75).part(.05), .5),
    'sweep': ('elvs_adrienne_hair', lambda w: w.volume(.55).length(.55, -.08).part(.05).waves(.007, 80).clear(body=.02), 1),
    'waves': ('elvs_ashley_may_hair', lambda w: w.volume(.85).part(.058).waves(.007, 90).clear(body=.02), 1),
    'pageboy': ('toigo_curled_under_bob', lambda w: w, .6),
    'bob': ('toigo_curled_under_bob_with_bangs', lambda w: w, .5),
    'updo': ('elvs_50s_updo', lambda w: w.volume(.8), 0),
    'bun': ('rehmanpolanski_hair_bun_brown', lambda w: w, 0),
    'loose': ('elvs_short_daisy_hair', lambda w: w.waves(.006, 90).clear(body=.02), 1),
    'long': ('elvs_daisy_hair', lambda w: w.length(.7, -.1).waves(.006, 80).clear(body=.02), 1),
    'ringlets': ('cortu_strawberry_cloud_hair', lambda w: w, .6),
    'tail': ('ponytail01', lambda w: w, 1),
}


def build(fr, style):
    import coif, groom
    if style in groom.STYLES and fr != 'k': return groom.build(fr, style)
    if style in coif.STYLES: return coif.build(fr, style)
    src, fn, sway = STYLES[style]
    tex = texture(src, HAIRS[src])
    w = Wig(fr, src).shell(); fn(w); w.shell(.003)
    return w.finish(tex, sway), src, tex
