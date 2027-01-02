"""Window joinery, curtains and blinds. The glazed opening is 1.1 x 1.4 m standing on y = 0, facing +z.
  blender -b --python windows.py -- [preview]"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../art'))
from craft import *

W, H = 1.1, 1.4
kit.SCALE.update(rooms_cloth=0.5)


def setup(A):
    A.surface('rooms_cloth', kind='custom', tile=True)
    A.surface('rooms_paint', kind='custom', tile=True)
    A.surface('rooms_brass', kind='custom', tile=True)


def sash(m, x, y, w, h, z, nx, ny, mat, col, t=0.045, d=0.04):
    frame(m, (x, y, z), w - 2 * t, h - 2 * t, [(0, 0), (0, d * .5), (t * .2, d * .8), (t * .3, d), (t, d), (t, 0)], mat, col)
    bead = [(-.012, 0), (-.012, d * .4), (-.005, d * .8), (.005, d * .8), (.012, d * .4), (.012, 0)]
    iw, ih = w - 2 * t, h - 2 * t
    for i in range(1, nx):
        bx = x - iw / 2 + iw * i / nx; bar(m, (bx, y - ih / 2, z), (bx, y + ih / 2, z), bead, mat, col)
    for j in range(1, ny):
        by = y - ih / 2 + ih * j / ny; bar(m, (x - iw / 2, by, z + .001), (x + iw / 2, by, z + .001), bead, mat, col)


def casing(m, mat, col, depth=0.09, w=0.09, kind='ogee', sill=None):
    # reveal, then architrave on three sides
    frame(m, (0, H / 2, 0), W, H, [(0, 0), (0, depth), (0.02, depth)], mat, col)
    x, y = W / 2, H
    sweep(m, [(x, 0, depth - 0.03), (x, y, depth - 0.03), (-x, y, depth - 0.03), (-x, 0, depth - 0.03)], [(a, b + 0.03) if b else (a, -depth + 0.03) for a, b in mould(w, 0.03, kind)], mat, col)
    sm, sc = sill or (mat, col)
    bar(m, (-x - w - 0.05, 0, 0), (x + w + 0.05, 0, 0), [(0, 0), (0, depth + .05), (.01, depth + .065), (.03, depth + .065), (.04, depth + .05), (.04, 0)], sm, sc)
    bar(m, (-x - w, -0.04, depth - 0.03), (x + w, -0.04, depth - 0.03), [(0, 0), (0, .05), (.06, .05), (.08, .03), (.08, -depth + .03)], mat, col)


def handle(m, x, y, z, col=BRASS):
    m.box((x, y, z + .005), (.022, .07, .01), 'rooms_brass', col, .003)
    m.tube([(x, y, z), (x, y, z + .03), (x, y - .02, z + .035), (x, y - .1, z + .035)], .008, 'rooms_brass', col, 6)


@model('windows')
def window(m):
    """A painted casement with two leaves under a transom."""
    m.bake = dict(ground=False, dist=0.3); C, M = '#e4e0d6', 'rooms_paint'
    m.quad((0, H / 2, .012), W, H, 'pane'); casing(m, M, C)
    ty = H * 0.74
    for s in (-1, 1): sash(m, s * W / 4, ty / 2, W / 2, ty, .02, 2, 3, M, C)
    sash(m, 0, (ty + H) / 2, W, H - ty, .02, 4, 1, M, C)
    handle(m, .022, ty * .5, .06)


@model('windows')
def rooms_lodgewin(m):
    """Heavy timber window of the lodge."""
    m.bake = dict(ground=False, dist=0.3); C, M = '#8a6444', 'wood'
    m.quad((0, H / 2, .012), W, H, 'pane'); casing(m, M, C, 0.1, 0.12, 'flat')
    for s in (-1, 1): sash(m, s * W / 4, H / 2, W / 2, H, .03, 2, 4, M, '#7a5638', .05, .05)
    handle(m, .025, H * .45, .08, IRON)


@model('windows')
def rooms_steelwin(m):
    """A plain aluminium window of the kind found in flats and wards."""
    m.bake = dict(ground=False, dist=0.3); C, M = '#c8ccd0', 'rooms_paint'
    m.quad((0, H / 2, .012), W, H, 'pane'); casing(m, 'plaster', '#e8e6e0', 0.1, 0.03, 'flat', ('marble', '#d8d4cc'))
    frame(m, (0, H / 2, .015), W - .08, H - .08, mould(.04, .05, 'flat'), M, C)
    sash(m, -W / 4 + .01, H / 2, W / 2 - .02, H - .08, .02, 1, 1, M, C, .04, .03)
    sash(m, W / 4 - .01, H / 2, W / 2 - .02, H - .08, .05, 1, 1, M, C, .04, .03)
    bar(m, (-W / 2 + .04, H * .72, .02), (W / 2 - .04, H * .72, .02), mould(.03, .06, 'bead'), M, C)
    handle(m, .0, H * .45, .08, '#a0a4a8')


def rod(m, y, z, half, col=BRASS, mat='rooms_brass'):
    m.tube([(-half, y, z), (half, y, z)], .014, mat, col, 10)
    for s in (-1, 1):
        m.lathe([(0, 0), (.02, .005), (.015, .02), (.032, .045), (.02, .07), (0, .085)], (s * half, y, z), mat, col, 12, (0, 0, -90 * s))
        m.tube([(s * (half - .08), y, 0), (s * (half - .08), y, z)], .01, mat, col, 6)


def pair(m, drop, tie=None, mat='rooms_cloth', rodm=('rooms_brass', BRASS), width=0.42):
    m.bake = dict(ground=False, dist=0.25); top, z = H + 0.17, 0.24
    rod(m, top + .03, z, W / 2 + .42, rodm[1], rodm[0])
    for s in (-1, 1):
        with m((0, 0, 0), sc=(s, 1, 1)):
            x0 = -W / 2 - .36
            drape(m, x0, x0 + width, -drop, top, z, 6, .04, mat, '#ffffff', seed=3 + s, tie=tie)
            for i in range(7): ring(m, (x0 + width * i / 6, top + .025, z), .024, .005, rodm[0], rodm[1], 10, 4, (0, 0, 90))
            if tie:
                ty = -drop + (top + drop) * tie[0]; tw = width * (1 - tie[1])
                a = np.linspace(0, 2 * np.pi, 16, endpoint=False)
                m.raw(geo.tube(np.stack([x0 + tw / 2 + np.cos(a) * (tw / 2 + .01), np.full(16, ty), z + np.sin(a) * .075], 1), .018, 6, closed=True), 'rooms_cloth', '#c8b080')


@model('windows')
def curtains(m): pair(m, 0.62)


@model('windows')
def rooms_drapes(m): pair(m, 0.64, tie=(0.38, 0.45), width=0.5)


@model('windows')
def rooms_shortcur(m): pair(m, 0.12, rodm=('steel', '#a8a8a8'), width=0.36)


@model('windows')
def rooms_blind(m):
    """A venetian blind drawn two thirds up."""
    m.bake = dict(ground=False, dist=0.1); C = '#d8d8d0'; z = 0.11
    m.box((0, H - .02, z), (W - .02, .04, .05), 'rooms_paint', C)
    n = 22
    for i in range(n):
        y = H - .07 - i * .03 if i < 8 else H - .07 - 8 * .03 - (i - 8) * .007
        m.box((0, y, z), (W - .04, .004, .04), 'rooms_paint', C, rot=(50 if i < 8 else 5, 0, 0))
    yb = H - .07 - 8 * .03 - 14 * .007
    m.box((0, yb - .01, z), (W - .04, .015, .045), 'rooms_paint', C)
    for x in (-.35, .35): m.box((x, (H + yb) / 2, z + .022), (.006, H - yb, .003), 'plain', '#b0b0a8')
    m.tube([(.5, H, z + .03), (.5, H * .4, z + .04)], .003, 'plain', '#c0c0b8', 4); m.ball((.5, H * .4, z + .04), .012, 'plain', '#c0c0b8', 6)


build('rooms', setup)
