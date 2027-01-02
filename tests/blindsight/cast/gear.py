"""Things particular people wear or carry."""
import numpy as np
from scipy import ndimage
from wear import *


def sensor_glove(c):
    F = c.F; J = F.J; s = F.s
    u = (c.ax - J['handL'][0]) / s; v = (c.z - J['handL'][2]) / s; top = c.N[:, 1] > 0.2
    c.panel(0.012 - u, '#23282c', rough=0.6, lift=0.002)
    c.panel(np.where(top, box(u, v, 0.05, 0.0, 0.022, 0.026, 0.006), -1), '#8a9096', rough=0.35, metal=0.7, lift=0.002)
    for f in ('idx', 'fing', 'ring', 'pinky'):
        fz = (J[f + 'L'][2] - J['handL'][2]) / s; fx = (J[f + 'tipL'][0] - J['handL'][0]) / s
        tr = np.where(top & (u > 0.06) & (u < fx - 0.01), inside(0.0012 - np.abs(v - fz * np.clip((u - 0.05) / 0.05, 0.5, 1)), 0.001), 0)
        c.fill(tr, '#4c7a58', rough=0.4, lift=0.0008)
        c.fill(inside(0.012 - (fx - u)), '#9aa0a6', rough=0.3, metal=0.8)


def glove_lights(F, col='#60ff90'):
    out = []
    for sd, g in (('L', 1), ('R', -1)):
        p = F.J['hand' + sd] + np.array([g * 0.05, 0.022, 0]) * F.s
        q = F.V[:mh.NB]; k = np.linalg.norm(q[:, [0, 2]] - p[[0, 2]], axis=1) < 0.01
        p[1] = q[k][:, 1].max() + 0.004
        out.append(Piece(attach(rbox(p, [0.006, 0.004, 0.012], 0.0015, 1), bone='hand' + sd), hexc(col) * 0.6, 'glow', density=0.3))
        w = F.J['hand' + sd] - [g * 0.01, 0, 0]
        q = q[np.abs(q[:, 0] - w[0]) < 0.008]; cy, cz = (q[:, 1].max() + q[:, 1].min()) / 2, (q[:, 2].max() + q[:, 2].min()) / 2
        a = np.linspace(0, 2 * np.pi, 16, endpoint=False); ry, rz = np.ptp(q[:, 1]) / 2 + 0.014, np.ptp(q[:, 2]) / 2 + 0.014
        ring = np.array([np.stack([0 * a + w[0] + o, cy + np.cos(a) * ry, cz + np.sin(a) * rz], 1) for o in (-0.012, 0.012)])
        out.append(Piece(attach(solidify(orient(grid(ring, True), np.array([w[0], cy, cz])), 0.004), bone='fa' + sd), '#3a4046', 'hard', 0.4, 0.5, density=0.4))
    return out


def cigarette(F):
    J = F.J; a = lerp(J['idxR'], J['idx2R'], 0.6); b = lerp(J['fingR'], J['fing2R'], 0.6); c = (a + b) / 2
    d = norm([-0.15, -1, 0.1])
    p0, p1, p2 = c - d * 0.03, c - d * 0.008, c + d * 0.045
    R = lambda g: attach(g, bone='idxR')
    return [Piece(R(tube([p0, p1], 0.004, 8)), '#b98a55', 'cloth', 0.7, density=2), Piece(R(tube([p1, p2], 0.004, 8)), '#e6e2da', 'cloth', 0.8, density=2),
            Piece(R(ellipsoid(p2, np.array([0.0042] * 3), 8, 5)), '#ff5a1a', 'glow', density=1)], dict(sockets={'ember': dict(bone='idxR', pos=r4(p2))}, props={'cigarette': 'ember'})


def visor(F, hd):
    k = hd.k; P = hd.neckP; c = hd.to(np.array([0, 0.30, 0.02])); y0 = F.J['eyeL'][1]
    a = np.linspace(-1.9, 1.9, 49)
    band = P[np.abs(P[:, 1] - y0) < 0.03 * k]; ang = np.arctan2(band[:, 0], band[:, 2] - c[2]); rad = np.hypot(band[:, 0], band[:, 2] - c[2])
    R = np.array([rad[np.abs(ang - q) < 0.12].max() for q in a])
    R = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(R, 7), 3) + 0.005 * k
    H = (0.021 - 0.013 * ss(0.7, 1.8, np.abs(a))) * k
    rows = np.linspace(-1, 1, 9)
    notch = 0.008 * k * np.exp(-(a / 0.18) ** 2)
    G_ = np.array([np.stack([np.sin(a) * (R - 0.004 * k * r * r), y0 + 0.002 + r * H + notch * max(-r, 0) - 0.004 * k * ss(0.3, 1, np.abs(a)) * (r < 0), c[2] + np.cos(a) * (R - 0.004 * k * r * r)], 1) for r in rows])
    g = solidify(orient(grid(G_), c), 0.003)
    rim = tube(G_[-1], 0.0018 * k, 6)
    return [Piece(attach(g, bone='head'), '#0b0b10', 'hard', 0.08, 0.6, density=0.3), Piece(attach(rim, bone='head'), '#5a1414', 'metal', 0.35, 0.8, density=0.3)]


def implant(F, hd, col, sg=1):
    import gnmh, lids
    N = vnormals(hd.W, lids.skin_tris()); H = gnmh.head()
    i = np.argmin(np.where(H.g('skin_exterior'), np.linalg.norm(H.V - [sg * 0.066, 0.318, 0.075], axis=1), 9)); p, n = hd.W[i], N[i]
    return [Piece(attach(tube([p - n * 0.004, p + n * 0.0015], [0.007, 0.006], 12), bone='head'), '#8c9298', 'metal', 0.35, 1, density=1),
            Piece(attach(tube([p, p + n * 0.0022], 0.0022, 8), bone='head'), hexc(col) * 0.7, 'glow', density=1)]
