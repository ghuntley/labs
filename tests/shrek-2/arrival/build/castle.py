"""The palace rebuilt: pierced walls, deep reveals, machicolated towers and layered roofs.
Front on z=0, centred on x=0, about 120 m wide and 100 m tall."""
from craft import *

STONE, TRIM, ROOF, BLUE, YEL, GILT = '#f6f0e6', '#fffaf2', '#94583a', '#2c4a9a', '#e8c040', '#d0a848'


class Q:
    near = True  # level of detail for the palace being built


def stone(k, c=STONE, uv=1.6): return k.use('masonry', k.vary(c, 0.03), uv=uv)
def trimc(k, c=TRIM): return k.use('trim', c)
def roofc(k, c=ROOF): return k.use('scales', k.vary(c, 0.07), uv=1.6)


def lancet(k, x, y, w, h, kind='gothic', rich=False, depth=0.5, z=0.0, pair=False):
    """A window set into a pierced wall. Returns its outline."""
    if not Q.near:  # seen from afar: glass on the wall
        o = opening(x, y, w, h, kind, 4); pane(k, o, z + 0.08, k.r.choice(ROYAL_ROOMS), k.r.random() < 0.6); return None
    o = opening(x, y, w, h, kind, 8 if rich else 4)
    pane(k, o, z - depth, k.r.choice(ROYAL_ROOMS), k.r.random() < 0.6)
    with trimc(k):
        if rich:
            with k.fine(): architrave(k, o, w * 0.16, 0.22, z)
            with k.coarse(): architrave(k, o, w * 0.16, 0.22, z, rich=False)
            fbox(k, x, y - 0.3, z, w * 1.5, 0.3, 0.4)
            if kind == 'gothic':
                with k.fine():
                    tracery(k, x, y, w, h, z - depth, w * 0.07)
                    # gablet over the head
                    mould(k, [(x - w * 0.75, y + h - w * 0.55), (x, y + h + w * 0.75), (x + w * 0.75, y + h - w * 0.55)], [(0.22, 0), (0.15, 0.3), (0, 0.25), (0, 0)], z)
                    finial(k, x, y + h + w * 0.8, z + 0.15, 0.6)
                with k.coarse(): bar(k, (x, y), (x, y + h), w * 0.08, z - depth, 0.1)
            else:
                glazing(k, x, y, w, h, kind, z - depth, 2, 3, w * 0.06)
                keystone(k, x, y + h + 0.1, z + 0.1, w * 0.3, 0.25)
        else:
            flat_ring(k, o, w * 0.2, z + 0.04); flat_bar(k, (x, y), (x, y + h * 0.95), w * 0.12, z - depth + 0.05)
            if Q.near:
                with k.fine(): fbox(k, x, y - 0.25, z, w * 1.4, 0.25, 0.3, skip='nb')
    return o


def applied(k, x, y, w, h, kind='round', z=0.0, rich=True):
    """Window standing on a curved or distant wall."""
    rich = rich and Q.near; o = opening(x, y, w, h, kind, 6 if rich else 4)
    pane(k, o, z + 0.06, k.r.choice(ROYAL_ROOMS), k.r.random() < 0.6)
    with trimc(k):
        if rich:
            mould(k, o, [(w * 0.2, -0.3), (w * 0.15, 0.3), (0, 0.2)], z)
            flat_bar(k, (x, y), (x, y + h * 0.95), w * 0.1, z + 0.1); fbox(k, x, y - 0.25, z - 0.2, w * 1.5, 0.25, 0.6, skip='nb')
        elif Q.near: mould(k, o, [(w * 0.22, -0.2), (0, 0.15)], z)


def machicolation(k, x0, x1, y, z=0.0, d=0.8, gap=1.4, rich=True):
    """Projecting parapet on corbels with little arches between."""
    with trimc(k):
        course(k, x0, x1, y - 0.2, 0.7, d + 0.15, z)
        n = max(1, round((x1 - x0) / gap)); s = (x1 - x0) / n
        if rich and Q.near:
            for i in range(n + 1):
                x = x0 + i * s; fbox(k, x, y - 1.3, z, s * 0.34, 1.1, d * 0.8, skip='nt')
                with k.fine(): fbox(k, x, y - 1.8, z, s * 0.28, 0.5, d * 0.4, skip='nt')
            with k.fine():
                for i in range(n):
                    cx = x0 + (i + 0.5) * s; a = s * 0.33
                    relief(k, [(cx - a, y - 0.9), *arc(cx, y - 0.9, a, PI, 0, 4)[1:-1], (cx + a, y - 0.9), (cx + a, y - 0.2), (cx - a, y - 0.2)], z + d * 0.6, d * 0.25)
        else: k.sweep([(0, -1.4), (d, -0.4), (d, -0.2)], [(x0, y, z), (x1, y, z)])


def battlements(k, x0, x1, y, z=0.0, gap=1.8, t=0.6):
    with trimc(k):
        k.box((x0 + x1) / 2, y, z, x1 - x0, 0.8, t, b=0, skip='b')
        n = max(1, round((x1 - x0) / gap))
        for i in range(n):
            x = x0 + (i + 0.5) * (x1 - x0) / n; k.box(x, y + 0.8, z, gap * 0.55, 1.0, t, b=0, skip='b')
            if Q.near: k.box(x, y + 1.8, z, gap * 0.62, 0.15, t * 1.15, b=0)


def buttress(k, x, h, z=0.0, w=1.0, d=1.2, top=True):
    with stone(k):
        fbox(k, x, 0, z, w, h * 0.45, d, skip='nb'); fbox(k, x, h * 0.45, z, w * 0.85, h * 0.35, d * 0.7, skip='nb'); fbox(k, x, h * 0.8, z, w * 0.7, h * 0.2, d * 0.45, skip='nb')
    with trimc(k):
        for yy, dd, ww in ((h * 0.45, d, w), (h * 0.8, d * 0.7, w * 0.85)):
            with k.at(x, yy, z, -PI / 2): k.prism([(0, 0), (dd + 0.08, 0), (dd + 0.08, 0.15), (0, 0.9)], -ww / 2 - 0.05, ww / 2 + 0.05)
        if top: pinnacle(k, x, h, z + d * 0.2, w * 0.7, w * 4.5)


def great_tower(k, x, y, z, r, h, rh=None, skirt=False, flagc=None, wins=5, face=0.0, rich=None):
    """Round tower: battered foot, string courses, corbelled gallery, flared cone."""
    rich = Q.near if rich is None else rich; n = 24 if rich and r > 3 else 16 if rich else 12 if r > 3 else 8; rh = rh or r * 3.8
    with stone(k):
        k.lathe([(r * 1.14, -1), (r * 1.1, h * 0.06), (r * 1.02, h * 0.1), (r * 0.97, h - r * 0.8)], x, y, z, n, hard=50)
        k.lathe([(r * 0.97, h - r * 0.8), (r * 1.25, h - r * 0.3), (r * 1.27, h + r * 0.25)], x, y, z, n)
    with trimc(k):
        for t in ((0.1, 0.5) if h > 25 else (0.1,)):
            rr = r * (1.02 - 0.05 * t); k.lathe([(rr, 0), (rr + r * 0.06, r * 0.05), (rr + r * 0.06, r * 0.12), (rr - 0.05, r * 0.16)], x, y + h * t, z, n)
        m = max(8, int(r * (4.5 if rich else 2.5))) if Q.near else 0
        for i in range(m):
            a = i / m * TAU; ca, sa = math.cos(a), -math.sin(a)
            with k.at(x + ca * r * 0.95, y + h - r * 0.85, z + sa * r * 0.95, math.atan2(ca, sa)):
                w = r * 0.16 if rich else r * 0.25
                if rich:
                    fbox(k, 0, r * 0.2, 0, w * 1.15, r * 0.38, r * 0.3, skip='nt')
                    with k.fine(): fbox(k, 0, 0, 0, w, r * 0.22, r * 0.14, skip='nt')
                else: fbox(k, 0, r * 0.1, 0, w, r * 0.48, r * 0.28, skip='nt')
        if not Q.near: k.lathe([(r * 0.98, 0), (r * 1.27, r * 0.5)], x, y + h - r * 0.85, z, n)
        k.lathe([(r * 1.27, 0), (r * 1.33, r * 0.05), (r * 1.33, r * 0.14), (r * 1.1, r * 0.14)], x, y + h + r * 0.2, z, n)
        if r > 2.2 and (rich or Q.near or r > 3):
            mm = max(8, int(r * (3 if Q.near else 2)))
            for i in range(mm):
                a = i / mm * TAU; k.box(x + math.cos(a) * r * 1.2, y + h + r * 0.34, z - math.sin(a) * r * 1.2, r * 0.36, r * 0.28, r * 0.14, b=0, yaw=a + PI / 2, skip='b' if rich else 'bn')
    levels = max(1, int((h - r) / (10 if rich else 14)))
    for l in range(levels):
        for i in range(wins):
            a = face + (i - (wins - 1) / 2) * (TAU / max(wins, 6)) + (l % 2) * 0.4; yy = y + h * 0.25 + (h * 0.75 - r * 1.5) * (l + 0.3) / levels
            ww = max(0.8, min(1.8, r * 0.36))
            with k.at(x + math.sin(a) * r * 0.98, yy, z + math.cos(a) * r * 0.98, a): applied(k, 0, 0, ww, ww * 2.4, 'round' if l % 2 == 0 else 'gothic', rich=rich)
    top = y + h + r * 0.3; r2 = r * 1.02
    if skirt:
        with roofc(k): cone_roof(k, x, top + r * 0.45, z, r * 1.25, r * 1.6, n, 1.25, 1.6, 4)
        with stone(k): k.cyl(x, top, z, r * 0.78, r * 2.6, n=n, cap=False)
        for i in range(6 if rich else 4):
            a = face + i * TAU / (6 if rich else 4)
            with k.at(x + math.sin(a) * r * 0.78, top + r * 1.45, z + math.cos(a) * r * 0.78, a):
                o = opening(0, 0, r * 0.3, r * 0.8, 'round', 4); pane(k, o, 0.05, 14, True)
                if Q.near:
                    with trimc(k): mould(k, o, [(r * 0.07, -0.2), (r * 0.05, 0.2), (0, 0.15)], 0)
        with trimc(k): k.lathe([(r * 0.78, 0), (r * 0.92, r * 0.2), (r * 0.92, r * 0.3)], x, top + r * 2.4, z, n)
        top += r * 2.7; r2 = r * 0.85
    with roofc(k): cone_roof(k, x, top, z, r2, rh, n, 1.22, 1.4, 7 if rich else 4)
    if rich and r > 3 and not skirt:  # lucarnes on the cone
        for a in (face - 0.7, face + 0.7):
            with k.at(x + math.sin(a) * r2 * 0.72, top + rh * 0.16, z + math.cos(a) * r2 * 0.72, a): dormer_g(k, r * 0.45, r * 0.9, r * 0.8, False)
    with k.use('gold', GILT):
        if Q.near: finial(k, x, top + rh - r * 0.15, z, max(1.0, r * 0.7))
        else: k.lathe([(r * 0.12, 0), (0, max(1.0, r * 0.7) * 1.3)], x, top + rh - r * 0.15, z, 4)
    if flagc is not False: pennant(k, x, top + rh + max(1.0, r * 0.7) * 1.1, z, max(3, r * 1.4), flagc or k.r.choice([BLUE, YEL, '#b03a3a']), 0.3)


def bartizan2(k, x, y, z, r=1.4, h=6, face=0.0):
    n = 14 if Q.near else 8
    with trimc(k): k.lathe([(0.05, -r * 2.0), (r * 0.3, -r * 1.5), (r * 0.35, -r * 1.3), (r * 0.7, -r * 0.7), (r * 0.75, -r * 0.5), (r * 1.05, 0), (r, 0.2)] if Q.near else [(0.05, -r * 2.0), (r * 1.05, 0)], x, y, z, n)
    with stone(k): k.cyl(x, y, z, r, h, n=n, cap=False)
    for a in (-0.8, 0.8) if Q.near else (0,):
        with k.at(x + math.sin(a + face) * r, y + h * 0.35, z + math.cos(a + face) * r, a + face): applied(k, 0, 0, r * 0.5, min(h * 0.4, r * 1.4), rich=y < 30)
    with trimc(k): k.lathe([(r, -r * 0.4), (r * 1.18, -r * 0.1), (r * 1.18, r * 0.1)], x, y + h, z, n)
    with roofc(k): cone_roof(k, x, y + h + r * 0.1, z, r * 1.05, r * 4.2, n, 1.2, 1.4, 6 if Q.near else 4)
    if Q.near:
        with k.use('gold', GILT): finial(k, x, y + h + r * 4.1, z, r * 0.8)


def dormer_g(k, w, h, d=4, rich=False):
    """Tall gabled dormer rising from the wall head."""
    o = opening(0, 0.4, w * 0.45, h * 0.55, 'gothic', 6 if rich else 4)
    out = [(-w / 2, -1.5), (w / 2, -1.5), (w / 2, h * 0.4), (0, h), (-w / 2, h * 0.4)]
    if not Q.near:
        with stone(k): k.prism(out, -d, 0, caps=(False, True))
        pane(k, o, 0.08, k.r.choice(ROYAL_ROOMS))
        with roofc(k), k.at(0, h * 0.4, -d / 2 - 0.2, PI / 2): gable_roof(k, d, w, h * 0.6, 0.15, 0.2)
        return
    with stone(k):
        k.shape(out, 0, [o]); reveal(k, o, 0, 0.4)
        k.prism(out, -d, 0, caps=(False, False))
    pane(k, o, -0.4, k.r.choice(ROYAL_ROOMS))
    with trimc(k):
        mould(k, [(-w / 2, h * 0.4), (0, h), (w / 2, h * 0.4)], [(w * 0.1, -0.2), (w * 0.08, 0.25), (0, 0.25), (-w * 0.04, 0)])
        flat_ring(k, o, w * 0.08, 0.04); flat_bar(k, (0, 0.4), (0, 0.4 + h * 0.55), w * 0.06, -0.35)
        if rich:
            for s in (-1, 1): pinnacle(k, s * w / 2, h * 0.3, 0, w * 0.14, h * 0.4)
        with k.fine(not rich): finial(k, 0, h, 0, w * 0.25)
    with roofc(k), k.at(0, h * 0.4, -d / 2 - 0.2, PI / 2): gable_roof(k, d, w, h * 0.6, 0.15, 0.2)


def front(k, w, h, bays, floors, rich=False, gables=0, rh=8, skip=None, kind='gothic', arcade=False, crown='mach', butt=False, y0=0.0, hidden=0):
    """One face of a range, pierced by its windows."""
    bw, fh = w / bays, (h - y0) / floors; holes = []; depth = 0.6 if rich else 0.4
    for i in range(bays):
        cx = -w / 2 + (i + 0.5) * bw
        for f in range(floors):
            if skip and skip(cx, f): continue
            if y0 + (f + 1) * fh < hidden: continue
            y = y0 + f * fh
            if arcade and f == 0:
                ww = bw * 0.62; holes.append(lancet(k, cx, y + 0.6, ww, fh - 1.6, 'round', rich, depth))
            elif rich and bw > 5.5 and f == floors - 1:
                for s in (-1, 1): holes.append(lancet(k, cx + s * bw * 0.18, y + fh * 0.2, bw * 0.24, fh * 0.55, kind, rich, depth))
            else:
                ww = min(2.2, bw * 0.38); holes.append(lancet(k, cx, y + fh * 0.2, ww, min(fh * 0.58, ww * 2.8), kind if f or arcade else 'round', rich and f < 3, depth))
    with stone(k): skin(k, -w / 2, w / 2, 0, h, [o for o in holes if o], depth)
    with trimc(k):
        for f in range(1, floors):
            if y0 + f * fh < hidden - 2: continue
            if Q.near: course(k, -w / 2, w / 2, y0 + f * fh - 0.2, 0.4, 0.3, 0, 'band')
            else: fbox(k, 0, y0 + f * fh - 0.2, 0, w, 0.4, 0.3, skip='new')
        if not hidden: course(k, -w / 2, w / 2, 0, 1.2, 0.35, 0, 'base')
        if not butt and Q.near:
            for i in range(bays + 1):
                x = -w / 2 + i * bw
                if rich: pilaster(k, x, 1.2, h - 2.8, 0.8, 0.3)
                else: fbox(k, x, 0, 0, 0.7, h - 1, 0.3, skip='nbt')
    if butt:
        for i in range(bays + 1): buttress(k, -w / 2 + i * bw, h - 1.5, 0, 1.0, 1.3, i % 2 == 0)
    if crown == 'mach': machicolation(k, -w / 2, w / 2, h - 0.4, 0, 0.8, 1.5, rich)
    else:
        with trimc(k): course(k, -w / 2, w / 2, h - 0.8, 0.9, 0.7)
    if crown == 'crenel': battlements(k, -w / 2, w / 2, h + 0.1, 0.3)
    if gables and not Q.near: gables = max(gables, 2) if bays > 3 else gables
    if gables:
        for i in range(bays):
            if i % gables == (gables - 1) // 2 or bays < 3:
                with k.at(-w / 2 + (i + 0.5) * bw, h, 0.5): dormer_g(k, min(bw * 0.8, 4.6), min(rh * 0.95, 9), 5, rich)


def range_(k, x, y, z, w, d, h, rh, bays=None, floors=None, rich=False, gables=2, sides=False, chim=True, **kw):
    bays = bays or max(1, round(w / 5.5)); floors = floors or max(1, round(h / 7.5))
    with stone(k): k.box(x, y, z - 0.4, w - (1.6 if sides else 0), h, d - 0.8, b=0, skip='sb' + ('ew' if sides else ''))
    with k.at(x, y, z + d / 2): front(k, w, h, bays, floors, rich, gables, rh, **kw)
    if sides:
        was = Q.near; Q.near = was and rich
        for s in (-1, 1):
            with k.at(x + s * w / 2, y, z, s * PI / 2): front(k, d, h, max(1, round(d / 7)), floors, False, 0, rh, crown=kw.get('crown', 'mach'), hidden=kw.get('hidden', 0))
            with stone(k): k.box(x + s * (w / 2 - 0.4), y, z + d / 2 - 0.4, 0.8, h, 0.8, b=0, skip='b')
        Q.near = was
    with roofc(k): curved_roof(k, w, d, rh, x, y + h, z, 0.6, 0.3, 5 if Q.near else 3)
    r = max(0, w - d) / 2
    with k.use('gold', GILT):
        k.box(x, y + h + rh - 0.2, z, r * 2 + 0.5, 0.5, 0.4, b=0)
        if Q.near:
            for s in (-1, 1): finial(k, x + s * r, y + h + rh, z, 1.8)
        if Q.near and rich:
            with k.fine():
                for i in range(int(r * 2 / 1.5)): k.lathe([(0.12, 0), (0.05, 0.8), (0.15, 1.0), (0, 1.5)], x - r + 0.75 + i * 1.5, y + h + rh + 0.2, z, 4)
    if chim and w > 14:
        for s in (-1, 1):
            cx = x + s * w * 0.28
            with stone(k): k.box(cx, y + h, z - d * 0.15, 1.6, rh + 1.5, 1.2, b=0, skip='b')
            with trimc(k): k.box(cx, y + h + rh + 1.5, z - d * 0.15, 2.0, 0.4, 1.6, b=0)
            with roofc(k): k.lathe([(1.3, 0), (0, 1.8)], cx, y + h + rh + 2.3, z - d * 0.15, 4, PI / 4, PI / 4 + TAU)


def rose(k, x, y, z, r):
    with k.at(x, y, z):
        with k.use('stained', '#ffffff'): k.shape(circle(r, 24), -0.5)
        with trimc(k):
            mould(k, circle(r, 24), [(r * 0.3, 0), (r * 0.25, 0.4), (r * 0.12, 0.3), (r * 0.05, 0.45), (0, 0.3), (0, -0.5)], 0, True)
            mould(k, circle(r * 0.3, 12), [(0.12, 0), (0, 0.15), (-0.12, 0)], -0.5, True)
            for i in range(12):
                a = i * TAU / 12; bar(k, (math.cos(a) * r * 0.3, math.sin(a) * r * 0.3), (math.cos(a) * r, math.sin(a) * r), 0.14, -0.5, 0.15)
                if Q.near: mould(k, circle(r * 0.17, 8, math.cos(a + 0.26) * r * 0.74, math.sin(a + 0.26) * r * 0.74), [(0.07, 0), (0, 0.12), (-0.07, 0)], -0.5, True)


def portal(k):
    """Deep, many-ordered doorway. Opening 5 x 8 from y=3. The crest sits at (0, 13.6, 0.5)."""
    o = opening(0, 3, 5, 8, 'round', 16)
    with trimc(k):
        prof = [(2.0, -0.5), (2.0, 0.3), (1.85, 0.45), (1.7, 0.3)]
        for i in range(4):
            a = 1.6 - i * 0.4; d = 0.25 - i * 0.5; prof += [(a, d), (a - 0.1, d + 0.1), (a - 0.25, d + 0.04), (a - 0.32, d - 0.2), (a - 0.4, d - 0.28)]
        prof += [(0, -2.0), (0, -3)]
        mould(k, o, prof)
        for s in (-1, 1):
            for i in range(4):
                cx, cz = s * (2.5 + 1.42 - i * 0.4), 0.25 - i * 0.5
                k.box(cx, 3, cz - 0.2, 0.46, 0.7, 0.8, b=0.04); k.box(cx, 3.7, cz - 0.2, 0.42, 0.15, 0.72, b=0.03)
                k.cyl(cx, 3.85, cz + 0.05, 0.13, 4.4, n=8, cap=False); k.lathe([(0.13, 0), (0.24, 0.3), (0.24, 0.45), (0, 0.45)], cx, 8.2, cz + 0.05, 8)
            k.box(s * 5.4, 3, 0.2, 1.5, 11, 1.0, b=0.05); k.box(s * 5.4, 3, 0.2, 1.8, 0.9, 1.3, b=0.05); k.box(s * 5.4, 14, 0.2, 1.8, 0.4, 1.3, b=0.05); pinnacle(k, s * 5.4, 14.4, 0.3, 1.1, 4.5, True)
            with k.at(s * 5.4, 0, 0.7): architrave(k, opening(0, 5, 0.7, 6, 'gothic', 6), 0.12, 0.1, rich=False)
        mould(k, [(-4.8, 12.2), (0, 17.2), (4.8, 12.2)], [(0.6, 0), (0.5, 0.7), (0, 0.8), (0, 0.3)])
        with k.fine():
            for s in (-1, 1):
                for t in (0.2, 0.4, 0.6, 0.8): k.ball(s * 4.8 * (1 - t) + s * 0.3, 12.2 + 5 * t + 0.55, 0.4, 0.22, 1.3, n=6)
    with stone(k): k.prism([(-4.9, 8.5), (-4.9, 12.2), (0, 17.2), (4.9, 12.2), (4.9, 8.5)] + [(px, py) for px, py in arc(0, 8.5, 4.4, 0, PI, 16)][1:-1], -0.5, 0.3, caps=(False, True))
    with k.use('gold', GILT): finial(k, 0, 17.5, 0.5, 1.3)
    crest(k, 0, 14.2, 0.3, 1.9, BLUE)


def vestibule(k):
    """The hall glimpsed through the doors."""
    with k.use('darkwood', '#6a4a30'):
        for s in (-1, 1):
            with k.at(s * 2.6, 3, -3.2, -s * 1.3):
                with k.at(-s * 1.25, 0, 0):
                    k.box(0, 0, 0, 2.5, 7.0, 0.25, b=0.03)
                    for i in range(2):
                        for j in range(4): k.box(-0.6 + i * 1.2, 0.4 + j * 1.6, 0, 0.9, 1.3, 0.36, b=0.04)
                    with k.use('gold', GILT):
                        for j in range(5): k.box(0, 0.2 + j * 1.6, 0, 2.5, 0.1, 0.3, b=0)
    # inner hall
    with k.use('masonry', '#b09a80'):
        k.face((-4, 3, -12), (8, 0, 0), (0, 10, 0)); k.face((-4, 3, -3), (0, 0, -9), (0, 10, 0)); k.face((4, 3, -12), (0, 0, 9), (0, 10, 0)); k.face((-4, 13, -12), (8, 0, 0), (0, 0, 9))
        k.shape([(-4, 3), (4, 3), (4, 13), (-4, 13)], -3, [opening(0, 3.01, 5, 8, 'round', 12)], back=True)
    with k.use('slabs', '#a89880'): k.face((-4, 3.01, -3), (8, 0, 0), (0, 0, -9))
    with k.use('carpet', '#8a1820'): k.face((-2, 3.03, -3), (4, 0, 0), (0, 0, -9))
    with k.use('trim', '#c8b498'):
        for s in (-1, 1):
            for z in (-6, -9.5): column(k, s * 3.2, z, 10, 0.35, 3, 8)
    pane(k, opening(0, 5, 4, 6.5, 'round', 12), -11.9, 14, True)
    with k.use('trim', '#c8b498'): architrave(k, opening(0, 5, 4, 6.5, 'round', 12), 0.4, 0.3, -12)
    with k.fine(): chandelier(k, 0, 9.5, -7.5, 1.3, 3.5, 8, tiers=1)


def palace2(k, near=True):
    Q.near = near
    with k.shaded(weather(0, 6, 0.15, 0.04, 0.12)):
        # gate block
        gw, gh = 16, 32
        door = opening(0, 3, 5, 8, 'round', 16)
        holes = [opening(0, 3, 8.4, 9.7, 'round', 16) if near else door, circle(2.6, 24, 0, 21.8)]
        for s in (-1, 1):
            holes.append(lancet(k, s * 5.2, 19, 1.6, 4.6, 'gothic', near, 0.6))
        for x in (-4.5, -1.5, 1.5, 4.5): holes.append(lancet(k, x, 26.3, 1.5, 3.6, 'round', False, 0.6))
        with stone(k):
            skin(k, -gw / 2, gw / 2, 0, gh, [o for o in holes if o], 0.6)
            k.box(0, 0, -14, gw, gh, 4, b=0, skip='sb')
            for s in (-1, 1): k.box(s * 6.2, 0, -7.5, 3.6, gh, 9.5, b=0, skip='b') if near else None
            if near: k.box(0, 13, -7.5, 9, gh - 13, 9.5, b=0); k.box(0, 0, -1.7, gw, 3, 2.6, b=0, skip='b'); k.box(0, 13.5, -2, gw, gh - 13.5, 2.4, b=0, skip='s'); [k.box(s * 6.4, 3, -2, 3.2, 10.5, 2.4, b=0, skip='sb') for s in (-1, 1)]
            else: k.box(0, 0, -6.5, gw, gh, 11.4, b=0, skip='sb')
        rose(k, 0, 21.8, 0, 2.6)
        with trimc(k):
            course(k, -gw / 2, gw / 2, 25.4, 0.5, 0.4, 0, 'band')
            for s in (-1, 1): pilaster(k, s * 7.4, 0, gh - 1.5, 1.1, 0.4)
        machicolation(k, -gw / 2, gw / 2, gh - 0.4, 0, 1.0, 1.6)
        with roofc(k): curved_roof(k, gw, 16, 16, 0, gh, -8, 0.8, 0.3)
        with k.at(0, gh, 0.6): dormer_g(k, 8, 14, 7, near)
        with k.use('gold', GILT): finial(k, 0, gh + 15.5, -8, 3)
        for s in (-1, 1): bartizan2(k, s * 8, 22, 0, 2.0, 13, s * 0.6)
        if near: portal(k); vestibule(k)
        else:
            with k.use('darkwood', '#4a3020'): k.shape(door, -0.6)
            with trimc(k): mould(k, door, [(2.0, 0), (1.6, 1.2), (0.8, 1.0), (0, 0.4)])
        for f in (-1, 1):
            range_(k, f * 23, 0, -10, 30, 14, 23, 12, 5, 3, near, 1, arcade=True, butt=near)
            range_(k, f * 47, 0, -13, 18, 12, 16, 9, 3, 2, near, 2, True, crown='crenel')
            great_tower(k, f * 38, 0, -4, 4.4, 29, 16, True, BLUE, 5, f * 0.3)
            great_tower(k, f * 57, 0, -9, 3.6, 23, 14, False, YEL, 5, f * 0.5)
            bartizan2(k, f * 23, 17, -2.6, 1.5, 9)
            # second tier, seen only from a distance
            range_(k, f * 19, 0, -33, 22, 16, 38, 14, 4, 5, False, 2, True, hidden=24)
            great_tower(k, f * 31, 0, -30, 4.8, 45, 19, True, '#b03a3a', 5, f * 0.4, rich=near)
            great_tower(k, f * 11.5, 22, -25, 2.7, 30, 14, False, YEL, 3, 0, rich=False)
            great_tower(k, f * 45, 0, -37, 3.6, 32, 15, f > 0, BLUE, 4, f * 0.5, rich=False)
            Q.near = False; range_(k, f * 39, 0, -27, 12, 16, 22, 9, 2, 3, False, 0, True, chim=False); Q.near = near
        # keep
        range_(k, 0, 0, -24, 16, 14, 42, 13, 3, 6, False, 1, chim=False, hidden=28)
        range_(k, 0, 0, -44, 22, 22, 58, 24, 4, 8, False, 1, True, chim=False, hidden=40)
        for sx in (-1, 1):
            for sz in (-1, 1): bartizan2(k, sx * 11, 50, -44 + sz * 11, 2.6, 11, sx * 0.7)
        great_tower(k, 0, 66, -44, 3.2, 18, 22, True, YEL, 4, 0, rich=False)
        Q.near = False; great_tower(k, -9, 30, -56, 3.6, 38, 19, False, BLUE, 3, 0, rich=False); great_tower(k, 10, 30, -57, 3.2, 33, 17, True, '#b03a3a', 3, 0, rich=False)
    Q.near = True
