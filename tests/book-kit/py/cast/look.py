"""Appearance of one person: materials and textures."""
import numpy as np
from .geo import *
from . import anatomy, gnm, topo
from .model import model

# sRGB albedo along the tone scale
TONE = [(0.0, '#e8c4b0'), (0.15, '#dcae94'), (0.3, '#c99878'), (0.45, '#b07e5e'), (0.6, '#8f5f43'), (0.75, '#6e4630'), (0.9, '#4e3123'), (1.0, '#3d261c')]
EYES = {'brown': '#5a3a22', 'dark': '#2e1d14', 'hazel': '#7a6234', 'amber': '#9a6a28', 'green': '#5d7048', 'blue': '#5a7896', 'grey': '#7c8488'}


def lin(c): c = np.asarray(c, float); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def srgb(c): c = np.clip(np.asarray(c, float), 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)
def color(c): return hexc(c) if isinstance(c, str) else srgb(c)   # -> sRGB


def tone(t, under=0.0):
    xs = [a for a, _ in TONE]; cs = np.array([hexc(c) for _, c in TONE])
    c = np.array([np.interp(t, xs, cs[:, i]) for i in range(3)])
    return np.clip(c * (1 + np.array([0.0, 0.03, -0.06]) * under), 0, 1)


def hair_color(r):
    h = r['hair']; return lerp(color(h['color']), hexc('#a8a49e'), h.get('grey', 0) * 0.8)


def eye_texture(c, n=256):
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n - 0.5; a = np.hypot(x, y) / 0.5 * 2.3
    ir = 0.42
    img = np.ones((n, n, 3)) * hexc('#d8cfc6') * (1 - 0.25 * ss(0.6, 1.4, a))[..., None]
    iris = c * (0.7 + 0.5 * ss(0.15, 0.35, a))[..., None] * (1 - 0.6 * ss(0.34, ir, a))[..., None]
    img = lerp(img, iris, ss(ir + 0.02, ir - 0.02, a)[..., None])
    return lerp(img, np.array([0.02, 0.02, 0.02]), ss(0.17, 0.14, a)[..., None])


def make(p, body, ctx):
    r = p.r; b = model(); H = gnm.head(); M = anatomy.masks()
    sk = tone(r['skin']['tone'], r['skin'].get('undertone', 0)); hc = hair_color(r)
    C = np.tile(sk, (b.n, 1))
    C = lerp(C, C * [0.95, 0.72, 0.72], M['lips'][:, None] * 0.8)
    C = lerp(C, hc, (M['brows'] * 0.75)[:, None])
    C = lerp(C, hc, (M['scalp'] * 0.8)[:, None])
    C[b.hm[H.g('mouth_sock')]] = [0.25, 0.08, 0.08]
    C[b.hm[H.g('teeth')]] = [0.85, 0.82, 0.75]; C[b.hm[H.g('gums', 'tongue')]] = [0.6, 0.3, 0.3]
    attrs = {'color': lin(C)}
    avg = r4(lin(sk), 3)
    ec = r['eyes']['color']; ec = EYES.get(ec, ec) if isinstance(ec, str) else ec
    key = r['eyes']['color'] if isinstance(r['eyes']['color'], str) and r['eyes']['color'] in EYES else 'x'
    et = ctx.shared(f'eye_{key}', lambda: eye_texture(color(ec)))
    skin = dict(family='skin', params=dict(color=[1, 1, 1], roughness=0.55, vertexColors=True, avg=avg), attrs=attrs, morphNormals=True)
    return dict(skin=avg, hair=r4(lin(hc), 3), head=skin, body={**skin, 'morphNormals': False},
                mouth=dict(family='standard', params=dict(color=[1, 1, 1], roughness=0.4, vertexColors=True), attrs=attrs, N=vnormals(p.V, b.B.T)),
                eyes=dict(family='eye', params=dict(color=[1, 1, 1], map=et, roughness=0.15)))
