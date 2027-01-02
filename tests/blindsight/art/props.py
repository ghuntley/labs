"""Fittings of Theseus, the growths of Rorschach, spacecraft and the furniture of Earth, modelled in Blender.
  blender -b --python props.py -- [ship|alien|craft|earth|clutter ...] [preview]
Models stand on y=0 and face +z."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
import numpy as np
import geo
from geo import hexc, norm
from kit import Model, export, SCALE
from pack import args
from scans import scan
from trees import broadleaf, crown, tuft, shrub

REG = {}
def model(group):
    def deco(f): REG.setdefault(group, []).append(f); return f
    return deco

WHITE, GREY, DARK, BLACK, STEEL, AMBER, CYAN, RED, ORANGE = '#c8ccd0', '#8a9098', '#3a3e44', '#1c1e22', '#a8acb2', '#ff9a40', '#50b8ff', '#ff3020', '#c86a28'
SCR = [(0, .5, .5, 1), (.5, .5, 1, 1), (0, 0, .5, .5), (.5, 0, 1, .5)]
def scr(i, full=False):
    u0, v0, u1, v1 = SCR[i % 4]
    return (u0, v0, u1, v1) if full else (u0 + .035, v0 + .178, u1 - .035, v1 - .035)


def ring(m, c, r, t, mat='steel', col=STEEL, seg=24, n=6, axis='y', a0=0, a1=2 * math.pi, flat=1.0):
    full = a1 - a0 > 6.28; a = np.linspace(a0, a1, seg + (0 if full else 1), endpoint=not full)
    P = {'y': np.c_[np.cos(a) * r, 0 * a, np.sin(a) * r], 'z': np.c_[np.cos(a) * r, np.sin(a) * r, 0 * a], 'x': np.c_[0 * a, np.cos(a) * r, np.sin(a) * r]}[axis]
    up = {'y': (0, 1, 0), 'z': (0, 0, 1), 'x': (1, 0, 0)}[axis]
    v, tr, u = geo.tube(P + np.asarray(c), t, n, closed=full, caps=not full, up=up, flat=flat)
    k = SCALE.get(mat, 1.0); m.raw((v, tr, u[:, ::-1] * [6.28 * t / k, (a1 - a0) * r / k]), mat, col, uv='keep')


def rbox(m, c, h, mat='gloss', col=WHITE, e=0.3, nu=16, nv=10, rot=(0, 0, 0)):
    """A soft rounded box."""
    v, t, u = geo.ellipsoid((0, 0, 0), (1, 1, 1), nu, nv)
    v = np.sign(v) * np.abs(v) ** e * np.asarray(h)
    m.raw((v, t, u), mat, col, c, rot)


def loft(m, secs, mat='hull', col=WHITE, n=16, e=1.0, caps=True, smooth=True, uvs=1.0):
    """A hull along z through sections (z, half width, half height, y)."""
    a = np.linspace(0, 2 * np.pi, n + 1); ca, sa = np.cos(a), np.sin(a)
    ca, sa = np.sign(ca) * np.abs(ca) ** e, np.sign(sa) * np.abs(sa) ** e
    P = np.array([[(w * ca[i], y + h * sa[i], z) for (z, w, h, y) in secs] for i in range(n + 1)])
    v, t, u = geo.grid(P)
    c = P.mean((0, 1)); t = geo.outward(v, t, c)
    k = SCALE.get(mat, 1.0) * uvs; L = abs(secs[-1][0] - secs[0][0]); per = 2 * np.pi * np.mean([(s[1] + s[2]) / 2 for s in secs])
    m.raw((v, t, u * [max(1, round(per / k)) if per > k else per / k, L / k]), mat, col, uv='keep', smooth=smooth)
    if caps:
        for j, s in ((0, secs[0]), (-1, secs[-1])):
            if s[1] <= 1e-4: continue
            cv = np.concatenate([[[0, s[3], s[0]]], P[:-1, j]]); i = np.arange(n); ct = np.stack([np.zeros(n, int), 1 + i, 1 + (i + 1) % n], 1)
            m.raw((cv, geo.outward(cv, ct, c), cv[:, :2] / k), mat, col, uv='keep', smooth=False)


def greebles(m, r, x0, x1, y0, y1, z, n=20, depth=0.08, cols=(GREY, DARK, STEEL), mats=('metal', 'steel', 'plain')):
    for _ in range(n):
        w, h = r.uniform(0.04, 0.25), r.uniform(0.03, 0.2); d = r.uniform(0.3, 1) * depth
        x, y = r.uniform(x0 + w / 2, max(x0 + w / 2, x1 - w / 2)), r.uniform(y0 + h / 2, max(y0 + h / 2, y1 - h / 2))
        m.box((x, y, z + d / 2), (w, h, d), mats[r.integers(len(mats))], cols[r.integers(len(cols))], -1 if d < 0.03 else 0)


def cable(m, pts, r=0.02, col=BLACK, n=10): m.tube(pts, r, 'plain', col, 5, n=n, caps=False)


def legs(m, w, d, h, t=0.04, col=DARK, mat='steel', inset=0.06):
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset)), (t, h, t), mat, col)


def rock(m, rad, seed, mat='rock', col='#ffffff', seg=14, lift=0.25):
    """A weathered boulder: a lumpy core sheared by a few fracture planes."""
    r = np.random.default_rng(seed)
    v, t, u = geo.ellipsoid((0, 0, 0), (1, 1, 1), seg + 6, seg * 2 // 3 + 4)
    d = 1 + 0.25 * geo.noise3(v * 1.1, seed) + 0.1 * geo.noise3(v * 3, seed + 1) + 0.04 * geo.noise3(v * 8, seed + 2)
    v = v * d[:, None]
    for _ in range(7):
        n = norm(r.normal(size=3)); k = r.uniform(0.6, 0.9); o = v @ n - k; v = v - np.maximum(o, 0)[:, None] * n * 0.85
    v = v * rad
    if lift is not None: v[:, 1] = np.maximum(v[:, 1], -rad[1] * 0.3) + rad[1] * lift
    g = np.clip(0.8 + 0.25 * (v[:, 1] / rad[1]) + 0.15 * geo.noise3(v / max(rad) * 4, seed), 0.5, 1.1)
    k = SCALE[mat] * 0.6; rr = (rad[0] + rad[2]) / 2
    m.raw((v, t, u * [max(1, round(2 * np.pi * rr / k)), np.pi * (rr + rad[1]) / 2 / k] + (seed * 0.37) % 1), mat, uv='keep', cols=np.clip(hexc(col) * g[:, None], 0, 1))


# ================================================================== Theseus
def coffin(m, closed):
    """An upright hibernation pod set against a bulkhead."""
    m.box((0, 1.25, -0.3), (1.3, 2.5, 0.3), 'hull', GREY, 0.03)
    m.box((0, 0.1, 0.1), (1.2, 0.2, 0.9), 'metal', DARK, 0.03); m.box((0, 2.42, 0.05), (1.2, 0.2, 0.8), 'metal', DARK, 0.03)
    # the shell
    prof = [(0, 0.2), (0.36, 0.24), (0.48, 0.5), (0.52, 1.3), (0.48, 2.0), (0.34, 2.28), (0, 2.32)]
    v, t, u = geo.lathe(prof, 24, sz=0.8)
    keep = v[t].mean(1)[:, 2] < 0.12; back = t[keep]
    m.raw((v + [0, 0, 0.1], back, u * [1.5, 1]), 'gloss', WHITE)
    m.raw((v * [0.94, 0.98, 0.94] + [0, 0.025, 0.1], back[:, ::-1], u * [4, 3]), 'padding', '#5a6470', uv='keep')
    m.box((0, 1.25, -0.12), (0.6, 1.7, 0.08), 'padding', '#6a7480', 0.03)
    for y in (0.8, 1.3, 1.75): m.box((0, y, -0.07), (0.7, 0.05, 0.03), 'plain', BLACK)
    for s in (-1, 1):
        m.tube([(s * 0.3, 0.25, 0.2), (s * 0.46, 0.6, 0.22), (s * 0.5, 1.3, 0.22), (s * 0.46, 2.0, 0.22), (s * 0.3, 2.28, 0.2)], 0.035, 'steel', STEEL, 6, n=12)
        m.tube([(s * 0.5, 0.5, 0.25), (s * 0.54, 1.3, 0.25), (s * 0.5, 2.0, 0.25)], 0.012, 'glow', '#40c0ff' if closed else '#ff8030', 4, n=8)
        cable(m, [(s * 0.2, 2.3, 0), (s * 0.35, 2.7, -0.1), (s * 0.3, 3.2, -0.3)], 0.03, '#2a3038')
        cable(m, [(s * 0.55, 0.3, -0.1), (s * 0.68, 0.9, 0.0), (s * 0.6, 1.6, -0.12)], 0.025, '#5a2a24')
    m.quad((0, 2.42, 0.455), 0.5, 0.14, 'screen', uv=scr(2 if closed else 1))
    front = t[~keep]
    if closed:
        m.raw((v + [0, 0, 0.1], front, u), 'glass', '#20303c')
        m.box((0, 1.25, 0.0), (0.5, 1.5, 0.1), 'glow', '#0c2a40')
        for y in (0.7, 1.9): m.tube([(-0.47, y, 0.22), (-0.25, y, 0.45), (0, y, 0.51), (0.25, y, 0.45), (0.47, y, 0.22)], 0.03, 'gloss', WHITE, 6, n=10)
    else:
        with m((0.5, 0, 0.22), (0, 105, 0)):
            with m((-0.5, 0, -0.22)):
                m.raw((v + [0, 0, 0.1], front, u), 'gloss', WHITE); m.raw((v * 0.97 + [0, 0.04, 0.1], front[:, ::-1], u), 'plain', '#4a525c')

@model('ship')
def pod(m): coffin(m, False)
@model('ship')
def podshut(m): coffin(m, True)


@model('ship')
def table(m):
    """The Commons table, its top a sheet of lit glass."""
    m.lathe([(0.7, 0), (0.7, 0.06), (0.3, 0.2), (0.22, 0.55), (0.6, 0.74), (0, 0.74)], (0, 0, 0), 'metal', DARK, 24)
    m.lathe([(0, 0.72), (1.15, 0.72), (1.25, 0.78), (1.25, 0.82), (1.15, 0.84), (0, 0.84)], (0, 0, 0), 'gloss', '#b8bcc2', 48)
    m.cyl((0, 0.84, 0), 1.08, 0.005, 'glass', '#101820', 48)
    ring(m, (0, 0.85, 0), 1.0, 0.008, 'glow', '#2a80c0', 48, 4); ring(m, (0, 0.85, 0), 0.45, 0.01, 'glow', '#3a90d0', 32, 4)
    ring(m, (0, 0.71, 0), 1.1, 0.015, 'glow', '#1a4a70', 40, 4)
    m.cyl((0, 0.84, 0), 0.2, 0.04, 'steel', STEEL, 20); m.cyl((0, 0.88, 0), 0.14, 0.01, 'glow', '#60c0ff', 20)
    for i in range(5):
        a = i * 72
        with m((0, 0, 0), (0, a, 0)): m.quad((0, 0.848, 0.78), 0.36, 0.22, 'screen', rot=(-90, 0, 0), uv=scr(i))

@model('ship')
def chair(m):
    m.lathe([(0.25, 0), (0.25, 0.03), (0.05, 0.08), (0.04, 0.38), (0.15, 0.42)], (0, 0, 0), 'steel', STEEL, 14)
    rbox(m, (0, 0.44, 0), (0.25, 0.04, 0.25), 'leather', '#4a5058', 0.4)
    rbox(m, (0, 0.78, -0.26), (0.23, 0.3, 0.04), 'leather', '#4a5058', 0.4, rot=(-10, 0, 0))
    m.tube([(0, 0.4, -0.1), (0, 0.45, -0.3), (0, 0.9, -0.34)], 0.025, 'steel', STEEL, 6, n=6)
    for s in (-1, 1): m.tube([(s * 0.2, 0.42, -0.1), (s * 0.28, 0.62, -0.1), (s * 0.28, 0.64, 0.15)], 0.018, 'steel', STEEL, 5, n=6)


@model('ship')
def console(m):
    m.box((0, 0.05, 0), (1.7, 0.1, 0.6), 'plain', BLACK)
    m.box((0, 0.45, -0.05), (1.8, 0.75, 0.6), 'hull', GREY, 0.02, uvs=0.5)
    m.prism([(-0.4, 0), (0.35, 0), (0.35, 0.45), (0.05, 0.45), (-0.4, 0.1)], 1.9, 'metal', '#9aa0a8', (0, 0.82, 0), (0, 90, 0), bev=0.01)
    m.quad((0, 1.105, 0.18), 1.6, 0.5, 'screen', rot=(-52, 0, 0), uv=(0, 0, 1.5, 0.5))
    m.box((0, 1.55, -0.25), (1.7, 0.6, 0.12), 'metal', DARK, 0.02)
    for i in range(2): m.quad((-0.42 + i * 0.84, 1.55, -0.185), 0.76, 0.5, 'screen', uv=scr(i * 2))
    m.box((0, 0.86, 0.41), (1.9, 0.03, 0.02), 'glow', '#2a70a0')
    for s in (-1, 1): m.box((s * 0.93, 0.5, 0), (0.06, 1.0, 0.7), 'metal', DARK, 0.01)

@model('ship')
def rack(m):
    """A bank of processors."""
    r = np.random.default_rng(2)
    m.box((0, 1.1, 0), (1.2, 2.2, 0.8), 'hull', '#6a7078', 0.02, uvs=0.6); m.box((0, 1.1, 0.4), (1.0, 1.95, 0.03), 'plain', BLACK)
    for i in range(12):
        y = 0.25 + i * 0.155
        m.box((0, y, 0.42), (0.92, 0.13, 0.04), 'metal', '#50565e' if i % 3 else '#70767e')
        for j in range(r.integers(2, 7)): m.box((-0.4 + j * 0.05, y, 0.443), (0.025, 0.02, 0.01), 'glow', ['#30c080', '#3080ff', '#ff8020'][r.choice(3, p=[.6, .3, .1])])
        if i % 4 == 1: m.quad((0.2, y, 0.443), 0.3, 0.1, 'screen', uv=scr(i))
        m.box((0.42, y, 0.45), (0.02, 0.1, 0.03), 'steel', STEEL)
    for k in range(4): cable(m, [(-0.4 + k * 0.1, 2.2, 0), (-0.4 + k * 0.1, 2.5, -0.1), (-0.3 + k * 0.1, 3.0, -0.3)], 0.025, ['#202226', '#3a2420', '#26303a', '#202226'][k], 6)
    for s in (-1, 1): m.box((s * 0.56, 1.1, 0.42), (0.08, 2.2, 0.08), 'metal', DARK)

@model('ship')
def galley(m):
    m.box((0, 0.45, 0), (2.6, 0.9, 0.7), 'wallpanel', '#b0b4b8', 0.01, uvs=0.5); m.box((0, 0.92, 0.03), (2.7, 0.05, 0.78), 'steel', '#b8bcc0', 0.01)
    m.box((0, 0.05, 0.3), (2.6, 0.1, 0.12), 'plain', BLACK)
    for i in range(4): m.box((-0.97 + i * 0.65, 0.5, 0.36), (0.6, 0.7, 0.02), 'gloss', '#a8aeb4'); m.box((-0.97 + i * 0.65, 0.78, 0.38), (0.3, 0.02, 0.03), 'steel', STEEL)
    m.box((0, 1.9, -0.15), (2.6, 0.7, 0.4), 'wallpanel', '#b0b4b8', 0.01, uvs=0.5); m.box((0, 1.54, -0.1), (2.4, 0.02, 0.08), 'glow', '#c0a080')
    m.box((0, 1.25, -0.33), (2.6, 0.6, 0.04), 'steel', '#80868c')
    # dispenser
    m.box((-0.7, 1.22, -0.15), (0.6, 0.55, 0.34), 'gloss', '#d0d4d8', 0.03); m.box((-0.7, 1.12, 0.02), (0.36, 0.3, 0.02), 'plain', BLACK)
    m.quad((-0.7, 1.4, 0.025), 0.4, 0.14, 'screen', uv=scr(1)); m.cyl((-0.7, 1.2, 0.06), 0.03, 0.08, 'steel', STEEL, 8)
    for i in range(5):  # squeeze bulbs
        m.lathe([(0, 0), (0.03, 0), (0.045, 0.06), (0.04, 0.13), (0.012, 0.18), (0.012, 0.22), (0, 0.22)], (0.3 + i * 0.16, 0.945, 0.05 + (i % 2) * 0.1), 'gloss', ['#c08040', '#6080a0', '#a0a0a0', '#80a060', '#a05050'][i], 10)
    m.box((0.9, 1.9, 0.06), (0.5, 0.3, 0.02), 'glass', '#202830')

@model('ship')
def medbed(m):
    m.box((0, 0.05, 0), (0.7, 0.1, 1.6), 'metal', DARK, 0.02); m.box((0, 0.4, 0), (0.4, 0.6, 0.8), 'gloss', WHITE, 0.04, taper=(0.8, 0.8))
    m.box((0, 0.74, 0), (0.85, 0.1, 2.1), 'gloss', WHITE, 0.03); rbox(m, (0, 0.83, 0), (0.38, 0.05, 1.0), 'leather', '#5a7a88', 0.35)
    rbox(m, (0, 0.9, -0.8), (0.22, 0.05, 0.14), 'linen', '#d8dce0', 0.5)
    # scanner arch
    ring(m, (0, 0.85, 0.2), 0.75, 0.09, 'gloss', WHITE, 20, 8, 'z', 0, math.pi, 1.6); ring(m, (0, 0.85, 0.2), 0.66, 0.015, 'glow', '#40c0ff', 20, 4, 'z', 0.1, math.pi - 0.1)
    for s in (-1, 1): m.box((s * 0.75, 0.45, 0.2), (0.18, 0.9, 0.3), 'gloss', '#b0b6bc', 0.03)
    m.cyl((0.7, 0, -0.9), 0.025, 1.6, 'steel', STEEL, 6)
    with m((0.7, 1.6, -0.9), (0, -40, 0)): m.box((0, 0, 0), (0.5, 0.36, 0.04), 'plain', BLACK); m.quad((0, 0, 0.022), 0.46, 0.32, 'screen', uv=scr(0))

@model('ship')
def biobench(m):
    m.box((0, 0.45, 0), (2.4, 0.9, 0.75), 'wallpanel', '#c0c6cc', 0.01, uvs=0.5); m.box((0, 0.92, 0), (2.5, 0.05, 0.85), 'gloss', '#30363c', 0.01)
    m.box((0, 1.5, -0.38), (2.4, 1.2, 0.06), 'hull', '#a0a8b0', uvs=0.5)
    m.box((0, 1.75, -0.22), (2.4, 0.04, 0.3), 'steel', STEEL); m.box((0, 1.72, -0.2), (2.2, 0.015, 0.05), 'glow', '#a0c0d0')
    scan(m, 'industrial_microscope', (-0.7, 0.945, 0.05), 20, 1.2)
    for i in range(8):
        x = -1.0 + i * 0.28; h = 0.14 + (i % 3) * 0.05
        m.cyl((x, 1.77, -0.22), 0.05, h, 'glass', '#8098a0', 10); m.cyl((x, 1.78, -0.22), 0.052, h * 0.5, 'glow', ['#1a6040', '#604010', '#1a4060'][i % 3], 10); m.cyl((x, 1.77 + h, -0.22), 0.055, 0.03, 'steel', STEEL, 10)
    m.quad((0.5, 1.35, -0.345), 0.8, 0.5, 'screen', uv=scr(2))
    scan(m, 'medical_box', (0.6, 0.945, 0.15), -10)
    m.lathe([(0, 0), (0.2, 0), (0.2, 0.2), (0.15, 0.28), (0, 0.3)], (0.05, 0.945, -0.1), 'gloss', WHITE, 16)

@model('ship')
def tank(m):
    """A specimen cylinder."""
    m.lathe([(0, 0), (0.5, 0), (0.5, 0.3), (0.42, 0.4), (0, 0.4)], (0, 0, 0), 'metal', GREY, 24)
    m.lathe([(0, 2.0), (0.42, 2.0), (0.5, 2.1), (0.5, 2.35), (0, 2.4)], (0, 0, 0), 'metal', GREY, 24)
    m.cyl((0, 0.4, 0), 0.3, 1.6, 'glow', '#0e3a34', 20)
    for i in range(4):
        a = i * 1.5708 + 0.78; m.cyl((math.cos(a) * 0.42, 0.4, math.sin(a) * 0.42), 0.03, 1.6, 'steel', STEEL, 6)
    for y in (0.42, 1.98): ring(m, (0, y, 0), 0.4, 0.02, 'glow', '#30c0a0', 24, 4)
    m.ball((0, 1.2, 0.25), (0.15, 0.3, 0.1), 'flesh', '#a08078', 10, bump=0.3, seed=3)


def tentshape(m, col, glow, seed=0):
    """An inflatable habitat blister."""
    v, t, u = geo.ellipsoid((0, 0, 0), (1.5, 1.25, 1.5), 32, 16)
    a = np.arctan2(v[:, 0], v[:, 2]); k = 1 + 0.04 * np.cos(a * 8) + 0.02 * geo.noise3(v * 1.5, seed)
    v = v * k[:, None]; v[:, 1] = np.maximum(v[:, 1], -0.5) + 0.5
    m.raw((v, t, u * [6, 3]), 'padding', col, uv='keep')
    for i in range(8):
        b = (i + 0.5) / 8 * 2 * math.pi; pts = [(math.sin(b) * 1.47 * math.cos(e), 0.5 + 1.22 * math.sin(e), math.cos(b) * 1.47 * math.cos(e)) for e in np.linspace(-0.4, 1.5, 10)]
        m.tube(pts, 0.025, 'plain', '#3a3e44', 4, caps=False)
    ring(m, (0, 0.08, 0), 1.38, 0.08, 'plain', '#2a2e34', 32, 6)
    with m((0, 0.75, 1.38), (90, 0, 0)):
        m.cyl((0, -0.1, 0), 0.55, 0.2, 'metal', GREY, 24); m.cyl((0, 0.1, 0), 0.45, 0.02, 'glow', glow, 24)
        ring(m, (0, 0.11, 0), 0.5, 0.05, 'steel', STEEL, 24, 6)
        m.box((0, 0.125, 0), (0.9, 0.01, 0.03), 'plain', BLACK)
    m.cyl((0, 1.68, 0), 0.2, 0.12, 'metal', DARK, 12)

@model('ship')
def tent(m): tentshape(m, '#b8b0a0', '#806040', 1)
@model('ship')
def tent2(m): tentshape(m, '#8a949e', '#30506a', 2)


@model('ship')
def hatch(m):
    """A round pressure door set in a wall at z=0."""
    with m((0, 1.3, 0), (90, 0, 0)):
        m.lathe([(1.35, 0), (1.35, 0.12), (1.2, 0.25), (1.05, 0.25), (1.0, 0.15), (0, 0.15)], (0, 0, 0), 'metal', GREY, 32)
        m.lathe([(0.95, 0.15), (0.9, 0.22), (0.4, 0.28), (0, 0.3)], (0, 0, 0), 'hull', '#a0a4aa', 32)
        ring(m, (0, 0.26, 0), 1.12, 0.03, 'glow', '#c06020', 32, 4)
        for i in range(8):
            with m((0, 0, 0), (0, i * 45, 0)): m.box((0, 0.28, 0.65), (0.1, 0.06, 0.5), 'metal', DARK); m.cyl((0, 0.25, 1.12 + 0.1), 0.04, 0.03, 'steel', STEEL, 6)
        m.cyl((0, 0.28, 0), 0.25, 0.08, 'steel', STEEL, 16); m.cyl((0, 0.36, 0), 0.12, 0.02, 'glow', '#ff4020', 12)
    m.box((1.6, 1.4, 0.05), (0.3, 0.4, 0.1), 'metal', DARK); m.quad((1.6, 1.4, 0.102), 0.24, 0.3, 'screen', uv=scr(3, True))

@model('ship')
def bulkhead(m):
    """An open octagonal frame between compartments, 3.4 m wide."""
    o = [(-1.7, 0), (-1.7, 2.2), (-1.0, 3.0), (1.0, 3.0), (1.7, 2.2), (1.7, 0)]
    i = [(-1.25, 0), (-1.25, 2.0), (-0.8, 2.55), (0.8, 2.55), (1.25, 2.0), (1.25, 0)]
    for k in range(5): m.prism([o[k], o[k + 1], i[k + 1], i[k]], 0.4, 'hull', '#7a8088', bev=0.02)
    for k in range(5):
        a, b = np.array(i[k]), np.array(i[k + 1]); d = b - a; L = np.linalg.norm(d); c = (a + b) / 2; ang = math.degrees(math.atan2(d[1], d[0]))
        m.box((c[0], c[1], 0), (L, 0.08, 0.5), 'metal', DARK, rot=(0, 0, ang)); m.box((c[0], c[1], 0), (L * 0.7, 0.1, 0.06), 'glow', '#3a6a90', rot=(0, 0, ang))
        for z in (-0.21, 0.21):
            cc = (c + (np.array(o[k]) + np.array(o[k + 1])) / 2) / 2
            m.box((cc[0], cc[1], z), (L * 0.5, 0.12, 0.03), 'plain', ORANGE if k % 2 else DARK, rot=(0, 0, ang))
    m.box((0, 0.02, 0), (2.5, 0.04, 0.5), 'tread', GREY)

@model('ship')
def spine(m):
    """Four metres of the extensible spine: a corrugated tube with ladders, rails and portholes."""
    R, cy = 1.75, 1.35
    a = np.linspace(-0.75, math.pi + 0.75, 33); z = np.linspace(-2, 2, 33)
    A, Z = np.meshgrid(a, z, indexing='ij'); rr = R + 0.05 * np.sin(Z * math.pi * 4)
    P = np.stack([np.cos(A) * rr, cy + np.sin(A) * rr, Z], -1)
    v, t, u = geo.grid(P); t = geo.outward(v, t, (0, cy, 0))[:, ::-1]
    m.raw((v, t, np.stack([u[:, 0] * 4, u[:, 1] * 2], 1)), 'bellows', '#8a8e94', uv='keep')
    ring(m, (0, cy, 2), R - 0.05, 0.1, 'metal', '#5a6068', 28, 6, 'z', -0.75, math.pi + 0.75, 1.5)
    m.box((0, -0.05, 0), (2.4, 0.1, 4), 'deck', '#8a8e94', -1)
    for s in (-1, 1):
        m.box((s * 1.2, 0.05, 0), (0.12, 0.14, 4), 'metal', DARK); m.box((s * 1.13, 0.08, 0), (0.02, 0.03, 3.6), 'glow', '#2a5a80')
        m.tube([(s * 1.5, 1.25, -2), (s * 1.5, 1.25, 2)], 0.03, 'steel', '#c8a040', 6, caps=False)
        for zz in (-1.2, 1.2): m.tube([(s * 1.5, 1.25, zz), (s * 1.75, 1.25, zz)], 0.02, 'steel', STEEL, 5)
        for k, (ang, rad, c) in enumerate(((0.75, 0.07, '#70767e'), (0.9, 0.05, '#8a5a40'), (1.02, 0.04, '#30343a'))):
            x, y = s * math.cos(ang) * (R - 0.12), cy + math.sin(ang) * (R - 0.12)
            m.tube([(x, y, -2), (x, y, 2)], rad, 'steel' if k < 2 else 'plain', c, 8, caps=False)
        with m((s * 1.68, 1.75, 0), (0, 0, s * 90)):
            m.cyl((0, -0.1, 0), 0.36, 0.2, 'metal', GREY, 20); m.cyl((0, 0.1, 0), 0.26, 0.01, 'glass', '#101820', 20); ring(m, (0, 0.11, 0), 0.3, 0.04, 'steel', STEEL, 20, 5)
    # ladder overhead
    for s in (-1, 1): m.tube([(s * 0.25, cy + R - 0.2, -2), (s * 0.25, cy + R - 0.2, 2)], 0.025, 'steel', STEEL, 5, caps=False)
    for k in range(10): m.tube([(-0.25, cy + R - 0.2, -1.8 + k * 0.4), (0.25, cy + R - 0.2, -1.8 + k * 0.4)], 0.018, 'steel', STEEL, 4, caps=False)
    m.box((0, cy + R - 0.06, 0), (0.3, 0.05, 1.2), 'glow', '#8090a0')
    m.bake = dict(ground=False, dist=1.0)

@model('ship')
def bundle(m):
    """Sixteen metres of the spinal nerves that run down the axis of the drum."""
    r = np.random.default_rng(5); L = 8
    m.tube([(0, 0, -L), (0, 0, L)], 0.45, 'greeble', '#9098a0', 16, caps=False)
    for i in range(14):
        a = i / 14 * 6.283; rad = r.uniform(0.05, 0.14); d = 0.55 + rad + r.uniform(0, 0.15); tw = r.uniform(-0.6, 0.6)
        pts = [(math.cos(a + tw * z / L) * d, math.sin(a + tw * z / L) * d, z) for z in np.linspace(-L, L, 9)]
        mat, c = [('steel', '#90969c'), ('plain', '#24282e'), ('steel', '#a07050'), ('plain', '#3a4450'), ('gloss', '#b0b4b8')][i % 5]
        m.tube(pts, rad, mat, c, 7, caps=False)
    for i in range(3):
        a = i * 2.09 + 0.3; m.tube([(math.cos(a + z * 0.08) * 0.95, math.sin(a + z * 0.08) * 0.95, z) for z in np.linspace(-L, L, 12)], 0.02, 'glow', '#2a78b0', 4, caps=False)
    for z in range(-6, 7, 3):
        ring(m, (0, 0, z), 0.95, 0.08, 'metal', '#6a7078', 20, 6, 'z', flat=1.8)
        for k in range(4):
            with m((0, 0, z), (0, 0, k * 90 + z * 10)): m.box((0, 1.05, 0), (0.3, 0.25, 0.5), 'hull', GREY, uvs=0.4)
    m.bake = dict(ground=False, dist=0.8, rays=6)

@model('ship')
def drumrib(m):
    """One hoop of the drum, centred on its axis."""
    ring(m, (0, 0, 0), 7.9, 0.16, 'metal', '#6a7078', 72, 6, 'z', flat=2.0)
    ring(m, (0, 0, 0), 7.72, 0.03, 'glow', '#6a8090', 72, 4, 'z')
    m.bake = dict(ground=False, rays=2)

@model('ship')
def stairs(m):
    """A stairway to nowhere, rising toward the weightless core."""
    n = 14
    for i in range(n):
        y, z = 0.3 + i * 0.32, -i * 0.26
        m.box((0, y, z), (0.9, 0.04, 0.28), 'tread', GREY)
    for s in (-1, 1):
        m.tube([(s * 0.47, 0.1, 0.15), (s * 0.47, 0.3 + n * 0.32, -n * 0.26)], 0.05, 'metal', DARK, 6)
        m.tube([(s * 0.47, 1.1, 0.1), (s * 0.47, 1.2 + n * 0.32, -n * 0.26)], 0.025, 'steel', '#c8a040', 5)
        for i in range(0, n, 4): m.tube([(s * 0.47, 0.3 + i * 0.32, -i * 0.26), (s * 0.47, 1.2 + i * 0.32, -i * 0.26)], 0.02, 'steel', STEEL, 4)
    m.box((0, 0.3 + n * 0.32, -n * 0.26 - 0.3), (1.0, 0.06, 0.9), 'tread', GREY); m.box((0, 0.26 + n * 0.32, -n * 0.26 - 0.3), (0.8, 0.02, 0.7), 'glow', '#30506a')

@model('ship')
def fab(m):
    """The primary fabrication port."""
    r = np.random.default_rng(9)
    m.box((0, 1.8, -0.6), (5.0, 3.6, 1.2), 'hull', '#70767e', 0.05)
    m.box((0, 1.5, 0.0), (2.6, 2.2, 0.1), 'plain', '#0a0a0c')
    for s in (-1, 1):
        m.box((s * 1.45, 1.5, 0.2), (0.35, 2.7, 0.6), 'metal', '#5a6068', 0.03)
        for k in range(6): m.box((s * 1.45, 0.5 + k * 0.4, 0.51), (0.3, 0.15, 0.02), 'plain', ORANGE, rot=(0, 0, 30))
        m.box((s * 2.1, 1.6, 0.02), (0.7, 2.6, 0.1), 'greeble', '#a0a4a8')
        m.tube([(s * 2.1, 3.0, 0.1), (s * 2.1, 3.5, 0.4), (s * 1.0, 3.7, 0.5)], 0.12, 'steel', '#8a7a68', 10, n=8)
    m.box((0, 2.85, 0.2), (3.3, 0.4, 0.6), 'metal', '#5a6068', 0.03); m.box((0, 2.62, 0.3), (2.4, 0.05, 0.2), 'glow', '#ff7020')
    for k in range(5): m.box((0, 0.7 + k * 0.4, 0.06), (2.3, 0.04, 0.02), 'glow', '#602008')
    m.box((0, 0.2, 0.9), (2.6, 0.4, 1.6), 'tread', '#70767e', 0.02)
    for k in range(7): m.cyl((-1.2, 0.44, 0.3 + k * 0.22), 0.05, 2.4, 'steel', STEEL, 8, rot=(0, 0, -90))
    # manipulator
    pts = [(0.8, 2.7, 0.5), (1.0, 2.2, 1.3), (0.4, 1.5, 1.5)]
    for p in pts: m.ball(p, 0.14, 'metal', DARK, 10)
    m.tube(pts[:2], 0.08, 'gloss', ORANGE, 8); m.tube(pts[1:], 0.06, 'gloss', ORANGE, 8); m.cyl((0.4, 1.25, 1.5), 0.02, 0.2, 'glow', '#ffb060', 6, r2=0.06)
    m.quad((-2.1, 1.5, 0.08), 0.5, 0.5, 'screen', uv=scr(1, True))

@model('ship')
def lockers(m):
    m.box((0, 1.0, 0), (2.0, 2.0, 0.55), 'metal', '#6a7078', 0.01)
    for i in range(4):
        x = -0.75 + i * 0.5; m.box((x, 1.02, 0.28), (0.46, 1.85, 0.03), 'hull', '#9aa0a8', uvs=0.4)
        m.box((x + 0.15, 1.05, 0.31), (0.03, 0.18, 0.03), 'steel', STEEL); m.box((x, 1.75, 0.3), (0.2, 0.03, 0.01), 'glow', '#30a070' if i != 2 else '#c06020')

@model('ship')
def pipes(m):
    """A four-metre run of conduit against a wall."""
    for i, (y, rad, c) in enumerate(((0.2, 0.12, '#80868c'), (0.5, 0.08, '#a07858'), (0.72, 0.08, '#60666e'), (0.95, 0.14, '#9aa0a6'))):
        m.tube([(-2, y, 0.2), (2, y, 0.2)], rad, 'steel', c, 10, caps=False)
        for x in (-1.0 + i * 0.3, 0.9 - i * 0.2): m.tube([(x, y, 0.2), (x + 0.08, y, 0.2)], rad * 1.3, 'metal', DARK, 10)
    for x in (-1.7, 1.7): m.box((x, 0.6, 0.12), (0.08, 1.2, 0.3), 'metal', DARK)
    ring(m, (0.2, 0.5, 0.42), 0.12, 0.015, 'gloss', '#a02a20', 12, 4, 'z'); m.tube([(0.2, 0.5, 0.2), (0.2, 0.5, 0.42)], 0.02, 'steel', STEEL, 5)

@model('ship')
def machine(m):
    r = np.random.default_rng(4)
    m.box((0, 1.3, 0), (2.0, 2.6, 1.0), 'greeble', '#a0a4aa'); m.box((0, 0.1, 0), (2.2, 0.2, 1.2), 'metal', DARK); m.box((0, 2.65, 0), (2.2, 0.15, 1.2), 'metal', DARK)
    for s in (-1, 1): m.box((s * 1.0, 1.3, 0.5), (0.12, 2.6, 0.12), 'metal', GREY); m.cyl((s * 0.6, 0.2, 0.65), 0.2, 2.2, 'steel', '#90969c', 14)
    greebles(m, r, -0.35, 0.35, 0.4, 2.4, 0.5, 14, 0.15)
    m.box((0, 1.5, 0.66), (0.5, 0.06, 0.02), 'glow', '#ff8030')
    m.tube([(0, 2.7, 0), (0, 4.5, 0)], 0.25, 'steel', '#70767c', 12, caps=False)

@model('ship')
def couch(m):
    """An acceleration couch."""
    m.box((0, 0.2, 0), (0.4, 0.4, 0.5), 'metal', DARK, 0.03)
    rbox(m, (0, 0.45, 0.02), (0.28, 0.07, 0.3), 'leather', '#3e444c', 0.4)
    with m((0, 0.5, -0.28), (-14, 0, 0)):
        rbox(m, (0, 0.4, 0), (0.28, 0.42, 0.07), 'leather', '#3e444c', 0.4); rbox(m, (0, 0.92, 0.02), (0.16, 0.12, 0.07), 'leather', '#3e444c', 0.5)
        m.box((0, 0.45, -0.08), (0.6, 1.0, 0.05), 'gloss', '#8a9098', 0.02)
        for s in (-1, 1): m.box((s * 0.12, 0.5, 0.075), (0.05, 0.6, 0.01), 'plain', ORANGE)
    for s in (-1, 1): m.box((s * 0.33, 0.65, 0), (0.08, 0.06, 0.45), 'gloss', '#8a9098', 0.02); m.box((s * 0.33, 0.55, -0.1), (0.04, 0.2, 0.06), 'metal', DARK)

@model('ship')
def keypad(m):
    m.cyl((0, 0, 0), 0.06, 1.1, 'steel', STEEL, 8); m.cyl((0, 0, 0), 0.2, 0.05, 'metal', DARK, 12)
    with m((0, 1.15, 0), (-40, 0, 0)): m.box((0, 0, 0), (0.5, 0.36, 0.05), 'metal', DARK, 0.01); m.quad((0, 0, 0.027), 0.44, 0.3, 'screen', uv=scr(0))

@model('ship')
def wallscreen(m):
    m.box((0, 0, 0.04), (1.6, 1.0, 0.08), 'metal', DARK, 0.01); m.quad((0, 0, 0.082), 1.5, 0.9, 'screen', uv=scr(2)); m.bake = dict(ground=False)

@model('ship')
def lightbar(m):
    m.box((0, 0, 0), (0.3, 0.08, 1.6), 'metal', DARK); m.box((0, -0.045, 0), (0.2, 0.02, 1.5), 'glow', '#a0a8b0'); m.bake = dict(ground=False)

@model('ship')
def crate(m):
    m.box((0, 0.4, 0), (1.0, 0.8, 0.7), 'hull', '#8a8e80', 0.04, uvs=0.4)
    for s in (-1, 1):
        m.box((s * 0.35, 0.4, 0), (0.08, 0.83, 0.73), 'metal', DARK); m.box((s * 0.51, 0.5, 0), (0.03, 0.05, 0.25), 'steel', STEEL)
    m.box((0, 0.55, 0.355), (0.3, 0.12, 0.01), 'plain', ORANGE)

@model('ship')
def stool(m):
    m.lathe([(0.2, 0), (0.2, 0.03), (0.04, 0.06), (0.04, 0.42), (0.2, 0.44)], (0, 0, 0), 'steel', STEEL, 14); m.lathe([(0, 0.43), (0.22, 0.43), (0.23, 0.47), (0.2, 0.5), (0, 0.5)], (0, 0, 0), 'leather', '#4a5058', 16)

@model('ship')
def strut(m):
    """A bracing truss, eight metres tall."""
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * 0.3, 4, sz * 0.3), (0.08, 8, 0.08), 'metal', '#6a7078')
    for i in range(10):
        y = i * 0.8
        for k in range(4):
            with m((0, y, 0), (0, k * 90, 0)): m.tube([(-0.3, 0, 0.3), (0.3, 0.8, 0.3)], 0.025, 'steel', '#80868c', 4, caps=False); m.box((0, 0, 0.3), (0.6, 0.05, 0.05), 'metal', '#6a7078', -1)

@model('ship')
def cage(m):
    """The frame of a containment pen, three metres on a side."""
    s = 1.5
    m.box((0, 0.1, 0), (3.3, 0.2, 3.3), 'hull', '#5a6068', 0.03); m.box((0, 3.3, 0), (3.3, 0.25, 3.3), 'hull', '#5a6068', 0.03)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box((sx * s, 1.7, sz * s), (0.16, 3.1, 0.16), 'metal', DARK, 0.02); m.box((sx * (s - 0.09), 1.7, sz * (s - 0.09)), (0.03, 2.9, 0.03), 'glow', '#a02018')
    for k in range(4):
        with m((0, 0, 0), (0, k * 90, 0)):
            for y in (0.3, 3.1): m.box((0, y, s), (3.0, 0.12, 0.12), 'metal', GREY)
            for i in range(1, 6): m.box((-s + i * 0.5, 1.7, s), (0.015, 2.8, 0.015), 'steel', '#60666c', -1)
    m.cyl((0, 0.2, 0), 1.0, 0.03, 'tread', GREY, 24); ring(m, (0, 0.24, 0), 1.0, 0.02, 'glow', '#c03020', 32, 4)
    m.cyl((0, 3.1, 0), 0.5, 0.1, 'metal', DARK, 16); m.cyl((0, 3.08, 0), 0.35, 0.02, 'glow', '#c04030', 16)
    for i in range(3): cable(m, [(-0.5 + i * 0.5, 3.4, 0), (-0.6 + i * 0.5, 4.0, -0.3), (-0.4 + i * 0.5, 5, -0.5)], 0.05, '#24262a', 6)
    m.box((0, 0.6, 1.75), (0.8, 0.5, 0.2), 'metal', DARK); m.quad((0, 0.6, 1.852), 0.6, 0.36, 'screen', uv=scr(3))

@model('ship')
def waldo(m):
    """A teleoperated arm hanging from the ceiling."""
    m.cyl((0, 3.4, 0), 0.25, 0.2, 'metal', DARK, 12)
    pts = [(0, 3.4, 0), (0.3, 2.7, 0.2), (-0.1, 2.2, 0.7), (0, 1.9, 1.0)]
    for i, p in enumerate(pts): m.ball(p, 0.11 - i * 0.02, 'metal', DARK, 10)
    for i in range(3): m.tube(pts[i:i + 2], 0.06 - i * 0.012, 'gloss', WHITE, 8)
    for k in range(3):
        a = k * 2.09; m.tube([pts[3], (math.cos(a) * 0.08, 1.8, 1.1 + math.sin(a) * 0.05), (math.cos(a) * 0.03, 1.7, 1.15)], 0.012, 'steel', STEEL, 4)
    m.ball((0.08, 1.95, 1.0), 0.03, 'glow', '#ff3020', 6); m.bake = dict(ground=False)

@model('ship')
def gun(m):
    """A point-defence emplacement."""
    m.lathe([(0, 0), (0.9, 0), (0.8, 0.3), (0.5, 0.5), (0.45, 0.9), (0, 0.9)], (0, 0, 0), 'shell', '#8a8e94', 16)
    rbox(m, (0, 1.3, 0), (0.6, 0.4, 0.7), 'hull', '#7a8088', 0.4)
    for s in (-1, 1):
        m.tube([(s * 0.3, 1.3, 0.5), (s * 0.3, 1.3, 2.4)], [0.1, 0.07], 'steel', '#50555c', 10)
        for k in range(4): m.tube([(s * 0.3, 1.3, 0.8 + k * 0.35), (s * 0.3, 1.3, 0.9 + k * 0.35)], 0.13, 'metal', DARK, 10)
        m.ball((s * 0.3, 1.3, 2.4), 0.06, 'glow', '#ff4020', 8)
    m.box((0, 1.75, 0.2), (0.3, 0.15, 0.4), 'metal', DARK); m.box((0, 1.75, 0.41), (0.2, 0.06, 0.02), 'glow', '#ff3020')

@model('ship')
def bell(m):
    """The Faraday bell: a shielded, inflatable refuge. Open toward +z and -z."""
    R = 2.6
    v, t, u = geo.ellipsoid((0, 0, 0), (R, R * 0.85, R), 40, 20)
    a = np.arctan2(v[:, 0], v[:, 2]); v = v * (1 + 0.025 * np.cos(a * 12))[:, None]
    c = v[t].mean(1); keep = ~((np.abs(c[:, 0]) < 1.0) & (np.abs(c[:, 1]) < 1.1) & (np.hypot(c[:, 0], c[:, 1] * 0.9) < 1.05))
    tt = t[keep]
    m.raw((v, tt, u * [8, 4]), 'lattice', '#d0a070', uv='keep'); m.raw((v * 0.985, tt[:, ::-1], u * [8, 4]), 'padding', '#a89880', uv='keep')
    for s in (-1, 1): ring(m, (0, 0, s * 2.35), 1.1, 0.1, 'plain', '#3a3a40', 28, 6, 'z'); ring(m, (0, 0, s * 2.44), 1.1, 0.025, 'glow', '#40c080', 28, 4, 'z')
    for i in range(6):
        b = i / 6 * math.pi; pts = [(math.cos(b) * R * 1.02 * math.cos(e), R * 0.87 * math.sin(e), math.sin(b) * R * 1.02 * math.cos(e)) for e in np.linspace(-1.5, 1.5, 14)]
        if abs(math.sin(b)) < 0.8:
            m.tube(pts, 0.04, 'plain', '#4a4a50', 5); m.tube([(-p[0], p[1], -p[2]) for p in pts], 0.04, 'plain', '#4a4a50', 5)
    m.cyl((0, 1.9, 0), 0.4, 0.1, 'metal', DARK, 16); m.cyl((0, 1.88, 0), 0.3, 0.02, 'glow', '#c0b090', 16)
    m.cyl((0, -1.5, 0), 1.6, 0.05, 'tread', '#70767c', 24)
    for i in range(4):
        b = i * 1.5708 + 0.78; d = np.array([math.cos(b), 0.3 * (1 if i % 2 else -1), math.sin(b)])
        m.tube([d * [R, 2, R], d * [5, 5, 5]], 0.015, 'steel', STEEL, 4, caps=False)
    m.bake = dict(ground=False, dist=1.5)

@model('ship')
def sensor(m):
    """A magnetometer anchored to the wall."""
    m.lathe([(0, 0), (0.12, 0), (0.14, 0.1), (0.1, 0.4), (0.05, 0.5), (0, 0.52)], (0, 0, 0), 'gloss', '#d8d0c0', 12)
    ring(m, (0, 0.3, 0), 0.12, 0.02, 'glow', '#30ff90', 12, 4)
    for i in range(3):
        a = i * 2.09; m.tube([(math.cos(a) * 0.1, 0.15, math.sin(a) * 0.1), (math.cos(a) * 0.35, -0.05, math.sin(a) * 0.35)], 0.015, 'steel', STEEL, 4)
    m.tube([(0, 0.5, 0), (0, 1.0, 0)], 0.008, 'steel', STEEL, 4); m.ball((0, 1.0, 0), 0.03, 'glow', '#30ff90', 6)
    m.bake = dict(ground=False)

@model('ship')
def beacon(m):
    m.cyl((0, 0, 0), 0.08, 0.3, 'metal', DARK, 8); m.ball((0, 0.36, 0), 0.09, 'glow', '#40ff90', 10)
    ring(m, (0, 0.36, 0), 0.13, 0.012, 'steel', STEEL, 12, 4, 'z'); m.bake = dict(ground=False)

@model('ship')
def wreck(m):
    """The torn remains of the remote surgery."""
    r = np.random.default_rng(21)
    v, t, u = geo.ellipsoid((0, 0, 0), (2.4, 1.8, 3.0), 28, 14)
    c = v[t].mean(1); keep = t[(geo.noise3(c * 0.7, 4) + c[:, 1] * 0.25 < 0.35)]
    v = v * (1 + 0.08 * geo.noise3(v, 2))[:, None]
    m.raw((v, keep, u * [2, 1]), 'shell', '#8a8e94', uv='keep'); m.raw((v * 0.97, keep[:, ::-1], u * 2), 'greeble', '#60646a', uv='keep')
    for z in (-1.8, -0.6, 0.6, 1.8):
        k = math.sqrt(1 - (z / 3) ** 2); ring(m, (0, 0, z), 2.3 * k, 0.06, 'metal', DARK, 20, 5, 'z', r.uniform(0, 2), r.uniform(3.5, 6))
    for i in range(14):
        p = r.normal(0, 1, 3) * [2.5, 1.5, 3]; m.box(p, r.uniform(0.2, 0.9, 3) * [1, 0.1, 1], 'hull', '#7a8088', rot=tuple(r.uniform(0, 180, 3)), uvs=0.4)
    for i in range(6):
        p = r.normal(0, 0.8, 3); cable(m, [p, p + r.normal(0, 1, 3), p + r.normal(0, 2, 3)], 0.03, '#202226', 8)
    for i in range(5): m.box(r.normal(0, 1, 3), (0.3, 0.05, 0.05), 'glow', '#ff5020', rot=tuple(r.uniform(0, 180, 3)))
    m.bake = dict(ground=False)


# ================================================================== Rorschach
def thornpath(r, p, d, L, n=8, curl=0.5, wob=0.08):
    pts = [np.asarray(p, float)]; d = norm(np.asarray(d, float)); ax = norm(np.cross(d, r.normal(size=3)))
    for i in range(n):
        d = norm(d + np.cross(ax, d) * curl / n * 2 + r.normal(0, wob, 3)); pts.append(pts[-1] + d * L / n)
    return np.array(pts)


def spike(m, pts, r0, col='#8a8088', seg=10, n=16, mat='thorn', ridges=0, seed=0):
    """A tapering, ridged spine along a path."""
    P = geo.spline(pts, n); f = np.linspace(0, 1, n); rad = r0 * (1 - f) ** 0.85 + r0 * 0.01
    if ridges: rad = rad * (1 + 0.12 * np.sin(f * ridges * 6.283))
    T, N, B = geo.frames(P); a = np.linspace(0, 2 * np.pi, seg + 1)
    tw = f[:, None] * 2.0 + a[None]
    k = 1 + 0.18 * np.cos(a[None] * 5 + f[:, None] * 3)
    Q = P[:, None] + (np.cos(tw)[..., None] * N[:, None] + np.sin(tw)[..., None] * B[:, None]) * (rad[:, None] * k)[..., None]
    v, t, u = geo.grid(Q, flip=True); L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); s = SCALE[mat]
    g = (0.55 + 0.6 * np.repeat(f, seg + 1))[:, None]
    m.raw((v, t, np.stack([u[:, 1] * max(1, round(6.28 * r0 * 0.6 / s)), u[:, 0] * L / s], 1) + seed * 0.1), mat, uv='keep', cols=np.clip(hexc(col) * g, 0, 1))
    return P, rad


def rorschach(m, seed=7, detail=1.0, col='#9a8e96', mat='thorn'):
    """A crown of thorns: braided, wrenched loops bristling with recurved spines. About 20 units across."""
    r = np.random.default_rng(seed); R = 6.0
    loops = int(7 * max(detail, 0.6))
    for i in range(loops):
        n = int(64 * max(detail, 0.6)); a = np.linspace(0, 2 * np.pi, n, endpoint=False)
        ph = r.uniform(0, 6.28, 4); k1, k2 = r.integers(2, 5), r.integers(3, 7)
        rr = R * r.uniform(0.75, 1.15) + 1.3 * np.sin(a * k1 + ph[0]) + 0.5 * np.sin(a * k2 + ph[1])
        y = 1.6 * np.sin(a * (k1 + 1) + ph[2]) + 0.6 * np.sin(a * k2 + ph[3]) + r.uniform(-1, 1)
        P = np.c_[np.cos(a) * rr, y, np.sin(a) * rr]
        tilt = r.uniform(-0.35, 0.35); c, s = math.cos(tilt), math.sin(tilt); P = P @ np.array([[1, 0, 0], [0, c, -s], [0, s, c]]).T
        w = r.uniform(0.25, 0.6); rad = w * (1 + 0.35 * np.sin(a * 9 + ph[0]) + 0.15 * np.sin(a * 23))
        seg = 10 if detail >= 1 else 6
        v, t, u = geo.tube(P, rad, seg, closed=True)
        g = (0.7 + 0.3 * np.sin(v[:, 1] * 1.3 + i))[:, None]
        m.raw((v, t, np.stack([u[:, 1] * 1, u[:, 0] * 12], 1)), mat, uv='keep', cols=np.clip(hexc(col) * g, 0, 1))
        # thorns
        for j in range(int(16 * detail) + 4):
            q = r.integers(n); p = P[q]; out = norm(p * [1, 0, 1] + r.normal(0, 0.7, 3) + [0, r.uniform(-0.3, 0.6), 0])
            if r.random() < 0.2: out = norm(out * [-0.6, 1.5, -0.6])
            L = r.uniform(1.2, 4.5) * (1.4 if j % 5 == 0 else 1)
            S, sr = spike(m, thornpath(r, p, out, L, 6, r.uniform(0.3, 1.0)), w * r.uniform(0.5, 0.9), col, 8 if detail >= 1 else 5, 12 if detail >= 1 else 7, mat, 5, j)
            if detail >= 1 and L > 2.5:
                for _ in range(2):
                    b = r.integers(3, 8); spike(m, thornpath(r, S[b], norm(out + r.normal(0, 0.8, 3)), L * 0.35, 4, 0.6), sr[b] * 0.7, col, 5, 6, mat)
            if j % 11 == 3: m.ball(S[-1], w * 0.6, 'comb', '#a08080', 10, bump=0.2, seed=j)  # seed pods
        if detail >= 0.5:
            for j in range(5):
                p = P[r.integers(n)]; m.ball(p + norm(r.normal(size=3)) * w * 0.9, r.uniform(0.06, 0.14), 'glow', '#c02010', 6)
    # bridges across the hollow
    for i in range(int(5 * detail) + 1):
        a0 = r.uniform(0, 6.28); a1 = a0 + r.uniform(1.5, 3.5)
        p0 = np.array([math.cos(a0) * R, r.uniform(-1, 1), math.sin(a0) * R]); p1 = np.array([math.cos(a1) * R, r.uniform(-1, 1), math.sin(a1) * R])
        mid = (p0 + p1) / 2 + [0, r.uniform(-3, 3), 0]; P = geo.spline([p0, (p0 + mid) / 2 + r.normal(0, .5, 3), mid, (p1 + mid) / 2, p1], 20)
        m.tube(P, 0.18 + 0.15 * np.abs(np.linspace(-1, 1, 20)), mat, col, 6, caps=False)
    m.bake = dict(ground=False, dist=3, rays=8)

@model('alien')
def crown_(m): rorschach(m); m.name = 'rorschach'
@model('alien')
def rorschachfar(m): rorschach(m, 7, 0.45)

@model('alien')
def spire(m):
    r = np.random.default_rng(3); S, sr = spike(m, thornpath(r, (0, -1, 0), (0.1, 1, 0), 20, 8, 0.5, 0.05), 1.8, '#9a8e96', 14, 28, ridges=9)
    for j in range(7):
        b = r.integers(4, 20); d = norm(r.normal(size=3) * [1, 0.3, 1] + [0, 0.8, 0]); spike(m, thornpath(r, S[b], d, r.uniform(3, 7), 5, 0.7), sr[b] * 0.6, '#9a8e96', 8, 12, ridges=4)
    m.bake = dict(ground=False)
@model('alien')
def spire2(m):
    r = np.random.default_rng(8)
    for j in range(3): spike(m, thornpath(r, (j * 1.5 - 1.5, -1, 0), (j - 1 + 0.1, 1.6, 0.2), 14 + j * 3, 8, 0.8, 0.06), 1.3, '#8a8088', 12, 22, ridges=7, seed=j)
    m.bake = dict(ground=False)

@model('alien')
def arch(m):
    """A twisted bridge of the outer growth, spanning 30 m."""
    t = np.linspace(0, 1, 40); P = np.c_[(t - .5) * 30, np.sin(t * np.pi) * 14 - 2, np.sin(t * 6) * 2]
    for k in range(3):
        o = np.c_[0 * t, np.cos(t * 14 + k * 2.09), np.sin(t * 14 + k * 2.09)] * 0.9
        m.tube(P + o, 0.9 - 0.3 * np.sin(t * np.pi), 'thorn', '#8a8088', 10, caps=False)
    r = np.random.default_rng(5)
    for j in range(12):
        b = r.integers(4, 36); spike(m, thornpath(r, P[b], norm(r.normal(size=3) + [0, 0.5, 0]), r.uniform(2, 5), 5, 0.7), 0.5, '#8a8088', 6, 8)
    m.bake = dict(ground=False)

@model('alien')
def gutrib(m):
    """A bony hoop inside a tunnel of radius 2.2, centred on the origin."""
    for k in range(2):
        a = np.linspace(0, 2 * np.pi, 40, endpoint=False); rr = 2.15 + 0.12 * np.sin(a * 5 + k) + k * 0.05
        P = np.c_[np.cos(a) * rr, np.sin(a) * rr * 0.9, np.sin(a * 3 + k * 2) * 0.25 + k * 0.5]
        v, t, u = geo.tube(P, 0.16 + 0.08 * np.sin(a * 7 + k) ** 2 - k * 0.05, 8, closed=True, up=(0, 0, 1), flat=1.5)
        m.raw((v, t, np.stack([u[:, 1] * 0.5, u[:, 0] * 5], 1)), 'comb', '#c0a898', uv='keep')
    m.bake = dict(ground=False, rays=6)

@model('alien')
def teeth(m):
    """A throat lined with razor-thin blades in helical rows."""
    for row in range(6):
        for i in range(18):
            a = i / 18 * 6.283 + row * 0.17; z = row * 0.5 - 1.25; L = 0.5 + 0.2 * math.sin(i * 1.7 + row)
            d = np.array([math.cos(a), math.sin(a), 0]); t_ = np.array([-d[1], d[0], 0]); b = d * 2.3 + [0, 0, z]
            tip = d * (2.3 - L) + [0, 0, z + 0.25]; v = np.array([b + [0, 0, -0.18], b + [0, 0, 0.18], b + t_ * 0.03, tip])
            tr = np.array([[0, 1, 3], [1, 2, 3], [2, 0, 3]]); tr = geo.outward(v, tr, v.mean(0))
            m.raw((v, tr, v[:, :2]), 'gloss', '#b8a898', smooth=False)
    m.bake = dict(ground=False, rays=4)

@model('alien')
def flakes(m):
    """Peeled leaves of carbon pastry jutting from a wall behind (-z)."""
    r = np.random.default_rng(11)
    for i in range(9):
        y = i * 0.22 - 0.9 + r.uniform(-.05, .05); w = r.uniform(0.8, 1.8); d = r.uniform(0.3, 0.8)
        u, v = np.meshgrid(np.linspace(-1, 1, 10), np.linspace(0, 1, 5), indexing='ij')
        P = np.stack([u * w, y + 0.12 * np.sin(u * 3 + i) + v * r.uniform(-.2, .3), v * d * (1 - u ** 2 * 0.7) - 0.2], -1)
        V, T, U = geo.grid(P); T = geo.outward(V, T, (0, y - 5, 0))
        c = tuple(hexc('#a89890') * r.uniform(0.6, 1.1))
        m.raw((V, T, U), 'baklava', c, uv='keep'); m.raw((V - [0, 0.03, 0], T[:, ::-1], U), 'baklava', tuple(np.array(c) * 0.6), uv='keep')
    m.bake = dict(ground=False, rays=6)

@model('alien')
def nodules(m):
    r = np.random.default_rng(12)
    for i in range(9):
        p = r.normal(0, 0.5, 3) * [1, 0.3, 1]; s = r.uniform(0.15, 0.45)
        m.ball(p, (s, s * 0.8, s), 'comb', '#c8b0a0', 14, bump=0.25, seed=i)
    m.bake = dict(ground=False, rays=6)

@model('alien')
def stalag(m):
    r = np.random.default_rng(13)
    for i in range(4):
        p = r.normal(0, 0.35, 3) * [1, 0, 1]; spike(m, thornpath(r, p - [0, 0.3, 0], (r.normal(0, .2), 1, r.normal(0, .2)), r.uniform(1.0, 2.4), 5, 0.3), r.uniform(0.2, 0.35), '#b0a098', 10, 12, 'comb', 6, i)
    m.bake = dict(ground=False, rays=6)

@model('alien')
def pillar(m):
    """A waisted column of grown matter, eight metres tall."""
    prof = [(1.6 - 1.1 * math.sin(t * math.pi) ** 0.6, t * 8 - 4) for t in np.linspace(0, 1, 24)]
    m.lathe(prof, (0, 0, 0), 'comb', '#b8a090', 20, mod=lambda A, R, Y: (R * (1 + 0.15 * np.sin(A * 5 + Y * 1.5) + 0.06 * np.sin(Y * 9)), Y))
    for k in range(3):
        t = np.linspace(0, 1, 30); rr = 1.65 - 1.1 * np.sin(t * math.pi) ** 0.6; a = t * 9 + k * 2.09
        m.tube(np.c_[np.sin(a) * rr, t * 8 - 4, np.cos(a) * rr], 0.08, 'lattice', '#d0d4dc', 5, caps=False)
    m.bake = dict(ground=False, rays=6)

@model('alien')
def septum(m):
    """An iris of overlapping leaves sealing a tunnel."""
    n = 12
    for i in range(n):
        a = i / n * 6.283; u, v = np.meshgrid(np.linspace(0, 1, 8), np.linspace(-1, 1, 6), indexing='ij')
        rr = 2.8 * (1 - u) + 0.02; ang = a + v * (0.45 * (1 - u * 0.5)) + u * 0.9
        P = np.stack([np.cos(ang) * rr, np.sin(ang) * rr, 0.5 * u ** 1.5 + v * 0.08], -1)
        V, T, U = geo.grid(P); T = geo.outward(V, T, (0, 0, -5))
        m.raw((V, T, U), 'comb', '#d0a090', uv='keep'); m.raw((V - [0, 0, 0.05], T[:, ::-1], U), 'comb', '#a08070', uv='keep')
    ring(m, (0, 0, 0), 2.6, 0.3, 'comb', '#b09080', 32, 8, 'z')
    m.bake = dict(ground=False, rays=6)

@model('alien')
def dashes(m):
    """Finger-sized glowing ridges."""
    for i in range(7):
        m.ball((i * 0.28 - 0.84, 0.1 * math.sin(i), 0), (0.035, 0.11, 0.035), 'glow', '#c04030', 8, rot=(0, 0, 20))
    m.bake = dict(ground=False)

@model('alien')
def web(m):
    """A sheet of silver mesh stretched across a gap."""
    r = np.random.default_rng(14); pts = r.uniform(-1.5, 1.5, (26, 3)) * [1, 1, 0.25]
    from scipy.spatial import Delaunay
    seen = set()
    for tri in Delaunay(pts[:, :2]).simplices:
        for a, b in ((tri[0], tri[1]), (tri[1], tri[2]), (tri[0], tri[2])):
            k = (min(a, b), max(a, b))
            if k in seen: continue
            seen.add(k); m.tube([pts[a], pts[b]], 0.018, 'steel', '#c8ccd4', 4, caps=False)
    for p in pts[::3]: m.ball(p, 0.04, 'steel', '#c8ccd4', 6)
    m.bake = dict(ground=False, rays=2)

@model('alien')
def tendrils(m):
    r = np.random.default_rng(15)
    for i in range(6):
        p = r.normal(0, 0.3, 3) * [1, 0, 1]; L = r.uniform(1, 2.5)
        pts = [p + [math.sin(t * 5 + i) * 0.15 * t, -t * L, math.cos(t * 4 + i) * 0.15 * t] for t in np.linspace(0, 1, 10)]
        m.tube(pts, np.linspace(0.07, 0.008, 10), 'flesh', '#7a5a58', 6)
    m.bake = dict(ground=False, rays=4)

@model('alien')
def stack(m):
    """Half-grown scramblers stacked like plates in the wall."""
    for i in range(6):
        with m((0, i * 0.22, 0), (0, i * 23, 0)):
            m.ball((0, 0, 0), (0.25, 0.1, 0.25), 'flesh', '#8a7a70', 10)
            for k in range(9):
                a = k / 9 * 6.283; m.tube([(math.cos(a) * 0.2, 0, math.sin(a) * 0.2), (math.cos(a) * 0.5, 0.03, math.sin(a) * 0.5), (math.cos(a + .2) * 0.75, -0.05, math.sin(a + .2) * 0.75)], [0.04, 0.03, 0.01], 'flesh', '#9a8a80', 4, caps=False)
    m.bake = dict(ground=False, rays=4)

@model('alien')
def shard(m):
    r = np.random.default_rng(16)
    for i in range(5):
        L = r.uniform(0.5, 1.6); w = L * 0.15
        with m((r.normal(0, .3), -0.2, r.normal(0, .3)), (r.normal(0, 25), r.uniform(0, 90), r.normal(0, 25))):
            v, t, u = geo.lathe([(w, 0), (w * 0.9, L * 0.7), (0, L)], 5); m.raw((v, t, u), 'glass', '#2a2430', smooth=False)
    m.bake = dict(ground=False)


# ================================================================== spacecraft (nose toward +z)
@model('craft')
def theseus(m):
    """Theseus seen from outside, about 60 units long."""
    r = np.random.default_rng(1); H = '#b8bcc2'
    # bow dome and forward hull
    m.ball((0, 0, 24), (2.2, 2.2, 2.0), 'glass', '#304050', 20)
    loft(m, [(24, 2.3, 2.3, 0), (22, 3.0, 3.0, 0), (14, 3.4, 3.4, 0), (12, 3.0, 3.0, 0)], 'shell', H, 24, uvs=0.5)
    for z in (16, 19, 22): ring(m, (0, 0, z), 3.3 - (z - 16) * 0.07, 0.15, 'metal', DARK, 24, 5, 'z')
    # the drum
    loft(m, [(12, 3, 3, 0), (11, 7.5, 7.5, 0), (10, 8.5, 8.5, 0), (1, 8.5, 8.5, 0), (0, 7.5, 7.5, 0), (-1, 3, 3, 0)], 'shell', '#c8c8c4', 40, uvs=0.5)
    for z in (2, 5.5, 9): ring(m, (0, 0, z), 8.55, 0.25, 'metal', '#5a6068', 40, 6, 'z', flat=2)
    for i in range(24):
        with m((0, 0, 0), (0, 0, i * 15)):
            m.box((0, 8.55, 3.7 + (i % 2) * 3.5), (0.8, 0.2, 1.6), 'glow' if i % 3 == 0 else 'metal', '#c09060' if i % 3 == 0 else '#70767e')
    # spine
    loft(m, [(-1, 1.6, 1.6, 0), (-22, 1.6, 1.6, 0)], 'greeble', '#a0a4aa', 12)
    for z in range(-3, -22, -3): ring(m, (0, 0, z), 1.8, 0.2, 'metal', DARK, 12, 4, 'z')
    for i in range(4):
        with m((0, 0, 0), (0, 0, i * 90 + 45)):
            m.tube([(0, 2.4, -1), (0, 2.4, -22)], 0.25, 'steel', '#90969c', 6)
            for z in (-6, -12): loft(m, [(z + 2.5, 0.2, 0.2, 4), (z + 1.8, 1.3, 1.3, 4), (z - 1.8, 1.3, 1.3, 4), (z - 2.5, 0.2, 0.2, 4)], 'gloss', '#d0d0c8', 12); m.tube([(0, 1.5, z), (0, 3, z)], 0.3, 'metal', DARK, 6)
    # shuttles
    for s in (-1, 1):
        with m((s * 4.2, 0, -17.5)): loft(m, [(3.5, 0.3, 0.2, 0), (1.5, 1.5, 1.0, 0), (-2.5, 1.7, 1.1, 0), (-3, 1.2, 0.8, 0)], 'hull', '#d8d8d0', 12, 0.6)
        m.box((s * 2.4, 0, -17.5), (2, 0.8, 1.2), 'metal', DARK)
    # carapace petals
    for i in range(6):
        with m((0, 0, 0), (0, 0, i * 60)):
            u, v = np.meshgrid(np.linspace(-0.38, 0.38, 6), np.linspace(0, 1, 10), indexing='ij')
            rr = 9.5 + 2.5 * np.sin(v * np.pi) - v * 3; P = np.stack([np.sin(u * (0.5 + v * 0.5)) * rr, np.cos(u * (0.5 + v * 0.5)) * rr, 8 - v * 30], -1)
            V, T, U = geo.grid(P); T = geo.outward(V, T, (0, 0, -7))
            m.raw((V, T, U * [1, 3]), 'shell', '#5a5e66', uv='keep'); m.raw((V * [0.98, 0.98, 1], T[:, ::-1], U * 3), 'greeble', '#70747a', uv='keep')
            m.tube([(0, 1.6, -8), (0, 11, -8)], 0.25, 'metal', DARK, 5); m.tube([(0, 1.6, -18), (0, 8.5, -18)], 0.25, 'metal', DARK, 5)
    # drive
    loft(m, [(-22, 2, 2, 0), (-24, 4.5, 4.5, 0), (-30, 4.5, 4.5, 0), (-32, 2.5, 2.5, 0)], 'shell', '#90949a', 24, uvs=0.5)
    for i in range(4):
        with m((0, 0, -27), (0, 0, i * 90)): m.box((0, 9, 0), (0.2, 9, 7), 'greeble', '#c08060'); m.box((0, 9, 3.6), (0.4, 9, 0.3), 'metal', DARK)
    m.lathe([(2.0, 0), (2.4, 1), (4.2, 5), (4.0, 5), (2.2, 1)], (0, 0, -32), 'steel', '#60646a', 24, rot=(-90, 0, 0))
    m.cyl((0, 0, -33.5), 2.4, 0.2, 'glow', '#80a0ff', 20, rot=(-90, 0, 0))
    # ramscoop ring
    ring(m, (0, 0, 30), 12, 0.35, 'steel', '#a0a4aa', 48, 6, 'z'); ring(m, (0, 0, 30), 11.5, 0.1, 'glow', '#4060c0', 48, 4, 'z')
    for i in range(6):
        a = i * 1.047; m.tube([(math.cos(a) * 2.8, math.sin(a) * 2.8, 20), (math.cos(a) * 12, math.sin(a) * 12, 30)], 0.12, 'steel', STEEL, 4)
    m.bake = dict(ground=False, dist=6, rays=6)

@model('craft')
def shuttle(m):
    loft(m, [(4, 0.2, 0.15, -0.2), (3, 1.0, 0.6, -0.1), (1.5, 1.6, 1.1, 0), (-2.5, 1.7, 1.2, 0), (-3.5, 1.4, 1.0, 0)], 'hull', '#d0d0c8', 20, 0.6, uvs=0.7)
    loft(m, [(3.1, 0.7, 0.3, 0.25), (2.2, 1.1, 0.5, 0.45), (1.6, 1.0, 0.4, 0.6)], 'glass', '#182430', 12, 0.8)
    for s in (-1, 1):
        m.prism([(0, 0), (2.2, -2.5), (2.2, -3.4), (0, -3.2)] if s > 0 else [(0, 0), (0, -3.2), (-2.2, -3.4), (-2.2, -2.5)], 0.15, 'hull', '#a0a4a8', (s * 1.4, -0.4, 0.5), (90, 0, 0))
        with m((s * 1.0, 0.1, -3.4), (-90, 0, 0)): m.lathe([(0.4, 0), (0.55, 0.8), (0.5, 0.8), (0.3, 0.1)], (0, 0, 0), 'steel', '#50545a', 14); m.cyl((0, 0.3, 0), 0.38, 0.05, 'glow', '#60a0ff', 12)
        m.box((s * 1.68, 0.2, -0.5), (0.06, 0.15, 3), 'plain', ORANGE); m.ball((s * 3.6, -0.4, -2.5), 0.08, 'glow', '#ff3020' if s > 0 else '#30ff60', 6)
    m.box((0, 1.25, -1), (0.5, 0.3, 2.5), 'greeble', '#90949a')
    m.bake = dict(ground=False)

@model('craft')
def probe(m):
    """A drive with cameras bolted on."""
    loft(m, [(1.6, 0.05, 0.05, 0), (1.0, 0.35, 0.35, 0), (-0.8, 0.4, 0.4, 0), (-1.2, 0.3, 0.3, 0)], 'steel', '#c8a860', 14)
    ring(m, (0, 0, 0.3), 0.42, 0.06, 'gloss', WHITE, 16, 5, 'z')
    for i in range(3):
        with m((0, 0, 0), (0, 0, i * 120)):
            m.box((0, 0.5, 0.6), (0.2, 0.2, 0.5), 'gloss', WHITE); m.cyl((0, 0.5, 0.85), 0.07, 0.05, 'glow', '#40c0ff', 8, rot=(90, 0, 0))
            m.prism([(0, 0), (1.1, 0), (1.3, 0.9), (1.0, 0.9)], 0.04, 'metal', '#70767e', (0, 0.3, 0), (0, 90, 0))
            m.tube([(0, 0.4, 0), (0, 1.3, 0.8)], 0.012, 'steel', STEEL, 4)
    with m((0, 0, -1.2), (-90, 0, 0)): m.lathe([(0.2, 0), (0.45, 0.7), (0.42, 0.7), (0.15, 0.1)], (0, 0, 0), 'steel', '#50545a', 14); m.cyl((0, 0.25, 0), 0.28, 0.04, 'glow', '#80b0ff', 12)
    m.bake = dict(ground=False)

@model('craft')
def jack(m):
    """Jack: a shielded lander on bristling feet."""
    m.ball((0, 0, 0), (0.9, 0.6, 1.2), 'hull', '#c8b890', 20)
    ring(m, (0, 0, 0), 1.0, 0.08, 'metal', DARK, 24, 6)
    m.ball((0, 0.1, 1.15), 0.2, 'glow', '#ffb040', 10)
    for i in range(6):
        a = i / 6 * 6.283 + 0.5; d = np.array([math.cos(a), 0, math.sin(a)])
        m.tube([d * 0.8, d * 1.6 + [0, 0.4, 0], d * 2.0 + [0, -0.8, 0]], [0.08, 0.06, 0.03], 'metal', '#60666c', 6)
        m.ball(d * 2.0 + [0, -0.8, 0], (0.2, 0.06, 0.2), 'plain', BLACK, 8)
    for s in (-1, 1): m.cyl((s * 0.4, -0.1, -1.1), 0.18, 0.1, 'glow', '#60a0ff', 10, rot=(-90, 0, 0))
    m.bake = dict(ground=False)

@model('craft')
def sled(m):
    m.box((0, 0, 0), (2.4, 0.3, 4), 'greeble', '#90949a'); m.box((0, 0.18, 0), (2.2, 0.06, 3.8), 'tread', GREY)
    for s in (-1, 1):
        m.tube([(s * 1.3, 0, 2.3), (s * 1.3, 0, -2.3)], 0.15, 'metal', ORANGE, 8); m.tube([(s * 1.1, 0.2, 1.8), (s * 1.1, 1.0, 1.2), (s * 1.1, 1.0, -1.5), (s * 1.1, 0.2, -1.9)], 0.04, 'steel', STEEL, 5)
        with m((s * 0.8, -0.2, -2.2), (-90, 0, 0)): m.lathe([(0.25, 0), (0.4, 0.6), (0.36, 0.6), (0.2, 0.1)], (0, 0, 0), 'steel', '#50545a', 12); m.cyl((0, 0.2, 0), 0.26, 0.04, 'glow', '#ff9040', 10)
    m.prism([(-1.3, 0), (1.3, 0), (0.8, 0.9), (-0.8, 0.9)], 0.2, 'hull', '#80868c', (0, -0.1, 2.3), (-30, 0, 0))
    m.bake = dict(ground=False)

@model('craft')
def skimmer(m):
    """A four-hundred-metre scramjet, all intake and swept wing."""
    loft(m, [(10, 1.2, 0.5, 0), (6, 2.2, 1.2, 0), (0, 2.6, 1.5, 0), (-7, 2.0, 1.1, 0), (-10, 1.4, 0.7, 0)], 'thorn', '#6a6068', 16, 0.7)
    m.box((0, 0, 10.02), (2.0, 0.7, 0.05), 'glow', '#ff6020'); m.box((0, 0, -10.02), (2.4, 1.0, 0.05), 'glow', '#ffb060')
    for s in (-1, 1):
        u, v = np.meshgrid(np.linspace(0, 1, 8), np.linspace(0, 1, 6), indexing='ij')
        P = np.stack([s * (1.8 + u * 9), -u * u * 2.5 + np.sin(v * np.pi) * 0.5 * (1 - u), 5 - u * 11 - v * (12 - u * 9)], -1)
        V, T, U = geo.grid(P); T = geo.outward(V, T, (0, -20, 0)); m.raw((V, T, U * 2), 'thorn', '#7a6e76', uv='keep'); m.raw((V - [0, 0.2, 0], T[:, ::-1], U * 2), 'thorn', '#4a4048', uv='keep')
        m.tube(P[:, 0], 0.12, 'glow', '#ff7030', 4)
    m.prism([(0, 0), (6, 0), (8, 3.5)], 0.3, 'thorn', '#6a6068', (0, 1.2, -1), (0, 90, 0))
    m.bake = dict(ground=False)

@model('craft')
def comet(m):
    """Burns-Caulfield: a two-lobed nucleus with something regular showing through the ice."""
    rock(m, (8, 6.5, 7), 31, 'ice', '#c8c8d0', 28, None)
    with m((9, 1, 2)): rock(m, (5.5, 5, 5), 32, 'ice', '#b8b8c4', 22, None)
    with m((4.5, 0.5, 1), (0, 10, 80)):
        for k in range(4): ring(m, (0, k * 1.2 - 1.8, 0), 4.6 - abs(k - 1.5) * 0.2, 0.25, 'steel', '#50545c', 8, 4)
        ring(m, (0, 0, 0), 4.75, 0.08, 'glow', '#ff5030', 8, 4)
    m.bake = dict(ground=False, dist=4)

@model('craft')
def asteroid(m): rock(m, (3, 2.2, 2.6), 41, 'cragrock', '#8a8088', 12, None); m.bake = dict(ground=False)
@model('craft')
def asteroid2(m): rock(m, (2, 3, 2.2), 42, 'ice', '#a0a8b8', 12, None); m.bake = dict(ground=False)
@model('craft')
def debris(m):
    r = np.random.default_rng(43)
    m.box((0, 0, 0), (4, 0.3, 3), 'shell', '#8a8e94', rot=(10, 20, 5), uvs=0.4); m.box((1, 0.8, 0), (1.5, 1.5, 1.5), 'greeble', '#80848a', rot=(30, 10, 40))
    m.tube([(-3, -1, 0), (0, 0, 0.5), (3, 1.5, -1)], 0.2, 'steel', '#70767c', 6); m.box((0, 0.2, 1), (2, 0.1, 0.1), 'glow', '#ff6020', rot=(10, 20, 5))
    m.bake = dict(ground=False)
@model('craft')
def mirror(m):
    v, t, u = geo.lathe([(0, 0), (3, 0.3), (3, 0.4), (0, 0.1)], 6); m.raw((v, t, u), 'mirror', '#c0c8d0', smooth=False)
    m.cyl((0, -1, 0), 0.4, 1, 'metal', DARK, 8); m.ball((0, -1, 0), 0.2, 'glow', '#40c0ff', 6); m.bake = dict(ground=False)
@model('craft')
def target(m):
    v, t, u = geo.ellipsoid((0, 0, 0), (1, 1, 1), 8, 4); m.raw((v, t, u), 'metal', '#c08040', smooth=False)
    ring(m, (0, 0, 0), 1.5, 0.08, 'glow', '#ffa040', 24, 4, 'z'); ring(m, (0, 0, 0), 1.5, 0.08, 'glow', '#ffa040', 24, 4, 'x'); m.bake = dict(ground=False)


# ================================================================== Earth
def books(m, x0, x1, y, z, h=0.26, d=0.18, seed=0):
    r = np.random.default_rng(seed + int(y * 100)); pal = ['#6a3a34', '#34485a', '#4a5a44', '#8a7a5a', '#5a4a5a', '#b0a898', '#3a3a44']
    x = x0
    while x < x1 - 0.03:
        w = min(r.uniform(0.025, 0.055), x1 - x); hh = h * r.uniform(0.75, 1.0)
        m.box((x + w / 2, y + hh / 2, z), (w - 0.002, hh, d * r.uniform(0.85, 1)), 'plain', tuple(hexc(pal[r.integers(7)]) * r.uniform(0.7, 1.1)), -1); x += w


def plant(m, at, s=1.0, pot='#d8d4cc'):
    x, y, z = at
    m.lathe([(0, 0), (0.14 * s, 0), (0.2 * s, 0.4 * s), (0.18 * s, 0.4 * s), (0.18 * s, 0.36 * s), (0, 0.36 * s)], at, 'gloss', pot, 16)
    m.cyl((x, y + 0.35 * s, z), 0.02 * s, 0.6 * s, 'plain', '#5a4a30', 5)
    crown(m, (x, y + 1.0 * s, z), (0.35 * s, 0.45 * s, 0.35 * s), 'oak', 24, 0.5 * s, 17 + int(abs(x) * 10))

@model('earth')
def sofa(m): scan(m, 'sofa_02', fit=(2.1, 0.8, 0.9))
@model('earth')
def loungechair(m): scan(m, 'mid_century_lounge_chair', s=0.9)
@model('earth')
def armchair(m): scan(m, 'modern_arm_chair_01', s=0.95)
@model('earth')
def coffeetable(m):
    scan(m, 'modern_coffee_table_01', ry=90); scan(m, 'wooden_bowl_01', (0.25, 0.39, 0.05)); m.box((-0.25, 0.41, 0), (0.22, 0.04, 0.28), 'plain', '#5a4a44', rot=(0, 12, 0))
@model('earth')
def sideboard(m):
    scan(m, 'modern_wooden_cabinet'); scan(m, 'ceramic_vase_01', (-0.8, 0.68, 0)); books(m, 0.4, 0.9, 0.68, 0, 0.24, 0.18, 3)
@model('earth')
def dining(m):
    scan(m, 'dining_table', fit=(1.7, 0.76, 0.95))
@model('earth')
def dchair(m):
    legs(m, 0.44, 0.44, 0.44, 0.03, '#2a2a2e', 'steel', 0.04); rbox(m, (0, 0.46, 0), (0.22, 0.03, 0.22), 'leather', '#8a8478', 0.4); rbox(m, (0, 0.75, -0.21), (0.21, 0.16, 0.025), 'wood', '#8a6a4a', 0.4, rot=(-8, 0, 0))
    for s in (-1, 1): m.box((s * 0.18, 0.6, -0.2), (0.025, 0.3, 0.025), 'steel', '#2a2a2e')
@model('earth')
def sidetable(m):
    scan(m, 'side_table_01'); m.lathe([(0, 0), (0.08, 0), (0.1, 0.12), (0.03, 0.25), (0.01, 0.3)], (0, 0.55, 0), 'gloss', '#5a6a70', 12); m.lathe([(0.16, 0), (0.12, 0.2)], (0, 0.82, 0), 'lamp', '#ffd8a0', 16); m.lathe([(0.12, 0.2), (0.16, 0)], (0, 0.82, 0), 'lamp', '#ffd8a0', 16)
@model('earth')
def floorlamp(m):
    m.cyl((0, 0, 0), 0.16, 0.03, 'steel', '#2a2a2e', 16); m.tube([(0, 0, 0), (0, 1.5, 0), (0, 1.9, 0.3), (0, 1.85, 0.7)], 0.015, 'steel', '#2a2a2e', 6, n=12)
    m.lathe([(0.22, 0), (0.2, 0.1), (0.1, 0.18), (0, 0.2)], (0, 1.68, 0.7), 'steel', '#b09060', 18); m.cyl((0, 1.69, 0.7), 0.2, 0.01, 'lamp', '#ffd8a0', 18)
@model('earth')
def pendant(m):
    m.cyl((0, 0.2, 0), 0.006, 0.8, 'plain', BLACK, 4); m.ball((0, 0.1, 0), 0.16, 'lamp', '#ffd8a8', 16); m.cyl((0, 0.24, 0), 0.05, 0.06, 'steel', '#b09060', 10); m.bake = dict(ground=False)
@model('earth')
def kitchen(m):
    """A run of modern kitchen units, 3 m long."""
    m.box((0, 0.47, 0), (3.0, 0.82, 0.62), 'wood', '#8a8478', 0.005); m.box((0, 0.04, -0.03), (3.0, 0.08, 0.56), 'plain', BLACK)
    m.box((0, 0.9, 0.01), (3.04, 0.04, 0.66), 'marble', '#e0e0e0', 0.005)
    for i in range(5): m.box((-1.2 + i * 0.6, 0.47, 0.315), (0.585, 0.78, 0.02), 'gloss', '#6a7478'); m.box((-1.2 + i * 0.6, 0.8, 0.335), (0.4, 0.015, 0.02), 'steel', STEEL)
    m.box((0, 1.85, -0.14), (3.0, 0.7, 0.36), 'gloss', '#d8d8d4', 0.005)
    for i in range(5): m.box((-1.2 + i * 0.6, 1.85, 0.045), (0.585, 0.68, 0.02), 'gloss', '#d0d0cc')
    m.box((0, 1.21, -0.3), (3.0, 0.6, 0.02), 'terrazzo', '#c8c8c8'); m.box((0, 1.495, -0.05), (2.8, 0.01, 0.04), 'lamp', '#ffe0b0')
    m.box((0.6, 0.922, 0.02), (0.6, 0.005, 0.4), 'steel', '#707478'); m.tube([(0.6, 0.92, -0.22), (0.6, 1.2, -0.22), (0.6, 1.22, -0.08), (0.6, 1.15, -0.05)], 0.015, 'steel', '#d0d0d0', 6, n=8)
    m.box((-0.7, 0.923, 0.02), (0.7, 0.008, 0.5), 'glass', '#101012'); scan(m, 'pot_enamel_01', (-0.8, 0.927, 0.05), 30)
    m.cyl((-0.55, 0.927, 0.1), 0.12, 0.04, 'plain', '#1a1a1a', 16, r2=0.14); m.box((-0.55, 0.96, 0.32), (0.03, 0.02, 0.2), 'plain', '#1a1a1a')
    scan(m, 'wooden_bowl_01', (0.0, 0.92, -0.1))
@model('earth')
def fridge(m):
    m.box((0, 0.95, 0), (0.8, 1.9, 0.7), 'steel', '#b8bcc0', 0.02); m.box((0, 1.2, 0.352), (0.8, 0.01, 0.005), 'plain', BLACK)
    for y in (0.9, 1.45): m.box((0.32, y, 0.38), (0.02, 0.35, 0.03), 'steel', '#e0e0e0')
@model('earth')
def bin_(m):
    m.name = 'bin'; m.lathe([(0, 0), (0.15, 0), (0.17, 0.5), (0.16, 0.5), (0.14, 0.02), (0, 0.02)], (0, 0, 0), 'steel', '#b0b4b8', 18)
    m.cyl((0.03, 0.36, 0), 0.035, 0.16, 'gloss', '#c87820', 10, rot=(20, 0, 10)); m.ball((-0.05, 0.4, 0.03), 0.08, 'plain', '#e0dcd0', 8, bump=0.3)
@model('earth')
def shelf(m):
    for s in (-1, 1): m.box((s * 0.8, 1.0, 0), (0.04, 2.0, 0.35), 'wood', '#6a5040')
    for i in range(6):
        y = 0.05 + i * 0.39; m.box((0, y, 0), (1.6, 0.03, 0.35), 'wood', '#6a5040')
        if i < 5: books(m, -0.76, 0.1 + (i % 3) * 0.3, y + 0.015, 0, 0.28, 0.2, i)
        if i == 1: scan(m, 'ceramic_vase_01', (0.6, y + 0.015, 0), s=0.7)
    m.box((0, 1.0, -0.17), (1.6, 2.0, 0.01), 'wood', '#4a3a30')
@model('earth')
def desk(m):
    m.box((0, 0.75, 0), (1.6, 0.04, 0.75), 'wood', '#a08868', 0.008)
    for s in (-1, 1): m.box((s * 0.74, 0.37, 0), (0.04, 0.74, 0.65), 'steel', '#2a2a2e')
    scan(m, 'desk_lamp_arm_01', (-0.6, 0.77, -0.2), 30, 0.8)
    m.box((0.1, 0.775, 0.05), (0.4, 0.01, 0.28), 'glass', '#101820'); m.quad((0.1, 0.782, 0.05), 0.36, 0.24, 'screen', rot=(-90, 0, 0), uv=scr(3))
    m.lathe([(0, 0), (0.04, 0), (0.04, 0.1), (0.035, 0.1), (0.035, 0.01), (0, 0.01)], (0.5, 0.77, 0.1), 'gloss', '#d8d0c0', 12)
@model('earth')
def window(m):
    """A tall window on a wall at z=0."""
    m.quad((0, 1.1, 0.01), 2.0, 2.2, 'pane')
    for x in (-1.02, 0, 1.02): m.box((x, 1.1, 0.04), (0.06, 2.3, 0.08), 'steel', '#2a2c30')
    for y in (-0.02, 2.22): m.box((0, y, 0.04), (2.1, 0.06, 0.08), 'steel', '#2a2c30')
    m.box((0, -0.06, 0.1), (2.2, 0.04, 0.2), 'marble', '#c8c8c8'); m.bake = dict(ground=False)
@model('earth')
def drapes(m):
    for s in (-1, 1): m.drape((s * 1.15, 1.15, 0.16), 0.6, 2.6, 'linen', '#8a8478', 6, 0.05)
    m.tube([(-1.5, 2.48, 0.16), (1.5, 2.48, 0.16)], 0.015, 'steel', '#2a2c30', 6); m.bake = dict(ground=False)
@model('earth')
def door(m):
    m.box((0, 1.05, 0.02), (0.95, 2.1, 0.04), 'wood', '#7a6a5a', 0.005)
    for s in (-1, 1): m.box((s * 0.51, 1.08, 0.03), (0.07, 2.16, 0.06), 'plain', '#d8d4cc')
    m.box((0, 2.14, 0.03), (1.09, 0.07, 0.06), 'plain', '#d8d4cc'); m.box((0.36, 1.0, 0.07), (0.13, 0.02, 0.02), 'steel', STEEL)
@model('earth')
def art(m):
    m.box((0, 0, 0.02), (1.3, 0.9, 0.04), 'plain', '#1e1e20'); m.quad((0, 0, 0.042), 1.22, 0.82, 'plain', '#d8d0c0')
    r = np.random.default_rng(3)
    for i, c in enumerate(('#a85a3a', '#3a5a6a', '#c8a050', '#2a2a30')): m.quad((r.uniform(-.35, .35), r.uniform(-.15, .15), 0.044 + i * 0.002), r.uniform(.2, .5), r.uniform(.2, .45), 'plain', c)
    m.bake = dict(ground=False)
@model('earth')
def rug(m): m.box((0, 0.006, 0), (2.6, 0.012, 1.8), 'carpet', '#7a746c', -1); m.bake = dict(ground=False)
@model('earth')
def houseplant(m): plant(m, (0, 0, 0), 1.2)
@model('earth')
def bed(m):
    m.box((0, 0.2, 0), (1.7, 0.25, 2.1), 'wood', '#5a4a40', 0.01); m.box((0, 0.6, -1.05), (1.8, 1.2, 0.08), 'velvet', '#5a5e66', 0.03)
    rbox(m, (0, 0.42, 0), (0.82, 0.12, 1.0), 'linen', '#d8d8d4', 0.25); m.cloth((0, 0.55, 0.3), 1.64, 1.4, 0.25, 'linen', '#6a7480', 20, 0.03, 2)
    for s in (-1, 1): rbox(m, (s * 0.4, 0.6, -0.75), (0.32, 0.08, 0.2), 'linen', '#e8e8e4', 0.5)

# ---- Heaven
@model('earth')
def wardbed(m):
    m.box((0, 0.25, 0), (0.7, 0.5, 1.8), 'gloss', '#d8dce0', 0.05, taper=(1.2, 1.1)); m.box((0, 0.52, 0), (1.0, 0.08, 2.2), 'gloss', '#e8eaec', 0.03)
    rbox(m, (0, 0.61, 0), (0.46, 0.06, 1.05), 'linen', '#f0f0f0', 0.3)
    m.box((0, 0.06, 0), (0.74, 0.03, 1.84), 'glow', '#6080a0')
    m.box((0, 0.9, -1.2), (1.0, 1.8, 0.2), 'wallpanel', '#e0e4e8', 0.02, uvs=0.5); m.quad((0, 1.45, -1.095), 0.5, 0.3, 'screen', uv=scr(0))
    for s in (-1, 1): cable(m, [(s * 0.2, 1.1, -1.1), (s * 0.25, 0.9, -0.95), (s * 0.1, 0.8, -0.8)], 0.015, '#c0c4c8', 6)
def sleeper(m):
    wardbed(m); m.cloth((0, 0.8, 0.25), 0.6, 1.4, 0.16, 'linen', '#e4e8ec', 14, 0.02, 5, ); rbox(m, (0, 0.72, 0.25), (0.3, 0.1, 0.7), 'linen', '#e4e8ec', 0.5)
    m.ball((0, 0.78, -0.72), (0.12, 0.12, 0.15), 'steel', '#a0a8b0', 12)
@model('earth')
def wardfull(m): sleeper(m)
@model('earth')
def visitor(m):
    """A stand holding visitor hoods."""
    m.cyl((0, 0, 0), 0.03, 1.4, 'steel', STEEL, 8); m.cyl((0, 0, 0), 0.25, 0.03, 'gloss', WHITE, 16)
    for s in (-1, 1): m.tube([(0, 1.35, 0), (s * 0.25, 1.4, 0)], 0.015, 'steel', STEEL, 5); m.ball((s * 0.27, 1.45, 0), (0.11, 0.1, 0.13), 'gloss', '#e0e4e8', 12); ring(m, (s * 0.27, 1.42, 0), 0.115, 0.01, 'glow', '#60a0ff', 12, 4)

# ---- the lounge
@model('earth')
def booth(m):
    """A curved corner booth around a lit table."""
    n = 14
    for i in range(n):
        a = -100 + i * (200 / (n - 1))
        with m((0, 0, 0), (0, a + 180, 0)):
            m.box((0, 0.2, 1.25), (0.36, 0.36, 0.6), 'wood', '#2a1c1c'); rbox(m, (0, 0.43, 1.22), (0.19, 0.07, 0.32), 'velvet', '#7a1a2a', 0.4, 10, 6)
            rbox(m, (0, 0.85, 1.55), (0.21, 0.42, 0.09), 'velvet', '#6a1424', 0.4, 10, 8); m.box((0, 0.7, 1.68), (0.44, 1.4, 0.06), 'darkwood', '#806060')
            m.box((0, 1.41, 1.68), (0.44, 0.03, 0.08), 'glow', '#c02030')
    m.lathe([(0.3, 0), (0.3, 0.03), (0.06, 0.1), (0.06, 0.7), (0.3, 0.74)], (0, 0, 0), 'steel', '#40383a', 16)
    m.lathe([(0, 0.73), (0.7, 0.73), (0.72, 0.76), (0.7, 0.78), (0, 0.78)], (0, 0, 0), 'glass', '#141018', 32); ring(m, (0, 0.755, 0), 0.725, 0.012, 'glow', '#3040ff', 32, 4)
    for s in (-1, 1):
        for k in range(5): m.cyl((s * 0.45 + (k - 2) * 0.01 * s, 0.78, (k - 2) * 0.035), 0.014, 0.004, 'glow', '#2040ff', 8)
        m.lathe([(0, 0), (0.03, 0), (0.04, 0.1), (0.036, 0.1), (0.028, 0.01), (0, 0.01)], (s * 0.25, 0.78, 0.15), 'glass', '#c08060', 10)
@model('earth')
def bar(m):
    m.box((0, 0.52, 0), (5, 1.04, 0.7), 'darkwood', '#907070', 0.02); m.box((0, 1.07, 0.05), (5.2, 0.06, 0.9), 'marble', '#30303a', 0.01); m.box((0, 1.02, 0.42), (5, 0.03, 0.03), 'glow', '#ff3050')
    for i in range(25): m.box((-2.4 + i * 0.2, 0.52, 0.36), (0.08, 0.95, 0.03), 'steel', '#806040')
    m.box((0, 1.5, -1.6), (5, 3, 0.1), 'plain', '#1a1418')
    r = np.random.default_rng(6)
    for j in range(3):
        y = 1.2 + j * 0.45; m.box((0, y, -1.42), (4.6, 0.03, 0.28), 'glass', '#403040'); m.box((0, y - 0.02, -1.5), (4.6, 0.015, 0.03), 'glow', '#ff4060')
        for i in range(22):
            h = r.uniform(0.2, 0.32); m.lathe([(0, 0), (0.04, 0), (0.04, h * .6), (0.015, h * .8), (0.015, h), (0, h)], (-2.1 + i * 0.2, y + 0.015, -1.42), 'gloss', ['#c08030', '#40a080', '#a03050', '#6080c0'][r.integers(4)], 8)
    for i in range(5):
        x = -2 + i; m.lathe([(0.2, 0), (0.2, 0.02), (0.03, 0.05), (0.03, 0.72)], (x, 0, 0.85), 'steel', '#806040', 10); m.lathe([(0, 0.72), (0.2, 0.72), (0.21, 0.78), (0, 0.8)], (x, 0, 0.85), 'velvet', '#7a1a2a', 14)
@model('earth')
def orbs(m):
    """Floating lamps."""
    r = np.random.default_rng(8)
    for i in range(7):
        p = (r.uniform(-1, 1), r.uniform(0, 0.8), r.uniform(-1, 1)); s = r.uniform(0.06, 0.16); m.ball(p, s, 'glow', ['#ff4050', '#ff8040', '#c03080'][i % 3], 12); m.cyl((p[0], p[1] + s, p[2]), 0.004, 3 - p[1], 'plain', BLACK, 3, caps=False)
    m.bake = dict(ground=False)
@model('earth')
def neon(m):
    pts = [(math.cos(a) * 0.8, math.sin(a * 2) * 0.3, 0.05) for a in np.linspace(0, 6.283, 40)]
    m.tube(pts, 0.025, 'glow', '#ff3060', 6, caps=False); ring(m, (0, 0, 0.05), 1.0, 0.02, 'glow', '#4060ff', 40, 5, 'z'); m.bake = dict(ground=False)
@model('earth')
def hightable(m):
    m.lathe([(0.25, 0), (0.25, 0.03), (0.04, 0.08), (0.04, 1.0), (0.4, 1.02), (0.4, 1.05), (0, 1.05)], (0, 0, 0), 'steel', '#40383a', 20); ring(m, (0, 1.03, 0), 0.41, 0.012, 'glow', '#ff3050', 24, 4)

# ---- Chelsea's studio
@model('earth')
def divan(m):
    """A reclining couch for neuroaesthetic work."""
    m.lathe([(0.4, 0), (0.4, 0.04), (0.1, 0.1), (0.1, 0.35)], (0, 0, 0), 'steel', '#c0b0a0', 20)
    pts = geo.spline([(0, 0.45, 1.0), (0, 0.5, 0.5), (0, 0.42, 0.0), (0, 0.6, -0.5), (0, 1.0, -0.9)], 16)
    m.tube(pts, 0.36, 'leather', '#c8b8a8', 16, flat=0.25, up=(0, 1, 0)); m.tube(pts - [0, 0.08, 0], 0.38, 'gloss', '#f0ece4', 16, flat=0.12, up=(0, 1, 0))
    ring(m, (0, 1.15, -0.95), 0.3, 0.03, 'steel', '#c0b0a0', 24, 6, 'z', -0.3, 3.44); ring(m, (0, 1.15, -0.95), 0.26, 0.012, 'glow', '#40e0a0', 24, 4, 'z', 0, 3.14)
@model('earth')
def chime(m):
    """A hanging mobile of glass."""
    r = np.random.default_rng(4)
    for i in range(16):
        a = i * 2.4; d = 0.1 + i * 0.04; y = -r.uniform(0.3, 1.4); x, z = math.cos(a) * d, math.sin(a) * d
        m.tube([(x, 0, z), (x, y, z)], 0.003, 'steel', STEEL, 3, caps=False); m.ball((x, y, z), (0.04, 0.1, 0.04), 'glow' if i % 3 == 0 else 'glass', ['#e0a060', '#60c0a0', '#c080c0'][i % 3], 8)
    m.bake = dict(ground=False)

# ---- cell
@model('earth')
def celltable(m):
    m.box((0, 0.76, 0), (1.4, 0.05, 0.8), 'steel', '#8a8e92', 0.01); m.box((0, 0.38, 0), (0.3, 0.74, 0.3), 'metal', '#5a5e62'); m.box((0, 0.02, 0), (0.7, 0.04, 0.6), 'metal', '#5a5e62')
    with m((0.2, 0.8, -0.1), (0, 30, 0)): m.box((0, 0, 0), (0.2, 0.035, 0.05), 'plain', '#1a1a1c'); m.box((-0.07, 0, 0.07), (0.045, 0.03, 0.11), 'plain', '#2a2a2c', rot=(0, 12, 0))
@model('earth')
def cellstool(m): scan(m, 'metal_stool_02')
@model('earth')
def celldoor(m):
    m.box((0, 1.1, 0.04), (1.2, 2.2, 0.08), 'cladding', '#6a7078', 0.01, uvs=0.6); m.box((0, 1.6, 0.085), (0.4, 0.15, 0.02), 'glass', '#101418')
    for s in (-1, 1): m.box((s * 0.66, 1.15, 0.06), (0.12, 2.3, 0.12), 'metal', DARK)
    m.box((0, 2.3, 0.06), (1.44, 0.12, 0.12), 'metal', DARK); m.box((0.45, 1.05, 0.11), (0.05, 0.25, 0.05), 'steel', STEEL)
@model('earth')
def cagelamp(m):
    m.cyl((0, 0, 0), 0.01, 0.8, 'plain', BLACK, 4); m.lathe([(0.3, -0.15), (0.08, 0.02), (0, 0.03)], (0, 0, 0), 'metal', '#4a5048', 16); m.lathe([(0, 0.02), (0.29, -0.15)], (0, 0, 0), 'plain', '#c8c8c0', 16)
    m.ball((0, -0.1, 0), 0.07, 'glow', '#ffe0b0', 10); m.bake = dict(ground=False)

# ---- outdoors
@model('earth')
def swings(m):
    for s in (-1, 1):
        for z in (-1, 1): m.tube([(s * 2, 0, z * 1.0), (s * 1.8, 2.6, 0)], 0.05, 'gloss', '#3a6a8a', 8)
    m.tube([(-1.9, 2.6, 0), (1.9, 2.6, 0)], 0.06, 'gloss', '#3a6a8a', 8)
    for x in (-0.8, 0.8):
        for s in (-1, 1): m.tube([(x + s * 0.22, 2.6, 0), (x + s * 0.22, 0.5, 0.1 * x)], 0.01, 'steel', STEEL, 4)
        m.box((x, 0.5, 0.1 * x), (0.5, 0.04, 0.2), 'plain', '#202024')
@model('earth')
def climber(m):
    """A geodesic climbing dome."""
    R = 2.4; rows = [[(math.cos(a) * R * math.cos(e), R * math.sin(e), math.sin(a) * R * math.cos(e)) for a in np.linspace(0, 6.283, n, endpoint=False) + j * 0.3] for j, (e, n) in enumerate(((0, 10), (0.5, 10), (1.0, 5), (1.5707, 1)))]
    for j in range(3):
        A, B = rows[j], rows[j + 1]
        for i, p in enumerate(A):
            if j: m.tube([p, A[(i + 1) % len(A)]], 0.035, 'gloss', '#c05030', 6, caps=False)
            near = sorted(B, key=lambda q: np.linalg.norm(np.subtract(p, q)))[:2 if len(B) > 1 else 1]
            for q in near: m.tube([p, q], 0.035, 'gloss', '#d0a030', 6, caps=False)
            m.ball(p, 0.06, 'steel', STEEL, 6)
@model('earth')
def slide(m):
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * 0.6, 1.5, sz * 0.6), (0.1, 3, 0.1), 'wood', '#8a6a50')
    m.box((0, 1.6, 0), (1.3, 0.08, 1.3), 'wood', '#a08060'); m.cyl((0, 3, 0), 1.1, 0.7, 'gloss', '#3a7a5a', 4, r2=0, rot=(0, 45, 0))
    pts = geo.spline([(0, 1.6, 0.6), (0, 1.3, 1.3), (0, 0.5, 2.6), (0, 0.3, 3.4)], 12); m.tube(pts, 0.35, 'steel', '#c0c4c8', 10, flat=0.1, up=(0, 1, 0))
    for s in (-1, 1): m.tube(pts + [s * 0.35, 0.1, 0], 0.04, 'gloss', '#c05030', 6); m.tube([(s * 0.3, 0, -1.6), (s * 0.3, 1.6, -0.65)], 0.04, 'wood', '#8a6a50', 6)
    for i in range(5): m.tube([(-0.3, 0.3 + i * 0.3, -1.42 + i * 0.18), (0.3, 0.3 + i * 0.3, -1.42 + i * 0.18)], 0.025, 'steel', STEEL, 5)
@model('earth')
def fence(m):
    for x in (-1.5, 1.5): m.cyl((x, 0, 0), 0.04, 2.2, 'steel', '#70767c', 6)
    for y in (0.1, 2.15): m.tube([(-1.5, y, 0), (1.5, y, 0)], 0.025, 'steel', '#70767c', 5, caps=False)
    for i in range(15): m.box((-1.4 + i * 0.2, 1.12, 0), (0.02, 2.05, 0.02), 'steel', '#60666c', -1)
@model('earth')
def bench(m):
    for i in range(4): m.box((0, 0.45, -0.18 + i * 0.12), (1.8, 0.04, 0.1), 'wood', '#8a6a50')
    for i in range(2): m.box((0, 0.65 + i * 0.15, -0.26 - i * 0.03), (1.8, 0.1, 0.04), 'wood', '#8a6a50')
    for s in (-1, 1): m.box((s * 0.7, 0.22, 0), (0.08, 0.44, 0.45), 'concrete', '#a0a0a0'); m.box((s * 0.7, 0.65, -0.3), (0.05, 0.45, 0.04), 'steel', DARK)
@model('earth')
def stone(m): scan(m, 'rock_07', s=0.8, sink=0.2)
@model('earth')
def boulder(m): scan(m, 'boulder_01', s=1.6, sink=0.15)
@model('earth')
def tree(m): broadleaf(m, 10, 4.2, 'oak', 2, 110, 2.4, limbs=7, pull=0.4)
@model('earth')
def tree2(m): broadleaf(m, 10, 4, 'maple', 11, 100, 2.3, fork=0.35)
@model('earth')
def treefar(m): broadleaf(m, 11, 4.5, 'oak', 2, 30, 3.8, limbs=6, lod=0.5)
@model('earth')
def bush(m): shrub(m, 'oak', 11)
@model('earth')
def tufts(m): tuft(m, 'grass', 4, 0.7, lean=0.45)
@model('earth')
def school(m):
    m.box((0, 4, 0), (30, 8, 12), 'formwork', '#c8c0b4', 0.05); m.box((0, 8.2, 0), (31, 0.5, 13), 'concrete', '#a0a0a0')
    for y in (2.2, 5.8):
        for i in range(9):
            x = -12.8 + i * 3.2
            if y < 3 and i == 4: continue
            m.quad((x, y, 6.02), 2.6, 1.8, 'glass', '#2a3440'); m.box((x, y - 0.95, 6.1), (2.8, 0.1, 0.25), 'concrete', '#b0b0b0'); m.box((x, y, 6.05), (0.06, 1.8, 0.06), 'steel', DARK)
    m.box((0, 1.3, 6.02), (3, 2.6, 0.1), 'glass', '#202830'); m.box((0, 3.0, 7.2), (5, 0.25, 2.6), 'concrete', '#b8b0a4')
    for s in (-1, 1): m.cyl((s * 2.2, 0, 8.2), 0.12, 3, 'steel', '#70767c', 10)

def tower(m, w, d, h, seed, mat='facade'):
    r = np.random.default_rng(seed); y = 0; k = 1.0
    m.box((0, 3, 0), (w + 2, 6, d + 2), 'formwork', '#80848c')
    for i in range(int(w // 4)): m.quad((-w / 2 + 2 + i * 4, 2.2, d / 2 + 1.02), 3, 3, 'glow', ['#806040', '#40506a', '#6a5040', '#303848'][r.integers(4)])
    y = 6
    while y < h:
        seg = min(h - y, r.uniform(25, 50)); W, D = w * k, d * k
        m.box((0, y + seg / 2, 0), (W, seg, D), 'windows', '#a0a8b8', -1)
        for sx in (-1, 1):
            for sz in (-1, 1): m.box((sx * W / 2, y + seg / 2, sz * D / 2), (1.2, seg, 1.2), mat, '#70747c', -1)
        for i in range(1, 4): m.box((-W / 2 + W * i / 4, y + seg / 2, D / 2 + 0.2), (0.4, seg, 0.6), 'metal', '#60646c', -1)
        y += seg; m.box((0, y, 0), (W + 1.5, 1.2, D + 1.5), 'concrete', '#70747c', -1); m.box((0, y - 0.7, 0), (W + 1.6, 0.2, D + 1.6), 'glow', ['#30507a', '#7a5030', '#50307a'][seed % 3], -1)
        k *= 0.82
    m.cyl((0, y, 0), 0.5, 15, 'steel', '#60646c', 6, r2=0.1); m.ball((0, y + 15, 0), 0.6, 'glow', '#ff2010', 6)
    m.bake = dict(rays=2)
@model('earth')
def tower1(m): tower(m, 20, 20, 110, 1)
@model('earth')
def tower2(m): tower(m, 26, 18, 80, 2)
@model('earth')
def tower3(m): tower(m, 16, 16, 150, 3)
@model('earth')
def heaven(m):
    """The gates of Heaven: a pale, windowless monolith."""
    m.box((0, 20, 0), (40, 40, 16), 'slabs', '#d8d4cc', 0.1)
    for i in range(13): m.box((-18 + i * 3, 22, 8.4), (0.8, 36, 1.2), 'marble', '#e0dcd4', 0.05)
    m.box((0, 2.5, 8.1), (8, 5, 0.4), 'glow', '#a89878'); m.box((0, 5.5, 10), (12, 0.6, 5), 'marble', '#e0dcd4', 0.05)
    for s in (-1, 1): m.box((s * 5.5, 2.6, 12), (0.8, 5.2, 0.8), 'marble', '#e0dcd4')
    m.box((0, 40.5, 8), (40, 0.4, 0.4), 'glow', '#c0b090')
@model('earth')
def streetlamp(m):
    m.tube([(0, 0, 0), (0, 5, 0), (0, 5.8, 0.5), (0, 6, 1.8)], [0.1, 0.07, 0.06, 0.05], 'steel', '#40444a', 8, n=10)
    m.box((0, 5.95, 2.0), (0.3, 0.08, 0.9), 'metal', DARK); m.box((0, 5.9, 2.0), (0.22, 0.02, 0.8), 'glow', '#ffd0a0')
@model('earth')
def planter(m):
    m.box((0, 0.4, 0), (3, 0.8, 1.2), 'formwork', '#90949a', 0.03, uvs=0.5); m.box((0, 0.8, 0), (2.8, 0.02, 1.0), 'soil', '#806050')
    for x in (-0.9, 0, 0.9): crown(m, (x, 1.2, 0), (0.6, 0.45, 0.5), 'oak', 14, 0.8, int(x * 10) + 20)
@model('earth')
def kiosk(m):
    m.box((0, 1.3, 0), (1.4, 2.6, 0.4), 'metal', '#3a3e46', 0.04)
    for s, ry in ((1, 0), (-1, 180)): m.quad((0, 1.5, s * 0.205), 1.2, 1.9, 'screen', rot=(0, ry, 0), uv=(0, 0, 0.5, 1))
@model('earth')
def car(m):
    loft(m, [(2.3, 0.7, 0.2, 0.55), (1.8, 0.95, 0.35, 0.65), (0.5, 1.0, 0.4, 0.7), (-1.8, 0.98, 0.4, 0.72), (-2.3, 0.8, 0.3, 0.7)], 'gloss', '#5a606a', 20, 0.5)
    loft(m, [(1.0, 0.8, 0.05, 1.0), (0.2, 0.75, 0.35, 1.15), (-1.0, 0.75, 0.35, 1.15), (-1.7, 0.8, 0.05, 1.05)], 'glass', '#10141a', 16, 0.6)
    for sx in (-1, 1):
        for z in (-1.4, 1.4): m.cyl((sx * 0.8, 0.36, z), 0.36, 0.25, 'plain', '#141416', 16, rot=(0, 0, -90 * sx))
    m.box((0, 0.75, 2.28), (1.3, 0.06, 0.06), 'glow', '#c0d0ff'); m.box((0, 0.85, -2.3), (1.4, 0.06, 0.06), 'glow', '#ff2010')
@model('earth')
def barrier(m): scan(m, 'concrete_road_barrier')


# ================================================================== clutter
def reg(f): REG.setdefault('clutter', []).append(f); return f
@reg
def toolbox(m): scan(m, 'metal_toolbox')
@reg
def medkit(m): scan(m, 'medical_box'); scan(m, 'medical_box', (0.03, 0.1, 0), 15)
@reg
def pcrate(m): scan(m, 'plastic_crate_01', s=1.3); scan(m, 'plastic_crate_01', (0, 0.34, 0), 8, 1.3)
@reg
def container(m): scan(m, 'industrial_pastic_container')
@reg
def jerrycan(m): scan(m, 'plastic_jerrycan', s=1.3)
@reg
def gastank(m): scan(m, 'propane_tank', s=1.2)
@reg
def cart(m): scan(m, 'tool_cart', s=0.85)
@reg
def chest(m): scan(m, 'metal_tool_chest')
@reg
def boxes(m): scan(m, 'cardboard_box_01'); scan(m, 'cardboard_box_01', (0.02, 0.34, 0), 20, 0.8)
@reg
def utility(m): scan(m, 'utility_box_01')
@reg
def trashcan(m): scan(m, 'metal_trash_can')
@reg
def cablecoil(m):
    t = np.linspace(0, 1, 80); a = t * 6.283 * 5; rr = 0.25 + 0.1 * np.sin(t * 20) * 0.5 + t * 0.05
    m.tube(np.c_[np.cos(a) * rr, 0.02 + t * 0.08, np.sin(a) * rr], 0.018, 'plain', '#1e2024', 5); m.tube([(0.3, 0.1, 0), (0.5, 0.02, 0.2), (0.8, 0.02, 0.1)], 0.018, 'plain', '#1e2024', 5, n=6)
@reg
def canisters(m):
    for i, (x, z) in enumerate(((0, 0), (0.26, 0.05), (0.12, 0.25))):
        m.lathe([(0, 0), (0.11, 0), (0.12, 0.03), (0.12, 0.6), (0.08, 0.7), (0.03, 0.74), (0.03, 0.8), (0, 0.8)], (x, 0, z), 'gloss', ['#c8ccd0', '#c86a28', '#5a7a90'][i], 12); m.cyl((x, 0.4, z), 0.123, 0.06, 'plain', BLACK, 12, caps=False)
@reg
def case(m):
    m.box((0, 0.15, 0), (0.6, 0.3, 0.4), 'plain', '#3a3e44', 0.03); m.box((0, 0.2, 0), (0.62, 0.03, 0.42), 'plain', '#2a2c30')
    for s in (-1, 1): m.box((s * 0.18, 0.2, 0.215), (0.06, 0.08, 0.02), 'steel', STEEL)
    m.box((0, 0.31, 0), (0.2, 0.02, 0.04), 'plain', ORANGE)
@reg
def duffel(m):
    m.tube([(-0.35, 0.16, 0), (-0.3, 0.17, 0), (0.3, 0.17, 0), (0.35, 0.16, 0)], [0.1, 0.18, 0.18, 0.1], 'linen', '#4a5460', 12, flat=0.9)
    for s in (-1, 1): ring(m, (s * 0.15, 0.17, 0), 0.18, 0.012, 'plain', BLACK, 12, 4, 'x', flat=2)
@reg
def bulbs(m):
    for i in range(4): m.lathe([(0, 0), (0.03, 0), (0.045, 0.06), (0.04, 0.13), (0.012, 0.18), (0.012, 0.22), (0, 0.22)], (math.cos(i * 2) * 0.1, 0, math.sin(i * 2) * 0.1), 'gloss', ['#c08040', '#6080a0', '#a0a0a0', '#80a060'][i], 8)
@reg
def bookpile(m):
    r = np.random.default_rng(1); y = 0
    for i in range(5):
        t = r.uniform(0.03, 0.05); m.box((0, y + t / 2, 0), (0.2, t, 0.26), 'plain', ['#6a3a34', '#34485a', '#8a7a5a', '#3a3a44', '#b0a898'][i], rot=(0, r.uniform(-20, 20), 0)); y += t
@reg
def smallplant(m): plant(m, (0, 0, 0), 0.8, '#4a4e54')
@reg
def wastebin(m): m.lathe([(0, 0), (0.12, 0), (0.15, 0.32), (0.14, 0.32), (0.11, 0.02), (0, 0.02)], (0, 0, 0), 'steel', '#8a8e92', 14)
@reg
def bollard(m): m.lathe([(0.12, 0), (0.1, 0.9), (0.08, 0.95), (0, 0.96)], (0, 0, 0), 'steel', '#50545a', 12); m.cyl((0, 0.75, 0), 0.106, 0.05, 'glow', '#6080c0', 12, caps=False)
@reg
def pebbles(m):
    r = np.random.default_rng(5)
    for i in range(6):
        with m((r.uniform(-.4, .4), 0, r.uniform(-.4, .4))): s = r.uniform(0.05, 0.14); rock(m, (s, s * 0.6, s), i, 'cragrock', '#a09890', 6)
@reg
def chips(m):
    r = np.random.default_rng(6)
    for i in range(7):
        s = r.uniform(0.05, 0.2); m.box(r.normal(0, 0.4, 3), (s, s * 0.15, s * 0.7), 'baklava', '#a89890', rot=tuple(r.uniform(0, 180, 3)))
    m.bake = dict(ground=False, rays=2)
@reg
def spores(m):
    r = np.random.default_rng(7)
    for i in range(6): s = r.uniform(0.04, 0.12); m.ball(r.normal(0, 0.3, 3), s, 'flesh', '#8a6a64', 8, bump=0.2, seed=i)
    m.bake = dict(ground=False, rays=2)
@reg
def scrap(m):
    r = np.random.default_rng(8)
    for i in range(6): m.box((r.uniform(-.4, .4), 0.02 + i * 0.015, r.uniform(-.3, .3)), (r.uniform(.1, .4), 0.02, r.uniform(.1, .3)), 'metal', '#70767c', rot=(r.uniform(-8, 8), r.uniform(0, 180), 0))


if __name__ == '__main__':
    a = args(); pv = 'preview' in a; groups = [g for g in a if g in REG] or list(REG)
    only = [x for x in a if x not in REG and x != 'preview']
    for g in groups:
        bl.reset(); ms = []
        for f in REG[g]:
            if only and f.__name__ not in only: continue
            m = Model(f.__name__); f(m); ms.append(m)
        if ms: export(g if not only else 'test', ms, preview=pv, rays=10)
