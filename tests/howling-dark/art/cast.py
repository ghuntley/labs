"""The cast of Howling Dark. python cast.py [name ...]"""
import sys
from multiprocessing import Pool
import numpy as np, cv2
from figure import *

CAST = {}
MET = lambda r=.4: 2 + r
GLOW = 9.0
MB, FB = 'Male_Adult_20', 'Female_Adult_07'  # plain long-sleeved base bodies


def who(f): CAST[f.__name__] = f; return f


def man(head, size=768, body=MB, scale=1.0): return Fig(body, head, size, scale=scale)
def woman(head, size=768, body=FB, scale=1.0): return Fig(body, head, size, female=True, scale=scale)


# ------------------------------------------------------------------ helpers
def eyes(f, col, whole=False, glow=False, gain=2.2):
    t = f.head.tex; S = t.shape[0]
    v, u = np.mgrid[0:S, 0:S] / S
    # the eyeball sits in the lower left of every Rocketbox head atlas
    d = np.hypot(u - .265, v - .935)
    m = ss(.085, .07, d) if whole else ss(.026, .02, d)
    if whole: f.paint(m, col, f.head, 0, GLOW if glow else .15)
    else:
        L = lum(t[..., :3])[..., None]
        t[..., :3] = t[..., :3] * (1 - m[..., None]) + np.clip(hexc(col) * (L * gain), 0, 1) * m[..., None]


def skin(f, col, contrast=.8, hands=True, rough=.5):
    P, N, R = f.head.g(); S = P.shape[0]; v, u = np.mgrid[0:S, 0:S] / S
    m = (v < .74) & (R >= 0)
    f.dye(m, col, contrast, part=f.head, rough=rough, flat=.3)
    if hands: f.dye(f.coords()['hands'], col, contrast, rough=rough, flat=.4)


def bald(f):
    f.hair = None
    P, N, R = f.head.g(); e = f.J['eyeL']; hz = f.J['head'][2]
    m = ((P[..., 1] > e[1] + .05 * f.k) | ((P[..., 2] < hz - .01) & (P[..., 1] > e[1] - .1))) & (R >= 0)
    f.dye(m, f.skin0 * .95, .3, part=f.head, flat=1, rough=.45)


def boots(f, C, col='#111114', top=.5):
    m = (C['legs'] & (C['y'] < top)) | C['feet']
    f.dye(m, col, .7, rough=.35, flat=.7)


def uniform(f, col, trim=None, legs=None, boot='#111114', gloves=None, rough=.7):
    C = f.suit(col, rough, gloves=gloves, shoes=boot, contrast=.7, flat=.8)
    if legs: f.dye(C['legs'], legs, .7, rough=rough, flat=.8)
    if boot: boots(f, C, boot)
    if trim:
        x, y = C['x'], C['y']
        f.paint(C['torso'] & C['front'] & (np.abs(x + .07) < .007) & (y > 1.0), trim, rough=.4)
        f.paint(C['arms'] & (np.abs(C['arm'] - .93) < .015), trim, rough=.4)
        f.paint(C['legs'] & (np.abs(C['z'] - .0) < .012) & (C['ax'] > .13) & (y > .5), trim)
    return C


def belt(f, col='#15130f', buckle='#b08a40', h=.055):
    y = f.J['hips'][1] + .1 * f.k
    f.band(y, col, h, grow=.02, rough=.4)
    if buckle: f.box((0, y, f.surf(0, y) + .025), (.07, .06, .02), buckle, 'hips', .008, MET(.3))


def highcollar(f, col, inner=None, h=.11, span=2.2):
    k = f.k; y0 = f.J['neck'][1] - .02 * k; cz = f.J['neck'][2] + .01
    a = np.linspace(np.pi - span, np.pi + span, 21)
    G = []
    for t in np.linspace(0, 1, 5):
        r = (.085 + .03 * t) * k
        hh = h * (1 - .55 * np.abs(a - np.pi) / span)
        G.append(np.stack([np.sin(a) * r, y0 + t * hh, cz + np.cos(a) * r * 1.05], 1))
    V, T, UV = grid(np.array(G)); T = outward(V, T, np.array([0, y0, cz])); N = vnormals(V, T)
    f.gear.add(V, T, UV, col, {'upper': .7, 'neck': .3}, .7, N=N)
    f.gear.add(V - N * .005, T[:, ::-1], UV, inner or col, {'upper': .7, 'neck': .3}, .7, N=-N)


def standcollar(f, col, trim=None, h=.05):
    """A close standing collar fitted round the neck, dipping at the throat."""
    k = f.k; top = f.J['jaw'][1] - .07 * k
    P = np.concatenate([f.head.V, f.body.V]); P = P[(np.abs(P[:, 0]) < .16 * k) & (np.abs(P[:, 1] - top) < .12 * k)]
    sel = f.head.V[np.abs(f.head.V[:, 1] - (top + .01 * k)) < .012 * k]
    cz = (sel[:, 2].max() + sel[:, 2].min()) / 2
    ang = np.arctan2(P[:, 0], P[:, 2] - cz); rad = np.hypot(P[:, 0], P[:, 2] - cz)
    n = 33; a = np.linspace(-np.pi, np.pi, n)
    def ring(y):
        out = []
        for i, q in enumerate(a):
            m = (np.abs((ang - q + np.pi) % (2 * np.pi) - np.pi) < .25) & (np.abs(P[:, 1] - y[i]) < .015 * k)
            out.append(rad[m].max() if m.any() else .06 * k)
        out = np.minimum(np.array(out), .11 * k)
        for _ in range(3): out = (np.roll(out, 1) + 2 * out + np.roll(out, -1)) / 4
        out[-1] = out[0] = (out[0] + out[-1]) / 2
        return out
    y1 = top + .012 * k - .022 * k * np.clip(np.cos(a), 0, 1) ** 2 + .012 * k * np.clip(-np.cos(a), 0, 1)
    r1 = ring(y1); y0 = y1 - h * k; r0 = np.maximum(ring(y0), r1)
    G = []
    for t, g in ((0, .012), (.5, .009), (.92, .008), (1, .005), (.97, -.004)):
        r = r0 + (r1 - r0) * t + g * k
        G.append(np.stack([np.sin(a) * r, y0 + (y1 - y0) * t, cz + np.cos(a) * r], 1))
    V, T, UV = grid(np.array(G)); T = outward(V, T, np.array([0, top, cz]))
    tex = cloth(col, 7, var=.06)
    if trim: tex[int(128 * .55):int(128 * .72)] = hexc(trim)
    f.gear.add(V, T, UV, col, rough=.7, tex=tex, W=f.skin_to(V, [f.head, f.body], 10))


def cape(f, col, inner=None, length=1.25, width=.42, trim=None):
    k = f.k; y0 = f.J['uaL'][1] + .06 * k; zb = f.surf(0, y0 - .2, False)
    tex = cloth(col, 5, var=.1)
    if trim: tex = tex.copy(); tex[-8:] = hexc(trim); tex[:, :5] = hexc(trim); tex[:, -5:] = hexc(trim)
    G = []
    for t in np.linspace(0, 1, 12):
        u = np.linspace(-1, 1, 17)
        w = (.17 + (width - .17) * t ** .8) * k
        wrap = (1 - t) * .16 * k + .05
        z = zb - .03 - .16 * t * k + wrap * u ** 2 + .025 * np.sin(u * 9) * t
        G.append(np.stack([u * w, y0 - t * length * k + 0 * u, z], 1))
    V, T, UV = grid(np.array(G)); T = outward(V, T, np.array([0, y0 - .5, .3])); N = vnormals(V, T)
    t = np.clip((y0 - V[:, 1]) / (length * k), 0, 1)
    W = np.zeros((len(V), NB)); a = ss(0, .5, t); b = ss(.4, 1, t) * .35; l = ss(-.2, .2, V[:, 0])
    W[:, BI['upper']] = 1 - a; W[:, BI['hips']] = a * (1 - b) + 0; W[:, BI['thL']] = a * b * l; W[:, BI['thR']] = a * b * (1 - l)
    f.gear.add(V, T, UV, col, rough=.8, tex=tex, W=W, N=N)
    f.gear.add(V - N * .006, T[:, ::-1], UV, inner or col, rough=.8, tex=cloth(inner or col, 6), W=W, N=-N)


def coat(f, col, length=.75, flare=.1, trim=None, split=True, **o):
    tex = cloth(col, 4, var=.08)
    if trim: tex[-6:] = hexc(trim); tex[:, :4] = hexc(trim); tex[:, -4:] = hexc(trim)
    f.skirt(col, length * f.k, flare, split=split, rough=.75, tex=tex, **{'grow': .015, **o})


def robe(f, col, trim=None, sash=None):
    C = f.suit(col, .85, shoes='#1a1612', contrast=.6, flat=.9)
    f.paint(C['torso'] & C['front'] & (np.abs(C['x'] - (C['y'] - 1.2) * .5) < .018) & (C['y'] > 1.05), trim or '#000000')
    coat(f, col, .88, .14, trim, split=False)
    f.sleeves(.07, col)
    if sash: f.band(f.J['hips'][1] + .1 * f.k, sash, .09, grow=.03, rough=.6)
    return C


def pauldrons(f, col, rough=MET(.4), s=1.0, both=True):
    for sd, g in (('L', 1), ('R', -1)):
        if not both and sd == 'L': continue
        c = f.J['ua' + sd] + np.array([g * .02, .03, 0])
        V, T, UV = blob(c, np.array([.1, .075, .1]) * s * f.k, 12, 8)
        f.gear.add(V, T, UV, col, {'ua' + sd: .6, 'clav' + sd: .4}, rough)


def armour(f, col, under='#141416', tabard=None, trim=None, rough=.35, shoulders=True):
    f.inflate(.012, lambda V, r: ((r == 0) | (r == 1) | (r == 3)).astype(float))
    C = f.suit(under, .7, gloves=under, shoes=col, contrast=.6, flat=.9)
    y, ax, arm = C['y'], C['ax'], C['arm']
    chest = C['torso'] & (y > 1.08) & (y < 1.47) & (ax < .2)
    plates = chest | (C['arms'] & (((arm > .08) & (arm < .42)) | ((arm > .58) & (arm < .95)))) | (C['legs'] & (((y > .58) & (y < .85)) | (y < .46)))
    f.dye(plates, col, .5, rough=rough, flat=.9); f.bump(plates, 1.5)
    seg = chest & (y < 1.24) & ((y * 22) % 1 < .15)
    f.paint(seg, under, rough=.7); f.bump(-seg.astype(float), 1.5)
    if trim: f.paint(chest & (np.abs(y - 1.245) < .008), trim, rough=MET(.3))
    if tabard:
        tb = C['body'] & (ax < .09) & (y < 1.22) & (y > .6)
        f.dye(tb, tabard, .6, rough=.8, flat=.8)
        k = f.k; y0 = f.J['hips'][1] + .08 * k
        for sg in (1, -1):
            z = f.surf(0, y0, sg > 0) + sg * .03
            G = np.array([[(x, y0 - t * .42 * k, z + sg * .05 * t) for x in np.linspace(-.1, .1, 5)] for t in np.linspace(0, 1, 6)])
            V, T, UV = grid(G); T = outward(V, T, np.array([0, y0 - .2, 0])); N = vnormals(V, T)
            w = np.clip((y0 - V[:, 1]) / .42, 0, 1) * .6; l = ss(-.1, .1, V[:, 0])
            W = np.zeros((len(V), NB)); W[:, BI['hips']] = 1 - w; W[:, BI['thL']] = w * l; W[:, BI['thR']] = w * (1 - l)
            f.gear.add(V, T, UV, tabard, rough=.8, W=W, N=N); f.gear.add(V - N * .005, T[:, ::-1], UV, tabard, rough=.8, W=W, N=-N)
    if shoulders: pauldrons(f, col, rough)
    for sd in 'LR': f.pad('sh' + sd, .02, 'ft' + sd, (.11, .12, .06), col, rough=rough)
    belt(f, under, trim or '#555555')
    return C


def plate(col, trim=None, S=128, rows=0):
    """A worn ceramic plate, edged and optionally banded."""
    t = cloth(col, 11, S, .05); v, u = np.mgrid[0:S, 0:S] / S
    edge = np.minimum(v, 1 - v)
    t = t * (.72 + .28 * ss(0, .12, edge))[..., None]
    if rows:
        q = (v * rows) % 1; t = t * (.6 + .4 * ss(0, .25, q))[..., None]
    if trim: t[(edge > .05) & (edge < .1)] = hexc(trim)
    return t.astype(np.float32)


def harness(f, col, trim=None, rough=.35):
    """Modelled plate over a painted suit: cuirass, banded belly, layered shoulders and limb guards."""
    k = f.k; y = lambda m: m * k
    top, mid, low = f.J['uaL'][1] - .01 * k, y(1.2), f.J['hips'][1] + .13 * k
    f.shell(col, mid - .01, top, .018, rough, plate(col, trim), keel=.01)
    f.shell(col, low, mid, .01, rough, plate(col, None, rows=4), rows=6)
    for sd, g in (('L', 1), ('R', -1)):
        c = f.J['ua' + sd]
        V, T, UV = blob(c + np.array([g * .015, .025, 0]) * k, np.array([.085, .06, .09]) * k, 16, 10)
        f.gear.add(V, T, UV, col, {'ua' + sd: .6, 'clav' + sd: .4}, rough, plate(col))
        f.guard('ua' + sd, 'fa' + sd, .15, .6, col, .012, rough, plate(col, None, rows=3))
        f.guard('fa' + sd, 'hand' + sd, .2, .9, col, .01, rough, plate(col, trim))
        f.guard('th' + sd, 'sh' + sd, .4, .85, col, .006, rough, plate(col))
        f.guard('sh' + sd, 'ft' + sd, .15, .85, col, .01, rough, plate(col, trim))
    f.neckroll('#2a2c32', .02, .01, -.03)


def helm(f, col, visor=None, rough=.3, crest=None):
    f.hair = None; k = f.k
    c = (f.J['eyeL'] + f.J['eyeR']) / 2 + np.array([0, -.005, -.085]) * k
    V, T, UV = blob(c, np.array([.118, .15, .14]) * k, 20, 14)
    f.gear.add(V, T, UV, col, 'head', rough)
    if visor:
        V, T, UV = blob(c + np.array([0, .01, .1]) * k, np.array([.09, .03, .05]) * k, 14, 8)
        f.gear.add(V, T, UV, visor[0], 'head', visor[1])
    if crest:
        V, T, UV, N = rbox(c + np.array([0, .16, -.01]) * k, np.array([.03, .07, .24]) * k, .012)
        f.gear.add(V, T, UV, crest, 'head', .8, N=N)
    f.neckroll(col, .035)


def eyepatch(f):
    e = f.J['eyeL'] + np.array([0, 0, .022])
    V, T, UV = blob(e, np.array([.026, .022, .01]), 10, 6); f.gear.add(V, T, UV, '#0c0c0c', 'head', .5)
    F = f.face(); f.paint((np.abs(F['y'] - (.03 - F['x'] * .6)) < .004) * F['ok'], '#0c0c0c', f.head)


def braid(f, col, length=.5, ribbon=None, r=.03):
    k = f.k; b = f.J['head'] + np.array([0, .06, -.09]) * k
    path = np.array([b + np.array([0, -t * length, -.06 * min(1, t * 3) - .03 * t]) for t in np.linspace(0, 1, 14)])
    rad = np.array([r * (1 - .6 * t) * (1 + .25 * np.sin(t * 40)) for t in np.linspace(0, 1, 14)])
    V, T, UV = tube(path, rad, 8)
    w = ss(b[1], b[1] - .25, V[:, 1]); W = np.zeros((len(V), NB)); W[:, BI['head']] = 1 - w; W[:, BI['upper']] = w
    f.gear.add(V, T, UV, col, rough=.5, tex=strands(col, 8), W=W)
    if ribbon:
        V, T, UV = tube(path[9:11], rad[9:11] * 1.3, 8); f.gear.add(V, T, UV, ribbon, 'upper', .5)


# ------------------------------------------------------------------ the Red Company
@who
def hadrian():
    f = man('Business_Male_01', 1024, scale=1.03)
    f.haircol('#141318'); eyes(f, '#7a58b0', gain=1.3)
    C = uniform(f, '#17171c', '#a01820', gloves='#101013')
    coat(f, '#16161b', .78, .1, '#8a141c')
    standcollar(f, '#17171c', '#8a141c')
    f.locks('#15141a', .24, 60, clear=.012)
    belt(f)
    return f


@who
def hadrian_armour():
    f = man('Business_Male_01', 1024, scale=1.03)
    f.haircol('#141318'); eyes(f, '#7a58b0', gain=1.3)
    # borrowed legion kit: bone-white plate over a dark suit, with a red tabard
    armour(f, '#a0a3a8', '#2a2c32', '#7a1418', '#8a8c90', shoulders=False)
    harness(f, '#a4a7ac', '#8a1a20', .4)
    f.grime(.25)
    f.locks('#15141a', .22, 60, clear=.03)
    return f


@who
def valka():
    f = woman('Female_Adult_12', 1024)
    f.haircol('#3a0c10'); eyes(f, '#d8a030', gain=1.5)
    C = uniform(f, '#8a1c1c', None, '#26262c', '#1a1412')
    f.dye(C['torso'] & C['front'] & (C['ax'] < .06), '#1c1c22', .6, flat=.8)
    # tattooed left forearm
    arm = C['arms'] & (C['x'] > 0) & (C['arm'] > .55)
    f.dye(arm | C['hands'], f.skin0 * .95, .5, flat=.8, rough=.5)
    ink = arm & (np.sin(C['arm'] * 90 + np.sin(C['z'] * 120) * 2) > .55)
    f.paint(ink * .8, '#1a2030')
    belt(f, '#2a1c14', '#888888', .04)
    return f


@who
def lin():
    f = man('Male_Adult_09', 1024, scale=1.02)
    C = uniform(f, '#121216', '#b8b8c0', gloves='#0c0c0e')
    f.paint(C['torso'] & C['front'] & (np.abs(C['x'] - .09) < .03) & (np.abs(C['y'] - 1.36) < .015), '#c8a040', rough=MET(.3))
    highcollar(f, '#121216', h=.06, span=2.8); belt(f, '#0c0c0e', '#c0c0c8')
    coat(f, '#121216', .3, .04)
    return f


@who
def jinan():
    f = woman('Female_Adult_03', 1024)
    f.haircol('#120c0a')
    C = uniform(f, '#7a1620', '#d8a040', '#5a1018')
    f.dye(C['torso'] & (np.abs(C['x'] + (C['y'] - 1.25) * .8) < .04), '#2a4aa0', .6, flat=.8)
    belt(f, '#2a1a10'); braid(f, '#120c0a', .5, '#3070e0')
    return f


@who
def switch():
    f = man('Male_Adult_06', 768)
    f.haircol('#8a4a2a', .8)
    uniform(f, '#6a1420', '#c8a040'); belt(f)
    return f


@who
def ghen():
    f = man('Male_Adult_12', 768, scale=1.12); f.bulk(1.25, 0, 1.6)
    C = uniform(f, '#6a1420', '#c8a040')
    for i in range(3): f.paint(C['arms'] & (np.abs(C['arm'] - (.2 + i * .05)) < .012), '#d8b040')
    belt(f)
    return f


@who
def pallino():
    f = man('Male_Adult_05', 768, scale=1.04); f.bulk(1.12, 0, 1.3)
    f.haircol('#9a9a98')
    C = uniform(f, '#6a1420', '#c8a040')
    for i in range(3): f.paint(C['arms'] & (np.abs(C['arm'] - (.2 + i * .05)) < .012), '#d8b040')
    eyepatch(f); belt(f)
    return f


@who
def siran():
    f = woman('Business_Female_01', 768, scale=1.03); bald(f)
    C = uniform(f, '#6a1420', '#c8a040')
    for i in range(3): f.paint(C['arms'] & (np.abs(C['arm'] - (.2 + i * .05)) < .012), '#d8b040')
    belt(f)
    return f


@who
def elara():
    f = woman('Female_Adult_09', 512); uniform(f, '#5a1820', '#a08040'); return f


@who
def crim():
    f = man('Male_Adult_17', 768)
    C = uniform(f, '#a02028', '#e8e0d0', '#e0d8c8', '#3a1a10')
    f.paint(C['torso'] & (np.sin(C['x'] * 60 + np.sin(C['y'] * 40) * 3) * np.sin(C['y'] * 70) > .7), '#e8e0d0')
    coat(f, '#a02028', .6, .08, '#e8e0d0'); belt(f, '#e8e0d0', None, .07)
    return f


@who
def ilex():
    f = woman('Female_Adult_17', 768, scale=1.02)
    skin(f, '#5f8a48', .8); f.haircol('#2a3a1a')
    uniform(f, '#5a1820', '#a08040'); f.bulk(.92, 0, .9)
    return f


@who
def corvo():
    f = woman('Female_Adult_04', 1024, scale=1.14)
    f.haircol('#d8b060'); f.mane('#d0a858', .42, .2, 22)
    C = uniform(f, '#3a1418', '#c8a040', '#1c1c20')
    coat(f, '#3a1418', .6, .08, '#c8a040'); belt(f)
    return f


@who
def durand():
    f = man('Male_Adult_08', 512); uniform(f, '#4a1820', '#a08040', '#202024'); f.glasses('#30343a'); return f


@who
def okoyo():
    f = woman('Medical_Female_01', 512, 'Medical_Female_01'); return f


@who
def greenlaw():
    f = woman('Female_Adult_13', 512); uniform(f, '#141418', '#a0a0a8'); belt(f, '#0c0c0e', '#c0c0c8'); return f


@who
def merc():
    f = man('Male_Adult_10', 512); C = uniform(f, '#6a1a20', None, '#2a2424'); f.grime(.3); pauldrons(f, '#5a1418', .5, both=False); return f


@who
def merc2():
    f = woman('Female_Adult_14', 512); uniform(f, '#6a1a20', None, '#2a2424'); f.grime(.3); return f


# ------------------------------------------------------------------ the Empire
@who
def smythe():
    f = woman('Female_Adult_14', 1024, scale=.97); f.bulk(1.15, .02, 1.2)
    f.haircol('#6a5a48')
    armour(f, '#e4dccb', '#1a1a1e', None, '#c8a040')
    cape(f, '#8a1418', '#5a0c10', 1.15, .4, '#c8a040')
    return f


@who
def crossflane():
    f = man('Male_Adult_03', 768, scale=1.08)
    armour(f, '#e4dccb', '#1a1a1e', '#8a1418', '#c8a040'); f.mustache('#c8c8c8', thick=.01)
    return f


@who
def hauptmann():
    f = man('Male_Adult_05', 768, scale=1.12); f.haircol('#5a5654')
    C = uniform(f, '#121216', '#c8a040')
    f.paint(C['torso'] & C['front'] & (np.abs(C['x'] - .09) < .04) & (np.abs(C['y'] - 1.36) < .03) & ((C['x'] * 60) % 1 < .6), '#c8a040', rough=MET(.3))
    f.mustache('#5a5654', curl=1, thick=.01, width=.035); pauldrons(f, '#c8a040', MET(.3), .7); belt(f)
    return f


@who
def officer():
    f = man('Business_Male_03', 512); uniform(f, '#141418', '#a0a0a8'); belt(f, '#0c0c0e', '#c0c0c8'); return f


@who
def legion():
    f = man('Male_Adult_20', 512); armour(f, '#d8d2c4', '#141416', '#8a1418'); helm(f, '#dcd6c8'); return f


@who
def jaddian():
    f = man('Male_Adult_20', 512); armour(f, '#b8c0c8', '#1a2a50', '#d86a18', '#2a50b0', MET(.25)); helm(f, '#c0c8d0', ('#101820', .1), MET(.25), '#d86a18'); return f


@who
def gibson():
    f = man('Male_Adult_03', 768); f.haircol('#d0d0cc'); robe(f, '#2f5a34', '#1e3a22', '#6a5a3a'); return f


@who
def varro():
    f = man('Business_Male_03', 768, scale=1.07); f.haircol('#101010'); robe(f, '#2a6a40', '#b08a40', '#1a3a24'); return f


@who
def alistair():
    f = man('Male_Adult_14', 512, scale=1.08); uniform(f, '#101014', '#8a1018'); coat(f, '#101014', .8); highcollar(f, '#101014', '#600a10'); return f


@who
def emperor():
    f = man('Male_Adult_06', 768, scale=1.1); f.haircol('#b03a14')
    C = uniform(f, '#b01c14', '#e0b040', '#b01c14', '#e8e0d0')
    f.dye(C['torso'] & (np.abs(C['x'] - (C['y'] - 1.25)) < .07), '#f0ece4', .6, flat=.8)
    cape(f, '#f0ece4', '#e0d8c8', 1.3, .45, '#e0b040'); highcollar(f, '#b01c14', '#e0b040', .1)
    return f


# ------------------------------------------------------------------ outsiders
@who
def samir():
    f = man('Business_Male_04', 512, scale=.95); f.bulk(1.15, .1, 1.2); uniform(f, '#5a4a3a', None, '#3a3028', '#201810'); coat(f, '#5a4a3a', .5); return f


@who
def painted():
    f = man('Male_Adult_11', 1024, scale=1.05); f.bulk(.9, 0, .85)
    skin(f, '#e8e4e0', .6, rough=.3); f.haircol('#c01010'); eyes(f, '#101010', True)
    F = f.face(); ink = (np.abs(np.sin(F['x'] * 70 + np.sin(F['y'] * 50) * 2.5)) < .12) & (F['x'] > 0) & F['ok']
    f.paint(ink * .9, '#101018', f.head)
    C = uniform(f, '#0e0e12', None, None, '#0a0a0c', rough=.3)
    dots = (C['torso'] | C['arms']) & (np.hypot((C['x'] * 14) % 1 - .5, (C['y'] * 14) % 1 - .5) < .16)
    f.paint(dots, '#c0c8d0', rough=MET(.2))
    return f


@who
def som():
    f = man('Male_Adult_14', 512); skin(f, '#a8a098', .7); eyes(f, '#60ff90', True, True)
    uniform(f, '#5a5a44', None, '#4a4636', '#222018'); f.grime(.4); return f


@who
def somguard():
    f = man('Male_Adult_20', 512); armour(f, '#2a2c30', '#101012', None, '#6a6a70', MET(.5)); helm(f, '#2a2c30', ('#60ff90', GLOW), MET(.5)); return f


@who
def cento():
    f = man('Male_Adult_14', 512, 'Medical_Male_01', .88)
    e = f.J['eyeR'] + [0, 0, .03]; V, T, UV = tube([e, e + [0, 0, .04]], [.024, .02], 10); f.gear.add(V, T, UV, '#8a7040', 'head', MET(.3))
    return f


@who
def brevon():
    f = man('Business_Male_07', 768, 'Business_Male_05'); C = f.coords()
    f.dye((C['torso'] | C['arms'] | C['legs']) & (lum(f.body.tex[..., :3]) < .5), '#3a2a40', .9, flat=.5); f.dye(C['hands'], '#151515', .6, flat=.6); f.glasses(); return f


@who
def lady():
    f = woman('Business_Female_04', 512); f.haircol('#5a1020'); uniform(f, '#2a3040', None, None, '#151515'); coat(f, '#2a3040', .85, .1, '#a0a0b0', False); return f


@who
def cyborg():
    f = man('Male_Adult_11', 512, scale=1.08)
    armour(f, '#8a9098', '#202428', None, '#40c0ff', MET(.3)); helm(f, '#8a9098', ('#40c0ff', GLOW), MET(.3)); return f


@who
def civ():
    f = man('Sports_Male_03', 512, 'Male_Adult_10'); C = f.coords(); f.dye(C['torso'] | C['arms'], '#4a5a6a', .8, flat=.6); f.dye(C['legs'], '#2a2a30', .8, flat=.6); coat(f, '#4a5a6a', .5); return f


@who
def civ2():
    f = woman('Female_Adult_07', 512); uniform(f, '#6a5a3a', None, '#2a2622', '#1a1410'); coat(f, '#6a5a3a', .55); return f


@who
def jari():
    f = man('Business_Male_07', 512); skin(f, '#8a9aa8', 1.0, rough=.25); eyes(f, '#c0e0ff', True, True)
    robe(f, '#3a3a44', '#22222a'); f.grime(.4, '#1a2030'); return f


@who
def noble():
    f = man('Business_Male_02', 768); f.haircol('#c8c8c8'); robe(f, '#5a2a50', '#c8a040', '#c8a040'); return f


@who
def noble2():
    f = woman('Business_Female_03', 512); f.haircol('#b0b0b8'); robe(f, '#2a3a6a', '#c0c0d0', '#c0c0d0'); return f


@who
def noble3():
    f = man('Business_Male_05', 512); f.haircol('#b0b0b0'); robe(f, '#7a4a1a', '#e0c080', '#e0c080'); return f


@who
def beggar():
    f = woman('Business_Female_02', 512, scale=.95); f.haircol('#888888'); robe(f, '#4a4034', '#3a3228'); f.grime(.6); return f


# ------------------------------------------------------------------ Vorgossos
@who
def kharn():
    f = man('Male_Adult_09', 1024, scale=1.04)
    f.mane('#1c1a1c', .45, .22, 26); eyes(f, '#050505', True)
    G = '#a87c26'
    C = f.suit(G, .45, shoes='#141416', contrast=.8, flat=.8, cover_neck=False)
    bare = C['torso'] & ((C['front'] & (C['ax'] < .06 + (C['y'] - 1.0) * .1)) | ((C['y'] > 1.38) & (C['ax'] < .085)))
    f.dye(bare, f.skin0 * .85, .6, flat=.6, rough=.5)
    f.paint((C['torso'] | C['arms']) & ~bare & (np.abs(np.sin(C['x'] * 25 + np.sin(C['y'] * 18) * 3)) < .12), '#1a1408')
    f.dye(C['legs'], '#141416', .6, flat=.8)
    coat(f, G, .7, .05, '#1a1408', drape=True, grow=.03); f.sleeves(.07, G)
    # sockets in the flesh, and the hoses that feed them
    k = f.k
    for x, y in ((-.045, 1.33), (.045, 1.33), (-.035, 1.2), (.035, 1.2), (0, 1.1)):
        near = bare & (np.hypot(C['x'] - x, C['y'] - y) < .015); p = C['P'][near].mean(0).astype(float)
        V, T, UV = tube([p - [0, 0, .01], p + [0, 0, .012]], [.016, .013], 10, up=(0, 1, 0)); f.gear.add(V, T, UV, '#8a8c90', 'chest' if y > 1.25 else 'spine', MET(.3))
        s = 1 if x >= 0 else -1
        path = [p + [0, 0, .01], p + [s * .01, -.03, .03], p + [s * .04, -.1, .035], p + [s * .09, -.16, .02], p + [s * .14, -.18, -.03]]
        V, T, UV = tube(path, .006, 6); f.gear.add(V, T, UV, '#202226', rough=.4, W=f.skin_to(V, n=10))
    return f


@who
def yume():
    f = man('Male_Adult_11', 768, scale=1.05); f.bulk(.9, 0, .85)
    C = f.suit('#1c1c20', .5, gloves='#d8d0c0', shoes='#111111', flat=.9)
    f.dye(C['arms'] & (C['arm'] > .6), '#8a8478', .5, rough=MET(.4), flat=.9)
    coat(f, '#1c1c20', .5, .05, '#c8a040')
    k = f.k; c = (f.J['eyeL'] + f.J['eyeR']) / 2 + np.array([0, -.01, -.08]) * k
    S = 128; v, u = np.mgrid[0:S, 0:S] / S
    tex = np.tile(hexc('#e0d8c4'), (S, S, 1))
    # blob u wraps from +x toward +z; the left eye sits near u=.2
    d = np.hypot((u - .2) * 2, v - .47)
    tex[(d < .09) & (d > .06)] = hexc('#d0a030'); tex[d < .06] = hexc('#080808')
    tex[(np.abs(u - .2) < .006) & (v > .55) & (v < .75)] = hexc('#d0a030')
    V, T, UV = blob(c, np.array([.105, .14, .125]) * k, 24, 16); f.gear.add(V, T, UV, '#e0d8c4', 'head', .25, tex.astype(np.float32))
    return f


def child(src, female, scale, col):
    f = Fig(src, size=512, female=female, scale=scale); k = f.k
    f.inflate(.02, lambda V, r: np.where((r == 0) | (r == 1) | (r == 3), 1.0, 0) * ss(.08, .2, V[:, 1] / k))
    f.haircol('#0c0c10'); robe(f, col, '#c8a040', '#c8a040'); return f


@who
def suzuha(): return child('Female_Child_01', True, 1.12, '#1c1c24')


@who
def ren(): return child('Male_Child_01', False, .92, '#2a2a34')


@who
def calvert():
    f = man('Business_Male_07', 512); f.bulk(.85, 0, .8)
    skin(f, '#b8b0a8', 1.0); C = f.suit('#3a3c42', MET(.4), gloves='#3a3c42', shoes='#3a3c42', flat=.9)
    f.paint((C['torso'] | C['arms'] | C['legs']) & ((C['y'] * 18) % 1 < .2), '#15161a', rough=.6)
    return f


# ------------------------------------------------------------------ the Cielcin
def cielcin(size, cloth_c, trim, plate=None, horn='#d8d0c0', scale=1.12, n=7, hl=1.0, mark=None, robed=False, rings=None):
    f = man('Male_Adult_11', size, scale=scale)
    skin(f, '#d8dce4', .9, rough=.45); eyes(f, '#020203', True)
    F = f.face()
    sock = np.hypot((F['ax'] - .032) / .026, F['y'] / .02)
    f.paint(ss(1.3, .8, sock) * F['front'] * .85, '#0a0a10', f.head, 0, .2)
    f.paint((np.abs(F['ax'] - .008) < .003) * (np.abs(F['y'] - F['nose']) < .01) * F['front'], '#101018', f.head)
    f.paint((np.abs(F['y'] - F['lip'] + .004) < .006) * (F['ax'] < .03) * F['front'] * .8, '#20202c', f.head)
    if mark: f.paint((np.abs(np.sin(F['ax'] * 160 + F['y'] * 60)) < .2) * (F['y'] < -.01) * F['front'] * .8, mark, f.head)
    k = f.k; e = (f.J['eyeL'] + f.J['eyeR']) / 2; c = np.array([0, e[1] + .05 * k, f.J['head'][2] + .03 * k])
    f.haircol('#d8d8dc')
    S = 64; v = np.linspace(0, 1, S)[:, None, None]
    htex = (hexc(horn) * (.45 + .55 * ss(0, .7, v)) * (.93 + .07 * np.sin(v * 60)) * np.ones((S, S, 3))).astype(np.float32)
    ring = f.head_ring(c[1], 36, -.004)
    V, T, UV = tube(np.vstack([ring, ring[:1]]), .012 * k, 6, 1.2, up=(0, 1, 0), cap=False); f.gear.add(V, T, UV, horn, 'head', .5, np.full((8, 8, 3), .5, np.float32) * hexc(horn))
    for i in range(n):
        u = i / (n - 1) * 2 - 1  # -1..1 around the brow, from temple to temple
        a = u * 2.3; d = np.array([np.sin(a), 0, np.cos(a)])
        b = ring[int(round((a + np.pi) / (2 * np.pi) * 36)) % 36]
        L = (.08 + .06 * (1 - abs(u)) + .03 * (i % 2)) * hl * k
        ts = np.linspace(0, 1, 10)
        # each horn leaves the brow outward, rises and sweeps back
        path = np.array([b + d * L * (.75 * t - .4 * t * t) + np.array([0, L * (.95 * t - .1), -L * .6 * t * t]) for t in ts])
        r = (.02 + .006 * (1 - abs(u))) * k * (1 - ts) ** .7 * (1 + .08 * np.sin(ts * 20)) + .001
        V, T, UV = tube(path, r, 8, .8, up=(d[2], 0, -d[0])); f.gear.add(V, T, UV, horn, 'head', .4, htex)
        if rings and i % 2 == 0:
            for q in (2, 4):
                V, T, UV = tube([path[q], (path[q] + path[q + 1]) / 2], [r[q] * 1.25, r[q] * 1.2], 8); f.gear.add(V, T, UV, rings, 'head', MET(.25))
    braid(f, '#e8e8ec', .6, None, .035)
    if robed: robe(f, cloth_c, trim, trim)
    else:
        C = armour(f, plate, cloth_c, trim, None, .3)
        f.dye(C['hands'], '#d0d4dc', .6, flat=.6)
    f.stretch = dict(limb=1.22, thin=.82, trunk=1.08)
    return f


@who
def tanaran(): return cielcin(1024, '#1e3a2a', '#0e1210', robed=True, hl=.9, n=5)


@who
def aranata():
    f = cielcin(1024, '#101018', '#1a2a70', '#16161c', '#a8acb8', 1.25, 9, 1.5, rings='#e0e4f0')
    f.stretch = dict(limb=1.18, thin=1.0, trunk=1.06)
    cape(f, '#101830', '#0a0a14', 1.3, .5, '#c0c8d8'); return f


@who
def oalicomn(): return cielcin(768, '#1a1a40', '#c0c8d8', '#2a2c48', '#c8c0b0', 1.15, 7, 1.1, '#203080')


@who
def warrior(): return cielcin(512, '#101018', '#1a2450', '#1c1c26', '#c0b8a8', 1.1, 5, 1.0)


@who
def nobuta(): return cielcin(512, '#2a2a50', '#a0a8c0', scale=.9, n=5, hl=.5, robed=True)


def build(n):
    f = CAST[n](); f.save(n, 80 if f.size > 768 else 72, detail=True)


if __name__ == '__main__':
    names = sys.argv[1:] or list(CAST)
    with Pool(3) as p: p.map(build, names, 1)
