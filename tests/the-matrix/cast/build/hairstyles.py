"""Hair styles for the cast."""
import numpy as np
from geo import *
from hair import scalp, HairMesh, grow, outward, cap
from skin import hairline

STYLES = {}
def style(f): STYLES[f.__name__] = f; return f


def tangent(d, N): return norm(d - N * (d * N).sum(-1, keepdims=True))


def body_collide(p, neck=0.062, sh=0.115):
    """Keep long hair out of the neck, shoulders and chest (template head space)."""
    p = p.copy(); x, y, z = p[:, 0], p[:, 1], p[:, 2]
    # neck cylinder
    r = np.hypot(x, z - 0.0); low = y < 0.2
    push = low & (r < neck); k = np.where(push, neck / np.maximum(r, 1e-4), 1); p[:, 0] *= k; p[:, 2] *= k
    # torso: elliptic cylinder below the shoulder line
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    top = sh - np.maximum(np.abs(x) - 0.06, 0) * 0.35
    ax, az = 0.21, 0.125; zc = 0.0
    e = np.sqrt((x / ax) ** 2 + ((z - zc) / az) ** 2)
    inside = (y < top + 0.01) & (e < 1.08)
    # push out mostly in z (front or back) so hair falls over chest or back
    zt = az * 1.1 * np.sqrt(np.maximum(1 - (x / (ax * 1.05)) ** 2, 0))
    blend = ss(top + 0.03, top - 0.03, y)
    sgn = np.where(z > zc + 0.01, 1, -1)
    need = np.maximum(zt - np.abs(z - zc), 0) * blend * (np.abs(x) < ax)
    p[:, 2] = z + sgn * need
    return p


def layers(hm, S, rng, spec, flow, length, vol, region=None, recede=0.0, low=0.0, K=6, grav=0.0, stiff=0.5, collide=None, curl=0.0, jitter=0.08, lift=0.002, hug=0.0, tip=0.55, post=None, tint=None):
    """spec: list of (count, tile, width, volume scale, length scale)."""
    allp = []
    for li, (count, tile, width, vs, ls) in enumerate(spec):
        P, N, f = S.roots(count, rng, recede, low, 0.0 if li else 0.004, region)
        if not len(P): continue
        L = (length(P) if callable(length) else np.full(len(P), length)) * ls * rng.uniform(0.8, 1.15, len(P))
        vf = (lambda s, p, vs=vs: vol(s, p) * vs)
        paths = grow(S, P, N, flow, L, K, lift, vf, grav, stiff, rng, jitter, 0.0035, collide, curl, hug)
        if post: paths = post(paths, rng)
        nr = outward(S, paths)
        for i in range(len(P)):
            w = width * rng.uniform(0.75, 1.25)
            prof = w * np.interp(np.linspace(0, 1, K), [0, 0.3, 1], [0.55, 1.0, tip])
            edge = 0.65 + 0.35 * ss(0, 0.012, f[i])
            t = tint(paths[i], rng) if tint else rng.random() * (li / max(1, len(spec) - 1))
            hm.add(paths[i], prof * edge, nr[i], tile, rng.random(), t, np.interp(np.linspace(0, 1, K), [0, 0.2, 1], [0.55, 1, 1]), 3 if width > 0.03 else 2, 0.15, 0.15 * li / max(1, len(spec) - 1), li)
        allp.append(paths)
    return np.concatenate(allp) if allp else np.zeros((0, K, 3))


def short_style(seed, flow, length, vol, count=1.0, recede=0.0, low=0.0, K=6, tiles=('dense', 'mid', 'clump', 'wispy'), width=0.022, grav=0.0, stiff=0.4, curl=0.0, jitter=0.08, capk=0.6, region=None, lift=0.002, hug=0.85, hm=None):
    S = scalp(); rng = np.random.default_rng(seed)
    if hm is None:
        hm = HairMesh(); cap(S, hm, lambda V: vol(0.5, V) * capk, recede, low, flow, where=region)
    c = lambda n: int(n * count)
    layers(hm, S, rng, [(c(170), tiles[0], width * 1.25, 0.6, 0.9), (c(170), tiles[1], width, 0.85, 1.0), (c(110), tiles[2], width * 0.9, 1.05, 1.0), (c(40), tiles[3], width, 1.15, 1.05)],
           flow, length, vol, region, recede, low, K, grav, stiff, None, curl, jitter, lift, hug)
    return hm


def topness(P): return ss(0.325, 0.38, P[:, 1])
def frontness(P): return ss(0.0, 0.1, P[:, 2])
def V3(x, y, z): return np.stack(np.broadcast_arrays(x, y, z), -1).astype(float)
def arc(s, a=0.25, b=0.8): return np.sin(np.pi * min(1.0, a + s * b))


def comb(top, side=(-0.8, -0.6), lift=0.0):
    """Generic flow: `top(x,y,z,s)` on the crown, (down, back) on the sides."""
    def flow(P, N, s):
        x, y, z = P.T; t = topness(P)[:, None]
        d = V3(x * 2, side[0], side[1])
        return tangent(lerp(d, top(x, y, z, s), t), N) + N * lift * t
    return flow


@style
def neo():
    """Short, pushed up and back, a little tousled, longer on top."""
    flow = comb(lambda x, y, z, s: V3(x * 3 + 0.15, 0.3 - 0.5 * s, -1.0), (-0.7, -0.8), 0.1)
    length = lambda P: 0.03 + 0.045 * topness(P) * (0.4 + 0.6 * frontness(P))
    vol = lambda s, P: (0.003 + 0.013 * topness(P) * (0.6 + 0.5 * frontness(P))) * arc(s, 0.3, 0.75)
    return short_style(1, flow, length, vol, 1.25, jitter=0.14, width=0.02, hug=0.7)


@style
def neo_loose():
    """Looser fringe falling forward and to one side."""
    flow = comb(lambda x, y, z, s: V3(0.55 + x * 2, -0.2 - 0.6 * s, lerp(-0.6, 1.0, ss(-0.07, 0.0, z))), (-1.0, -0.1))
    length = lambda P: 0.035 + 0.04 * topness(P)
    vol = lambda s, P: (0.004 + 0.011 * topness(P)) * arc(s)
    return short_style(2, flow, length, vol, 1.25, jitter=0.16, hug=0.6, grav=0.2)


@style
def slick():
    """Close, wet-look crop combed straight back."""
    def flow(P, N, s):
        x, y, z = P.T; t = topness(P)
        return tangent(V3(x * 2.5, lerp(-0.45, -0.05, t), -1.0), N)
    length = lambda P: 0.045 + 0.05 * topness(P)
    vol = lambda s, P: (0.003 + 0.005 * topness(P)) * (1 - 0.4 * s)
    return short_style(3, flow, length, vol, 1.2, K=7, tiles=('dense', 'dense', 'clump', 'mid'), jitter=0.03, width=0.02, capk=0.9, stiff=0.6, lift=0.0, hug=1.0)


def parted(seed, part=0.035, L=0.05, H=0.012, recede=0.004, back=0.6, count=1.1, jitter=0.05):
    flow = comb(lambda x, y, z, s: V3(np.where(x > part, 1.0, -1.0), 0.1, -back), (-0.7, -0.8))
    length = lambda P: 0.025 + L * topness(P)
    vol = lambda s, P: (0.003 + H * topness(P) * (0.7 + 0.5 * frontness(P))) * arc(s, 0.3, 0.75)
    return short_style(seed, flow, length, vol, count, recede=recede, jitter=jitter, stiff=0.5, tiles=('dense', 'dense', 'mid', 'wispy'), hug=0.9)


STYLES['agent'] = lambda: parted(4, recede=0.008, H=0.013)


@style
def crop():
    flow = comb(lambda x, y, z, s: V3(x * 3, 0.0, 0.8), (-1, -0.2))
    return short_style(5, flow, lambda P: 0.018 + 0.02 * topness(P), lambda s, P: 0.003 + 0.006 * topness(P), 1.0, K=4, tiles=('short', 'short', 'short', 'wispy'), width=0.02, jitter=0.2)
