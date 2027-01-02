"""Clothes: garments fitted from the MakeHuman packs or grown over the body, dyed, patterned, creased and worn."""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from lib import *
from human import *
from mesh import *

NEUTRAL = .5   # grey that runtime dye multiplies


def fabric(name, n=512):
    d = f'{SRC}/cloth/{name}'; c = load(f'{d}/diff.jpg', n, 'RGB'); nm = load(f'{d}/nor.jpg', n, 'RGB')[..., :2] * 2 - 1
    return lum(c) / max(lum(c).mean(), .03), nm


class Cloth:
    """A garment being dressed, with per-texel body coordinates for painting."""
    def __init__(s, o, part, geo):
        s.o, s.p, s.geo = o, part, geo; s.S = part.col.shape[0]; s._h = None
        s.L = lum(part.col[..., :3]).copy(); s.src = part.col[..., :3].copy(); part.col = s.src.copy()
        s.h = np.zeros((s.S, s.S), np.float32); s.shade = None
        if part.nrm is None: part.nrm = np.zeros((s.S, s.S, 2), np.float32)
        part.rough = np.full((s.S, s.S), ROUGH[part.kind] if part.rough is None else part.rough, np.float32) if not isinstance(part.rough, np.ndarray) else part.rough
    @property
    def hits(s):
        if s._h is None:
            s._h = uvhits(s.p.uv, s.p.t, s.S, s.S, 1.5); P = s._h.get(s.p.v); s.N = s._h.get(s.p.n)
            s.x, s.y, s.z = P[..., 0], P[..., 1], P[..., 2]; s.ax = np.abs(s.x)
            W = s.p.W; A = s._h.get(np.stack([wsum(W, ARMS + HANDS), wsum(W, LEGS + FEET), wsum(W, FEET)], 1)); s.arm, s.leg, s.foot = A[..., 0], A[..., 1], A[..., 2]
            b = s.o.b; s.u = b.u; s.hy = b.J['hips'][1]; s.ny = b.J['neck'][1]; s.cz = s.o.cz
            s.front = ss(-.02, .02, s.z - s.cz); s.torso = 1 - ss(.3, .6, s.arm)
            # around the body and along the arm, in metres, for patterns
            s.around = np.arctan2(s.x, s.z - s.cz) * .16 * b.u
            sh = b.J['upperArmL']; s.along = s.ax - sh[0]; s.sleeve = np.arctan2(s.y - sh[1], s.z - sh[2]) * .05 * b.u
        return s._h
    def __getattr__(s, k):
        if k in ('x', 'y', 'z', 'ax', 'arm', 'leg', 'foot', 'front', 'torso', 'around', 'along', 'sleeve', 'N', 'u', 'hy', 'ny', 'cz'): s.hits; return s.__dict__[k]
        raise AttributeError(k)
    def attr(s, v): return s.hits.get(v)

    # ---- colour
    def flat(s, k=1., r=None, mask=None):
        """Wipes printed patterns, keeping broad shading."""
        r = r or s.S / 40; m = s.hits.cov if mask is None else (mask > .5) & s.hits.cov
        if not m.any(): return s
        mean = np.median(s.L[m]); sm = mblur(np.clip(s.L, mean * .6, mean * 1.4), m, r)
        f = mean + (sm - mean) * .5; w = k * (m if mask is not None else 1.)
        s.L = mix(s.L, f, w).astype(np.float32); return s
    def rel(s, mask=None, contrast=1.):
        m = s.hits.cov if mask is None else (mask > .5) & s.hits.cov
        mean = np.median(s.L[m]) if m.any() else .5
        if mean < .12:   # very dark sources carry little; lean on a gentler curve
            r = 1 + (s.L - mean) * 4 * contrast
        else: r = (np.maximum(s.L, 1e-3) / mean) ** contrast
        return np.clip(r, .35, 1.8)
    def dye(s, col, mask=None, contrast=1., amt=1., kind=None, rough=None):
        m = np.ones((s.S, s.S), np.float32) if mask is None else np.clip(mask, 0, 1).astype(np.float32)
        c = hexc(col) if not (isinstance(col, np.ndarray) and col.ndim == 3) else col
        r = s.rel(m, contrast)[..., None]; s.p.col = over(s.p.col, np.clip(c * r + (r - 1) * .04, 0, 1), m * amt)
        if rough is not None or kind: s.p.rough = mix(s.p.rough, rough if rough is not None else ROUGH[kind], m).astype(np.float32)
        if kind:
            if mask is None: s.p.kind = kind
            else:
                if s.p.vkind is None: s.p.vkind = np.full(len(s.p.v), KIND[s.p.kind])
                # only whole pieces change class; elsewhere roughness alone carries the difference
                on = sample(m, s.p.uv) > .5; pc = getattr(s, 'piece', None)
                if pc is not None and len(pc) == len(on):
                    cnt = np.bincount(pc); share = np.bincount(pc, on, len(cnt)) / np.maximum(cnt, 1); on = share[pc] > .8
                s.p.vkind[on] = KIND[kind]
        return s
    def tintable(s, slot=1, contrast=1., mask=None):
        s.dye([NEUTRAL] * 3, mask, contrast=contrast)
        if mask is None: s.p.tint = slot
        else:
            if getattr(s.p, 'vtint', None) is None: s.p.vtint = np.full(len(s.p.v), s.p.tint)
            s.p.vtint[sample(np.asarray(mask, np.float32), s.p.uv) > .5] = slot
        return s
    def band(s, y0, y1, e=.003):
        """Mask between two heights above the hips."""
        y = (s.y - s.hy) / s.u; return ss(y0 - e, y0 + e, y) * ss(y1 + e, y1 - e, y)
    def box(s, cx, cy, w, h, e=.002, back=False):
        """Mask of a rectangle on the chest (or back), in metres from the centre line and above the hips."""
        x = s.x / s.u - cx; y = (s.y - s.hy) / s.u - cy
        return ss(w / 2 + e, w / 2 - e, np.abs(x)) * ss(h / 2 + e, h / 2 - e, np.abs(y)) * ((s.front < .5) if back else (s.front > .5)) * (s.arm < .5)
    def dots(s, col, period=.04, r=.25, mask=1., amt=1., jit=0.):
        a, d = s.coords(); row = np.floor(d / period); qa = (a / period + row * .5) % 1 - .5; qd = (d / period) % 1 - .5
        return s.paint(ss(r + .05, r - .05, np.hypot(qa, qd)) * mask, col, amt)
    def floral(s, cols, scale=.08, mask=1., amt=.9, seed=0):
        """A loud holiday print."""
        a, d = s.coords(); P = np.stack([a / scale, d / scale, np.zeros_like(a)], -1)[::2, ::2]
        for i, c in enumerate(cols):
            n = resize(noise3(P * 1.0 + i * 3.1, seed + i).astype(np.float32), s.S); n2 = resize(noise3(P * 3.1 + i, seed + 9 + i).astype(np.float32), s.S)
            s.paint(ss(.28, .34, n + n2 * .35) * mask, c, amt)
        return s
    def paint(s, mask, col, amt=1., contrast=.8, relief=0., rough=None):
        m = np.clip(mask, 0, 1).astype(np.float32); c = col if isinstance(col, np.ndarray) and col.ndim == 3 else hexc(col)
        r = s.rel(None, contrast)[..., None]; s.p.col = over(s.p.col, np.clip(c * r, 0, 1), m * amt)
        if relief: s.h += blur(m, 1.5) * relief
        if rough is not None: s.p.rough = mix(s.p.rough, rough, m).astype(np.float32)
        return s
    def light(s, t=.5): return ss(t - .06, t + .06, blur(s.L, 1))
    def chroma(s, t=.12): c = s.src; return ss(t * .7, t * 1.3, c.max(-1) - c.min(-1))

    # ---- patterns in body space
    def coords(s):
        """Pattern coordinates (across, down) that run sensibly over torso, sleeves and legs."""
        a = np.where(s.arm > .5, s.sleeve, s.around); d = np.where(s.arm > .5, s.along, s.y)
        lx = s.o.b.J['thighL'][0] * np.sign(s.x); la = np.arctan2(s.x - lx, s.z - s.cz) * .09
        return np.where(s.leg > .6, la, a), d
    def stripes(s, col, period=.04, duty=.5, vertical=True, mask=1., amt=1., soft=.08):
        a, d = s.coords(); q = ((a if vertical else d) / period) % 1; e = soft
        return s.paint(ss(0, e, q) * ss(duty + e, duty, q) * mask, col, amt)
    def plaid(s, c1, c2, period=.08, mask=1., amt=.6):
        a, d = s.coords(); f = lambda q, w, o=0: ss(w, w * .8, np.abs(((q / period + o) % 1) - .5))
        s.paint(np.maximum(f(a, .2), f(d, .2)) * mask, c1, amt); s.paint(f(a, .2) * f(d, .2) * mask, c1, amt * .6)
        return s.paint(np.maximum(f(a, .04, .5), f(d, .04, .5)) * mask, c2, amt)
    def decal(s, img, cx, cy, w, back=False, amt=1., wear=0.):
        """Prints an RGBA image on the chest or back."""
        H, W = img.shape[:2]; h = w * H / W; x = (-s.x if back else s.x) - cx
        uv = np.stack([x / w + .5, (s.y - cy) / h + .5], -1); inside = (np.abs(uv - .5) < .5).all(-1) & ((s.front < .5) if back else (s.front > .5)) & (s.arm < .5)
        v = sample(img, np.clip(uv, 0, 1)); m = v[..., 3] * inside * amt
        if wear: m = m * np.clip(1.2 - wear * (noise(s.S, 1.5, 3) * .5 + .6 + noise(s.S, 20, 4) * .4), 0, 1)
        return s.paint(m, v[..., :3], 1, .9, .3)

    # ---- surface
    def weave(s, name='cotton_jersey', scale=6, k=.5, tone=.3):
        t, n = fabric(name, 256); reps = int(scale); idx = (np.arange(s.S) * reps * 256 // s.S) % 256
        s.p.nrm = s.p.nrm + n[idx][:, idx] * k; s.p.col = np.clip(s.p.col * (1 + (t[idx][:, idx] - 1) * tone)[..., None], 0, 1); return s
    def creases(s, amt=1., seed=0, rumple=0.):
        """Folds where cloth gathers: elbows, waist, knees, and all over when slept in."""
        b = s.o.b; P = np.stack([s.x, s.y, s.z], -1)[::2, ::2] / b.u; arm = s.arm[::2, ::2]; leg = s.leg[::2, ::2]
        el = abs(b.J['foreArmL'][0]) / b.u; kn = b.J['shinL'][1] / b.u; hy = s.hy / b.u; ax = np.abs(P[..., 0])
        warp = noise3(P * 6, seed) * 2
        # rings around limbs, slanted
        ringA = np.sin(ax * 150 + warp * 2.5 + P[..., 1] * 40); ringL = np.sin(P[..., 1] * 130 + warp * 2.5 + P[..., 0] * 30)
        hang = np.sin(P[..., 0] * 70 + P[..., 2] * 50 + warp * 2 + P[..., 1] * 25)
        ga = np.exp(-((ax - el) / .09) ** 2) + .5 * np.exp(-((ax - el - .2) / .06) ** 2) + .5 * np.exp(-((ax - .22) / .06) ** 2)
        gl = np.exp(-((P[..., 1] - kn) / .1) ** 2) + .9 * np.exp(-((P[..., 1] - .14) / .08) ** 2) + .6 * np.exp(-((P[..., 1] - hy + .12) / .08) ** 2)
        gt = .35 + .8 * np.exp(-((P[..., 1] - hy - .08) / .1) ** 2)
        f = lambda r: (.5 - (r * .5 + .5) ** 2.2) * 1.2
        h = arm * f(ringA) * ga + leg * f(ringL) * gl + np.clip(1 - arm - leg, 0, 1) * f(hang) * gt
        h = h * amt
        if rumple:
            q = P * [1, 1.6, 1]; r = sum((1 - np.abs(noise3(q * fr + warp[..., None] * .3, seed + 10 + i)) * 2.2).clip(0, 1) ** 3 * g for i, (fr, g) in enumerate(((9, 1.), (17, .7), (31, .4))))
            h = h + (r - .3) * rumple * 1.1
        h = resize(h.astype(np.float32), s.S); h = blur(h, s.S / 400)
        s.h += h * 1.1; s.p.col = np.clip(s.p.col * (1 + np.clip(h, -1, 1)[..., None] * .035), 0, 1); return s
    def worn(s, amt=.5, seed=0, dust=None, stains=0):
        """Fading, grime toward hems and the odd stain."""
        n1, n2 = noise(s.S, s.S / 30, seed), noise(s.S, s.S / 200, seed + 1)
        s.p.col = np.clip(s.p.col * (1 + (n1 * .02 + n2 * .015)[..., None] * amt * 2), 0, 1)
        s.p.rough = np.clip(s.p.rough + n1 * .04 * amt, .05, 1)
        if dust is not None or amt > .5:
            d = ss(.45 * s.u, .05, s.y + n1 * .06) * (dust if dust is not None else amt * .5); s.p.col = over(s.p.col, hexc('#8a7a66') * s.rel(None, .6)[..., None], d * .6)
        r = np.random.default_rng(seed + 5); cand = np.argwhere((s.front > .5)[::8, ::8] & (s.torso > .5)[::8, ::8] & s.hits.cov[::8, ::8]) * 8
        for _ in range(stains if len(cand) else 0):
            i, j = cand[r.integers(len(cand))]; c = np.array([s.x[i, j], s.y[i, j], s.z[i, j]]); rad = r.uniform(.02, .06)
            d = np.sqrt((s.x - c[0]) ** 2 + (s.y - c[1]) ** 2 + (s.z - c[2]) ** 2) / rad + n1 * .25 + n2 * .08
            m = ss(1, .7, d) * .5 + np.exp(-((d - .95) / .08) ** 2) * .5
            s.p.col = s.p.col * (1 - m[..., None] * np.array([.1, .14, .2]) * r.uniform(.5, 1.))
        return s
    def sweat(s, amt=.6):
        b = s.o.b; sh = b.J['upperArmL']; n = noise(s.S, s.S / 40, 8) * .02
        d = np.sqrt((s.ax - sh[0] * .95) ** 2 + (s.y - sh[1] + .1) ** 2 + (s.z - sh[2]) ** 2)
        m = np.maximum(ss(.13, .09, d + n), ss(.1, .06, np.hypot(s.x, (s.y - s.ny + .16) * .7) + n) * (1 - s.front) * .8)
        s.p.col = s.p.col * (1 - .22 * amt * m[..., None]); return s
    def seam(s, mask, k=1.):
        s.h -= blur(mask.astype(np.float32), 1) * k; s.p.col = s.p.col * (1 - .25 * k * blur(mask.astype(np.float32), 1))[..., None]; return s
    def done(s):
        cov = s.hits.cov if s._h is not None else None
        s.p.nrm = s.p.nrm + bump(s.h, 1.5 * s.S / 1024 + .5)
        if cov is not None and cov.any():
            s.p.col = fill(s.p.col, cov); s.p.nrm = fill(s.p.nrm, cov); s.p.rough = fill(s.p.rough, cov)
        return s.p


def label(text, size=(512, 256), col='#222222', bg=None, font=None, draw=None, px=90):
    """An RGBA print. draw(d, w, h) may add shapes first."""
    im = Image.new('RGBA', size, bg or (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    if draw: draw(d, *size)
    if text:
        f = ImageFont.truetype(font or FONT, px); d.multiline_text((size[0] / 2, size[1] / 2), text, font=f, fill=col, anchor='mm', align='center')
    return np.asarray(im, np.float32) / 255
import glob as _g
FONT = next(iter(sorted(_g.glob('/usr/share/fonts/**/*Bold*.ttf', recursive=True)) + sorted(_g.glob('/usr/share/fonts/**/*.ttf', recursive=True))), None)


class Outfit:
    def __init__(s, b, name, skin, hero=True, seed=0):
        s.b, s.B, s.name, s.skin, s.hero, s.seed = b, b.B, name, skin, hero, seed
        s.parts, s.cloth, s.used = [], [], []; s.hidden = np.zeros(len(b.v), bool); s.bare = np.zeros(len(b.v), bool)
        s.S = 1024 if hero else 512; s.u = b.u; s.meta = {}
        tor = b.v[:NBODY][wsum(b.W[:NBODY], TORSO) > .8]; s.cz = (tor[:, 2].min() + tor[:, 2].max()) / 2
        s.layers = []; s.burn = 0.; s.q = 1.   # scales the triangle budget

    # ------------------------------------------------------------ fitted garments
    def wear(s, name, col=None, pick=None, kind='cloth', px=None, budget=None, inflate=0., warp=None, contrast=1., hide=True, tex=None, over_=True, cut=None, res=None, W=None, drop_small=0, by_uv=False):
        """pick: 'top' | 'bottom' | callable(info) -> bool per piece. info has c (centre), lo, hi, n, col, rank."""
        p = proxy(name); b = s.b; s.used.append(name)
        raw = fit(p, b.raw); Wp = np.maximum(carry(p, b.W), 0); Wp /= np.maximum(Wp.sum(1, keepdims=True), 1e-9)
        v = b.f(b.pose(raw, Wp)); T, U = p['T'], p['U']
        R = res or s.S; src = p['tex'].get('diffuse') if tex is None else tex
        img = load(src, R, 'RGB') if isinstance(src, str) else (src if src is not None else np.full((R, R, 3), .6, np.float32))
        if img.shape[0] != R: img = resize(img, R)
        img = img[..., :3].copy()
        nrm = None
        try:
            if 'normalmap' in p['tex']: nrm = load(p['tex']['normalmap'], R, 'RGB')[..., :2] * 2 - 1
            elif 'bumpmap' in p['tex'] or 'bump' in p['tex']: nrm = bump(blur(load(p['tex'].get('bumpmap') or p['tex']['bump'], R, 'L'), 1), 6)
        except OSError: nrm = None
        if 'aomap' in p['tex']: img *= .5 + .5 * load(p['tex']['aomap'], R, 'L')[..., None]
        keep = np.ones(len(T), bool)
        gl = islands(len(v), T)[T[:, 0]]; ul = islands(len(p['vt']), U)[U[:, 0]]
        if by_uv or len(np.unique(gl)) == 1: gl = ul
        tc = v[T].mean(1); tcol = sample(img, p['vt'][U].mean(1))
        if pick is not None or drop_small:
            for lab in ([gl] if len(np.unique(gl)) > 1 else [ul]):
                cnt = np.bincount(lab); rank = {l: i for i, l in enumerate(np.argsort(-cnt))}
                for l in np.unique(lab):
                    m = lab == l; q = v[T[m]].reshape(-1, 3); info = Info(c=q.mean(0), lo=q.min(0), hi=q.max(0), n=int(m.sum()), col=tcol[m].mean(0), rank=rank[l], id=int(l))
                    info.arm = float(wsum(Wp[T[m][:, 0]], ARMS + HANDS).mean()); info.uv = p['vt'][U[m]].mean((0, 1))
                    if drop_small and info.n < drop_small: keep[m] = False; continue
                    if pick == 'top': keep[m] &= info.c[1] > b.J['hips'][1] + .05 * b.u
                    elif pick == 'bottom': keep[m] &= info.c[1] <= b.J['hips'][1] + .05 * b.u
                    elif callable(pick): keep[m] &= bool(pick(info))
        if cut is not None: keep &= ~cut(tc)
        T, U, gl = T[keep], U[keep], gl[keep]
        n = vnorm(v, p['T'])
        if inflate: v = v + n * inflate * b.u
        if warp: v = warp(v.copy(), s); n = vnorm(v, p['T'])
        if W: Wp = W(v, Wp)
        if hide:
            d = p['delete']
            if len(d) and (pick is not None or cut is not None):
                dist, _ = cKDTree(v[np.unique(T)]).query(b.v[d]); d = d[dist < .06 * b.u]
            s.hidden[d] = True
        i, uv, t = split(T, U, p['vt'])
        part = Part(name, v[i], t, uv, Wp[i], n[i], img, kind, nrm, px=px or (1024 if s.hero else 512))
        part.piece = np.zeros(len(i), int); part.piece[t.ravel()] = np.repeat(gl, 3)
        c = Cloth(s, part, None); c.budget = int((budget or (6000 if s.hero else 2600)) * s.q); c.piece = part.piece
        if col is not None: c.dye(col, contrast=contrast)
        s.cloth.append(c); return c

    def piece(s, c, f):
        """Texel mask of the pieces of a garment for which f(info) holds."""
        m = np.zeros(len(c.p.v))
        for l in np.unique(c.piece):
            k = c.piece == l; q = c.p.v[k]; col = sample(c.src, c.p.uv[k][::7]).mean(0)
            if f(Info(c=q.mean(0), lo=q.min(0), hi=q.max(0), n=int(k.sum()), col=col, id=int(l), uv=c.p.uv[k].mean(0), arm=float(wsum(c.p.W[k], ARMS + HANDS).mean()))): m[k] = 1
        return c.attr(m)

    # ------------------------------------------------------------ grown garments
    def region(s, top=None, bottom=None, sleeve=None, neck=0.):
        """Test on body points. top/bottom in metres above the hips (for a 1.8 m figure); sleeve 0..1 along the arm."""
        b = s.b; J = b.J; u = b.u; x0, x1 = J['upperArmL'][0], J['handL'][0]
        def f(P, W):
            arm = wsum(W, ARMS + HANDS); m = np.ones(len(P), bool)
            if bottom is not None: m &= (P[:, 1] > J['hips'][1] + bottom * u) | (arm > .5)
            if top is not None: m &= P[:, 1] < J['hips'][1] + top * u
            else: m &= (P[:, 1] < J['neck'][1] + neck * u - .03 * u * ss(0, .08, P[:, 2] - J['neck'][2])) & (wsum(W, ['head']) < .1)
            lim = x0 + (x1 - x0) * sleeve if sleeve is not None else x0 - .01
            m &= ~((arm > .3) & (np.abs(P[:, 0]) > lim)) if sleeve is not None else arm < .35
            return m
        return f

    def shell(s, name, region, col, off=.012, loose=8, drape=0., kind='cloth', group='helper-tights', hide=True, flare=None, px=None, hem=True):
        b = s.b; T, _ = s.B.part(group) if group != 'body' else (s.B.T, None)
        if group == 'body': T = T[layout()['body']]
        c = b.v[T].mean(1); T = T[region(c, b.W[T].mean(1))]
        i, t = sub(T); v = b.v[i].copy(); A = adjacency(len(v), t); n = vnorm(v, t)
        be = border(t); rim = np.zeros(len(v), bool); rim[be.ravel()] = True
        o = (off(v) if callable(off) else np.full(len(v), off)) * b.u
        w = relax(v + n * o[:, None], A, loose, .5, rim)
        if len(be): w2 = relax(v + n * o[:, None], adjacency(len(v), be), 8, .5); w[rim] = w2[rim]
        if drape:
            tor = wsum(b.W[i], TORSO + ['thighL', 'thighR']) > .6; ang = np.arctan2(w[:, 0], w[:, 2] - s.cz); rad = np.hypot(w[:, 0], w[:, 2] - s.cz)
            nb = 32; bins = ((ang + np.pi) / (2 * np.pi) * nb).astype(int) % nb
            for k in range(nb):
                ii = np.where(tor & (bins == k))[0]; ii = ii[np.argsort(-w[ii, 1])]; mx = 0
                for q in ii:
                    if w[q, 1] > b.J['upperChest'][1] + .03: continue
                    mx = max(mx * .997, rad[q]); r2 = rad[q] + (mx - rad[q]) * drape; w[q, 0] = np.sin(ang[q]) * r2; w[q, 2] = s.cz + np.cos(ang[q]) * r2
            w = relax(w, A, 6, .5, rim)
        if flare: w = flare(w, s)
        d = ((w - v) * n).sum(1); w = w + n * np.maximum(o * .6 - d, 0)[:, None]; w = relax(w, A, 2, .4, rim)
        if hide: s.cover(v, t, .05)
        return s.sheet(name, w, t, b.W[i].copy(), col, kind, px, hem)

    def sheet(s, name, v, t, W, col, kind='cloth', px=None, hem=True, uv=None):
        """Turns a bare surface into paintable cloth, unwrapping it around the body."""
        b = s.b
        if uv is None:
            arm = wsum(W, ARMS + HANDS)[t].mean(1) > .5; leg = (wsum(W, LEGS + FEET)[t].mean(1) > .5) & (v[t].mean(1)[:, 1] < b.J['hips'][1] - .08 * b.u)
            side = v[t].mean(1)[:, 0] > 0; grp = np.where(arm, 1 + side, np.where(leg, 3 + side, 0))
            sh = b.J['upperArmL']; th = b.J['thighL']
            def ang(g, P):
                if g == 0: return np.arctan2(P[..., 0], P[..., 2] - s.cz), P[..., 1], .17 * b.u
                if g < 3: return np.arctan2(P[..., 2] - sh[2], -(P[..., 1] - sh[1])), np.abs(P[..., 0]), .06 * b.u
                return np.arctan2(-(np.abs(P[..., 0]) - th[0]), P[..., 2] - th[2]), P[..., 1], .09 * b.u
            # each group gets its own strip; triangles across the seam are split
            V, TT, UV, WW, o = [], [], [], [], 0; boxes = {}
            for g in range(5):
                tt = t[grp == g]
                if not len(tt): continue
                P = v[tt]; a, h, r = ang(g, P); a = np.where((np.ptp(a, 1) > np.pi)[:, None] & (a < 0), a + 2 * np.pi, a)
                q = np.stack([a * r, h], -1); boxes[g] = (tt, q)
            # lay strips out in rows
            ext = {g: (q.reshape(-1, 2).min(0), q.reshape(-1, 2).max(0)) for g, (tt, q) in boxes.items()}
            tot = sum((hi - lo)[0] for lo, hi in ext.values()); hmax = max((hi - lo)[1] for lo, hi in ext.values())
            rows = [[0], [1, 2, 3, 4]] if 0 in ext and len(ext) > 1 else [list(ext)]
            rw = [sum((ext[g][1] - ext[g][0])[0] + .03 for g in r if g in ext) for r in rows]; rh = [max([(ext[g][1] - ext[g][0])[1] for g in r if g in ext] or [0]) + .03 for r in rows]
            sc = 1 / max(max(rw), sum(rh)); y = .015
            for r, hh in zip(rows, rh):
                x = .015
                for g in r:
                    if g not in ext: continue
                    tt, q = boxes[g]; lo, hi = ext[g]; q2 = (q - lo + [x, y]) * sc; x += (hi - lo)[0] + .03
                    key = np.concatenate([tt.reshape(-1, 1), np.round(q2.reshape(-1, 2) * 20000)], 1); _, f, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
                    src = tt.ravel()[f]; V.append(src); UV.append(q2.reshape(-1, 2)[f]); TT.append(inv.reshape(-1, 3) + o); o += len(f)
                y += hh
            src = np.concatenate(V); n = vnorm(v, t)
            if hem:   # a turned edge gives the cloth thickness
                be = border(t)
                if len(be):
                    inner = v - n * .006 * b.u; k = len(src); e0, e1 = be[:, 0], be[:, 1]
                    # reuse the uv of the nearest split vertex
                    first = np.zeros(len(v), int); first[src] = np.arange(len(src)); alluv = np.concatenate(UV)
                    hv = np.concatenate([v[e0], v[e1], inner[e1], inner[e0]]); m = len(be); j = np.arange(m)
                    ht = np.concatenate([np.stack([j + m, j, j + 3 * m], 1), np.stack([j + m, j + 3 * m, j + 2 * m], 1)]) + k
                    hs = np.concatenate([e0, e1, e1, e0])
                    P = np.concatenate([v[src], hv]); N = np.concatenate([n[src], n[hs]]); UVf = np.concatenate([alluv, alluv[first[hs]]]); Wf = np.concatenate([W[src], W[hs]]); Tf = np.concatenate(TT + [ht])
                else: P, N, UVf, Wf, Tf = v[src], n[src], np.concatenate(UV), W[src], np.concatenate(TT)
            else: P, N, UVf, Wf, Tf = v[src], n[src], np.concatenate(UV), W[src], np.concatenate(TT)
        else: P, N, UVf, Wf, Tf = v, seamnorm(v, t), uv, W, t
        R = s.S if px is None or px > 300 else 512
        part = Part(name, P, Tf, UVf, Wf, N, np.full((R, R, 3), .6, np.float32), kind, px=px or (900 if s.hero else 400))
        c = Cloth(s, part, None); c.budget = 10 ** 9; c.piece = np.zeros(len(P), int); c.L = c.L + noise(R, R / 20, s.seed) * .015
        if col is not None: c.dye(col)
        s.cloth.append(c); return c

    def cover(s, v, t, margin=.05):
        """Hides skin well inside a garment."""
        i, w = scatter(v, t, 6000); P = interp(v, t, i, w); d, _ = cKDTree(P).query(s.b.v[:NBODY])
        be = border(t); rd = cKDTree(v[np.unique(be)]).query(s.b.v[:NBODY])[0] if len(be) else np.full(NBODY, 9.)
        s.hidden[:NBODY] |= (d < .05 * s.u) & (rd > margin * s.u)

    def skirt(s, name, col, top=.08, length=.5, flare=.08, folds=10, amp=.012, off=.015, kind='cloth', gap=0., stiff=.5, seg=48, rows=14, px=None, back=0., bell=1.2):
        """Cloth hung from the waist. length in metres below the top edge."""
        b = s.b; J = b.J; u = b.u; y0 = J['hips'][1] + top * u; y1 = y0 - length * u
        if not s.hero: seg, rows = seg * 2 // 3, rows * 2 // 3
        ti = s.B.groups['helper-tights']; body = b.v[ti][wsum(b.W[ti], ARMS + HANDS) < .3]
        extra = [c.p.v[wsum(c.p.W, ARMS + HANDS) < .3] for c in s.cloth]; body = np.concatenate([body] + extra)
        cz = s.cz; nb = 48; base_a = np.linspace(0, 2 * np.pi, nb, endpoint=False)
        ang = np.arctan2(body[:, 0], body[:, 2] - cz) % (2 * np.pi); rad = np.hypot(body[:, 0], body[:, 2] - cz)
        ts = np.linspace(0, 1, rows); prof = np.zeros((rows, nb))
        for r, t in enumerate(ts):
            y = max(y0 + (y1 - y0) * t, .3 * u); m = np.abs(body[:, 1] - y) < .03 * u
            if m.sum() < 8: m = np.zeros(len(body), bool); m[np.argsort(np.abs(body[:, 1] - y))[:60]] = True
            k = (ang[m] / (2 * np.pi) * nb).astype(int) % nb; np.maximum.at(prof[r], k, rad[m])
            ok = prof[r] > 0; prof[r] = np.interp(np.arange(nb), np.where(ok)[0], prof[r][ok], period=nb)
        prof = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(prof, 7, axis=1, mode='wrap'), 2, axis=1, mode='wrap')
        env = ndimage.gaussian_filter1d(np.maximum.accumulate(prof, 0), 1, axis=0, mode='nearest')
        ph = np.random.default_rng(s.seed + folds).uniform(0, 6, 3); closed = gap == 0
        a = np.linspace(gap, 2 * np.pi - gap, seg, endpoint=not closed); G = np.zeros((rows, seg, 3))
        for r, t in enumerate(ts):
            R = np.interp(a, base_a, env[r], period=2 * np.pi) + off * u * (.3 + .7 * ss(0, .2, t)) + flare * u * t ** bell
            f = amp * u * t * (np.sin(a * folds + ph[0]) * .6 + np.sin(a * round(folds * 1.7) + ph[1] + t) * .35 + np.sin(a * 3 + ph[2]) * .4)
            R = R + f + amp * u * .5 * t
            G[r] = np.stack([np.sin(a) * R, y0 + (y1 - y0) * t - back * u * t * np.maximum(-np.cos(a), 0) + f * .3, cz + np.cos(a) * R], 1)
        v, t, uv = grid(G, closed); t = outward(v, t, np.array([0, (y0 + y1) / 2, cz]))
        uv = uv * [1, min(1, length / (2 * np.pi * .2))] * .96 + .02
        W = s.hang(v, y0, stiff)
        c = s.sheet(name, v, t, W, col, kind, px, uv=uv); c.p.aux = np.clip((y0 - v[:, 1]) / max(y0 - y1, .1), 0, 1) * .5
        # inner face
        c.two = True; return c

    def hang(s, v, y0, stiff=.5):
        """Weights for hanging cloth: the front rides on the thighs and falls from the knees, the back stays nearer the hips."""
        b = s.b; u = b.u; W = np.zeros((len(v), NB), np.float32); hy = b.J['hips'][1]; kn = b.J['shinL'][1]
        fr = ss(-.1 * u, .08 * u, v[:, 2] - s.cz)
        down = ss(hy + .02 * u, hy - .22 * u, v[:, 1])
        leg = down * mix(.45, 1., fr) * (1 - stiff * .35)
        left = ss(-.1 * u, .1 * u, v[:, 0])
        low = ss(kn + .12 * u, kn - .12 * u, v[:, 1]) * mix(.5, .95, fr)
        W[:, 0] = 1 - leg; W[:, BI['thighL']] = leg * left * (1 - low); W[:, BI['thighR']] = leg * (1 - left) * (1 - low); W[:, BI['shinL']] = leg * left * low; W[:, BI['shinR']] = leg * (1 - left) * low
        return W

    # ------------------------------------------------------------ fitting layers together
    def surface(s, items=None):
        items = [c.p for c in s.cloth] if items is None else items
        V, T, o = [], [], 0
        for p in items: V.append(p.v); T.append(p.t + o); o += len(p.v)
        return BVH(np.concatenate(V), np.concatenate(T))

    def tuck(s, inner, outer, gap=.006, reach=.06):
        """Draws `inner` inside `outer` wherever outer covers it, and drops what is deeply hidden."""
        bvh = BVH(outer.p.v, outer.p.t); p = inner.p
        idx, inv = weld(p.v); V = p.v[idx]; N = p.n[idx]
        t, h, _ = bvh.cast(V + N * reach, -N, reach + gap)
        push = np.where(h >= 0, np.maximum(0, t - reach + gap), 0)
        # only where the outer layer really lies beneath
        A = adjacency(len(V), inv[p.t]); push = np.maximum(push, relax(push, A, 4, .5))
        p.v = p.v - N[inv] * push[inv][:, None]
        t2, h2, _ = bvh.cast(p.v - p.n * .002, p.n, reach + .02)
        hid = relax((h2 >= 0)[idx] * 1., A, 3, .5)[inv] > .97
        p.t = p.t[~hid[p.t].all(1)]

    def lift(s, outer, inner, gap=.008, reach=.05):
        """Pushes `outer` out over `inner`."""
        bvh = BVH(inner.p.v, inner.p.t); p = outer.p; idx, inv = weld(p.v); V = p.v[idx]; N = p.n[idx]
        t, h, _ = bvh.cast(V + N * reach, -N, reach + gap); push = np.where(h >= 0, np.maximum(0, reach - t + gap), 0)
        A = adjacency(len(V), inv[p.t]); push = np.maximum(push, relax(push, A, 6, .6)); p.v = p.v + N[inv] * push[inv][:, None]

    # ------------------------------------------------------------ trimmings
    def near_w(s, v, allow=None, k=8):
        ti = s.B.groups['helper-tights']
        if allow is not None: ti = ti[wsum(s.b.W[ti], allow) > .5]
        d, i = cKDTree(s.b.v[ti]).query(v, k=k); w = 1 / (d + .01); return (s.b.W[ti[i]] * w[..., None]).sum(1) / w.sum(1)[:, None]
    def add(s, name, g, col, kind='cloth', bone=None, W=None, rough=None, allow=None):
        v = g[0]; W = W if W is not None else rigid(len(v), bone) if bone else s.near_w(v, allow)
        p = solid(name, g, col, W, kind, rough); s.parts.append(p); return p
    def outer(s):
        ti, _ = s.B.part('helper-tights'); items = [(c.p.v, c.p.t) for c in s.cloth] + [(s.b.v, ti)]
        V, T, o = [], [], 0
        for v, t in items: V.append(v); T.append(t + o); o += len(v)
        return BVH(np.concatenate(V), np.concatenate(T))
    def torso_bvh(s):
        ti, _ = s.B.part('helper-tights'); items = [(c.p.v, c.p.t[(wsum(c.p.W, ARMS + HANDS)[c.p.t] < .5).all(1)]) for c in s.cloth] + [(s.b.v, ti[(wsum(s.b.W, ARMS + HANDS)[ti] < .5).all(1)])]
        V, T, o = [], [], 0
        for v, t in items: V.append(v); T.append(t + o); o += len(v)
        return BVH(np.concatenate(V), np.concatenate(T))
    def ring(s, y, n=48, bvh=None, pad=.004):
        bvh = bvh or s.torso_bvh(); a = np.linspace(0, 2 * np.pi, n, endpoint=False); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); c = np.array([0, y, s.cz])
        t, h, _ = bvh.cast(c + d * .6, -d, .6); r = np.where(h >= 0, .6 - t, .15); r = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(r, 3, mode='wrap'), 1, mode='wrap')
        return c + d * (r + pad)[:, None], d
    def frontz(s, x, y, bvh=None, back=False):
        bvh = bvh or s.torso_bvh(); x, y = np.broadcast_arrays(np.atleast_1d(x), np.atleast_1d(y)); sg = -1 if back else 1
        o = np.stack([x.ravel(), y.ravel(), np.full(x.size, sg * 1.)], 1); t, h, _ = bvh.cast(o, np.array([0, 0, -sg * 1.]), 2)
        return np.where(h >= 0, sg * (1 - t), s.cz + sg * .1).reshape(x.shape)

    def belt(s, col='#2a1e16', y=.07, h=.035, buckle='#b0a890'):
        bvh = s.torso_bvh(); y = s.b.J['hips'][1] + y * s.u; G = []
        for dy, pad in ((h / 2, -.01), (h / 2, .006), (-h / 2, .006), (-h / 2, -.01)): G.append(s.ring(y + dy * s.u, 48 if s.hero else 28, bvh, pad)[0])
        G = np.array(G); v, t, uv = grid(G, True); t = outward(v, t, np.array([0, y, s.cz])); s.add('belt', (v, t, uv), col, 'leather', allow=TORSO)
        if buckle: s.add('buckle', blob(G[1, 0] * .5 + G[2, 0] * .5 + [0, 0, .004], (.026 * s.u, h * .62 * s.u, .006), 12, 6, .4), buckle, 'metal', 'hips')
    def tie(s, col='#7a1e24', w=.04, L=.42, loose=0.):
        b = s.b; u = s.u; bvh = s.torso_bvh(); y0 = b.J['neck'][1] - (.035 + loose) * u; ys = np.linspace(y0, y0 - L * u, 14); t = np.linspace(0, 1, 14)
        hw = np.interp(t, [0, .08, .9, 1], [.012, .014, w, .002]) * u; z = ndimage.maximum_filter1d(s.frontz(0 * ys, ys, bvh), 3) + .008
        z = np.maximum.accumulate(z) * .5 + z * .5
        G = np.stack([np.stack([sx * hw, ys, z + (.004 if sx == 0 else 0)], 1) for sx in (-1, 0, 1)], 1)
        v, tt, uv = grid(G); tt = outward(v, tt, np.array([0, y0 - .2, s.cz])); s.add('tie', (v, tt, uv), col, 'satin', allow=TORSO)
        s.add('knot', blob([0, y0 + .005, z[0] + .004], (.017 * u, .018 * u, .012 * u), 10, 6, .7), col, 'satin', allow=TORSO)
    def bowtie(s, col='#141416'):
        b = s.b; u = s.u; y = b.J['neck'][1] - .03 * u; z = s.frontz(0, y)[0] + .012
        g = [blob([sg * .03 * u, y, z], (.03 * u, .022 * u, .008 * u), 10, 6, .6) for sg in (1, -1)] + [blob([0, y, z + .004], (.01 * u, .012 * u, .01 * u), 8, 6)]
        s.add('bowtie', merge(g), col, 'satin', 'upperChest')
    def buttons(s, col, y0, y1, n=5, x=0., r=.007, kind='gloss'):
        ys = s.b.J['hips'][1] + np.linspace(y0, y1, n) * s.u; xs = np.full(n, x * s.u); z = s.frontz(xs, ys)
        s.add('buttons', merge([blob([a, b_, c + .002], (r * s.u, r * s.u, .003), 8, 4) for a, b_, c in zip(xs, ys, z)]), col, kind, allow=TORSO)
    def necklace(s, col='#d8b050', drop=.12, r=.003, pendant=None):
        b = s.b; u = s.u; nk = b.J['neck']; bvh = s.torso_bvh(); a = np.linspace(0, 2 * np.pi, 40, endpoint=False); f = np.maximum(np.cos(a), 0)
        y = nk[1] - .01 * u - drop * u * f ** 2; rad = .068 * u + .01 * f
        x = np.sin(a) * rad; z = nk[2] + .01 + np.cos(a) * rad; zf = s.frontz(x, y, bvh) + .006; z = np.where(f > 0, np.maximum(z, zf), z)
        P = np.stack([x, y, ndimage.gaussian_filter1d(z, 1, mode='wrap')], 1); s.add('chain', tube(P, r * u, 5, closed=True), col, 'metal', allow=TORSO + ['neck'])
        if pendant: s.add('pendant', blob(P[0] + [0, -.015 * u, .004], (.012 * u, .016 * u, .005), 10, 6), pendant, 'metal', 'upperChest')
    def watch(s, side='L', col='#2a2420', face='#c8c8c8'):
        b = s.b; sg = 1 if side == 'L' else -1; c = b.J['hand' + side] - [sg * .025 * s.u, 0, 0]
        q = b.v[:NBODY][(np.abs(b.v[:NBODY, 0] - c[0]) < .01)]; ctr = (q.min(0) + q.max(0)) / 2; r = np.ptp(q, 0) / 2 + .003
        a = np.linspace(0, 2 * np.pi, 16, endpoint=False); P = np.stack([np.full(16, c[0]), ctr[1] + np.cos(a) * r[1], ctr[2] + np.sin(a) * r[2]], 1)
        s.add('strap', tube(P, .009 * s.u, 6, .35, (1, 0, 0), closed=True), col, 'leather', 'twist' + side)
        s.add('watch', blob([c[0], ctr[1] + r[1] + .004, ctr[2]], (.017 * s.u, .006, .017 * s.u), 12, 6, .6), face, 'metal', 'twist' + side)
    def collar(s, col, h=.035, open_=.25, kind='cloth', flare=.012):
        b = s.b; u = s.u; nk = b.J['neck']; y0 = nk[1] - .012 * u
        q = b.v[:NBODY][(np.abs(b.v[:NBODY, 1] - (nk[1] + .03 * u)) < .012) & (np.abs(b.v[:NBODY, 0]) < .1)]; rx = np.abs(q[:, 0]).max(); cz = (q[:, 2].min() + q[:, 2].max()) / 2; rz = np.ptp(q[:, 2]) / 2
        a = np.linspace(open_, 2 * np.pi - open_, 28); f = np.maximum(np.cos(a), 0)
        G = np.array([np.stack([np.sin(a) * (rx + o * u), y0 + dy * u - .025 * u * f ** 2, cz + np.cos(a) * (rz + o * u)], 1) for dy, o in ((h, .006 + flare), (h * .5, .008), (0, .012), (-.03, .04))])
        v, t, uv = grid(G); t = outward(v, t, np.array([0, y0, cz])); g = (v, np.concatenate([t, t[:, ::-1]]), uv)
        k = ss(y0, y0 + .04, v[:, 1]) * .5; W = rigid(len(v), None, neck=1) * k[:, None] + rigid(len(v), 'upperChest') * (1 - k)[:, None]
        p = s.add('collar', g, col, kind, W=W); p.n = norm(np.concatenate([vnorm(v, t)])); return p

    # ------------------------------------------------------------ finish
    def expose(s, *what):
        """Lets skin show on 'arms', 'forearms', 'legs', 'shins', 'chest', 'shoulders', 'feet', 'back'."""
        b = s.b; v = b.v; W = b.W; J = b.J
        for w in what:
            if w == 'arms': s.bare |= wsum(W, ARMS) > .3
            elif w == 'forearms': s.bare |= (wsum(W, both('foreArm', 'twist')) > .3) | ((wsum(W, ARMS) > .3) & (np.abs(v[:, 0]) > J['foreArmL'][0] - .1 * s.u))
            elif w == 'legs': s.bare |= (wsum(W, LEGS) > .5) & (v[:, 1] < J['hips'][1] - .12 * s.u)
            elif w == 'shins': s.bare |= (wsum(W, LEGS) > .5) & (v[:, 1] < J['shinL'][1] + .12 * s.u)
            elif w == 'feet': s.bare |= (wsum(W, FEET) > .3) | (v[:, 1] < J['footL'][1] + .08)
            elif w == 'chest': s.bare |= (v[:, 1] > J['upperChest'][1] - .02 * s.u) & (np.abs(v[:, 0]) < .13 * s.u) & (v[:, 2] > s.cz)
            elif w == 'shoulders': s.bare |= (v[:, 1] > J['upperChest'][1] + .0) & (wsum(W, ARMS + TORSO + ['neck']) > .5)
            elif w == 'upper': s.bare |= (v[:, 1] > J['chest'][1] + .06 * s.u)

    def build(s, burn=None):
        b, B = s.b, s.B; L = layout(); parts = []; burn = s.burn if burn is None else burn
        # keep the whole outfit within a budget
        cap = 13000 if s.hero else 5200 * s.q; want = sum(min(len(c.p.t), c.budget) for c in s.cloth)
        if want > cap:
            for c in s.cloth: c.budget = max(200, int(min(len(c.p.t), c.budget) * cap / want))
        for c in s.cloth:
            p = c.done(); p.reduce(c.budget, .03)
            if getattr(c, 'two', False):   # give hanging cloth an inside
                n = len(p.v); q = Part(p.name + '_in', p.v - p.n * .004, p.t[:, ::-1], p.uv, p.W, -p.n, kind=p.kind); q.share = p; q.ao = p.ao * .6; q.aux = p.aux; q.tint = p.tint; q.occl = False
                parts += [p, q]
            else: parts.append(p)
        parts += s.parts
        # skin: neck, hands and whatever is meant to show. Covered anatomy is never exported.
        T, U = B.T[L['body']], B.U[L['body']]
        J = b.J; v = b.v
        neck = (v[:, 1] > J['neck'][1] - .16 * s.u) & (np.abs(v[:, 0]) < .12 * s.u)
        # arms, lower legs and the top of the chest show wherever no garment covers them
        auto = ((wsum(b.W, ARMS) > .3) & (np.abs(v[:, 0]) > J['upperArmL'][0] + .06 * s.u)) | ((wsum(b.W, LEGS) > .5) & (v[:, 1] < J['shinL'][1] + .1 * s.u)) \
            | ((v[:, 1] > J['upperChest'][1] + .04 * s.u) & (np.abs(v[:, 0]) < .16 * s.u) & (v[:, 2] > s.cz))
        allowed = (wsum(b.W, HANDS) > .3) | (wsum(b.W, ['neck', 'head']) > .3) | neck | s.bare | auto | ((wsum(b.W, both('twist')) > .5))
        hid = s.hidden.copy()
        cl = [p for p in parts if p.occl and p.kind != 'skin']
        if cl:
            bvh = s.surface(cl); cand = np.where(allowed[:NBODY])[0]
            t, h, _ = bvh.cast(v[cand] - b.n[cand] * .01, b.n[cand], .09)
            cov = np.zeros(NBODY); cov[cand] = h >= 0; deep = relax(cov, B.A, 4, .5)
            hid[:NBODY] |= deep > .9
            hid[:NBODY] &= ~((deep < .5) & (wsum(b.W[:NBODY], HANDS) < .5) & allowed[:NBODY] & (cov < .5))
        vis = allowed[T].all(1) & ~hid[T].all(1)
        hv = np.zeros(len(v), bool); hv[L['rim']] = True; hid[L['rim']] = False
        T, U = T[vis], U[vis]
        if len(T):
            i, uv, t = split(T, U, B.vt); tex = s.skin
            if burn: tex = np.clip(tex * mix(np.ones(3), np.array([1.08, .7, .64]), burn), 0, 1)
            # pack the visible islands tightly: hands, and the rest
            lab = islands(len(i), t)[t[:, 0]]
            groups = {}
            for l in np.unique(lab):
                m = lab == l; hand = wsum(b.W[i[t[m][:, 0]]], HANDS).mean() > .5; groups.setdefault(l if m.sum() > 200 else -1, []).append(m)
            for g, ms in groups.items():
                m = np.any(ms, 0); ii, tt = sub(t[m]); src = i[ii]
                sk = Part('skin', v[src], tt, uv[ii], b.W[src], b.n[src], tex, 'skin', rough=.55)
                ext = np.ptp(uv[ii], 0).max(); sk.px = int(np.clip(ext * (1500 if s.hero else 700), 48, 512 if s.hero else 256))
                sk.lock = hv[src]; sk.aux = np.full(len(src), .8); sk.src = src
                hand = wsum(sk.W, HANDS).mean() > .5
                sk.reduce((1500 if hand else 2200) if s.hero else int((300 if hand else 600) * s.q), .03 if s.hero else .05)
                parts.append(sk)
        occlude(parts, [(v, B.T[L['head']])], .1 * s.u, 20 if s.hero else 12)
        for p in parts:
            if p.kind == 'skin': p.ao = .5 + .5 * p.ao
        return parts


class Info(dict):
    __getattr__ = dict.get
