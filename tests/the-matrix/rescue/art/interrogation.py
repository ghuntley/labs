"""Hero props of the interrogation: the perforated chair, handcuffs, electrode pads, the instrument
tray, the trolley of monitoring gear and the laptops. Built into office.glb by office.py."""
import math, random
from mathutils import Vector
from kit import *

CHROME = P('#c4c9c8', 'chrome'); NICKEL = P('#a9aeae', 'metal'); STEEL = P('#8d9492', 'metal'); GUNM = P('#3a3e40', 'metal')
BLACK = P('#151717', 'satin'); RUBBER = P('#121313', 'matte'); SHELL = P('#1b1d1e', 'gloss'); HIDE = T('leather', 0.35, '#262828')
SCREEN = T('screens', 1, ao=False)


def scr(b, i, w, h, x=0, y=0, z=0):
    """Screen quad facing +Z showing cell i of the 2x2 screen atlas."""
    u, v = (i % 2) * 0.5, 0.5 - (i // 2) * 0.5
    b.quad((x - w / 2, y - h / 2, z), (x + w / 2, y - h / 2, z), (x + w / 2, y + h / 2, z), (x - w / 2, y + h / 2, z), SCREEN, uv=(u + 0.01, v + 0.01, u + 0.49, v + 0.49))


def screw(b, x, y, z, r=0.004, m=STEEL, axis='+z'):
    b.bolt(x, y, z, r, m, axis)


# ------------------------------------------------------------------ chair
def chair(b, n=10, lo=False):
    """Tubular chrome frame, perforated moulded back with a carrying slot, padded arms. Faces +Z.
    The gap under the back leaves room for cuffed wrists (view/restraints.js)."""
    q = 5
    R = 0.0135
    for s in (-1, 1):
        x = s * 0.245
        # one bent tube: front leg, seat rail, rear leg
        b.tube(bend([(x * 1.04, 0.012, 0.25), (x, 0.415, 0.2), (x, 0.405, -0.2), (x * 1.06, 0.012, -0.3)], 0.07, 6), R, CHROME, n, True)
        for fx, fz in ((x * 1.04, 0.25), (x * 1.06, -0.3)):
            b.lathe([(0, 0), (0.016, 0), (0.017, 0.006), (0.015, 0.022), (0.0138, 0.026)], RUBBER, n, fx, 0, fz)
        # back upright rising from the rear bend
        b.tube(spline([(x, 0.39, -0.215), (x * 0.97, 0.5, -0.245), (x * 0.96, 0.66, -0.262), (x * 0.8, 0.78, -0.265)], q), 0.012, CHROME, n, True)
        # arm loop
        b.tube(spline([(x, 0.41, -0.17), (x * 1.1, 0.52, -0.2), (x * 1.16, 0.63, -0.17), (x * 1.18, 0.655, -0.05), (x * 1.17, 0.65, 0.12), (x * 1.12, 0.6, 0.2), (x * 1.03, 0.47, 0.2), (x, 0.415, 0.17)], q), 0.0115, CHROME, n)
        with b.at(x * 1.18, 0.668, -0.01, ry=s * -0.03):
            b.rbox(0, 0, 0, 0.052, 0.024, 0.25, 0.011, HIDE, 3, bulge=0.003)
            b.box(0, -0.012, 0, 0.03, 0.008, 0.2, GUNM)
            for zz in (-0.07, 0.07): screw(b, 0, -0.016, zz, 0.005, STEEL, '-y')
        # welded collars
        for zz, yy in ((-0.17, 0.408), (0.17, 0.414)):
            b.rod((x, yy, zz - 0.02), (x, yy, zz + 0.02), R * 1.18, CHROME, n)
    # stretchers and the pair of rails seen through the gap under the back
    b.rod((-0.245, 0.405, 0.17), (0.245, 0.405, 0.17), 0.011, CHROME, n, False)
    b.rod((-0.245, 0.398, -0.14), (0.245, 0.398, -0.14), 0.011, CHROME, n, False)
    b.rod((-0.25, 0.2, -0.255), (0.25, 0.2, -0.255), 0.009, CHROME, n, False)
    for yy in (0.6, 0.64):
        b.tube(bend([(-0.236, yy, -0.262), (-0.2, yy, -0.235), (0.2, yy, -0.235), (0.236, yy, -0.262)], 0.02, 3), 0.008, CHROME, n)

    # seat: dished pan with a waterfall front
    def seat(u, v):
        x = (u - 0.5) * 2; z = (v - 0.5) * 2
        w = 0.235 - 0.02 * max(0, -z) - 0.03 * (abs(z) ** 6)
        X = x * w; Z = z * 0.2 + 0.045
        Y = 0.448 + 0.018 * x * x - 0.012 * (1 - z * z) * 0.5 - 0.05 * max(0, z - 0.6) ** 2 * 6 - 0.008 * z
        return (X, Y, -Z)
    b.shell(12, 12, seat, 0.035, HIDE, 60)
    # under-pan
    b.shell(8, 8, lambda u, v: (lambda p: (p[0] * 0.96, p[1] - 0.034, p[2] * 0.96))(seat(u, v)), 0.008, SHELL, 60)

    # back: a curved perforated shell
    with b.at(0, 0.83, -0.27, rx=-0.17):
        mk = b.since()
        W, H = 0.43, 0.3
        out = smooth2([(-0.17, -H / 2), (0, -H / 2 - 0.008), (0.17, -H / 2), (0.205, -H / 2 + 0.05), (W / 2, 0.02), (W / 2 - 0.005, H / 2 - 0.05), (0.17, H / 2), (0, H / 2 + 0.01),
                       (-0.17, H / 2), (-W / 2 + 0.005, H / 2 - 0.05), (-W / 2, 0.02), (-0.205, -H / 2 + 0.05)], 4)
        holes = [ellipse(0.0165, 0.018, 8 if lo else 12, (i - 2) * 0.062, -0.095 + j * 0.056) for i in range(5) for j in range(3)]
        holes.append(rrect(0.25, 0.026, 0.012, 4, 0, 0.09))
        b.extrude(out, 0.014, SHELL, 0.004, 0, holes, 1)
        # rolled rim
        b.tube([(p[0] * 0.985, p[1] * 0.985, -0.004) for p in out], 0.011, SHELL, 8, closed=True)
        for s in (-1, 1):
            b.box(s * 0.178, -0.05, -0.012, 0.026, 0.13, 0.012, GUNM, bev=0.004)
            for yy in (-0.1, 0.0): screw(b, s * 0.178, yy, -0.018, 0.006, CHROME, '-z')
        b.warp(mk, lambda p: (p.x, p.y, p.z + 0.9 * p.x * p.x - 0.25 * (p.y + 0.05) ** 2))


# ------------------------------------------------------------------ restraints
def cuff(b):
    """One handcuff around the Z axis, lock body toward +X. Inner opening about 76 x 64 mm."""
    rx, ry = 0.041, 0.035
    def band(a0, a1, w, r0, r1, z, m, k=14):
        o = [(math.cos(a0 + (a1 - a0) * i / k) * (rx + r1), math.sin(a0 + (a1 - a0) * i / k) * (ry + r1)) for i in range(k + 1)]
        i_ = [(math.cos(a0 + (a1 - a0) * i / k) * (rx + r0), math.sin(a0 + (a1 - a0) * i / k) * (ry + r0)) for i in range(k, -1, -1)]
        b.extrude(o + i_, w, m, 0.0007, z, (), 1)
    # twin cheek plates and the single swinging bow between them
    for z in (-0.0042, 0.0042): band(math.radians(-40), math.radians(175), 0.003, 0, 0.0085, z, NICKEL)
    band(math.radians(160), math.radians(330), 0.0045, 0.0005, 0.008, 0, CHROME)
    # ratchet teeth on the bow
    for i in range(0 if b.lo else 7):
        a = math.radians(290 + i * 5); c, s = math.cos(a), math.sin(a)
        with b.at(c * (rx + 0.008), s * (ry + 0.008), 0, rz=a): b.slab([(0, -0.0015), (0.0018, 0.001), (0, 0.0015)], 0.004, CHROME)
    # lock housing
    body = smooth2([(0.03, 0.03), (0.046, 0.03), (0.062, 0.016), (0.066, 0.0), (0.062, -0.018), (0.046, -0.03), (0.032, -0.03), (0.04, -0.012), (0.042, 0.01)], 3)
    b.extrude(body, 0.0125, NICKEL, 0.0015, 0, (), 2)
    for z in (() if b.lo else (-1, 1)):
        for (x, y) in ((0.05, 0.022), (0.05, -0.022), (0.06, 0.012)):
            with b.at(x, y, z * 0.0062, rx=z * PI / 2): b.lathe([(0.0032, 0), (0.0028, 0.001), (0, 0.0016)], CHROME, 8)
        with b.at(0.056, -0.006, z * 0.0063):
            b.slab(circle(0.0035, 10), 0.0006, RUBBER); b.box(0, -0.004, 0, 0.0025, 0.006, 0.0006, RUBBER)
    # hinge rivet
    a = math.radians(168)
    with b.at(math.cos(a) * (rx + 0.004), math.sin(a) * (ry + 0.004), -0.0065, rx=PI / 2): b.cyl(0, 0, 0, 0.0035, 0.013, CHROME, 10)
    # swivel
    with b.at(0.064, 0, 0, rz=-PI / 2):
        b.lathe([(0.005, 0), (0.005, 0.004), (0.0035, 0.005), (0.0035, 0.008), (0, 0.008)], CHROME, 10)
        b.ring(0, 0.012, 0, 0.005, 0.0018, CHROME, 12, 6)


def link(b):
    """One chain link along X."""
    pts = [(x, y, 0) for x, y in rrect(0.016, 0.009, 0.0045, 3)]
    b.tube(pts, 0.0019, CHROME, 6, closed=True)


def pad(b):
    """Electrode pad lying on the XY plane, facing +Z, lead leaving toward -Y."""
    with b.at(rx=PI / 2):
        b.lathe([(0, -0.002), (0.015, -0.002), (0.015, 0.0012), (0.011, 0.0022), (0.009, 0.003)], P('#8e908a', 'satin'), 20)
        b.lathe([(0.0095, 0.0025), (0.0095, 0.006), (0.007, 0.009), (0, 0.0095)], P('#b4b6ae', 'satin'), 16)
        b.lathe([(0.0045, 0.009), (0.0045, 0.011), (0, 0.0115)], P('#1a1c1c', 'satin'), 12)
    b.rod((0, -0.006, 0.007), (0, -0.024, 0.006), 0.0045, P('#a0a29a', 'satin'), 8, True, 0.0034)


# ------------------------------------------------------------------ instruments
def syringe(b, fluid='#8a5a1c', n=10):
    """Glass and steel syringe along +Y, 0.2 m."""
    b.lathe([(0, 0), (0.011, 0), (0.012, 0.002), (0.011, 0.004), (0.003, 0.006), (0.003, 0.035)], CHROME, n)
    b.lathe([(0.004, 0.034), (0.012, 0.035), (0.0125, 0.04), (0.011, 0.044)], CHROME, n)
    b.box(0, 0.04, 0, 0.05, 0.004, 0.012, CHROME, bev=0.0015)
    b.lathe([(0.0085, 0.06), (0.0085, 0.125), (0.004, 0.132)], P(fluid, 'gloss'), n)
    b.lathe([(0.0088, 0.056), (0.0088, 0.06)], RUBBER, n)
    b.lathe([(0.0105, 0.044), (0.0105, 0.126), (0.005, 0.134)], P('#c0d0cc', 'glass'), n)
    for s in (-1, 1): b.box(s * 0.0112, 0.085, 0, 0.002, 0.085, 0.006, CHROME)
    for t in range(0 if b.lo else 8): b.box(0.0124, 0.055 + t * 0.009, 0, 0.0006, 0.0008, 0.004 if t % 2 else 0.006, RUBBER)
    b.lathe([(0.011, 0.124), (0.012, 0.126), (0.012, 0.13), (0.006, 0.137), (0.004, 0.14), (0.004, 0.15), (0.0025, 0.152), (0.001, 0.156), (0.0006, 0.2), (0, 0.202)], CHROME, 10)


def vial(b, x, y, z, fluid='#6a3a10', n=12):
    b.lathe([(0, 0.002), (0.015, 0.002), (0.015, 0.04), (0, 0.04)], P(fluid, 'gloss'), n, x, y, z)
    b.lathe([(0, 0), (0.015, 0), (0.017, 0.003), (0.017, 0.058), (0.015, 0.064), (0.01, 0.069), (0.01, 0.074)], P('#b0c0b8', 'glass'), n, x, y, z)
    b.lathe([(0.0174, 0.014), (0.0174, 0.044)], P('#b8b6a8', 'matte'), n, x, y, z, a0=0.3, a1=4.2)
    b.lathe([(0.0176, 0.03), (0.0176, 0.036)], P('#5a1a14', 'matte'), n, x, y, z, a0=0.3, a1=4.2)
    b.lathe([(0.0105, 0.072), (0.0135, 0.073), (0.0138, 0.076), (0.0138, 0.086), (0.0125, 0.088), (0.006, 0.088), (0.006, 0.086), (0, 0.086)], CHROME, n, x, y, z)


def forceps(b, L=0.22, m=CHROME):
    """Ring-handled forceps lying in the XY plane."""
    for s in (-1, 1):
        z = s * 0.0022
        arm = smooth2([(-L * 0.5, s * 0.004), (-L * 0.3, s * 0.006), (-L * 0.12, s * 0.002), (L * 0.1, -s * 0.012), (L * 0.32, -s * 0.026), (L * 0.33, -s * 0.034), (L * 0.1, -s * 0.02), (-L * 0.12, -s * 0.006), (-L * 0.3, s * 0.0), (-L * 0.5, s * 0.001)], 2)
        b.extrude(arm, 0.004, m, 0.001, z, (), 1)
        b.tube([(L * 0.41 + math.cos(a) * 0.02, -s * 0.036 + math.sin(a) * 0.016, z) for a in [i * PI / 8 for i in range(16)]], 0.003, m, 6, closed=True)
    b.box(L * 0.3, 0, 0, 0.005, 0.05, 0.004, m)
    with b.at(-L * 0.12, 0, -0.005, rx=PI / 2): b.cyl(0, 0, 0, 0.004, 0.01, STEEL, 10)


def probe(b, m=CHROME):
    """Sculpted steel instrument with two finger holes."""
    out = smooth2([(-0.15, 0), (-0.13, -0.008), (-0.07, -0.009), (-0.04, -0.022), (0.0, -0.026), (0.03, -0.02), (0.06, -0.026), (0.1, -0.018), (0.14, -0.006), (0.17, 0),
                   (0.14, 0.006), (0.1, 0.018), (0.06, 0.026), (0.03, 0.02), (0.0, 0.026), (-0.04, 0.022), (-0.07, 0.009), (-0.13, 0.008)], 3)
    b.extrude(out, 0.01, m, 0.0035, 0, [circle(0.015, 16, -0.008, 0), circle(0.015, 16, 0.06, 0)], 2)
    with b.at(-0.15, 0, 0, rz=PI / 2): b.lathe([(0.006, -0.01), (0.011, 0), (0.011, 0.006), (0.006, 0.012), (0, 0.014)], m, 14)


def dish(b, w, d, h=0.025, m=CHROME):
    """Pressed steel tray with a rolled lip."""
    def ring(k, y): return [(x, y, z) for x, z in rrect(w * k, d * k, min(w, d) * 0.22 * k, 5)]
    b.loft([ring(0.86, 0.0), ring(0.92, 0.004), ring(1.0, h), ring(1.03, h + 0.002), ring(1.03, h - 0.002)], m, smooth=70, cap0=True, flip=True)
    b.loft([ring(0.85, 0.003), ring(0.91, 0.007), ring(0.99, h), ring(1.01, h + 0.002)], m, smooth=70, cap0=True)


def tray(b):
    """Instrument layout on the trolley top. Long axis along Z."""
    R = random.Random(8)
    with b.at(ry=PI / 2):
        # ribbed rubber mat
        b.box(0, 0.003, 0, 0.96, 0.006, 0.56, P('#1e2222', 'matte'), bev=0.002)
        if not b.lo:
            for i in range(36): b.box(0.14, 0.0065, -0.26 + i * 0.0148, 0.62, 0.0015, 0.006, P('#2a2e2e', 'satin'), skip='yxX')
        # vial rack
        with b.at(-0.33, 0.006, 0):
            hs = [circle(0.021, 8 if b.lo else 12, (i - 1) * 0.062, (j - 2) * 0.085) for i in range(3) for j in range(5)]
            with b.at(0, 0.062, 0, rx=-PI / 2): b.extrude(rrect(0.22, 0.46, 0.02, 3), 0.005, NICKEL, 0.0012, 0, hs, 1)
            if not b.lo:
              with b.at(0, 0.03, 0, rx=-PI / 2): b.slab(rrect(0.22, 0.46, 0.02, 2), 0.004, NICKEL, holes=hs)
            b.box(0, 0.003, 0, 0.22, 0.006, 0.46, NICKEL, bev=0.002)
            for sx in (-1, 1):
                for sz in (-1, 1):
                    b.cyl(sx * 0.1, 0, sz * 0.215, 0.005, 0.066, CHROME, 10); b.lathe([(0.007, 0.064), (0.006, 0.069), (0, 0.07)], CHROME, 10, sx * 0.1, 0, sz * 0.215)
            for i in range(3):
                for j in range(5):
                    if (i * 2 + j) % 4 == 3: continue
                    vial(b, (i - 1) * 0.062, 0.006, -(j - 2) * 0.085, ['#6a3a10', '#3a4a40', '#5a1810'][(i + j) % 3])
        with b.at(-0.03, 0.012, 0.16, rx=-PI / 2, rz=0.08): forceps(b, 0.26)
        with b.at(-0.01, 0.013, 0.04, rx=-PI / 2, rz=-0.05): probe(b)
        with b.at(0.3, 0.012, 0.15, rx=-PI / 2, rz=0.3): forceps(b, 0.18)
        with b.at(-0.02, 0.007, -0.14):
            dish(b, 0.3, 0.17)
            for q in range(3):
                with b.at(-0.1 + q * 0.01, 0.016, -0.045 + q * 0.045, rz=-PI / 2, ry=0.03 * (q - 1)): syringe(b, ['#8a5a1c', '#6a7a70', '#5a1810'][q])
        # scalpel, retractor and gauze
        with b.at(0.3, 0.01, 0.02, rx=-PI / 2, rz=-0.2):
            b.extrude(rrect(0.12, 0.011, 0.004, 2), 0.004, NICKEL, 0.001, 0, (), 1)
            b.slab([(0.06, -0.004), (0.1, -0.006), (0.115, 0.004), (0.06, 0.005)], 0.001, CHROME)
        b.tube(spline([(0.2, 0.014, -0.1), (0.28, 0.016, -0.12), (0.38, 0.014, -0.1), (0.43, 0.02, -0.13)], 6), 0.008, CHROME, 10, True, 0.003)
        for k in range(4):
            with b.at(0.33, 0.01 + k * 0.006, -0.2, ry=R.uniform(-0.2, 0.2)): b.rbox(0, 0, 0, 0.09, 0.006, 0.09, 0.002, P('#a8aaa2', 'cloth'), 1)


# ------------------------------------------------------------------ monitoring gear
def knob(b, x, y, z, r=0.014, m=BLACK):
    with b.at(x, y, z, rx=PI / 2):
        if b.lo: return b.cyl(0, 0, 0, r, 0.02, m, 8)
        b.lathe([(r * 1.15, 0), (r * 1.15, 0.003), (r, 0.004), (r * 0.9, 0.018), (r * 0.8, 0.02), (0, 0.02)], m, 10)
        b.box(0, 0.0205, -r * 0.4, 0.002, 0.001, r * 0.7, P('#c8c8c0'))


def unit(b, w, h, d, kind=0, body=P('#2c3032', 'satin'), dead=False):
    """Rack-mount instrument, front toward +Z, standing on y=0."""
    R = random.Random(kind * 7 + int(w * 100))
    b.blk(0, 0, 0, w, h, d, body, bev=0.006)
    z = d / 2
    b.box(0, h / 2, z + 0.004, w + 0.03, h - 0.004, 0.008, GUNM if kind % 2 else NICKEL.k(0.7), bev=0.002)
    z += 0.008
    for s in (-1, 1):
        b.tube(bend([(s * (w / 2 - 0.005), h * 0.2, z), (s * (w / 2 - 0.005), h * 0.2, z + 0.025), (s * (w / 2 - 0.005), h * 0.8, z + 0.025), (s * (w / 2 - 0.005), h * 0.8, z)], 0.008, 3), 0.004, CHROME, 6)
    G, A = (RUBBER, RUBBER) if dead else (P('#30c8a0', 'glow'), P('#c88a30', 'glow'))
    if kind == 0:   # oscilloscope
        b.box(-w * 0.18, h / 2, z + 0.004, w * 0.42, h * 0.78, 0.01, BLACK, bev=0.004); scr(b, 3, w * 0.36, h * 0.66, -w * 0.18, h / 2, z + 0.0095)
        for i in range(3):
            for j in range(2): knob(b, w * 0.12 + i * w * 0.11, h * (0.32 + j * 0.36), z, 0.012 + 0.004 * (i == 0))
    elif kind == 1:   # amplifier bank
        for i in range(8):
            x = -w * 0.38 + i * w * 0.108
            b.box(x, h * 0.78, z + 0.002, 0.012, 0.008, 0.004, G if R.random() < 0.7 else A)
            knob(b, x, h * 0.48, z, 0.011)
            with b.at(x, h * 0.2, z, rx=PI / 2): b.cyl(0, 0, 0, 0.006, 0.012, CHROME, 8)
    elif kind == 2:   # recorder
        b.box(-w * 0.15, h * 0.55, z + 0.002, w * 0.5, h * 0.5, 0.004, BLACK)
        b.box(-w * 0.15, h * 0.55, z + 0.0045, w * 0.44, h * 0.36, 0.002, P('#9a9c94', 'matte'))
        for i in range(6): b.box(w * 0.2 + (i % 3) * 0.035, h * (0.4 + (i // 3) * 0.3), z + 0.005, 0.025, 0.016, 0.01, P('#55595a') if i else G)
    else:   # power and meters
        for i in range(2):
            x = -w * 0.25 + i * w * 0.3
            b.box(x, h * 0.55, z + 0.003, w * 0.22, h * 0.5, 0.006, BLACK); b.box(x, h * 0.55, z + 0.0065, w * 0.18, h * 0.38, 0.002, RUBBER if dead else P('#7a8a70', 'glow'))
            with b.at(x, h * 0.42, z + 0.008, rz=0.4 - i): b.box(0, h * 0.12, 0, 0.002, h * 0.24, 0.001, RUBBER)
        b.box(w * 0.32, h * 0.5, z + 0.006, 0.03, 0.045, 0.012, P('#6a1a14'))


def trolley(b, w, d, h):
    """Steel instrument trolley. Long axis Z, gear faces +X."""
    n = 10
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (w / 2 - 0.025), sz * (d / 2 - 0.025)
            b.cyl(x, 0.1, z, 0.014, h - 0.1, CHROME, n, caps=False)
            # castor
            b.cyl(x, 0.085, z, 0.02, 0.02, STEEL, 10)
            for o in (-0.016, 0.016): b.box(x + o, 0.06, z + 0.012, 0.004, 0.055, 0.03, STEEL)
            with b.at(x - 0.012, 0.04, z + 0.02, rz=-PI / 2): b.lathe([(0, 0), (0.034, 0), (0.04, 0.006), (0.04, 0.018), (0.034, 0.024), (0, 0.024)], RUBBER, 16)
            for y in (0.25, 0.58, h - 0.04): b.cyl(x, y, z, 0.017, 0.03, STEEL, n)
    for y in (0.26, 0.59, h - 0.012):
        b.box(0, y, 0, w, 0.022, d, NICKEL.k(0.8) if y < 0.8 else P('#1a1c1c', 'satin'), bev=0.005)
        for s in (-1, 1):
            b.box(s * w / 2, y + 0.015, 0, 0.008, 0.03, d, NICKEL.k(0.8)); b.box(0, y + 0.015, s * d / 2, w, 0.03, 0.008, NICKEL.k(0.8))
    b.tube(bend([(-w / 2 + 0.025, h, d / 2 - 0.025), (-w / 2 + 0.025, h + 0.08, d / 2 + 0.07), (w / 2 - 0.025, h + 0.08, d / 2 + 0.07), (w / 2 - 0.025, h, d / 2 - 0.025)], 0.04), 0.012, CHROME, n)
    with b.at(0.02, 0.272, 0, ry=PI / 2):
        with b.at(-0.24, 0, 0): unit(b, 0.42, 0.2, 0.4, 3)
        with b.at(0.24, 0, 0): unit(b, 0.42, 0.13, 0.4, 2); b.push(0, 0.135, 0); unit(b, 0.42, 0.12, 0.38, 1); b.pop()
    with b.at(0.02, 0.602, 0, ry=PI / 2):
        with b.at(-0.22, 0, 0): unit(b, 0.46, 0.22, 0.42, 0)
        with b.at(0.27, 0, 0): unit(b, 0.38, 0.16, 0.4, 1)
    # patch leads
    for i in range(5):
        z0 = -0.42 + i * 0.04; z1 = 0.1 + i * 0.06
        b.tube(spline([(0.25, 0.635, z0), (0.33, 0.6, z0 + 0.05), (0.36, 0.5 - i * 0.02, (z0 + z1) / 2), (0.33, 0.5, z1), (0.25, 0.43, z1)], 5), 0.004, [RUBBER, P('#6a6c66'), P('#4a1a16')][i % 3], 5)
    # monitor on an articulated arm, turned toward the chair
    px, pz = -w / 2 + 0.05, -d / 2 + 0.06
    b.cyl(px, h, pz, 0.03, 0.02, STEEL, 14); b.cyl(px, h, pz, 0.014, 0.5, CHROME, n)
    b.cyl(px, h + 0.46, pz, 0.022, 0.05, GUNM, 14)
    b.rod((px, h + 0.485, pz), (px + 0.12, h + 0.5, pz + 0.08), 0.012, GUNM, 10)
    with b.at(px + 0.14, h + 0.52, pz + 0.1, ry=PI / 2 + 0.55, rx=-0.08):
        monitor(b, 2, 0.44, 0.33)
    b.tube(spline([(px + 0.1, h + 0.45, pz + 0.08), (px + 0.03, h + 0.3, pz + 0.02), (px + 0.03, h - 0.05, pz - 0.08), (0, 0.75, -d / 2 - 0.03), (0, 0.7, -0.3)], 5), 0.006, RUBBER, 6)


def monitor(b, i, w=0.44, h=0.33):
    """Flat medical monitor centred on the origin, facing +Z."""
    b.extrude(rrect(w, h, 0.015, 3), 0.035, P('#2a2d2e', 'satin'), 0.005, 0, [rrect(w - 0.05, h - 0.07, 0.004, 1, 0, 0.012)], 2)
    b.box(0, 0.012, -0.008, w - 0.04, h - 0.06, 0.016, BLACK)
    scr(b, i, w - 0.05, h - 0.07, 0, 0.012, 0.006)
    b.rbox(0, 0, -0.04, w * 0.6, h * 0.6, 0.05, 0.015, P('#2a2d2e', 'satin'), 2)
    for k in range(5): b.box(w * 0.1 + k * 0.025, -h / 2 + 0.022, 0.019, 0.014, 0.008, 0.004, P('#55595a'))
    b.box(-w * 0.38, -h / 2 + 0.022, 0.019, 0.008, 0.005, 0.003, P('#30c8a0', 'glow'))


def laptop(b, i, keys=True):
    """Late-nineties notebook, 0.31 x 0.25 m, screen facing +Z."""
    C, C2 = P('#1e2022', 'satin'), P('#2a2c2e', 'satin')
    w, d = 0.32, 0.26
    b.box(0, 0.018, 0, w, 0.034, d, C, bev=0.006)
    b.box(0, 0.012, 0, w + 0.002, 0.003, d - 0.02, RUBBER)
    b.box(0, 0.0355, -0.035, w - 0.04, 0.002, 0.12, RUBBER)
    if keys and not b.lo:
        with b.sharp():
            for r in range(5):
                for c in range(14):
                    if r == 4 and 4 <= c <= 9:
                        if c == 4: b.box(-0.13 + 6.5 * 0.02, 0.038, -0.083 + r * 0.022, 0.116, 0.004, 0.018, C2, skip='y')
                        continue
                    b.box(-0.13 + c * 0.02, 0.038, -0.083 + r * 0.022, 0.017, 0.004, 0.018, C2, skip='y')
    else: b.box(0, 0.037, -0.035, w - 0.05, 0.003, 0.11, C2)
    b.box(0, 0.0355, 0.07, 0.07, 0.002, 0.05, C2)
    for s in (-1, 1): b.box(s * 0.018, 0.0365, 0.108, 0.033, 0.003, 0.014, C2)
    for k in range(3): b.box(0.1 + k * 0.012, 0.036, -0.108, 0.006, 0.002, 0.003, P('#30c8a0', 'glow'))
    b.box(0.06, 0.02, d / 2 + 0.001, 0.1, 0.012, 0.003, C2)
    for s in (-1, 1): b.rod((s * 0.08, 0.036, -d / 2 + 0.008), (s * 0.13, 0.036, -d / 2 + 0.008), 0.008, C2, 10)
    with b.at(0, 0.036, -d / 2 + 0.006, rx=-0.25):
        b.extrude(rrect(w, 0.25, 0.01, 3, 0, 0.125), 0.014, C, 0.003, 0, [rrect(w - 0.04, 0.2, 0.003, 1, 0, 0.13)], 1)
        b.box(0, 0.13, -0.004, w - 0.03, 0.21, 0.006, C)
        scr(b, i, w - 0.04, 0.2, 0, 0.13, 0.001)
        b.box(0, 0.015, 0.0075, 0.03, 0.006, 0.001, STEEL)


def injector(b):
    """The heavy steel syringe seen in close-up, along +Y, 0.24 m, with finger and thumb rings."""
    b.ring(0, 0.016, 0, 0.014, 0.0028, CHROME, 20, 8)
    b.lathe([(0.004, 0.03), (0.004, 0.07)], CHROME, 10)
    b.lathe([(0.006, 0.066), (0.016, 0.068), (0.017, 0.074), (0.015, 0.08)], CHROME, 16)
    for s in (-1, 1): b.ring(s * 0.028, 0.074, 0, 0.012, 0.0026, CHROME, 18, 8)
    b.lathe([(0.0115, 0.1), (0.0115, 0.165), (0.005, 0.174)], P('#9a6a20', 'gloss'), 16)
    b.lathe([(0.012, 0.094), (0.012, 0.1)], RUBBER, 16)
    b.lathe([(0.014, 0.08), (0.014, 0.166), (0.006, 0.176)], P('#c0d0cc', 'glass'), 16)
    for k in range(3):
        a = k * 2 * PI / 3 + 0.5
        b.rod((math.cos(a) * 0.0152, 0.078, math.sin(a) * 0.0152), (math.cos(a) * 0.0152, 0.168, math.sin(a) * 0.0152), 0.0018, CHROME, 6)
    for t in range(7): b.box(0, 0.09 + t * 0.011, 0.0145, 0.008 if t % 2 else 0.012, 0.0012, 0.001, P('#d0d0c8', 'satin'))
    b.lathe([(0.0145, 0.164), (0.0165, 0.167), (0.0165, 0.172), (0.008, 0.182), (0.005, 0.186), (0.005, 0.196), (0.003, 0.198), (0.0013, 0.202), (0.0008, 0.24), (0, 0.242)], CHROME, 14)
