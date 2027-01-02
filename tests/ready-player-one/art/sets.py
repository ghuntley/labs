"""Set pieces for particular places in the story. Base at y=0, front +z."""
from kit import *
R = random.uniform
LAPIS = M('#1c3a8a', 0.3, 0.2); TURQ = M('#2a9a98', 0.3); CARN = M('#a83a20', 0.35); ALAB = M('#d8ccb0', 0.45); LIME = M('#b89c70', 0.85)
SILVER = M('#b8c4d4', 0.25, 1); LACQ = M('#1a1210', 0.25); WAX = M('#e8dcc0', 0.6); FLAME = glow('#ffb050', 0.9)

def shard(m, mat, x, y, z, r, h, rx=0, ry=0, rz=0, seg=6, tip=0.25, flat=1.0):
    """A faceted crystal growing up from its base."""
    return m.lathe(mat, [(r * 0.8, 0), (r, h * 0.15), (r * 0.85, h * (1 - tip)), (0, h)], x, y, z, seg, rx=rx, ry=ry, rz=rz, s=(1, 1, flat), smooth=False)

def candle(m, x, y, z, h=0.25, r=0.025):
    m.cyl(WAX, x, y + h / 2, z, r, h, seg=8); m.lathe(FLAME, [(0, 0), (r * 0.6, r), (0, r * 2.8)], x, y + h, z, 6)

def arch_pts(w, h, rise, n=16):
    """Outline of a pointed arch springing at h."""
    out = []
    for i in range(n + 1):
        t = i / n * 2 - 1; u = abs(t)
        out.append((t * w / 2, h + rise * (1 - u ** 1.6) ** 0.85))
    return out

# ---------------- Castle Anorak
@mdl('gate_crystal', dist=1.2)
def _(m):
    w, h, rise = 3.2, 4.2, 1.7
    ICE = M('#6a9ad0', 0.15, 0.35, 0.05); DEEP = M('#2a4c88', 0.15, 0.4, 0.05); PALE = M('#90bce8', 0.12, 0.3, 0.06); LIT = glow('#70b8ff', 0.35); MID = M('#5484c0', 0.15, 0.4, 0.05)
    top = arch_pts(w, h, rise)
    m.ext(glow('#203a80', 0.3), [(-w / 2 - 0.05, 0), (w / 2 + 0.05, 0)] + arch_pts(w + 0.1, h, rise + 0.06)[::-1], 0.04, 0, 0, -0.2)
    def roof(x): return h + rise * (1 - min(1, abs(x) / (w / 2)) ** 1.6) ** 0.85
    for s, t in ((-1, 1), (1, 2)):
        m.part(t, (s * w / 2, 0, 0))
        half = [(0, 0), (s * w / 2, 0)] + [(x, y) for x, y in (top[8:][::-1] if s > 0 else top[:9])]
        m.ext(DEEP, half, 0.14)
        cols, cw, ch = 3, w / 6, 0.5
        for i in range(cols):
            for j in range(12):
                x, y = s * (i + 0.5) * cw, 0.5 + j * ch + (i % 2) * ch / 2
                if y + ch * 0.6 > roof(x + s * cw * 0.3): continue
                if 1.2 < y < 1.8 or math.hypot(x, y - 3.5) < 0.6: continue
                a, b = cw * 0.49, ch * 0.99
                m.poly(PALE if (i + j) % 4 == 0 else ICE if (i * 2 + j) % 3 else MID, [(x, y - b, 0.07), (x + a, y, 0.07), (x, y + b, 0.07), (x - a, y, 0.07), (x, y, 0.13), (x, y, 0.0)],
                       [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)])
        # keyholes in a band across both leaves
        m.box(DEEP, s * w / 4, 1.5, 0.1, w / 2, 0.62, 0.12, 0.02)
        for y in (1.18, 1.82): m.box(SILVER, s * w / 4, y, 0.13, w / 2, 0.06, 0.1, 0.01)
        for x in ((s * 1.0, 0) if s > 0 else (s * 1.0,)):
            m.cyl(GOLD, x, 1.5, 0.17, 0.26, 0.06, rx=90, seg=6); m.torus(LIT, x, 1.5, 0.2, 0.21, 0.018, 18, 5, rx=90)
            m.cyl(BLACK, x, 1.56, 0.205, 0.075, 0.02, rx=90, seg=10); m.ext(BLACK, [(-0.035, 0.03), (0.035, 0.03), (0.06, -0.14), (-0.06, -0.14)], 0.02, x, 1.53, 0.206)
        m.box(SILVER, s * 0.025, 0.6, 0.12, 0.05, 1.2, 0.08); m.box(SILVER, s * 0.025, (1.85 + h + rise) / 2, 0.12, 0.05, h + rise - 1.85, 0.08)
        # half of the rose above the keyholes
        arc = [(s * 0.75 * math.cos(t), 3.5 + 0.75 * math.sin(t)) for t in [-math.pi / 2 + k * math.pi / 12 for k in range(13)]]
        m.ext(DEEP, arc, 0.08, 0, 0, 0.16); m.tube(SILVER, [(x, y, 0.21) for x, y in arc], 0.05, 6, up=(0, 0, 1))
        m.tube(GOLD, [(s * 0.3 * math.cos(t), 3.5 + 0.3 * math.sin(t), 0.22) for t in [-math.pi / 2 + k * math.pi / 8 for k in range(9)]], 0.03, 5, up=(0, 0, 1))
        for i in range(6):
            a = -math.pi / 2 + (i + 0.5) * math.pi / 6
            m.rod(SILVER, (s * 0.3 * math.cos(a), 3.5 + 0.3 * math.sin(a), 0.21), (s * 0.72 * math.cos(a), 3.5 + 0.72 * math.sin(a), 0.21), 0.02, seg=4)
            b = a + math.pi / 12
            if i < 5: m.ball(LIT if i % 2 else PALE, s * 0.52 * math.cos(b), 3.5 + 0.52 * math.sin(b), 0.2, 0.09, (1, 1, 0.5), 6, 4)
        m.ball(LIT, s * 0.1, 3.5, 0.22, 0.1, (1, 1.6, 0.6), 8, 6)
    m.part(0)
    # frame
    for k, (mat, o, r, z) in enumerate(((SILVER, 0.12, 0.09, 0.12), (ICE, 0.5, 0.22, 0), (PALE, 0.95, 0.1, 0.15))):
        pts = [(-w / 2 - o / 2, 0, z)] + [(x, y, z) for x, y in arch_pts(w + o, h, rise + o * 0.6, 24)] + [(w / 2 + o / 2, 0, z)]
        m.tube(mat, pts, r, 6, up=(0, 0, 1))
    for s in (-1, 1):
        m.box(DEEP, s * 2.05, 0.2, 0, 1.0, 0.4, 1.2, 0.04); m.box(SILVER, s * 2.05, 0.44, 0, 0.9, 0.08, 1.1, 0.02)
        shard(m, ICE, s * 2.05, 0.4, 0, 0.36, 4.6, tip=0.18); shard(m, PALE, s * 2.3, 0.4, 0.3, 0.2, 2.6, rz=-s * 8); shard(m, DEEP, s * 2.25, 0.4, -0.3, 0.24, 3.4, rz=-s * 5)
        shard(m, LIT, s * 1.85, 0.4, 0.38, 0.08, 1.3, rz=s * 4); shard(m, PALE, s * 2.0, 0.4, 0.45, 0.13, 1.0, rx=12)
        for y in (1.6, 3.2): m.cyl(SILVER, s * 2.05, y, 0, 0.39, 0.12, seg=6, smooth=False)
    for i in range(1, 12):
        x, y = arch_pts(w + 0.5, h, rise + 0.3, 12)[i]; t = (i - 6) / 6
        shard(m, [ICE, PALE, DEEP][i % 3], x, y, 0, 0.16 if i % 2 else 0.12, 0.9 - abs(t) * 0.5 if i != 6 else 1.3, rz=-t * 55)
    m.lathe(GOLD, [(0, -0.3), (0.22, 0), (0, 0.3)], 0, h + rise + 0.3, 0.25, 4, smooth=False)

@mdl('chandelier', ground=False, dist=0.6)
def _(m):
    """Hangs from y=0 down to about -2.6."""
    m.cyl(BRONZE, 0, -0.6, 0, 0.02, 1.2, seg=6)
    m.lathe(BRONZE, [(0, -2.7), (0.08, -2.5), (0.14, -2.3), (0.06, -2.1), (0.1, -1.8), (0.04, -1.5), (0.06, -1.2)], seg=10)
    for r, y, n in ((1.1, -2.2, 12), (0.6, -1.6, 8)):
        m.torus(GOLD, 0, y, 0, r, 0.04, 28, 6)
        for i in range(n):
            a = i / n * 2 * math.pi; x, z = r * math.sin(a), r * math.cos(a)
            m.cyl(GOLD, x, y + 0.05, z, 0.05, 0.06, 0.08, seg=8); candle(m, x, y + 0.08, z, 0.22, 0.03)
            if i % 2 == 0: m.tube(BRONZE, [(0, y - 0.1, 0), (x * 0.5, y - 0.25, z * 0.5), (x, y, z)], 0.02, 5)
            b = a + math.pi / n; m.lathe(M('#c0d8f0', 0.1, 0.6, 0.08), [(0, -0.14), (0.035, -0.05), (0, 0)], r * math.sin(b), y, r * math.cos(b), 4, smooth=False)

@mdl('candelabra')
def _(m):
    m.lathe(BRONZE, [(0.25, 0), (0.22, 0.06), (0.06, 0.15), (0.03, 0.5), (0.06, 0.7), (0.03, 0.8), (0.03, 1.5), (0.07, 1.55)], seg=10)
    candle(m, 0, 1.55, 0, 0.3)
    for s in (-1, 1):
        for k in (1, 2):
            x, y = s * 0.2 * k, 1.5 - 0.1 * k
            m.tube(BRONZE, [(0, 1.2, 0), (x * 0.6, 1.15, 0), (x, 1.25, 0), (x, y, 0)], 0.015, 5); m.cyl(BRONZE, x, y, 0, 0.03, 0.04, 0.06, seg=8); candle(m, x, y + 0.02, 0, 0.25)

# ---------------- Halliday's office
def keys(m, x, y, z, w, d, mat=DGREY, n=4):
    for i in range(n): m.box(mat, x, y, z - d / 2 + (i + 0.5) * d / n, w, 0.012, d / n * 0.75)

def screen(m, x, y, z, w, h, rx=0):
    """A phosphor screen with lines of text."""
    with m.at(x, y, z, rx=rx):
        m.box(PAINT(3, 1, 0.3, 0, 0.07), 0, 0, 0, w, h, 0.012)
        for i in range(5):
            l = w * R(0.25, 0.8); m.box(PAINT(3, 1, 0.3, 0, 0.3), -w * 0.42 + l / 2, h * 0.36 - i * h * 0.16, 0.008, l, h * 0.06, 0.006)

def machine(m, kind, x, y, z):
    C = PAINT(1, 1, 0.5); D = PAINT(1, 0.8, 0.5)
    with m.at(x, y, z):
        if kind == 0:  # all-in-one with a deep hood
            m.box(C, 0, 0.05, 0.08, 0.5, 0.1, 0.4, 0.015, taper=(1, 0.9)); keys(m, -0.04, 0.105, 0.17, 0.34, 0.14)
            m.box(C, 0, 0.27, -0.08, 0.46, 0.36, 0.36, 0.02, taper=(0.9, 0.8)); m.box(BLACK, 0, 0.28, 0.085, 0.36, 0.27, 0.03, rx=-6); screen(m, 0, 0.28, 0.1, 0.3, 0.22, -6)
        elif kind == 1:  # monitor on twin drives
            m.box(C, 0, 0.04, 0.02, 0.46, 0.08, 0.42, 0.01, taper=(0.95, 0.85)); keys(m, 0, 0.085, 0.13, 0.34, 0.12)
            for s in (-1, 1): m.box(D, s * 0.1, 0.13, -0.06, 0.19, 0.1, 0.26, 0.008); m.box(BLACK, s * 0.1, 0.13, 0.072, 0.14, 0.015, 0.01)
            m.box(C, 0, 0.33, -0.06, 0.38, 0.3, 0.32, 0.02); m.box(BLACK, 0, 0.33, 0.1, 0.32, 0.25, 0.01); screen(m, 0, 0.33, 0.105, 0.28, 0.21)
        elif kind == 2:  # home computer and a television
            m.box(C, 0, 0.035, 0.18, 0.42, 0.07, 0.2, 0.012, taper=(1, 0.8)); keys(m, -0.03, 0.075, 0.19, 0.28, 0.11); m.box(RED, 0.17, 0.075, 0.16, 0.03, 0.012, 0.08)
            m.box(D, 0, 0.19, -0.12, 0.46, 0.38, 0.32, 0.02); m.box(BLACK, -0.04, 0.2, 0.042, 0.34, 0.28, 0.01); screen(m, -0.04, 0.2, 0.047, 0.3, 0.24)
            for i in range(3): m.box(BLACK, 0.18, 0.28 - i * 0.07, 0.043, 0.04, 0.03, 0.01)
        elif kind == 3:  # compact upright
            m.box(C, 0, 0.19, -0.08, 0.28, 0.38, 0.3, 0.02); m.box(BLACK, 0, 0.25, 0.071, 0.22, 0.18, 0.01); screen(m, 0, 0.25, 0.076, 0.19, 0.15); m.box(BLACK, 0.05, 0.1, 0.072, 0.1, 0.012, 0.01)
            m.box(C, 0, 0.02, 0.2, 0.36, 0.04, 0.14, 0.008); keys(m, 0, 0.043, 0.2, 0.32, 0.1); m.box(C, 0.25, 0.015, 0.2, 0.06, 0.03, 0.1, 0.01)
        elif kind == 4:  # desktop case with a monitor on top
            m.box(C, 0, 0.07, -0.08, 0.5, 0.14, 0.38, 0.01)
            for s in (-1, 1): m.box(BLACK, 0.05 + s * 0.1, 0.07, 0.112, 0.16, 0.08, 0.01)
            m.cyl(D, 0, 0.16, -0.08, 0.1, 0.04, seg=10); m.box(C, 0, 0.33, -0.08, 0.36, 0.3, 0.32, 0.02); m.box(BLACK, 0, 0.33, 0.081, 0.3, 0.24, 0.01); screen(m, 0, 0.33, 0.086, 0.26, 0.2)
            m.box(C, 0, 0.02, 0.22, 0.46, 0.04, 0.16, 0.008); keys(m, 0, 0.043, 0.22, 0.42, 0.12)
        else:  # terminal
            m.box(C, 0, 0.22, -0.08, 0.44, 0.4, 0.36, 0.03, taper=(0.85, 0.85)); m.box(D, 0, 0.03, -0.08, 0.48, 0.06, 0.4, 0.01)
            m.box(BLACK, 0, 0.24, 0.09, 0.34, 0.26, 0.03, rx=-5); screen(m, 0, 0.24, 0.105, 0.29, 0.21, -5)
            m.box(D, 0, 0.025, 0.22, 0.44, 0.05, 0.16, 0.01); keys(m, 0, 0.053, 0.22, 0.38, 0.11)

def bench(m, kinds):
    m.box(WOOD, 0, 0.76, 0, 2.2, 0.06, 0.8, 0.012); m.box(DWOOD, 0, 0.36, -0.34, 2.1, 0.7, 0.04); m.box(DWOOD, 0, 0.15, 0, 2.1, 0.04, 0.7)
    for x in (-1.05, 0, 1.05): m.box(DWOOD, x, 0.37, 0, 0.05, 0.74, 0.72)
    m.box(DWOOD, 0, 0.68, 0.34, 2.1, 0.1, 0.03)
    cols = ['#7a2020', '#20407a', '#2a5a30', '#8a6a20', '#a0a090', '#303034']
    x = -1.0
    while x < 0.95:
        if abs(x) < 0.06: x = 0.06; continue
        w = R(0.05, 0.12); h = R(0.25, 0.42)
        if R(0, 1) < 0.85: m.box(M(random.choice(cols), 0.7), x + w / 2, 0.17 + h / 2, 0.05, w - 0.006, h, 0.32)
        x += w
    for i, k in enumerate(kinds): machine(m, k, -0.72 + i * 0.72, 0.79, 0.05)

@mdl('compbank', dist=0.4)
def _(m): bench(m, (0, 1, 4))
@mdl('compbank2', dist=0.4)
def _(m): bench(m, (3, 5, 2))
@mdl('compbank3', dist=0.4)
def _(m): bench(m, (2, 0, 5))

# ---------------- Valley of the Kings
@mdl('goldcoffin', dist=0.5)
def _(m):
    m.box(M('#a07a50', 0.7), 0, 0.45, 0, 1.5, 0.9, 3.0, 0.04); m.box(M('#b08858', 0.7), 0, 0.95, 0, 1.6, 0.12, 3.1, 0.03); m.box(M('#8a6844', 0.7), 0, 0.08, 0, 1.7, 0.16, 3.2, 0.03)
    for s in (-1, 1):
        for i in range(9): m.box(LAPIS if i % 2 else GOLD, s * 0.755, 0.5, -1.2 + i * 0.3, 0.02, 0.4, 0.12)
        for i in range(4): m.box(LAPIS if i % 2 else GOLD, -0.45 + i * 0.3, 0.5, s * 1.505, 0.12, 0.4, 0.02)
    y = 1.2
    st = [(-1.25, 0, y, 0.16, 0.14), (-1.1, 0, y, 0.3, 0.22), (-0.85, 0, y, 0.4, 0.26), (-0.5, 0, y, 0.46, 0.27), (0, 0, y, 0.36, 0.25), (0.6, 0, y, 0.28, 0.22), (1.05, 0, y, 0.22, 0.22), (1.2, 0, y + 0.08, 0.2, 0.3)]
    m.hull(GOLD, st, 16)
    for i in range(9):  # inlaid bands
        z = -0.1 + i * 0.13; k = (z + 0.1) / 1.1; rx, ry = 0.375 - 0.15 * k, 0.262 - 0.035 * k
        m.hull(LAPIS if i % 2 else TURQ, [(z, 0, y, rx, ry), (z + 0.05, 0, y, rx - 0.006, ry)], 16)
    m.hull(LAPIS, [(-1.2, 0, y + 0.02, 0.2, 0.17), (-1.0, 0, y + 0.03, 0.36, 0.25), (-0.72, 0, y + 0.03, 0.4, 0.26)], 16)
    for i in range(5): z = -1.12 + i * 0.08; r = 0.29 + i * 0.025; m.hull(GOLD, [(z, 0, y + 0.03, r, 0.22 + i * 0.012), (z + 0.03, 0, y + 0.03, r + 0.01, 0.225 + i * 0.012)], 16)
    m.ball(GOLD, 0, y + 0.25, -0.9, 0.15, (0.9, 0.7, 1.2), 14, 10)
    for s in (-1, 1):
        m.box(BLACK, s * 0.06, y + 0.35, -0.93, 0.06, 0.01, 0.02); m.box(LAPIS, s * 0.2, y + 0.27, -0.62, 0.1, 0.05, 0.4, 0.01)
        m.rod(GOLD, (s * 0.25, y + 0.27, -0.25), (-s * 0.12, y + 0.3, -0.42), 0.05); m.rod(LAPIS if s > 0 else GOLD, (-s * 0.12, y + 0.32, -0.42), (-s * 0.3, y + 0.27, -0.62), 0.02)
    m.rod(LAPIS, (0, y + 0.3, -0.75), (0, y + 0.34, -0.6), 0.03, 0.02)
    for i, c in enumerate((TURQ, LAPIS, CARN)): m.torus(c, 0, y + 0.2, -0.62, 0.2 + i * 0.06, 0.025, 16, 4, s=(1.2, 1, 0.8))

@mdl('guardian', dist=0.4)
def _(m):
    K = M('#16161a', 0.35)
    m.box(K, 0, 0.1, 0, 0.6, 0.2, 1.0, 0.02)
    m.tube(K, [(0.11, 0.2, 0.25), (0.11, 0.6, 0.18), (0.11, 1.05, 0.02)], [0.05, 0.065, 0.09], 8); m.tube(K, [(-0.11, 0.2, -0.15), (-0.11, 0.6, -0.1), (-0.11, 1.05, -0.02)], [0.05, 0.065, 0.09], 8)
    m.box(GOLD, 0.11, 0.23, 0.3, 0.1, 0.05, 0.24); m.box(GOLD, -0.11, 0.23, -0.1, 0.1, 0.05, 0.24)
    m.hull(GOLD, [(0.85, 0, 0.03, 0.22, 0.16), (1.2, 0, 0, 0.17, 0.12)], 12, axis='y')
    m.hull(K, [(1.15, 0, 0, 0.16, 0.11), (1.35, 0, 0, 0.17, 0.11), (1.6, 0, 0, 0.24, 0.13), (1.68, 0, 0, 0.2, 0.1), (1.72, 0, 0, 0.07, 0.07), (1.8, 0, 0, 0.06, 0.06)], 12, axis='y')
    m.torus(GOLD, 0, 1.64, 0.02, 0.15, 0.04, 14, 5, rx=15)
    m.ball(K, 0, 1.9, 0.05, 0.12, (0.85, 1.1, 1)); m.hull(GOLD, [(1.62, 0, -0.1, 0.2, 0.08), (1.9, 0, -0.08, 0.17, 0.1), (2.02, 0, -0.03, 0.12, 0.12), (2.07, 0, -0.02, 0.04, 0.04)], 12, axis='y')
    for s in (-1, 1): m.box(GOLD, s * 0.12, 1.74, 0.06, 0.06, 0.3, 0.05, 0.01)
    m.tube(K, [(0.23, 1.6, 0), (0.27, 1.3, 0.05), (0.28, 1.28, 0.35)], [0.06, 0.05, 0.04], 8); m.tube(K, [(-0.23, 1.6, 0), (-0.27, 1.3, 0), (-0.27, 1.02, 0.06)], [0.06, 0.05, 0.04], 8)
    m.cyl(GOLD, 0.28, 1.25, 0.38, 0.018, 2.1, seg=6); m.ball(GOLD, -0.27, 0.98, 0.1, 0.06)

@mdl('canopic', dist=0.3)
def _(m):
    m.box(GOLD, 0, 0.4, 0, 0.9, 0.8, 0.9, 0.02); m.box(LAPIS, 0, 0.4, 0, 0.92, 0.3, 0.7); m.box(LAPIS, 0, 0.4, 0, 0.7, 0.3, 0.92); m.box(GOLD, 0, 0.84, 0, 1.0, 0.08, 1.0, 0.02)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * 0.22, sz * 0.22
            m.lathe(ALAB, [(0.08, 0), (0.13, 0.2), (0.12, 0.3), (0.08, 0.34)], x, 0.88, z, 12); m.ball(ALAB, x, 1.3, z, 0.09, (0.9, 1.1, 1), 10, 8); m.box(LAPIS, x, 1.28, z - 0.04, 0.2, 0.16, 0.1, 0.02)

@mdl('urn', dist=0.3)
def _(m):
    m.lathe(PAINT(1, 1, 0.5), [(0.1, 0), (0.2, 0.15), (0.3, 0.45), (0.26, 0.65), (0.12, 0.8), (0.1, 0.92), (0.16, 1.0), (0.1, 1.0), (0, 0.9)], seg=16)
    m.torus(GOLD, 0, 0.45, 0, 0.3, 0.015, 16, 4); m.torus(LAPIS, 0, 0.6, 0, 0.275, 0.02, 16, 4); m.torus(GOLD, 0, 0.82, 0, 0.115, 0.015, 12, 4)
    for s in (-1, 1): m.tube(GOLD, [(s * 0.11, 0.88, 0), (s * 0.28, 0.9, 0), (s * 0.27, 0.64, 0)], 0.02, 6)

# ---------------- Middletown Lanes
@mdl('pins', dist=0.2)
def _(m):
    W_ = M('#ece8e0', 0.25); prof = [(0.035, 0), (0.07, 0.08), (0.08, 0.16), (0.06, 0.25), (0.032, 0.33), (0.04, 0.4), (0.035, 0.45), (0, 0.48)]
    for r in range(4):
        for i in range(r + 1):
            x, z = (i - r / 2) * 0.36, -r * 0.31
            m.lathe(W_, prof, x, 0, z, 10); m.cyl(RED, x, 0.32, z, 0.04, 0.03, 0.036, seg=10, cap=False)

@mdl('ballreturn', dist=0.3)
def _(m):
    C = M('#c8c0a8', 0.4)
    m.hull(C, [(-1.0, 0, 0.35, 0.3, 0.35, 4), (-0.5, 0, 0.35, 0.3, 0.35, 4), (-0.3, 0, 0.25, 0.28, 0.25, 4)], 12)
    m.box(C, 0, 0.2, 0.3, 0.4, 0.4, 1.3, 0.03); m.box(BLACK, 0, 0.55, -0.45, 0.3, 0.2, 0.1)
    for s in (-1, 1): m.rod(CHROME, (s * 0.08, 0.45, -0.4), (s * 0.08, 0.45, 0.95), 0.015, seg=6)
    for i, c in enumerate(('#802020', '#203080', '#101014', '#206040')): m.ball(M(c, 0.15), 0, 0.55, -0.1 + i * 0.28, 0.13, seg=12, rings=8)

@mdl('settee', dist=0.4)
def _(m):
    C = PAINT(1, 1, 0.35)
    m.ext(C, [(-0.3, 0.4), (0.3, 0.4), (0.3, 0.47), (-0.2, 0.47), (-0.3, 0.95), (-0.38, 0.95)], 2.4, axis='x', bev=0.02)
    for x in (-1.0, 0, 1.0): m.cyl(CHROME, x, 0.2, 0, 0.04, 0.4, seg=8); m.cyl(CHROME, x, 0.02, 0, 0.2, 0.04, seg=12)

@mdl('booth', dist=0.4)
def _(m):
    """Diner booth: two benches facing a table, open toward +z."""
    C = PAINT(1, 1, 0.4); D = PAINT(1, 0.75, 0.4)
    for s in (-1, 1):
        m.box(DWOOD, s * 0.85, 0.2, 0, 0.5, 0.4, 1.6); m.box(C, s * 0.83, 0.45, 0, 0.55, 0.12, 1.6, 0.04, seg=2); m.box(C, s * 1.08, 0.85, 0, 0.14, 0.8, 1.6, 0.05, seg=2, rz=-s * 6)
        for i in range(6): m.box(D, s * 1.005, 0.85, -0.65 + i * 0.26, 0.02, 0.7, 0.03, rz=-s * 6)
    m.box(M('#d8d0b8', 0.35), 0, 0.75, 0, 0.85, 0.04, 1.5, 0.01); m.box(CHROME, 0, 0.75, 0, 0.87, 0.025, 1.52); m.cyl(CHROME, 0, 0.37, 0, 0.04, 0.74, seg=8); m.cyl(CHROME, 0, 0.02, 0, 0.25, 0.04)
    m.box(CHROME, 0, 0.83, -0.6, 0.1, 0.12, 0.14); m.cyl(RED, 0.15, 0.85, -0.6, 0.03, 0.16, 0.02, seg=8); m.cyl(WHITE, -0.15, 0.82, -0.6, 0.03, 0.1, seg=8)

@mdl('pendant', ground=False, dist=0.3)
def _(m):
    """Hangs from y=0."""
    m.cyl(BLACK, 0, -0.5, 0, 0.01, 1.0, seg=5); m.cyl(BRONZE, 0, -1.02, 0, 0.04, 0.08, seg=8)
    m.lathe(PAINT(1, 1, 0.4, 0.3), [(0.32, -1.35), (0.28, -1.2), (0.16, -1.08), (0.05, -1.04)], seg=16, cap=False)
    m.lathe(glow('#ffc080', 0.5), [(0, -1.3), (0.3, -1.34)], seg=16, cap=False)

@mdl('servecounter', dist=0.5)
def _(m):
    C = PAINT(1, 1, 0.5)
    m.box(C, 0, 0.5, 0, 4.0, 1.0, 0.8, 0.02); m.box(STEEL, 0, 1.03, 0.03, 4.1, 0.06, 0.9, 0.01); m.box(DGREY, 0, 0.06, 0.41, 4.0, 0.12, 0.02)
    for i in range(8): m.box(PAINT(1, 0.8, 0.5), -1.75 + i * 0.5, 0.55, 0.405, 0.42, 0.7, 0.02)
    for z in (0.5, 0.65): m.rod(CHROME, (-2, 0.85, z), (2, 0.85, z), 0.02, seg=6)
    for x in (-1.8, 0, 1.8): m.rod(CHROME, (x, 0.85, 0.4), (x, 0.85, 0.65), 0.015, seg=5); m.cyl(CHROME, x, 1.3, 0.3, 0.015, 0.5, seg=6)
    m.box(STEEL, 0, 1.56, 0.1, 3.8, 0.04, 0.5); m.box(glow('#ffd8a0', 0.5), 0, 1.535, 0.1, 3.6, 0.01, 0.1)
    for i in range(6):
        x = -1.5 + i * 0.6; m.box(STEEL, x, 1.08, 0, 0.52, 0.05, 0.4); m.box(M(random.choice(['#7a8a30', '#c8b080', '#a05a20', '#6a7a40', '#b0a060']), 0.7), x, 1.11, 0, 0.46, 0.02, 0.34)

@mdl('messhall', dist=0.4)
def _(m):
    """Institutional table with fixed benches and trays."""
    m.box(LGREY, 0, 0.76, 0, 3.0, 0.05, 0.9, 0.01)
    for s in (-1, 1):
        m.box(PAINT(1, 1, 0.5), 0, 0.45, s * 0.8, 3.0, 0.05, 0.3, 0.01)
        for x in (-1.1, 1.1): m.box(STEEL, x, 0.22, s * 0.8, 0.05, 0.44, 0.05)
    for x in (-1.1, 1.1): m.box(STEEL, x, 0.3, 0, 0.06, 0.06, 1.7); m.box(STEEL, x, 0.52, 0, 0.06, 0.46, 0.06)
    for i in range(6):
        if random.random() < 0.3: continue
        x, z = -1.0 + (i % 3), (0.22 if i < 3 else -0.22)
        m.box(M('#8a7a60', 0.6), x, 0.795, z, 0.42, 0.02, 0.3); m.box(M('#7a9a30', 0.6), x - 0.08, 0.82, z, 0.16, 0.04, 0.18); m.box(M('#b0a080', 0.7), x + 0.1, 0.815, z, 0.12, 0.03, 0.14); m.cyl(WHITE, x + 0.28, 0.85, z, 0.035, 0.12, 0.045, seg=8)

@mdl('conveyor', dist=0.5)
def _(m):
    """Intake belt along z, eight metres long, with a body scanner."""
    m.box(DGREY, 0, 0.2, 0, 1.6, 0.4, 8, 0.03)
    for i in range(40): m.box(RUBBER if i % 2 else M('#222224', 0.8), 0, 0.41, -3.9 + i * 0.2, 1.4, 0.03, 0.19)
    for s in (-1, 1):
        m.box(STEEL, s * 0.8, 0.45, 0, 0.1, 0.12, 8, 0.02); m.rod(CHROME, (s * 0.85, 1.3, -3.8), (s * 0.85, 1.3, 3.8), 0.03)
        for z in (-3.8, -2.2, 2.2, 3.8): m.cyl(CHROME, s * 0.85, 0.88, z, 0.03, 0.85, seg=8)
        m.box(WHITE, s * 1.35, 1.6, 0, 0.6, 3.2, 1.2, 0.08, seg=2); m.box(DGREY, s * 1.04, 1.7, 0, 0.04, 2.4, 0.8); m.box(G1, s * 1.015, 1.7, 0, 0.02, 2.2, 0.12)
        for z in (-0.61, 0.61): m.box(G1, s * 1.35, 1.7, z, 0.08, 2.4, 0.02)
    m.box(WHITE, 0, 3.4, 0, 3.3, 0.6, 1.2, 0.08, seg=2); m.box(G1, 0, 3.09, 0, 2.0, 0.02, 0.12)
    for z in (-0.61, 0.61): m.box(DGREY, 0, 3.4, z, 1.6, 0.3, 0.02); m.box(G1, 0, 3.4, z * 1.02, 1.4, 0.08, 0.01)

# ---------------- Shoto's sanctum
@mdl('butsudan', dist=0.4)
def _(m):
    m.box(LACQ, 0, 0.35, 0, 2.2, 0.7, 0.9, 0.02); m.box(LACQ, 0, 0.72, 0.02, 2.3, 0.05, 0.96, 0.01)
    for i in range(3): m.box(GOLD, -0.7 + i * 0.7, 0.4, 0.455, 0.6, 0.45, 0.01); m.box(LACQ, -0.7 + i * 0.7, 0.4, 0.46, 0.56, 0.41, 0.01); m.torus(GOLD, -0.7 + i * 0.7, 0.42, 0.47, 0.05, 0.01, 10, 4, rx=90)
    m.box(LACQ, 0, 0.85, -0.2, 1.6, 0.2, 0.4, 0.01); m.box(LACQ, 0, 1.05, -0.3, 1.0, 0.2, 0.22, 0.01)
    m.box(LACQ, 0, 1.45, -0.3, 0.16, 0.6, 0.05, 0.02); m.box(GOLD, 0, 1.47, -0.272, 0.03, 0.36, 0.01); m.box(LACQ, 0, 1.18, -0.3, 0.26, 0.07, 0.14, 0.01)
    m.lathe(BRONZE, [(0.06, 0), (0.12, 0.06), (0.11, 0.12), (0.09, 0.12), (0, 0.1)], 0, 0.745, 0.2, 12)
    for i in range(3): m.rod(M('#6a4a30'), (i * 0.03 - 0.03, 0.85, 0.2), (i * 0.05 - 0.05, 1.05, 0.2), 0.004, seg=4); m.ball(glow('#ff4010', 1), i * 0.05 - 0.05, 1.05, 0.2, 0.008, seg=4, rings=3)
    for s in (-1, 1):
        m.lathe(BRONZE, [(0.07, 0), (0.02, 0.05), (0.015, 0.25), (0.05, 0.28)], s * 0.45, 0.745, 0.15, 10); candle(m, s * 0.45, 1.02, 0.15, 0.18)
        m.lathe(M('#d0d4d8', 0.2), [(0.05, 0), (0.09, 0.12), (0.04, 0.25), (0.06, 0.3)], s * 0.85, 0.745, 0.1, 10)
        for i in range(7):
            a = i * 2.4; e = (s * 0.85 + 0.13 * math.cos(a), 1.2 + R(0, 0.15), 0.1 + 0.13 * math.sin(a)); m.rod(GREEN, (s * 0.85, 1.0, 0.1), e, 0.006, seg=4); m.ball(M('#f0ece0', 0.8), *e, 0.045, (1, 0.8, 1), 8, 5)

@mdl('andon', dist=0.3)
def _(m):
    m.legs(LACQ, 0.34, 0.34, 1.0, 0.03); m.box(glow('#ffc890', 0.35), 0, 0.65, 0, 0.32, 0.6, 0.32)
    for y in (0.35, 0.55, 0.75, 0.95): m.box(LACQ, 0, y, 0, 0.35, 0.015, 0.35)

@mdl('bonsai', dist=0.3)
def _(m):
    m.box(LACQ, 0, 0.6, 0, 0.8, 0.04, 0.5, 0.01); m.legs(LACQ, 0.7, 0.4, 0.6, 0.04); m.box(M('#2a3a50', 0.3), 0, 0.68, 0, 0.5, 0.12, 0.32, 0.02)
    m.tube(DWOOD, [(0, 0.72, 0), (0.08, 0.9, 0), (-0.06, 1.05, 0.02), (0.02, 1.25, 0)], [0.05, 0.04, 0.03, 0.015], 6)
    for x, y, z, r in ((0.25, 1.0, 0.02, 0.16), (-0.22, 1.12, 0, 0.15), (0.03, 1.3, 0, 0.17), (0.15, 1.2, -0.08, 0.1)):
        m.rod(DWOOD, (0, y - 0.1, 0), (x, y, z), 0.015, 0.01, 5); m.rock(M('#2e4a24', 0.9), x, y + 0.03, z, r, (1.3, 0.5, 1), int(x * 100), 2, 0.25)

@mdl('swordstand', dist=0.3)
def _(m):
    m.box(LACQ, 0, 0.03, 0, 0.8, 0.06, 0.3, 0.01)
    for s in (-1, 1): m.ext(LACQ, [(-0.1, 0), (0.1, 0), (0.05, 0.5), (-0.05, 0.5)], 0.04, s * 0.25, axis='x')
    for y, l in ((0.42, 1.1), (0.26, 0.8)):
        m.tube(M('#5a1010', 0.25), [(-l / 2, y + 0.03, 0.04), (0, y, 0.04), (l / 2 - 0.3, y + 0.02, 0.04)], 0.02, 6); m.rod(BLACK, (l / 2 - 0.3, y + 0.02, 0.04), (l / 2, y + 0.05, 0.04), 0.018, seg=6); m.cyl(GOLD, l / 2 - 0.3, y + 0.02, 0.04, 0.045, 0.01, rz=90, seg=10)

# ---------------- homes
@mdl('sidetable', dist=0.3)
def _(m):
    m.box(WOOD, 0, 0.6, 0, 0.6, 0.04, 0.6, 0.01); m.box(DWOOD, 0, 0.5, 0, 0.54, 0.16, 0.54); m.legs(DWOOD, 0.5, 0.5, 0.6, 0.04); m.box(GOLD, 0, 0.5, 0.275, 0.08, 0.02, 0.02)
    m.lathe(M('#8a5a2a', 0.3), [(0.08, 0), (0.13, 0.12), (0.05, 0.28), (0.02, 0.35)], 0, 0.62, 0, 12); m.cyl(glow('#ffc080', 0.3), 0, 1.05, 0, 0.2, 0.24, 0.13, seg=14)

@mdl('dresser', dist=0.4)
def _(m):
    m.box(WOOD, 0, 0.5, 0, 1.4, 0.8, 0.5, 0.015); m.legs(DWOOD, 1.3, 0.4, 0.12, 0.06)
    for i in range(2):
        for j in range(3): x, y = -0.34 + i * 0.68, 0.25 + j * 0.25; m.box(DWOOD, x, y, 0.255, 0.62, 0.21, 0.02, 0.005); m.box(BRONZE, x, y, 0.27, 0.12, 0.02, 0.02)

@mdl('clutter', dist=0.3)
def _(m):
    """Books, boxes and papers left on a floor."""
    cols = ['#7a2020', '#20407a', '#2a5a30', '#8a6a20', '#a0a090']
    for k, (x, z) in enumerate(((0, 0), (0.4, 0.15), (-0.1, 0.4))):
        y = 0
        for i in range(random.randint(3, 7)):
            h = R(0.03, 0.06); m.box(M(random.choice(cols), 0.8), x, y + h / 2, z, 0.22, h, 0.3, ry=R(-20, 20)); y += h
    m.box(M('#9a7a50', 0.9), -0.45, 0.2, -0.1, 0.5, 0.4, 0.4, 0.01, ry=12); m.box(M('#b09a70', 0.6), -0.45, 0.402, -0.1, 0.06, 0.005, 0.41, ry=12)
    for i in range(5): m.box(PAPER, R(-0.6, 0.7), 0.005 + i * 0.003, R(0.5, 0.8), 0.21, 0.004, 0.3, ry=R(0, 90))

@mdl('pizzaboxes', dist=0.3)
def _(m):
    y = 0
    for i in range(6): m.box(M('#c8b898', 0.9), R(-0.03, 0.03), y + 0.025, R(-0.03, 0.03), 0.42, 0.048, 0.42, ry=R(-15, 15)); y += 0.05
    m.cyl(RED, 0, y + 0.002, 0, 0.1, 0.004, seg=12)
    for i in range(6): m.cyl(M(random.choice(['#a02020', '#2060a0', '#a0a0a0']), 0.3, 0.8), R(0.3, 0.7), 0.06 if i % 2 else 0.033, R(-0.3, 0.3), 0.033, 0.12, seg=8, rz=0 if i % 2 else 90, ry=R(0, 180))

@mdl('weights', dist=0.3)
def _(m):
    m.box(BLACK, 0, 0.45, 0, 0.3, 0.08, 1.2, 0.03)
    for z in (-0.45, 0.45): m.box(IRON, 0, 0.21, z, 0.06, 0.42, 0.06); m.box(IRON, 0, 0.03, z, 0.5, 0.05, 0.06)
    m.rod(CHROME, (-0.9, 1.0, -0.5), (0.9, 1.0, -0.5), 0.015)
    for s in (-1, 1):
        m.box(IRON, s * 0.5, 0.5, -0.52, 0.05, 1.0, 0.05); m.box(IRON, s * 0.5, 0.03, -0.52, 0.06, 0.05, 0.6)
        for k in range(2): m.cyl(BLACK, s * (0.68 + k * 0.06), 1.0, -0.5, 0.22 - k * 0.05, 0.04, rz=90, seg=16)
        m.rod(CHROME, (0.5, 0.07, 0.2 + s * 0.15), (0.8, 0.07, 0.2 + s * 0.15), 0.015)
        for x in (0.52, 0.78): m.cyl(BLACK, x, 0.07, 0.2 + s * 0.15, 0.07, 0.06, rz=90, seg=8)

@mdl('monitors', dist=0.22)
def _(m):
    """A wall of screens on a frame, 4 m wide."""
    for x in (-1.6, 1.6): m.box(IRON, x, 1.5, -0.1, 0.08, 3.0, 0.08); m.box(IRON, x, 0.03, -0.1, 0.1, 0.06, 0.8)
    for i in range(4):
        for j in range(3):
            x, y = -1.5 + i, 1.3 + j * 0.62
            m.box(BLACK, x, y, 0, 0.96, 0.58, 0.06, 0.01)
            c = random.choice(['#40a0ff', '#40a0ff', '#60d0ff', '#40a0ff', '#50e0a0', '#ffb040'])
            m.box(glow(c, 0.025), x, y, 0.032, 0.9, 0.52, 0.01)
            if (i + j) % 3 == 0:
                for k in range(8): h = R(0.08, 0.38); m.box(glow(c, 0.22), x - 0.35 + k * 0.1, y - 0.2 + h / 2, 0.04, 0.06, h, 0.005)
            elif (i + j) % 3 == 1:
                m.torus(glow(c, 0.22), x - 0.15, y, 0.04, 0.16, 0.012, 16, 3, rx=90)
                for k in range(4): m.box(glow(c, 0.2), x + 0.22, y + 0.15 - k * 0.1, 0.04, R(0.1, 0.3), 0.03, 0.005)
            else:
                for k in range(6): l = R(0.2, 0.75); m.box(glow(c, 0.2), x - 0.4 + l / 2, y + 0.2 - k * 0.08, 0.04, l, 0.03, 0.005)

@mdl('wreath', dist=0.3)
def _(m):
    for a in (0, 2.1, 4.2): m.rod(BRONZE, (0.35 * math.sin(a), 0, 0.35 * math.cos(a)), (0, 1.5, 0), 0.012, seg=5)
    m.torus(M('#2a4a24', 0.9), 0, 1.4, 0.1, 0.3, 0.09, 18, 6, rx=80)
    for i in range(28):
        a = i * 0.2244 + R(0, 0.2); r = R(0.24, 0.37); m.ball(M(random.choice(['#f0ece4', '#f0ece4', '#e8c8d0', '#f0e0a0']), 0.8), r * math.cos(a), 1.4 + r * math.sin(a), 0.18 + 0.17 * r * -math.sin(a), 0.055, seg=6, rings=4)
    for s in (-1, 1): m.box(WHITE, s * 0.08, 0.95, 0.25, 0.07, 0.4, 0.01, rz=s * 10)

@mdl('goldbars', dist=0.4)
def _(m):
    m.box(WOOD, 0, 0.07, 0, 1.3, 0.14, 1.1)
    for k in range(6):
        for i in range(5 - k // 2):
            for j in range(2):
                n = 5 - k // 2; m.box(GOLD, (i - (n - 1) / 2) * 0.22, 0.2 + k * 0.12, -0.25 + j * 0.5, 0.2, 0.12, 0.46, taper=(0.8, 0.9))

@mdl('balloons', dist=0.3)
def _(m):
    m.box(GOLD, 0, 0.05, 0, 0.12, 0.1, 0.12)
    for i in range(7):
        a = i * 2.4; r = 0.1 + 0.25 * (i % 3) / 2; e = (r * math.cos(a), 1.7 + R(0, 0.6), r * math.sin(a))
        m.rod(WHITE, (0, 0.1, 0), (e[0], e[1] - 0.2, e[2]), 0.004, seg=3); m.ball(M(random.choice(['#e04080', '#4080e0', '#e0c040', '#a040e0', '#40c0a0']), 0.2), *e, 0.18, (1, 1.2, 1), 12, 8)

@mdl('hoop', ground=False, dist=0.5)
def _(m):
    """Wall-mounted backboard; the wall is at z=0."""
    for s in (-1, 1): m.rod(IRON, (s * 0.5, 0.2, 0), (s * 0.5, 0.2, 1.0), 0.04); m.rod(IRON, (s * 0.5, 1.4, 0), (s * 0.5, 0.9, 1.0), 0.04)
    m.box(WHITE, 0, 0.55, 1.05, 1.8, 1.1, 0.05); m.box(RED, 0, 0.4, 1.08, 0.6, 0.45, 0.01); m.box(WHITE, 0, 0.4, 1.085, 0.5, 0.35, 0.01)
    O = M('#e05010', 0.4, 0.5); m.torus(O, 0, 0.15, 1.4, 0.23, 0.015, 18, 5); m.box(O, 0, 0.15, 1.13, 0.15, 0.03, 0.12)
    for i in range(12):
        a, b = i * 0.5236, (i + 2) * 0.5236
        for p, q in ((a, b), (b, a)): m.rod(WHITE, (0.22 * math.cos(p), 0.15, 1.4 + 0.22 * math.sin(p)), (0.14 * math.cos(q), -0.25, 1.4 + 0.14 * math.sin(q)), 0.008, seg=3)
    m.torus(WHITE, 0, -0.25, 1.4, 0.14, 0.008, 12, 3)

@mdl('armour', dist=0.4)
def _(m):
    """A suit of plate on a stand."""
    m.cyl(DGREY, 0, 0.06, 0, 0.45, 0.12, seg=16); m.torus(G1, 0, 0.12, 0, 0.42, 0.015, 20, 4)
    A = PAINT(1, 1, 0.3, 1)
    for s in (-1, 1):
        m.box(A, s * 0.13, 0.18, 0.05, 0.13, 0.12, 0.28, 0.03); m.tube(A, [(s * 0.13, 0.22, 0), (s * 0.13, 0.6, 0.01), (s * 0.12, 1.0, 0)], [0.06, 0.075, 0.1], 10); m.ball(GOLD, s * 0.13, 0.6, 0.06, 0.06, seg=8, rings=6)
        m.ball(A, s * 0.28, 1.55, 0, 0.14, (1.1, 0.8, 1.1)); m.tube(A, [(s * 0.3, 1.5, 0), (s * 0.35, 1.22, 0.02), (s * 0.34, 0.98, 0.1)], [0.07, 0.06, 0.05], 8); m.ball(A, s * 0.34, 0.93, 0.12, 0.06, seg=8, rings=6)
    m.hull(A, [(0.85, 0, 0, 0.24, 0.16), (1.1, 0, 0, 0.18, 0.13)], 12, axis='y'); m.hull(A, [(1.08, 0, 0, 0.17, 0.12), (1.3, 0, 0.01, 0.22, 0.15), (1.5, 0, 0.01, 0.25, 0.16), (1.62, 0, 0, 0.14, 0.11)], 12, axis='y')
    m.torus(GOLD, 0, 1.1, 0, 0.18, 0.025, 14, 4, s=(1.05, 1, 0.75)); m.ball(G1, 0, 1.42, 0.16, 0.04, seg=8, rings=6)
    m.hull(A, [(1.62, 0, 0, 0.09, 0.1), (1.7, 0, 0.01, 0.13, 0.15), (1.85, 0, 0.01, 0.13, 0.15), (1.95, 0, 0, 0.08, 0.1), (1.98, 0, 0, 0.01, 0.01)], 12, axis='y')
    m.box(BLACK, 0, 1.8, 0.15, 0.16, 0.025, 0.03); m.box(GOLD, 0, 1.95, 0, 0.02, 0.1, 0.26, 0.005)

@mdl('vitrine', dist=0.4)
def _(m):
    m.box(DGREY, 0, 0.45, 0, 0.9, 0.9, 0.9, 0.03); m.box(G1, 0, 0.8, 0, 0.92, 0.03, 0.92); m.box(M('#501020', 0.9), 0, 0.93, 0, 0.6, 0.06, 0.6, 0.02)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box(CHROME, sx * 0.42, 1.4, sz * 0.42, 0.03, 1.0, 0.03)
    m.box(DGREY, 0, 1.93, 0, 0.92, 0.08, 0.92, 0.02); m.box(glow('#fff0d0', 0.6), 0, 1.885, 0, 0.5, 0.01, 0.5)

@mdl('lectern', dist=0.3)
def _(m):
    m.box(DWOOD, 0, 0.04, 0, 0.6, 0.08, 0.5, 0.01); m.box(WOOD, 0, 0.55, 0, 0.4, 1.0, 0.3, 0.01); m.box(DWOOD, 0, 1.1, 0, 0.7, 0.05, 0.5, 0.01, rx=-18)
    m.box(PAPER, 0, 1.14, 0.01, 0.46, 0.03, 0.32, rx=-18); m.cyl(GOLD, 0, 0.75, 0.155, 0.1, 0.02, rx=90, seg=12)

@mdl('rope', dist=0.3)
def _(m):
    for s in (-1, 1): m.lathe(GOLD, [(0.16, 0), (0.15, 0.04), (0.03, 0.08), (0.025, 0.9)], s * 1.0, 0, 0, 10); m.ball(GOLD, s * 1.0, 0.94, 0, 0.05, seg=8, rings=6)
    m.tube(M('#801018', 0.9), [(-1 + i / 4, 0.88 - 0.25 * math.sin(i / 8 * math.pi), 0) for i in range(9)], 0.025, 6)

@mdl('bookwall', dist=0.3)
def _(m):
    """A floor-to-gallery run of shelving, kept light because rooms use dozens."""
    cols = [M(c, 0.7) for c in ('#6a1c1c', '#1c3460', '#24502a', '#7a5a1c', '#3e2448', '#8a8070', '#2a2420', '#8a4420')]
    W_, H_ = 2.6, 4.0
    m.box(DWOOD, 0, H_ / 2, -0.17, W_, H_, 0.03)
    for x in (-W_ / 2, 0, W_ / 2): m.box(DWOOD, x, H_ / 2, 0, 0.07, H_, 0.38)
    m.box(DWOOD, 0, 0.08, 0, W_, 0.16, 0.38); m.box(WOOD, 0, H_ + 0.06, 0.02, W_ + 0.1, 0.12, 0.44)
    for r in range(9):
        y = 0.16 + r * 0.425
        if r: m.box(DWOOD, 0, y - 0.015, 0, W_, 0.03, 0.36)
        for half in (-1, 1):
            x = half * W_ / 4 - 0.6; end = x + 1.2
            while x < end - 0.08:
                n = random.randint(2, 6); w = min(end - x, n * R(0.04, 0.06)); h = R(0.26, 0.37); c = random.choice(cols)
                if random.random() > 0.08:
                    d = R(0.22, 0.28); z = 0.14 - d / 2
                    m.poly(c, [(x, y, z + d / 2), (x + w, y, z + d / 2), (x + w, y + h, z + d / 2), (x, y + h, z + d / 2), (x, y, z - d / 2), (x + w, y, z - d / 2), (x + w, y + h, z - d / 2), (x, y + h, z - d / 2)], [(0, 1, 2, 3), (3, 2, 6, 7), (0, 3, 7, 4), (1, 5, 6, 2), (4, 7, 6, 5), (0, 4, 5, 1)])
                    if random.random() < 0.4: m.poly(GOLD, [(x, y + h * 0.7, 0.143), (x + w, y + h * 0.7, 0.143), (x + w, y + h * 0.76, 0.143), (x, y + h * 0.76, 0.143)], [(0, 1, 2, 3)])
                x += w + 0.004
