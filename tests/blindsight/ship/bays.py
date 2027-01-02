"""The compartments fore and aft of the drum: dome, bridge, crypt, spine and Fab."""
import math, random
import numpy as np
from model import *
from parts import *
from arch import *
import furnish  # noqa: F401

MIRROR = Mat('brushed', '#c4c8cc', 0.16, 1.0, 0.05)


def corridor(g, z0, z1, w=1.45, h=2.9, ch='key'):
    """A short connecting throat."""
    room(g, -w, w, z0, z1, h, DECK, HULL, ch=0.5, skip='ns')
    ribs(g, -w, w, np.arange(z0 + 0.5, z1 - 0.2, 0.8), h, 0.5, GRAPH, 0.1, 0.08)
    for s in (-1, 1):
        g.rod(YELLOW.k(0.85), (s * (w - 0.14), 1.1, z0 + 0.2), (s * (w - 0.14), 1.1, z1 - 0.2), 0.02)
    strip(g, (0, h - 0.05, z0 + 0.4), (0, h - 0.05, z1 - 0.4), ch, 3, 0.06, 4, rng=5)


# ------------------------------------------------------------------ crypt
def coffin_outline(k=1.0):
    return fillet([(-0.36 * k, 0.25), (0.36 * k, 0.25), (0.5 * k, 0.7), (0.52 * k, 1.75), (0.34 * k, 2.25), (-0.34 * k, 2.25), (-0.52 * k, 1.75), (-0.5 * k, 0.7)], 0.12, 4)

def _coffin(g, shut):
    """An upright hibernation coffin in a bright alcove."""
    o = coffin_outline(); c = A((0, 1.25))
    sc = lambda k: (o - c) * k + c
    g.box(GRAPH, -0.72, 0, -0.6, 0.72, 2.75, -0.4, bev=0.02)
    g.ext(MIRROR, sc(1.22), 0.5, z=-0.42, holes=[sc(1.0)], bev=0.03, seg=2)
    g.ext(WHITE, sc(1.08), 0.06, z=0.08, holes=[sc(0.98)], bev=0.015)
    # lined interior
    g.ext(cloth('#56606a', 'quilt', 0.8, 0.1), sc(1.0), 0.02, z=-0.4)
    inner = extrude(sc(0.99), 0.48, z0=-0.4, caps='').flip(); g.add(cloth('#6a7480', 'quilt', 0.8, 0.1), inner)
    with g.at(0, 1.25, -0.38, rx=PI / 2):
        g.cushion(cloth('#7c8690', 'leather', 0.6, 0.05), 0, 0, 0.1, 0.56, 0.1, 1.3, 0.3); g.cushion(cloth('#8a949c', 'leather', 0.6, 0.05), 0, 0.05, -0.68, 0.36, 0.1, 0.26, 0.5)
    for y in (0.8, 1.3, 1.65): g.box(WEB, -0.4, y, -0.27, 0.4, y + 0.05, -0.25, bev=0); buckle(g, 0, y + 0.025, -0.245)
    ch = 'cryo' if shut else 'aux'
    ring = np.c_[sc(1.03), np.full(len(o), 0.145)]; g.tube(lamp(ch, 3.0), ring, 0.01, n=4, loop=True)
    # plinth and crown
    g.box(SLATE, -0.7, 0, -0.5, 0.7, 0.16, 0.3, bev=0.03); g.box(Mat('tread', '#888888', 0.4, 1), -0.5, 0.16, 0.0, 0.5, 0.175, 0.28, bev=0)
    g.box(WHITE, -0.62, 2.42, -0.5, 0.62, 2.78, 0.2, bev=0.05, seg=2)
    g.panel(scr('s_cryo' if shut else 's_med', 1.5), 0, 2.6, 0.203, 0.5, 0.26); leds(g, 0.32, 2.6, 0.203, 3); leds(g, -0.42, 2.6, 0.203, 3)
    for s in (-1, 1):
        hose(g, rubber('#8a9098'), [(s * 0.3, 2.75, -0.1), (s * 0.4, 3.0, -0.15), (s * 0.35, 3.4, -0.4)], 0.045)
        loom(g, [(s * 0.6, 0.2, -0.2), (s * 0.7, 0.9, -0.05), (s * 0.68, 1.7, -0.15), (s * 0.55, 2.45, -0.2)], 3, 0.014, 0.03, seed=s + 3)
    # lid
    def lid():
        g.ext(WHITE, sc(1.06), 0.1, z=0.14, holes=[sc(0.72) + (0, 0.12)], bev=0.03, seg=2)
        g.face(glass('#90b0c8', 0.25), sc(0.74) + (0, 0.12), 0.2)
        for y in (0.55, 2.12): g.cc(MIRROR, 0, y, 0.25, 0.5, 0.05, 0.04, bev=0.01)
        g.cc(GRAPH, -0.47, 1.25, 0.25, 0.05, 0.3, 0.05, bev=0.01)
    if shut:
        lid()
        g.face(glow('#ffffff', 0.5, 'cryo', 2, layer='frost'), sc(0.97), -0.2)
        g.area((0, 1.3, 0.4), (0.3, 0, 0), (0, 0.7, 0), 2.5, 'cryo', d=(0, 0, 1), rng=5, key=False)
    else:
        with g.at(0.6, 0, 0.16, ry=1.75):
            with g.at(-0.6, 0, -0.16): lid()
        for y in (0.7, 1.8): g.cyl(STEEL, 0.6, y, 0.16, 0.03, 0.2, n=8)
        g.tube(rubber('#b8c0c0', 0.4), spline([(0.2, 2.1, -0.3), (0.3, 1.6, -0.1), (0.15, 1.0, 0.1), (0.3, 0.4, 0.25), (0.5, 0.02, 0.5)], 5), 0.012, n=5)
        g.point((0, 1.9, -0.1), 1.2, 'aux', rng=4, rad=0.15, key=False)
family('coffin', _coffin, False, aor=0.4); family('coffinshut', _coffin, True, aor=0.4)


def crypt(S):
    z0, z1, w, h = -30, -16, 3.45, 3.5
    with S.inz('crypt', 'cryo'):
        room(S, -w, w, z0, z1, h, photo('p_deck', '#e0ecff', 0.35, 0.3, 1.6), photo('p_cryo', k=1.3), photo('p_pad', k=0.7), ch=0.7)
        ribs(S, -w, w, np.arange(-29.5, -16, 2.0), h, 0.7, MIRROR, 0.22, 0.3)
        for n, k in (('pod', 'coffin'), ('podshut', 'coffinshut')):
            for i, c in enumerate(S.items(n)):
                S.put(k, c['x'], 0, c['z'], c['ry'])
        # empty bays at the ends
        for s, z in ((1, -16.9), (-1, -16.9), (1, -29.4), (-1, -29.3)):
            with S.at(s * (w - 0.02), 0, z, -s * PI / 2): S.skin(photo('p_cryo', k=1.3), 0, 1.4, 0.01, 0.9, 2.4, (0.3, 0, 0.7, 1)); relief(S, 0, 1.4, 0.01, 0.9, 2.4, int(z * 7 + s), 'works', 0.15)
        # services overhead
        for x, r, m in ((-1.3, 0.1, MIRROR), (-1.05, 0.06, Mat('frost', '#c8d4dc', 0.6)), (1.2, 0.12, WHITE.k(0.8)), (0.95, 0.05, COPPER)):
            run(S, m, [(x, h - 0.42, z0), (x, h - 0.42, z1)], r, 2.0)
        S.box(GRAPH, -0.5, h - 0.36, z0, 0.5, h - 0.3, z1)
        for i, z in enumerate(np.arange(-28.5, -16, 2.0)):
            on = i % 2 == 1 or i == 6
            strip(S, (0, h - 0.4, z - 0.7), (0, h - 0.4, z + 0.7), 'cryo' if on else ('fail' if i == 2 else 'key2'), 9 if on else 3, 0.12, 6 if on else 3, rng=9, key=on)
        for z in (-27, -21): beacon(S, (0.0, h - 0.36, z - 0.5), (0, -1, 0), 'emerg', 10, 10)
        for s in (-1, 1):
            S.box(lamp('guide', 1.5), s * 1.9 - 0.02, 0, z0 + 0.5, s * 1.9 + 0.02, 0.01, z1 - 0.5, bev=0)
            fdecal(S, 'line', s * 1.75, 0, -23, 13, '#c8ccd0', 0.4, rot=PI / 2, d=0.4)
        for i, z in enumerate((-18.5, -20.5, -22.5)):
            for s in (-1, 1): fdecal(S, 'd_frost', s * 2.0, 0, z, 1.8, '#d0e0f0', 0.35, rot=i + s)
        S.put('gate', 0, 0, z0); S.put('gate', 0, 0, z1)
        S.aim((0, 2.2, -29.6), (0, 1.0, -20), 30, 'out', cone=50, rng=16, rad=0.5, key=False, volumetric=1.0)
        for z in (-27.5, -23.5): S.point((0, 2.9, z), 2.5, 'out', rng=7, rad=0.4, key=False)
        with S.at(0, 0, z0 + 0.01): decal(S, 't_bridge', -2.5, 2.2, 0, 1.1, '#d0d4d8', 0.7); S.put('wallpanel', 2.5, 1.4, 0)
        with S.at(0, 0, z1 - 0.01, PI): decal(S, 't_crypt', 2.5, 2.2, 0, 1.1, '#d0d4d8', 0.7); decal(S, 'p_cryo', -2.5, 1.6, 0, 0.5)
        S.put('case1', -2.4, 0, -16.8, ry=0.3); S.put('medkit', 2.4, 0, -16.8, ry=1.0)
        corridor(S, -16, -14, ch='key2')


# ------------------------------------------------------------------ bridge
@mod(aor=0.3)
def couch(g):
    """Acceleration couch, seat at 0.5 m."""
    g.cb(GRAPH, 0, 0, -0.05, 0.5, 0.08, 0.7, bev=0.02); g.beam(ALU, (0, 0.05, 0.1), (0, 0.38, -0.1), 0.16, 0.2, 0.02); g.rod(CHROME, (0, 0.08, -0.3), (0, 0.36, -0.15), 0.03)
    pad = cloth('#3e4246', 'leather', 0.55, 0.05)
    g.cb(CARBON, 0, 0.36, 0.02, 0.6, 0.06, 0.58, bev=0.02); g.cushion(pad, 0, 0.41, 0.03, 0.46, 0.09, 0.52, 0.2)
    for s in (-1, 1): g.cushion(pad.k(0.85), s * 0.27, 0.41, 0.02, 0.1, 0.14, 0.5, 0.4)
    with g.at(0, 0.46, -0.26, rx=-0.3):
        g.box(CARBON, -0.31, 0, -0.1, 0.31, 0.95, -0.04, bev=0.025)
        with g.at(0, 0, -0.04, rx=PI / 2):
            for j in range(3): g.cushion(pad, 0, 0, -0.16 - j * 0.25, 0.44, 0.08, 0.24, 0.3)
            g.cushion(pad, 0, 0.02, -1.02, 0.3, 0.1, 0.22, 0.4)
            for s in (-1, 1): g.cushion(pad.k(0.85), s * 0.27, 0, -0.4, 0.1, 0.14, 0.7, 0.4)
        g.box(CARBON, -0.12, 0.9, -0.1, 0.12, 1.12, -0.04, bev=0.02)
        for s in (-1, 1): g.box(WEB2, s * 0.13 - 0.025, 0.2, 0.055, s * 0.13 + 0.025, 0.85, 0.062, bev=0)
        buckle(g, 0, 0.2, 0.07, 1.4)
    for s in (-1, 1):
        g.beam(GRAPH, (s * 0.3, 0.4, -0.15), (s * 0.36, 0.66, -0.1), 0.04); g.cc(SLATE, s * 0.36, 0.68, 0.05, 0.1, 0.05, 0.5, bev=0.015)
        g.top(scr('k3', 0.5, anim=0), s * 0.36, 0.707, 0.18, 0.08, 0.16)


@mod(aor=0.4)
def horseshoe(g):
    """A horseshoe of controls around a couch at the origin, opening toward -z."""
    names = ['s_nav', 's_sys', 's_tac', 's_orbit', 's_wave']
    for i in range(5):
        a = (i - 2) * 0.62
        with g.at(ry=a):
            with g.at(0, 0, 1.05, PI):
                g.box(GRAPH, -0.33, 0, -0.35, 0.33, 0.72, 0.1, bev=0.02)
                with g.at(0, 0.8, 0.05, rx=0.45):
                    g.cc(SLATE, 0, 0, 0, 0.66, 0.06, 0.5, bev=0.015); g.tskin(photo("p_ctrl", k=1.8), 0, 0.033, 0, 0.6, 0.42, (0, (i % 3) * 0.15, 1, 0.7 + (i % 3) * 0.15))
                with g.at(0, 1.3, -0.25, rx=-0.15):
                    g.cc(SCREENBG, 0, 0, 0, 0.68, 0.62, 0.03, bev=0.01); g.panel(scr(names[i], 1.8, 'bridge'), 0, 0.03, 0.017, 0.62, 0.42)
                    for k in range(6): g.cc(led(('#70b0ff', '#f0a040', '#c0d8ff')[(k + i) % 3], 1.5, (k + i) % 3 == 0 and 4 or 0), -0.25 + k * 0.1, -0.25, 0.017, 0.05, 0.03, 0.004, bev=0)
                if i % 2 == 0:
                    with g.at(0, 1.95, -0.2, rx=0.35): g.cc(SCREENBG, 0, 0, 0, 0.6, 0.4, 0.03, bev=0.01); g.panel(scr(('s_list', 's_a', 's_d')[i // 2], 1.2, 'bridge'), 0, 0, 0.017, 0.54, 0.34)
                    g.rod(GRAPH, (0, 1.6, -0.3), (0, 1.9, -0.26), 0.02)
    g.point((0, 1.3, 0.5), 4, 'bridge', rng=5, rad=0.4, shadow=False)


def bridge(S):
    z0, z1, w, h = -35.5, -30, 3.7, 3.2
    with S.inz('bridge', 'bridge'):
        room(S, -w, w, z0, z1, h, DECK.k(0.7), ARMOR, WORKS, ch=0.8)
        ribs(S, -w, w, (-35.2, -32.75, -30.3), h, 0.8, GRAPH, 0.2, 0.15)
        for s in (-1, 1):
            S.put('couch', s * 2.0, 0, -32.8, s * PI / 2); S.put('horseshoe', s * 2.0, 0, -32.8, s * PI / 2)
            with S.at(s * 2.6, 1.7, z0 + 0.02): screen(S, 's_orbit' if s > 0 else 's_tac', 0, 0, 0, 1.2, 0.8, 1.3, light=1.5, ch='bridge')
            with S.at(s * 2.6, 0, z1 - 0.02, PI):
                S.skin(photo('p_avion', k=1.6), 0, 1.25, 0.01, 1.6, 2.3, (0.15, 0, 0.85, 1)); relief(S, 0, 1.25, 0.01, 1.6, 2.3, s + 9, 'rack')
            loom(S, [(s * 1.0, h - 0.2, z0), (s * 1.2, h - 0.35, -33), (s * 1.0, h - 0.2, z1)], 6, 0.018, 0.08, seed=s + 20, ties=1.0)
            S.box(lamp('guide', 1.5), s * 1.2, 0, z0 + 0.4, s * 1.2 + 0.03, 0.01, z1 - 0.4, bev=0)
        S.box(GRAPH, -0.7, h - 0.3, -34.5, 0.7, h, -31, bev=0.04)
        with S.at(0, h - 0.302, -32.75, rx=PI): S.top(scr('k3', 0.6, 'bridge', 0), 0, 0, 0, 1.0, 1.0)
        strip(S, (0, h - 0.34, -34.3), (0, h - 0.34, -33.5), 'bridge', 9, 0.08, 4, rng=7); strip(S, (0, h - 0.34, -32), (0, h - 0.34, -31.2), 'bridge', 9, 0.08, 4, rng=7)
        S.point((0, 2.2, -32.7), 6, 'bridge', rng=8, rad=0.6, shadow=False, key=False)
        for s in (-1, 1): S.aim((s * 0.6, 2.9, -31.2), (s * 2.2, 1.0, -32.8), 10, 'bridge', cone=80, rng=7, rad=0.2, key=True)
        beacon(S, (0, h - 0.3, -31.05), (0, -1, 0), 'emerg', 8, 8)
        S.put('gate', 0, 0, z0)
        S.aim((0, 2.0, -35.2), (0, 0.8, -30), 25, 'out', cone=80, rng=9, rad=0.5, key=False)
        # someone has barricaded the bridge
        for n, x, y, z, r in (('crate1', -0.6, 0, -30.75, 0.1), ('crate3', 0.55, 0, -30.8, -0.15), ('crate0', 0.0, 0.8, -30.8, 0.3), ('case2', -0.7, 0.8, -30.7, 1.0)):
            S.put(n, x, y, z, r, only=['alarm'], lit='volume')


# ------------------------------------------------------------------ dome
@mod(aor=0.2)
def pedestal(g):
    g.lathe(GRAPH, 0, 0, 0, [(0.2, 0), (0.2, 0.03), (0.07, 0.08), (0.05, 0.9), (0.1, 1.0)], 16)
    with g.at(0, 1.1, 0, rx=-0.75):
        g.cc(SLATE, 0, 0, 0, 0.5, 0.36, 0.06, bev=0.015); g.panel(scr('s_sys', 1.5), -0.06, 0.02, 0.032, 0.32, 0.22)
        g.cyl(led('#f0a040', 3, 2), 0.17, 0.05, 0.03, 0.035, 0.02, n=12, axis='z'); leds(g, 0.14, -0.08, 0.032, 3, 0.03)


def _lid(g, side, k, R=4.62):
    """One leaf of clamshell shielding. Leaves hinge about the z axis through the dome's centre."""
    n = 3; span = PI / 2 / n; a0 = k * span; a1 = a0 + span + 0.03; r = R + k * 0.07
    u, v = np.meshgrid(np.linspace(a0, a1, 7), np.linspace(-PI / 2 + 0.02, PI / 2 - 0.02, 25))
    P = np.stack([side * np.sin(u) * np.cos(v) * r, np.cos(u) * np.cos(v) * r, np.sin(v) * r], -1)
    m = grid(P, np.stack([u * r, v * r], -1)); c = (m.P * m.N).sum()
    inner = m.flip() if c > 0 else m; outer = m if c > 0 else m.flip()
    g.add(photo('p_pad', '#c8d0dc', 0.7, k=0.8), inner)
    o = outer.copy(); o.P = o.P * 1.012; g.add(GRAPH, o)
    g.tube(ALU, P[:, 0] * 0.995, 0.04, n=6); g.tube(GRAPH, P[:, -1] * 0.99, 0.05, n=6)
    for j in (6, 12, 18): g.tube(SLATE, P[j] * 0.985, 0.035, n=5)
for sd in (-1, 1):
    for k in range(3): family(f'lid{"lr"[sd > 0]}{k}', _lid, sd, k, ground=False, prop=False)


@mod(ground=False, prop=False, lit='volume')
def loose(g):
    """A loose strap with its buckle, hanging from the origin."""
    g.strap(WEB2, spline([(0, 0, 0), (0.02, -0.3, 0.03), (-0.02, -0.6, 0.05), (0.03, -0.85, 0.04)], 4), 0.045, up=(0, 0, 1))
    g.cc(ALU, 0.03, -0.88, 0.04, 0.07, 0.07, 0.015, bev=0.004); g.torus(ALU, 0.03, -0.95, 0.04, 0.03, 0.006, 10, 4, axis='z')


def dome(S):
    cz, R, y0 = -40.0, 4.4, 0.2
    with S.inz('dome', 'dome'):
        # deck
        dk = disc(R + 0.1, 64); dk.UV = dk.P[:, [0, 2]].copy(); S.add(photo('p_deck', r=0.45, m=0.2), dk, T(0, 0, cz), lm=1.2)
        S.floor(DECK.k(0.8), -1.5, -36.5, 1.5, -35.5, 0.002, lm=1)
        gap = 0.36
        S.lathe(SLATE, 0, 0, cz, [(R - 0.25, 0), (R - 0.2, 0.35), (R - 0.1, 0.45), (R + 0.5, 0.45), (R + 0.6, 0.3), (R + 0.6, -1.5)], 72, a0=gap, a1=TAU - gap, inside=True)
        S.lathe(lamp('guide', 1.5), 0, 0, cz, [(R - 0.262, 0.06), (R - 0.255, 0.1)], 72, a0=gap, a1=TAU - gap, inside=True)
        S.lathe(ALU, 0, 0, cz, [(R - 0.12, 0.45), (R - 0.1, 0.5), (R + 0.05, 0.5), (R + 0.07, 0.45)], 72, a0=gap, a1=TAU - gap, inside=True)
        fdecal(S, 'ringmark', 0, 0, cz, 4.0, '#a0a4a8', 0.3)
        for r in (1.2, 3.0): S.torus(GRAPH, 0, 0, cz, r, 0.02, 64, 4)
        # glazing bars: heavier aft, slender toward the bow so that the view ahead stays open
        dome_pt = lambda a, t, r=R: (math.sin(a) * math.cos(t) * r, y0 + math.sin(t) * r, cz + math.cos(a) * math.cos(t) * r)
        for i in range(12):
            a = (i + 0.5) / 12 * TAU; fore = abs(math.atan2(math.sin(a), -math.cos(a)))
            if abs(math.atan2(math.sin(a), math.cos(a))) < 0.4: continue
            if fore < 0.7: continue
            rr = 0.035 if fore < 1.6 else 0.06
            S.tube(GRAPH, [dome_pt(a, t) for t in np.linspace(0.05, 1.45, 16)], rr, n=8)
            S.tube(ALU, [dome_pt(a, t, R - rr) for t in np.linspace(0.05, 1.4, 14)], rr * 0.35, n=5)
            with S.at(*dome_pt(a, 0.06, R - 0.05), a + PI): S.cb(SLATE, 0, -0.05, 0, 0.22, 0.25, 0.2, bev=0.03)
        for t, rr in ((0.4, 0.025), (0.8, 0.025)):
            for a0 in (0.3, PI + 1.3): S.tube(GRAPH, [dome_pt(a, t) for a in np.linspace(a0, a0 + PI - 1.6, 16)], rr, n=6)
        S.tube(GRAPH, [dome_pt(a, 1.15) for a in np.linspace(0, TAU, 40, endpoint=False)], 0.03, n=6, loop=True)
        # instrument consoles and stores around the rim, low enough to leave the sky clear
        for i, a in enumerate((1.25, 1.9, 2.55, 3.75, 4.4, 5.05)):
            with S.at(math.sin(a) * (R - 0.55), 0, cz + math.cos(a) * (R - 0.55), a + PI):
                if i in (1, 4):
                    S.cb(GRAPH, 0, 0, 0, 1.1, 0.7, 0.4, bev=0.03); S.skin(photo('p_lock', k=0.6), 0, 0.35, 0.203, 1.0, 0.6, (0, 0, 1, 0.6))
                    with S.at(0, 0.78, 0, rx=0.5): S.cc(SLATE, 0, 0, 0, 1.1, 0.06, 0.45, bev=0.015); S.tskin(photo('p_ctrl', k=1.6), -0.25, 0.033, 0, 0.5, 0.36, (0, 0, 1, 0.7)); S.top(scr('s_nav' if i == 1 else 's_orbit', 1.2), 0.28, 0.033, 0, 0.42, 0.3)
                    S.point((0, 1.2, 0.3), 1.0, 'screen', c='#80b0e0', rng=3, shadow=False, key=False)
                elif i in (0, 5):
                    S.cb(SLATE, 0, 0, 0, 1.3, 0.42, 0.45, bev=0.03); S.cushion(cloth('#4a4440', 'leather', 0.55, 0.05), 0, 0.42, 0, 1.2, 0.08, 0.42, 0.3)
                    S.box(lamp('guide', 1.5), -0.55, 0.05, 0.225, 0.55, 0.07, 0.23, bev=0)
                else:
                    S.cb(GRAPH, 0, 0, -0.05, 0.9, 0.5, 0.35, bev=0.03); S.skin(photo('p_avion', k=1.5), 0, 0.25, 0.128, 0.8, 0.4, (0, 0.2, 1, 0.7))
                    S.rod(ALU, (0, 0.5, -0.1), (0, 1.25, -0.1), 0.025)
                    with S.at(0, 1.3, -0.1, rx=-0.4): S.cyl(BONE2, 0, -0.25, 0, 0.07, 0.5, n=14, axis='-z'); S.cyl(GRAPH, 0, 0.25, 0, 0.085, 0.1, n=14, axis='-z')
        # deck plating seams, a service hatch and cable covers
        for i in range(12):
            with S.at(0, 0, cz, i / 12 * TAU): S.box(GRAPH, -0.02, 0, 1.2, 0.02, 0.008, 4.1, bev=0)
        S.cyl(SLATE, 0, 0, cz, 0.7, 0.015, n=32); S.torus(lamp('dome', 1.5), 0, 0.016, cz, 0.6, 0.012, 40, 4)
        loom(S, [(1.9, 0.03, -38.6), (2.6, 0.03, -39.2), (3.4, 0.03, -39.6)], 3, 0.015, 0.03, seed=5)
        S.put('case0', -2.6, 0, -38.2, 0.8); S.put('bag3', 2.9, 0, -41.6, 1.9); S.put('duffel', -3.2, 0, -41.0, 1.4)
        # lamps on short posts at the rim
        for a in (1.6, 2.25, 4.05, 4.7):
            x, z = math.sin(a) * (R - 0.35), cz + math.cos(a) * (R - 0.35)
            S.rod(GRAPH, (x, 0.45, z), (x, 1.25, z), 0.025); downlight(S, (x, 1.3, z), (-x, -1.5, cz - z), 'aux', 3, 0.04, 100, 2, rng=5, key=False)
        S.lathe(GRAPH, 0, y0 + R - 0.12, cz, [(0, 0), (0.5, 0), (0.6, 0.1), (0.5, 0.2), (0, 0.22)], 20)
        S.cyl(lamp('dome', 3), 0, y0 + R - 0.13, cz, 0.3, 0.012, n=20)
        # handrail
        rail = [(math.sin(a) * (R - 0.3), 1.0, cz + math.cos(a) * (R - 0.3)) for a in np.linspace(0.6, TAU - 0.6, 48)]
        S.tube(ALU, rail, 0.022, n=8)
        for a in np.linspace(0.6, TAU - 0.6, 12): S.rod(GRAPH, (math.sin(a) * (R - 0.3), 1.0, cz + math.cos(a) * (R - 0.3)), (math.sin(a) * (R - 0.15), 0.45, cz + math.cos(a) * (R - 0.15)), 0.018)
        # rear bulkhead with webbing and loose buckles
        corridor(S, -36.6, -35.5, 1.45, 2.9, 'dome')
        for s in (-1, 1):
            with S.at(s * 2.55, 0, -36.75, PI + s * 0.62):
                S.ext(SLATE, [(-1.0, 0), (1.0, 0), (1.0, 2.2), (0.6, 2.9), (-0.6, 2.9), (-1.0, 2.2)], 0.5, z=-0.5, bev=0.03)
                S.skin(photo('p_pad', k=0.6), 0, 1.3, 0.03, 1.7, 2.0)
                net(S, -0.8, 0.8, 0.5, 2.2, 0.06, 0.32, 0.05, WEB3, 0.035)
                for x in (-0.6, 0, 0.6):
                    for y in (0.5, 2.2): buckle(S, x, y, 0.07, 1.3)
                handle(S, 0, 2.5, 0, 0.6)
                for j, x in enumerate((-0.5, 0.35)):
                    tag = f'strap{s}{j}'; p = S.w(x, 2.2, 0.1); S.put('loose', x, 2.2, 0.1, tag=tag, moves=True)
                    S.data.setdefault('sway', []).append(dict(tag=tag, at=[round(float(v), 3) for v in p], amp=1.5))
        S.box(SLATE, -1.9, 2.9, -36.9, 1.9, 3.3, -35.5, bev=0.04)
        k = S.item('keypad'); S.put('pedestal', k['x'], 0, k['z'], k['ry'])
        # eyelids
        lids = []
        for sd in (-1, 1):
            for i in range(3):
                n = f'lid{"lr"[sd > 0]}{i}'; S.put(n, 0, y0, cz, tag=n, moves=True)
                lids.append(dict(tag=n, axis=[0, 0, -sd], swing=round(1.75 - i * 0.52, 3), lag=round(i * 0.08, 2)))
        S.data['dome'] = dict(at=[0, y0, cz], lids=lids)
        S.point((0, 3.0, cz), 24, 'dome', rng=10, rad=0.6)
        for a in (0.9, 2.4, 3.9, 5.4): S.aim((math.sin(a) * 3.6, 0.7, cz + math.cos(a) * 3.6), (math.sin(a) * 3.0, 3.5, cz + math.cos(a) * 3.0), 10, 'dome', cone=90, rng=7, rad=0.2, key=False)
        for a in (1.2, 2.4, 3.9, 5.1): S.point((math.sin(a) * 3.8, 0.5, cz + math.cos(a) * 3.8), 4, 'dome', rng=6, rad=0.3, key=False)
        S.area((0.8, 3.0, cz - 6), (4, 0, 0), (0, 3, 0), 1.6, 'out', d=(0, -0.3, 1), rng=16)
        S.aim((-2.2, 2.8, cz + 1.5), (-1, 1.4, cz - 1.8), 9, 'dome', cone=70, rng=9, rad=0.3, key=False, shadow=False)


# ------------------------------------------------------------------ spine
SR, SCY = 1.8, 1.35
def spine_pt(a, z, off=0.0): return (math.cos(a) * (SR - off), SCY + math.sin(a) * (SR - off), z)

@mod(ground=False, prop=False, aor=0.4)
def spine4(g):
    """Four metres of extensible spine."""
    aa = np.linspace(-0.95, PI + 0.95, 41); zz = np.linspace(-2, 2, 65)
    Aa, Zz = np.meshgrid(aa, zz); rr = SR + 0.07 * (0.5 + 0.5 * np.cos(Zz * TAU / 0.5)) ** 0.7
    P = np.stack([np.cos(Aa) * rr, SCY + np.sin(Aa) * rr, Zz], -1)
    m = grid(P, np.stack([Aa * SR, Zz], -1)); c = ((m.P - (0, SCY, 0)) * m.N)[:, :2].sum()
    g.add(fabric('#c8c4bc', 0.85, 0.15), m.flip() if c > 0 else m)
    arc_ = lambda z, off, n=32: [spine_pt(a, z, off) for a in np.linspace(-0.9, PI + 0.9, n)]
    g.sweep(SLATE, [(-0.1, -0.12), (0.1, -0.12), (0.1, 0.12), (-0.1, 0.12)], arc_(2.0, 0.06), closed=True, up=(0, 0, 1), fixed_up=True)
    g.tube(ALU, arc_(0.0, 0.0), 0.025, n=6)
    # walkway: a ladder laid flat over grating
    g.box(Mat('grate', '#77797a', 0.45, 1.0, 0.2), -0.75, -0.04, -2, 0.75, 0, 2, bev=0)
    g.box(BLACK, -1.3, -0.3, -2, 1.3, -0.28, 2, bev=0)
    for x in (-0.3, 0.3): g.rod(CABLES[2] if x > 0 else ALU, (x, -0.15, -2), (x, -0.15, 2), 0.05, caps=False)
    for s in (-1, 1):
        g.box(SLATE, s * 0.75, -0.1, -2, s * 1.25, 0.0, 2, bev=0.01)
        g.box(lamp('guide', 2), s * 0.8, 0, -1.8, s * 0.83, 0.012, 1.8, bev=0)
        for x in (0.27,): g.box(YELLOW.k(0.8), s * x - 0.025, 0, -2, s * x + 0.025, 0.02, 2, bev=0.005)
    for i in range(10): g.box(ALU, -0.27, 0, -1.8 + i * 0.4 - 0.02, 0.27, 0.018, -1.8 + i * 0.4 + 0.02, bev=0.004)
    # the opposed ladder overhead
    y = SCY + SR - 0.28
    for s in (-1, 1):
        g.rod(YELLOW.k(0.85), (s * 0.27, y, -2), (s * 0.27, y, 2), 0.02, n=8, caps=False); g.rod(GRAPH, (s * 0.27, y, 1.9), (s * 0.27, y + 0.3, 1.9), 0.02)
    for i in range(10): g.rod(ALU, (-0.27, y, -1.8 + i * 0.4), (0.27, y, -1.8 + i * 0.4), 0.014, n=6, caps=False)
    for s in (-1, 1):
        f = (lambda a: a) if s > 0 else (lambda a: PI - a)
        # raised manhole porthole
        with g.at(m=align(spine_pt(f(0.12), 0, -0.1), (0, SCY + 0.2, 0))):
            g.lathe(SLATE, 0, 0, 0, [(0.52, 0), (0.5, 0.2), (0.44, 0.28), (0.36, 0.28), (0.34, 0.2), (0.34, 0.05)], 32, axis='z')
            g.cyl(gloss('#05070a', 0.05), 0, 0, 0.1, 0.345, 0.01, n=32, axis='z'); g.cyl(lamp('out', 1.2), 0, 0, 0.112, 0.3, 0.004, n=32, axis='z')
            g.torus(ALU, 0, 0, 0.28, 0.4, 0.02, 32, 6, axis='z')
            for i in range(10): a = i / 10 * TAU; g.cyl(STEEL, math.cos(a) * 0.47, math.sin(a) * 0.47, 0.2, 0.02, 0.06, n=6, axis='z')
            g.point((0, 0, 0.6), 5, 'out', rng=6, rad=0.3, key=False)
        for a, r, m_ in ((0.72, 0.07, ALU), (0.86, 0.045, COPPER), (-0.42, 0.08, GREY)):
            g.rod(m_, spine_pt(f(a), -2, 0.16), spine_pt(f(a), 2, 0.16), r, n=10, caps=False); flange(g, spine_pt(f(a), 1.0 * s, 0.16), (0, 0, 1), r)
        loom(g, [spine_pt(f(1.08), -2, 0.12), spine_pt(f(1.1), 0, 0.2), spine_pt(f(1.08), 2, 0.12)], 5, 0.016, 0.05, seed=s + 4, ties=1.3)
        for z in (-1.2, 1.2):
            with g.at(m=align(spine_pt(f(-0.12), z, 0.0), (0, SCY - 0.2, z))): handle(g, 0, 0, 0, 0.5, True, out=0.12)
        p0, p1 = spine_pt(f(0.52), -1.7, 0.12), spine_pt(f(0.52), -0.8, 0.12); d = -A(spine_pt(f(0.52), 0)) + (0, SCY, 0)
        strip(g, p0, p1, 'key', 3.5, 0.06, 5, d=d, rng=7)


def collar(S):
    """A bulkhead plate closing the gap between the round spine and a square room."""
    o = [(-2.3, 0), (2.3, 0), (2.3, 3.4), (-2.3, 3.4)]
    endwall(S, ARMOR, o, 0, 1.3, 2.6)
    S.ext(SLATE, arch_outline((1.6, 2.9, 0.65), (1.3, 2.6, 0.5)), 0.16, bev=0.02)
    S.box(lamp('guide', 2), -0.6, 2.72, 0.16, 0.6, 2.76, 0.17, bev=0)


def spine(S):
    with S.inz('spine'):
        for i, z in enumerate((16, 20, 28)): S.put('spine4', 0, 0, z, PI if i == 1 else 0, lg='fail' if i == 1 else 'key')
        for z in (17, 20.5, 27, 29.5): beacon(S, (0.9, 2.75, z), (-0.5, -1, 0), 'emerg', 7, 8)
        for z, ry in ((22, 0), (26, PI), (30, 0)):
            with S.at(0, 0, z + (0.02 if ry == 0 else -0.02), ry): collar(S)
        # Sarasti's alcove
        room(S, -1.9, 5.8, 22, 26, 3.2, DECK.k(0.8), ARMOR, ch=0.5)
        ribs(S, -1.9, 5.8, (22.15, 25.85), 3.2, 0.5, GRAPH)
        S.put('tent3', 4.3, 0, 24, -PI / 2, sc=0.95)
        S.point((2.6, 2.5, 24), 9, 'red', rng=7, rad=0.3); S.point((4.5, 2.6, 22.8), 4, 'red', rng=5)
        downlight(S, (2.6, 3.15, 24), (0, -1, 0), 'red', 0, 0.15)
        strip(S, (-1.2, 2.95, 22.6), (-1.2, 2.95, 25.4), 'key2', 4, 0.06, 4, d=(0.5, -1, 0), rng=6)
        with S.at(-1.88, 0, 24, PI / 2):
            panels(S, -1.7, 1.7, 0.1, 2.6, 0, seed=31, mats=(GREY, SLATE, BONE2), busy=0.5); S.put('jbox', 0.9, 1.5, 0.05); S.put('extinguisher', -1.0, 0.8, 0.05)
        with S.at(3.6, 0, 22.02): run(S, GREY, [(-1.8, 2.5, 0.15), (1.8, 2.5, 0.15)], 0.08, 1.2); S.skin(WORKS, -0.6, 1.3, 0.01, 2.0, 2.0); relief(S, -0.6, 1.3, 0.01, 2.0, 2.0, 4, 'works', 0.15)
        loom(S, [(5.7, 2.6, 23), (5.2, 1.5, 23.2), (5.0, 0.05, 24.5), (3.6, 0.03, 25.6)], 2, 0.012, 0.02, seed=8, mats=[lamp('red', 1.5, anim=3), CABLES[0]])
        # shuttle vestibule
        room(S, -2.9, 2.9, 30, 34, 3.3, DECK, HULL, ch=0.5)
        for s, n in ((1, 't_scylla'), (-1, 't_charybdis')):
            with S.at(s * 2.88, 0, 32, -s * PI / 2):
                S.ext(SLATE, [(-1.6, 0), (1.6, 0), (1.6, 2.3), (1.1, 2.8), (-1.1, 2.8), (-1.6, 2.3)], 0.08, bev=0.02)
                with S.at(0, 0, 0.08): hatch(S, 0.85, 1.25, 'aux', body=BONE2)
                S.cc(GRAPH, 0, 2.62, 0.1, 1.7, 0.3, 0.06); decal(S, n, 0, 2.62, 0.13, 1.3, '#e0dccf', 0.95)
                S.put('keypadbox', 1.38, 1.3, 0.08); decal(S, 'p_press', -1.38, 1.9, 0.08, 0.3)
                S.top(dec('stripe', a=0.8), 0, 0.008, 0.6, 2.2, 0.2)
        strip(S, (0, 3.25, 30.8), (0, 3.25, 33.2), 'aux', 8, 0.1, 5, rng=8, key=True)
        for s in (-1, 1): run(S, ALU, [(s * 2.0, 3.1, 30), (s * 2.0, 3.1, 34)], 0.08, 1.5)
        S.put('case0', 2.2, 0, 30.5, ry=0.4); S.put('bag1', -2.2, 0, 33.5, ry=0.2)
        S.put('gate', 0, 0, 34)


# ------------------------------------------------------------------ Fab
@mod(aor=0.5)
def fabplant(g):
    """The fabricator: a press bed under a gantry, fed by chutes and hoppers crowding the bulkhead. 5 m wide."""
    R = random.Random(4)
    g.box(GRAPH, -2.6, 0, -1.3, 2.6, 4.4, -1.0, bev=0.02); g.panel(HEAVY, 0, 2.2, -0.99, 5.1, 4.3, uv=None)
    # bed
    g.box(worn('#6f7472'), -1.3, 0, -0.9, 1.3, 0.95, 1.5, bev=0.04)
    g.box(Mat('hazard', '#c79a2c', 0.5), -1.31, 0.1, 1.5, 1.31, 0.25, 1.51, bev=0)
    g.box(STEEL, -1.2, 0.95, -0.6, 1.2, 1.02, 1.4, bev=0.01)
    for i in range(9): g.box(GRAPH, -1.0 + i * 0.25, 1.02, -0.5, -0.96 + i * 0.25, 1.025, 1.3, bev=0)
    # a half-grown part glowing on the bed
    g.lathe(Mat('cast', '#8a8a8a', 0.5, 1), 0.3, 1.02, 1.0, [(0.3, 0), (0.32, 0.05), (0.2, 0.12), (0.18, 0.25), (0.24, 0.28)], 20)
    g.torus(lamp('hot', 8), 0.3, 1.3, 1.0, 0.22, 0.02, 20, 5)
    for s in (-1, 1):
        plate(g, SLATE, s * 0.65, 0.6, 1.5, 1.0, 0.5, 0.02, c=0.05); vent(g, s * 0.65, 0.6, 1.52, 0.6, 0.3, SLATE)
        # gantry
        for z in (-0.5, 1.3): g.box(worn('#a8742c'), s * 1.25 - 0.08, 0.95, z - 0.08, s * 1.25 + 0.08, 2.9, z + 0.08, bev=0.015)
        g.box(worn('#a8742c'), s * 1.25 - 0.1, 2.8, -0.7, s * 1.25 + 0.1, 3.0, 1.45, bev=0.02); g.rod(CHROME, (s * 1.12, 2.9, -0.6), (s * 1.12, 2.9, 1.4), 0.025)
    g.box(SLATE, -1.3, 3.0, 0.85, 1.3, 3.2, 1.15, bev=0.02)
    g.cb(BONE2, 0.3, 2.5, 1.0, 0.45, 0.75, 0.45, bev=0.04); g.cyl(STEEL, 0.3, 1.9, 1.0, 0.1, 0.6, n=14)
    for i in range(6): g.cyl(ALU, 0.3, 2.0 + i * 0.07, 1.0, 0.15, 0.02, n=14)
    g.lathe(COPPER, 0.3, 1.5, 1.0, [(0.02, 0), (0.06, 0.15), (0.1, 0.4)], 14); g.ball(lamp('hot', 12), 0.3, 1.48, 1.0, 0.035, 8)
    loom(g, [(0.3, 3.25, 1.0), (0.0, 3.7, 0.6), (-0.8, 3.5, -0.2), (-1.2, 3.2, -0.9)], 6, 0.02, 0.07, seed=3, ties=0.5)
    g.point((0.3, 1.6, 1.3), 6, 'hot', rng=8, rad=0.15, key=False)
    # chutes, hoppers and dispensers of every size
    def chute(x, y, w, h, d, m):
        g.box(m, x - w / 2, y, -1.0, x + w / 2, y + h, -1.0 + d, bev=0.02)
        g.box(BLACK, x - w * 0.38, y + h * 0.12, -1.0 + d, x + w * 0.38, y + h * 0.55, -1.0 + d + 0.005, bev=0)
        with g.at(x, y + h * 0.1, -1.0 + d, rx=0.35): g.box(STEEL, -w * 0.4, -0.02, 0, w * 0.4, 0.0, w * 0.6, bev=0); [g.box(STEEL, s * w * 0.4 - 0.01, 0, 0, s * w * 0.4 + 0.01, 0.06, w * 0.6, bev=0) for s in (-1, 1)]
        g.cc(led(R.choice(['#f0a040', '#60e090', '#f0a040']), 2.5, R.choice([0, 1, 2])), x + w * 0.3, y + h * 0.8, -1.0 + d + 0.005, 0.04, 0.04, 0.01, bev=0)
        greebles(g, x - w * 0.4, x + w * 0.15, y + h * 0.65, y + h * 0.92, -1.0 + d, 3, 0.04, seed=int(x * 100 + y * 10), smax=0.12)
    for s in (-1, 1):
        y = 0.05
        while y < 3.6:
            h = R.uniform(0.45, 0.95); x = 1.45
            while x < 2.5:
                w = min(R.uniform(0.35, 0.8), 2.6 - x)
                if w < 0.25: break
                chute(s * (x + w / 2), y, w - 0.04, h - 0.05, R.uniform(0.35, 0.75), R.choice([GREY, SLATE, OLIVE, BONE2, worn('#8a6a40')])); x += w
            y += h
    for i in range(4):
        x = -1.05 + i * 0.7; r = R.uniform(0.2, 0.3)
        g.lathe(R.choice([ALU, BONE2, GREY]), x, 2.9 if i % 2 else 3.1, -0.65, [(0.06, 0), (0.06, 0.3), (r, 0.7), (r, 1.6)], 16)
        g.torus(GRAPH, x, 3.9, -0.65, r, 0.03, 16, 5)
    for i in range(5): chute(-1.1 + i * 0.55, 1.3 + (i % 2) * 0.1, 0.45, 0.5, 0.3, R.choice([GREY, SLATE]))
    # furnace mouth behind the bed
    g.box(GRAPH, -1.0, 2.0, -1.0, 1.0, 2.8, -0.8, bev=0.03)
    for i in range(8): g.box(lamp('hot', 4, anim=5), -0.85 + i * 0.22, 2.1, -0.8, -0.72 + i * 0.22, 2.7, -0.79, bev=0)
    g.area((0, 2.4, -0.6), (0.9, 0, 0), (0, 0.3, 0), 3, 'hot', d=(0, 0, 1), rng=7, key=False)
    with g.at(1.0, 1.25, 1.52, rx=-0.5): screen(g, 's_fab', 0, 0, 0, 0.5, 0.33, 1.6)


@mod(aor=0.5)
def feedstock(g):
    """Feedstock silos and pumps."""
    g.cb(GRAPH, 0, 0, 0, 2.2, 0.5, 1.1, bev=0.03)
    for i, (x, m) in enumerate(((-0.55, BONE2), (0.55, worn('#7a6a50')))):
        g.lathe(m, x, 0.5, -0.1, [(0.1, 0), (0.12, 0.3), (0.45, 0.8), (0.48, 1.0), (0.48, 3.2), (0.4, 3.5), (0.15, 3.65), (0.15, 4.2)], 24)
        for y in (1.6, 2.6, 3.5): g.cyl(GRAPH, x, y, -0.1, 0.5, 0.08, n=24, caps='')
        g.box(GRAPH, x - 0.06, 1.8, 0.37, x + 0.06, 3.0, 0.4); g.box(lamp('fab', 2.5), x - 0.025, 1.85, 0.4, x + 0.025, 2.3 + i * 0.4, 0.405, bev=0)
    g.cyl(TEAL, -0.3, 0.75, 0.42, 0.2, 0.6, n=16, axis='x', bev=0.02); run(g, COPPER, [(0.3, 0.75, 0.42), (0.9, 0.75, 0.42), (0.9, 1.6, 0.42), (0.7, 1.8, 0.3)], 0.05, 0.6)
    valve(g, (0.9, 1.2, 0.47)); decal(g, 'p_warn', -0.55, 2.2, 0.39, 0.4)


@mod(aor=0.4)
def cradle(g):
    """An empty charging cradle for a grunt."""
    g.cb(GRAPH, 0, 0, 0, 1.3, 0.15, 1.0, bev=0.03); g.box(SLATE, -0.6, 0.15, -0.5, 0.6, 2.3, -0.35, bev=0.03)
    for s in (-1, 1):
        g.pipe(worn('#a8742c'), [(s * 0.5, 1.9, -0.35), (s * 0.6, 1.7, 0.2), (s * 0.45, 1.3, 0.35)], 0.04, bend=0.15); g.cc(GRAPH, s * 0.45, 1.25, 0.35, 0.12, 0.14, 0.14, bev=0.02)
    g.panel(scr('s_tac', 1.2), 0, 1.95, -0.345, 0.5, 0.33); g.torus(lamp('fab', 2), 0, 0.16, 0.05, 0.35, 0.015, 24, 4)
    loom(g, [(0, 1.5, -0.35), (0.1, 1.0, -0.1), (0.3, 0.2, 0.1)], 3, 0.015, 0.03, seed=9)


def fab(S):
    z0, z1, w, h = 34, 46, 5.6, 4.8
    R = random.Random(21)
    with S.inz('fab', 'fab'):
        wall = photo('p_heavy', r=0.55, k=1.5, s_=1.4)
        room(S, -w, w, z0, z1, h, carved('p_deck'), wall, WORKS, doors='n', ch=0.8)
        # plinths of carved machinery along the foot of the walls
        for x0, z0_, x1, z1_, hh in ((-5.6, 42.8, -5.0, 45.9, 1.8), (-5.6, 34.2, -5.0, 37.2, 1.8), (-5.0, 45.5, -3.7, 46, 2.6)):
            S.box(carved('p_heavy'), x0, 0, z0_, x1, hh, z1_, bev=0)
        ribs(S, -w, w, (34.3, 37, 40, 43, 45.7), h, 0.8, worn('#5a5c5a'), 0.3, 0.3)
        f = S.item('fab'); S.put('fabplant', f['x'], 0, f['z'], f['ry'])
        # reactor hatch
        with S.at(0, 0, z1 - 0.02, PI):
            S.ext(worn('#55575a'), [(-2.6, 0), (2.6, 0), (2.6, 3.0), (1.6, 4.0), (-1.6, 4.0), (-2.6, 3.0)], 0.15, bev=0.04)
            with S.at(0, 0, 0.12): blast(S, 1.15, 1.8, 'hot')
            S.cc(GRAPH, 0, 3.75, 0.2, 2.2, 0.4, 0.12, bev=0.02); decal(S, 't_reactor', 0, 3.75, 0.26, 1.7, '#d8b060', 0.9); decal(S, 'radsym', 2.15, 2.7, 0.15, 0.5); decal(S, 'p_danger', 2.15, 0.9, 0.15, 0.6)
            with S.at(2.15, 1.7, 0.15): screen(S, 's_warn', 0, 0, 0, 0.5, 0.34, 1.4); S.skin(photo('p_ctrl', k=1.6), 0, -0.4, 0.01, 0.5, 0.3, (0, 0, 1, 0.6))
            for s in (-1, 1):
                for i in range(3): run(S, (ALU, COPPER, Mat('wrap', '#a09888', 0.8))[i], [(s * (2.7 + i * 0.3), 0, 0.2), (s * (2.7 + i * 0.3), 3.6 - i * 0.3, 0.2), (s * 4.6, 3.6 - i * 0.3, 0.2)], 0.1 - i * 0.02, 1.5)
                S.skin(photo('p_life', k=1.3), s * 4.4, 1.4, 0.03, 1.6, 2.4, (0.15, 0, 0.85, 1)); relief(S, s * 4.4, 1.4, 0.03, 1.6, 2.4, s + 3, 'heavy', 0.25)
        S.point((0, 3.9, 44.6), 5, 'hot', rng=8, rad=0.4, key=False)
        fdecal(S, 'stripe', 0, 0, 44.9, 4.5, a=0.8); fdecal(S, 'stripe', -2.3, 0, 40, 3.2, a=0.8, rot=PI / 2)
        # more dispensers crowd the port bulkhead
        with S.at(-w + 0.02, 0, 40, PI / 2):
            for x0, x1 in ((-5.6, -2.8), (2.8, 5.6)):
                y = 1.9
                while y < 3.8:
                    x = x0; hh = R.uniform(0.4, 0.7)
                    while x < x1 - 0.3:
                        ww = min(R.uniform(0.3, 0.7), x1 - x); d = R.uniform(0.2, 0.5); m = R.choice([GREY, SLATE, OLIVE, BONE2])
                        S.box(m, x, y, 0, x + ww - 0.05, y + hh - 0.05, d, bev=0.015); S.box(BLACK, x + 0.06, y + 0.06, d, x + ww - 0.11, y + hh * 0.45, d + 0.005, bev=0)
                        if R.random() < 0.5: S.cc(led('#f0a040', 2.5, R.choice([0, 1, 4])), x + ww - 0.12, y + hh - 0.13, d, 0.03, 0.03, 0.01, bev=0)
                        x += ww
                    y += hh
        # starboard: feedstock, the built-in flatscreen, stores
        S.put('feedstock', 4.85, 0, 37.6, -PI / 2)
        with S.at(w - 0.02, 0, 40.6, -PI / 2):
            S.box(GRAPH, -1.5, 0.6, 0, 1.5, 2.9, 0.25, bev=0.04); screen(S, 's_fab', -0.45, 1.95, 0.25, 1.7, 1.13, 1.6, light=3); screen(S, 's_list', 0.95, 1.95, 0.25, 0.8, 1.13, 1.2)
            for i in range(3): S.skin(photo('p_ctrl', k=1.6), -0.9 + i * 0.9, 1.0, 0.253, 0.88, 0.5, (0, 0.1 * i, 1, 0.6 + 0.1 * i))
        S.put('cradle', 4.9, 0, 35.3, -PI / 2)
        t = [c for c in S.items('tent') if c['z'] > 30][0]; S.put('tent', t['x'], 0, t['z'], t['ry'], sc=t['s'])
        S.put('crate0', -4.4, 0, 44.6, 0.2); S.put('crate1', -4.4, 0, 35.4, 1.2); S.put('case2', -4.4, 0.8, 35.4, 0.6, sc=1.3); S.put('crate3', -4.5, 0, 43.5, 1.5)
        for i in range(3): S.put(f'bottle{i}', -3.4 + i * 0.27, 0, 45.6)
        S.put('duffel', 2.6, 0, 45.3, 0.3); S.put('coil', -3.2, 0, 42.3); S.put('cradle', 3.4, 0, 34.6, 0)
        with S.at(-3.6, 0, z0 + 0.02): S.skin(photo('p_life', k=1.3), -0.8, 1.8, 0.01, 1.6, 3.4, (0.2, 0, 0.7, 1)); S.skin(photo('p_avion', k=1.5), 0.8, 1.8, 0.01, 1.6, 3.4, (0.2, 0, 0.7, 1)); relief(S, -0.8, 1.8, 0.01, 1.6, 3.4, 7, 'heavy', 0.25); relief(S, 0.8, 1.8, 0.01, 1.6, 3.4, 8, 'rack'); decal(S, 't_fab', 0, 3.9, 0, 2.0, '#d8b060', 0.8)
        # overhead crane rails and ducts
        for x in (-2.5, 2.5): S.box(worn('#a8742c'), x - 0.1, 4.2, z0, x + 0.1, 4.45, z1, bev=0.01)
        S.box(worn('#a8742c'), -2.6, 4.0, 41.6, 2.6, 4.2, 41.9, bev=0.02); S.cb(GRAPH, 1.2, 3.7, 41.75, 0.5, 0.3, 0.5, bev=0.03)
        S.rod(STEEL, (1.2, 3.7, 41.75), (1.2, 3.2, 41.75), 0.01); S.torus(YELLOW, 1.2, 3.12, 41.75, 0.08, 0.02, 12, 5, axis='z')
        for x, r in ((-4.0, 0.25), (4.0, 0.2), (0.9, 0.12)): run(S, Mat('cast', '#77756f', 0.5, 0.8), [(x, 4.5 if abs(x) < 2 else 4.3, z0), (x, 4.5 if abs(x) < 2 else 4.3, z1)], r, 3)
        loom(S, [(-1.0, 4.6, 34.5), (-1.2, 4.3, 38), (-0.8, 4.5, 42), (-1.0, 4.2, 45.8)], 6, 0.025, 0.1, seed=12)
        for x, z, ch in ((-1.2, 37, 'fab'), (1.5, 40, 'key2'), (-0.8, 43.3, 'fail'), (2.8, 43.5, 'fab')):
            S.rod(GRAPH, (x, h, z), (x, 4.0, z), 0.02); S.lathe(GRAPH, x, 3.8, z, [(0.35, 0), (0.3, 0.08), (0.1, 0.25), (0, 0.25)], 20)
            S.cyl(lamp(ch, 4), x, 3.82, z, 0.28, 0.01, n=20); S.spot((x, 3.75, z), (0, -1, 0), 45, ch, cone=100, rng=12, rad=0.2, key=True, volumetric=1)
        S.point((0, 3.2, 40), 18, 'key2', rng=12, rad=1.0, shadow=False, key=False)
        S.aim((0, 3.8, 40), (-4, 1.5, 40), 25, 'fab', cone=90, rng=10, rad=0.4, key=False)
        S.aim((1.5, 3.8, 41), (0, 1.8, 46), 40, 'fab', cone=70, rng=10, rad=0.3, key=False)
        for x, z in ((-3.5, 34.4), (3.5, 45.6)): beacon(S, (x, 4.0 if x < 0 else 3.0, z), (0, 0, 1 if z < 40 else -1), 'emerg', 14, 12)
        S.spot((0, 4.2, 40), (0, -1, 0), 20, 'emerg', cone=90, rng=10, volumetric=1.0, key=False)
        for x, z, n in ((-1.5, 39, 'd_burn'), (0.5, 41, 'd_stain'), (1, 37.5, 'd_scuff'), (-2, 44, 'd_spill')): fdecal(S, n, x, 0, z, 2.2, '#100c08', 0.45, rot=x)
