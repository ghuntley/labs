"""Townhouses of the boulevard. Each is 12 m wide with its front on z=0 facing +Z and its sign at (0, 4.67, 0.375)."""
from craft import *

W, D, G0 = 12.0, 12.0, 5.8
GILT, IRON, CREAM = '#c8a050', '#2c2c32', '#f2e8d6'
BLOOMS = [('#e04a5a', '#f080b0', '#fff0f0'), ('#f0b030', '#f07a30', '#fff0c0'), ('#b060d0', '#e080d0', '#ffffff'), ('#d83a3a', '#ffffff', '#f0a0a0')]


def lamp_bracket(k, x, y, z=0.0, s=1.0):
    with k.use('metal', IRON), k.fine():
        k.tube([(x, y, z), (x, y + 0.1 * s, z + 0.25 * s), (x, y + 0.05 * s, z + 0.4 * s)], 0.025 * s, 4, cap=False)
        k.lathe([(0.2 * s, 0), (0.04 * s, 0.2 * s), (0, 0.3 * s)], x, y + 0.25 * s, z + 0.42 * s, 6)
        k.lathe([(0, -0.3 * s), (0.1 * s, -0.2 * s)], x, y + 0.05 * s, z + 0.42 * s, 6)
    with k.use('lamp', '#ffc878'): k.lathe([(0.1 * s, -0.2 * s), (0.16 * s, 0.2 * s)], x, y + 0.05 * s, z + 0.42 * s, 6)


def spiral_topiary(k, x, z, s=1.0, pot='#3a4a5a'):
    with k.use('gloss', pot): k.lathe([(0.2 * s, 0), (0.3 * s, 0.5 * s), (0.34 * s, 0.52 * s), (0.34 * s, 0.6 * s), (0.28 * s, 0.6 * s)], x, 0, z, 10)
    with k.use('leaf', '#3e6a2c'):
        G = np.zeros((11, 7, 3))
        for i in range(11):
            t = i / 10
            for j in range(7):
                a = j / 7 * TAU; r = 0.32 * s * (1 - t * 0.85) * (0.7 + 0.3 * math.sin(a * 2 + t * 16)); G[i, j] = (x + math.cos(a) * r, (0.6 + t * 1.6) * s, z - math.sin(a) * r)
        k.grid(G, wrap=True)


def lollipop_tree(k, x, z, s=1.0, pot='#b06a44'):
    with k.use('stucco', pot): k.lathe([(0.22 * s, 0), (0.32 * s, 0.55 * s), (0.36 * s, 0.55 * s), (0.36 * s, 0.65 * s), (0.3 * s, 0.65 * s)], x, 0, z, 10)
    with k.use('paint', '#5a4030'): k.cyl(x, 0.6 * s, z, 0.04 * s, 0.8 * s, n=4, cap=False)
    shrub(k, x, 1.65 * s, z, 0.42 * s, n=10)


def sign_board(k, c, frame=('gold', GILT), style=0):
    """Backing for the shop sign; the face sits at z=0.375, 8.1 x 1.12 centred on y=4.67."""
    with k.use('painted', c): fbox(k, 0, 4.05, 0, 8.4, 1.25, 0.36)
    o = [(-4.07, 4.09), (-4.07, 5.25), (4.07, 5.25), (4.07, 4.09)]
    with k.use(*frame):
        mould(k, o, [(0.14, 0.3), (0.1, 0.46), (0, 0.4)], 0, True)
        if style == 1:
            with k.fine():
                for s in (-1, 1): scroll(k, s * 4.6, 4.67, 0.3, 0.7, s, 0.06)


def shop_door(k, x, kind, c, frame, depth=0.7, w=1.9, h=3.5):
    o = opening(x, 0, w, h, kind, 10)
    body = h - (w / 2 if kind == 'round' else w * 0.69 if kind == 'gothic' else w * 0.18 if kind == 'seg' else 0)
    with k.use('painted', c):
        k.shape(o, -depth)
        for s in (-1, 1):
            fbox(k, x + s * w / 4, 0.15, -depth, w / 2 - 0.25, 0.7, 0.05)
    for s in (-1, 1): pane(k, opening(x + s * w / 4, 1.05, w / 2 - 0.28, body - 1.2, 'flat'), -depth + 0.02, k.room, True)
    if body < h: pane(k, [(x - w / 2 + 0.1, body + 0.05)] + [(x + (px - x) * 0.9, body + (py - body) * 0.85 + 0.05) for px, py in o[2:-2]] + [(x + w / 2 - 0.1, body + 0.05)], -depth + 0.02, k.room, True)
    with k.use('gold', GILT):
        for s in (-1, 1): k.rod((x + s * 0.1, 1.0, -depth + 0.1), (x + s * 0.1, 1.5, -depth + 0.1), 0.02, n=4)
    with k.use('masonry', '#cfc4b0'): k.box(x, 0, -depth / 2, w, 0.06, depth, b=0, skip='bn')
    with k.use(*frame): architrave(k, o, 0.18, 0.12, rich=False)
    return o


def display(k, x, w, kind, frame, bars, y0=0.75, h=3.0, depth=0.35):
    o = opening(x, y0, w, h, kind, 10)
    pane(k, o, -depth, k.room, True)
    with k.use(*bars):
        mould(k, o, [(0, 0.06), (-0.1, 0.03)], -depth, True)
        glazing(k, x, y0, w, h, kind, -depth, 3 if w > 2.5 else 2, 1 if kind != 'flat' else 3, 0.06)
        if kind in ('round', 'seg'):
            with k.fine(): bar(k, (x - w / 2, y0 + h * 0.62), (x + w / 2, y0 + h * 0.62), 0.05, -depth)
    with k.use(*frame):
        with k.fine(): architrave(k, o, 0.2, 0.14)
        with k.coarse(): architrave(k, o, 0.2, 0.14, rich=False)
        fbox(k, x, y0 - 0.14, -0.05, w + 0.6, 0.14, 0.3)
        if kind != 'flat': keystone(k, x, y0 + h + 0.05, 0.05, 0.35, 0.18)
    return o


def storefront(k, S):
    """Ground floor from y=0 to G0."""
    wall, frame, acc = S['base'], S['trim'], S['acc']; kind = S.get('shop', 'round'); bars = S.get('bars', ('gold', GILT))
    k.room = S['room']
    lay = S.get('lay', 'mid')
    if lay == 'mid': wins, door = [(-3.35, 3.5), (3.35, 3.5)], 0
    elif lay == 'side': wins, door = [(-1.6, 6.4)], 3.9
    else: wins, door = [(-3.9, 2.6), (3.9, 2.6)], 0
    h = 3.05 if kind != 'gothic' else 3.2
    holes = [display(k, x, w, kind, frame, bars, 0.75, h) for x, w in wins] + [shop_door(k, door, 'round' if kind == 'seg' else kind, acc, frame)]
    with k.use(*wall): skin(k, -W / 2, W / 2, 0, G0, holes, 0.7)
    with k.use(*S.get('plinth', ('masonry', '#b8ac98'))):
        for a, b in spans(W, [(door - 1.1, door + 1.1)]): course(k, a, b, 0, 0.5, 0.1, 0, 'base')
    with k.use('painted', acc):
        for x, w in wins:
            n = max(2, round(w / 1.6))
            for i in range(n): fbox(k, x - w / 2 + (i + 0.5) * w / n, 0.12, 0.05, w / n - 0.15, 0.42, 0.08)
    with k.use(*frame):
        for x in (-W / 2 + 0.35, W / 2 - 0.35): pilaster(k, x, 0, 5.4, 0.6, 0.2)
        course(k, -W / 2, W / 2, 5.4, 0.45, 0.55)
        with k.fine(): dentils(k, -W / 2, W / 2, 5.4, 0, 0.14, 0.14)
    sign_board(k, acc, S.get('sframe', ('gold', GILT)), S.get('sstyle', 0))
    aw = S.get('awn')
    if aw:
        for x, w in wins: canopy_awning(k, x, 3.95, w + 0.3, 1.5, 0.75, aw[0], aw[1], 0.1, aw[2] if len(aw) > 2 else 'slope')
    if S.get('hood'):
        canopy_awning(k, door, 3.95, 2.6, 1.9, 1.0, S['hood'], None, 0.1, 'dome')
        with k.use('gold', GILT):
            for s in (-1, 1): k.cyl(door + s * 1.25, 0, 1.95, 0.03, 2.95, n=5, cap=False)
    else:
        for s in (-1, 1):
            if abs(door + s * 1.55) < 5.4: lamp_bracket(k, door + s * 1.5, 2.9, 0.05)
    pl = S.get('plant', 'ball')
    for s in (-1, 1):
        x = door + s * 1.5 if lay != 'side' else (door - 1.5 if s < 0 else -5.4)
        if S.get('hood'): x = door + s * 1.8
        if pl == 'spiral': spiral_topiary(k, x, 0.5, 1.0, acc)
        elif pl == 'ball': lollipop_tree(k, x, 0.5)
        elif pl == 'flowers':
            with k.use('stucco', '#b06a44'): k.lathe([(0.25, 0), (0.4, 0.6), (0.35, 0.6)], x, 0, 0.5, 10)
            bloom(k, x, 0.8, 0.5, 0.45, S.get('bloom', BLOOMS[0]))


def casement(k, x, y, w, h, S, f=0, i=0, depth=0.28):
    """Upper window. Returns its outline for the wall."""
    kind = S.get('win', 'round'); o = opening(x, y, w, h, kind, 6); frame = S['trim']
    pane(k, o, -depth, S.get('up') or k.r.choice(HOMES))
    with k.use(*S.get('sash', ('paint', CREAM))):
        if kind == 'gothic' and w > 1.3:
            with k.fine(): tracery(k, x, y, w, h, -depth, 0.08)
            with k.coarse(): glazing(k, x, y, w, h, kind, -depth, 2, 2)
        else:
            glazing(k, x, y, w, h, kind, -depth, 2, 3 if h > 2 else 2, 0.05, False, True)
    with k.use(*frame):
        with k.fine(): architrave(k, o, 0.16, 0.1)
        with k.coarse(): architrave(k, o, 0.16, 0.1, rich=False)
        fbox(k, x, y - 0.16, 0, w + 0.5, 0.16, 0.22)
        head = S.get('head')
        if head == 'key': keystone(k, x, y + h + 0.05, 0.02, 0.3, 0.16)
        elif head == 'ped':
            fbox(k, x, y + h + 0.16, 0, w + 0.6, 0.14, 0.22)
            if (i + f) % 2 == 0: relief(k, [(x - w / 2 - 0.35, y + h + 0.3), (x + w / 2 + 0.35, y + h + 0.3), (x, y + h + 0.85)], 0, 0.2)
            else: relief(k, [(x + px, y + h + 0.3 + py * 0.45) for px, py in arc(0, 0, w / 2 + 0.35, 0, PI, 8)], 0, 0.2)
        elif head == 'hood': course(k, x - w / 2 - 0.3, x + w / 2 + 0.3, y + h + 0.16, 0.2, 0.22)
        elif head == 'point': relief(k, [(x - w / 2 - 0.2, y + h * 0.75), (x, y + h + 0.7), (x + w / 2 + 0.2, y + h * 0.75), (x + w / 2, y + h * 0.72), (x, y + h + 0.25), (x - w / 2, y + h * 0.72)], 0, 0.12)
        with k.fine():
            if head in ('ped', 'hood'):
                for s in (-1, 1): bracket(k, x + s * (w / 2 + 0.05), y - 0.16, 0, 0.3, 0.18, 0.14)
    if S.get('shut'): shutters(k, x, y, w, h * (0.8 if kind != 'flat' else 1), S['shut'], 0, 0.5)
    if S.get('boxes') and (f == 0 or S['boxes'] == 2): window_box(k, x, y - 0.12, w + 0.2, 0.1, S.get('bloom', BLOOMS[0]), S['acc'])
    if S.get('juliet') and f == 0:
        with k.use('metal', IRON): railing(k, (x - w / 2 - 0.15, y - 0.05, 0.35), (x + w / 2 + 0.15, y - 0.05, 0.35), 0.8, 0.3, False)
        with k.use(*frame): fbox(k, x, y - 0.2, 0, w + 0.5, 0.15, 0.42)
    if S.get('wawn') and f == S['floors'] - 1: canopy_awning(k, x, y + h + 0.25, w + 0.4, 0.8, 0.6, S['wawn'][0], S['wawn'][1], 0.05, 'dome')
    return o


def balcony(k, x, y, w, S, d=1.1, stone=False):
    with k.use(*S['trim']):
        k.box(x, y - 0.22, d / 2, w, 0.22, d, b=0.03)
        n = max(2, round(w / 1.6))
        for i in range(n): bracket(k, x - w / 2 + 0.3 + i * (w - 0.6) / (n - 1), y - 0.22, 0, 0.6, d * 0.8, 0.22)
    pts = [(x - w / 2 + 0.1, y, 0), (x - w / 2 + 0.1, y, d - 0.1), (x + w / 2 - 0.1, y, d - 0.1), (x + w / 2 - 0.1, y, 0)]
    if stone:
        with k.use(*S['trim']):
            for a, b in zip(pts[:-1], pts[1:]): balusters(k, a, b, 0.95, 0.4, 0.2)
    else:
        with k.use('metal', IRON):
            for a, b in zip(pts[:-1], pts[1:]): railing(k, a, b, 0.95, 0.22, a[2] == b[2])
    if S.get('bloom'):
        for s in (-1, 1): bloom(k, x + s * (w / 2 - 0.6), y + 1.0, d - 0.1, 0.4, S['bloom'], 7, sc=(1.5, 0.7, 0.8))


def oriel(k, x, y, w, h, S, d=1.0):
    """Projecting bay window."""
    pts = [(-w / 2, 0), (-w / 2 + d * 0.7, d), (w / 2 - d * 0.7, d), (w / 2, 0)]
    with k.at(x, y, 0):
        with k.use(*S['trim']):
            G = np.array([[(px * s, yy, pz * s) for px, pz in pts] for s, yy in ((0.5, -1.1), (0.75, -0.7), (0.8, -0.5), (1.05, -0.15), (1.05, 0))])
            for j in range(3): k.grid(G[:, j:j + 2])
            k.slab([(px * 1.08, pz * 1.1) for px, pz in pts], h, h + 0.25)
        for (ax, az), (bx, bz) in zip(pts[:-1], pts[1:]):
            L = math.hypot(bx - ax, bz - az)
            with k.at((ax + bx) / 2, 0, (az + bz) / 2, math.atan2(-(bz - az), bx - ax)):
                o = opening(0, 0.8, L - 0.4, h - 1.2, 'flat')
                with k.use(*S['wall']): skin(k, -L / 2, L / 2, 0, h, [o], 0.12)
                pane(k, o, -0.12)
                with k.use(*S.get('sash', ('paint', CREAM))): glazing(k, 0, 0.8, L - 0.4, h - 1.2, 'flat', -0.12, 2 if L > 1.5 else 1, 3)
                with k.use(*S['trim']): relief(k, [(-L / 2 + 0.25, 0.2), (L / 2 - 0.25, 0.2), (L / 2 - 0.25, 0.6), (-L / 2 + 0.25, 0.6)], 0, 0.05)
        with k.use(*S['roof']):
            G = np.array([[(px * 1.12, h + 0.25, pz * 1.15) for px, pz in pts], [(px * 0.6, h + 1.0, pz * 0.5) for px, pz in pts], [(px * 0.3, h + 1.9, 0) for px, pz in pts]])
            for j in range(3): k.grid(G[:, j:j + 2])
        with k.use('gold', GILT): finial(k, 0, h + 1.8, 0.1, 0.6)


def body(k, h, S, sides=True):
    with k.use(*S['wall']):
        k.box(0, 0, -D / 2 - 0.4, W - 0.02, h, D - 0.8, b=0, skip='sb')
        for s in (-1, 1):
            with k.at(s * W / 2, 0, -0.4, s * PI / 2): k.face((-0.4, 0, 0), (0.8, 0, 0), (0, h, 0))
            if sides and (S['floors'] > 2 or S['top'] in ('bal', 'mansard', 'hip')):  # a few windows where a taller house shows above its neighbour
                with k.at(s * W / 2, 0, -D / 2, s * PI / 2):
                    for f in range(1, S['floors']):
                        for x in (-3, 2):
                            o = opening(x, G0 + f * 4 + 0.8, 1.2, 2.2, 'round', 4); pane(k, o, 0.03)
                            with k.use(*S['trim']): flat_ring(k, o, 0.16, 0.05)


def storeys(k, S, skip=()):
    fh = S.get('fh', 4.0); bays = S.get('bays', 3); bw = (W - 1.0) / bays; holes = []
    ww, wh = S.get('ws', (1.5, 2.6))
    for f in range(S['floors']):
        y = G0 + f * fh
        for i in range(bays):
            if (f, i) in skip: continue
            x = -W / 2 + 0.5 + (i + 0.5) * bw
            tall = S.get('balc') and f == 0 and (S['balc'] == 'all' or abs(x) < 1)
            if tall: holes.append(casement(k, x, y + 0.35, ww, wh + 0.4, {**S, 'boxes': 0, 'juliet': 0}, f, i))
            else: holes.append(casement(k, x, y + 0.8, ww, wh, S, f, i))
        if f:
            with k.use(*S['trim']): course(k, -W / 2, W / 2, y - 0.1, 0.25, 0.18, 0, 'band')
    h = G0 + S['floors'] * fh
    with k.use(*S['wall']): skin(k, -W / 2, W / 2, G0, h, holes, 0.28)
    with k.use(*S['trim']):
        edge = S.get('edge', 'pil')
        for s in (-1, 1):
            if edge == 'pil': pilaster(k, s * (W / 2 - 0.3), G0, h - G0 - 0.5, 0.5, 0.14)
            elif edge == 'quoin': quoin_strip(k, s * W / 2, G0, h - 0.5, -s)
        if S.get('midpil'):
            for i in range(1, bays): pilaster(k, -W / 2 + 0.5 + i * bw, G0, h - G0 - 0.5, 0.4, 0.12)
        course(k, -W / 2, W / 2, h - 0.6, 0.65, 0.7)
        with k.fine():
            if S.get('modil', True):
                for i in range(10): bracket(k, -W / 2 + 0.6 + i * 1.2, h - 0.45, 0, 0.5, 0.5, 0.18)
    if S.get('balc') == 'all': balcony(k, 0, G0 + 0.35, W - 1.6, S, 1.0, S.get('stonebalc'))
    elif S.get('balc'): balcony(k, 0, G0 + 0.35, 3.6, S, 1.1, S.get('stonebalc'))
    body(k, h, S)
    return h


def lucarne(k, x, y, z, S, w=1.7, h=2.0, kind='round'):
    with k.at(x, y, z):
        o = opening(0, 0.3, w - 0.6, h - 0.5, kind, 6)
        with k.use(*S['wall']): skin(k, -w / 2, w / 2, -1, h, [o], 0.15); k.box(0, -1, -2.2, w, h + 1, 4.1, b=0, skip='sbn')
        pane(k, o, -0.15)
        with k.use('paint', CREAM): glazing(k, 0, 0.3, w - 0.6, h - 0.5, kind, -0.15, 2, 2, 0.05, False, True)
        with k.use(*S['trim']): architrave(k, o, 0.12, 0.08, rich=False); fbox(k, 0, h, -0.1, w + 0.3, 0.15, 0.3)
        if kind == 'round':
            with k.use(*S['roof']): k.lathe([(w * 0.62, 0), (w * 0.5, 0.5), (w * 0.2, 0.9), (0, 1.3)], 0, h + 0.15, -0.9, 10, hard=60, sz=1.3)
            with k.use('gold', GILT): finial(k, 0, h + 1.4, -0.9, 0.5)
        else:
            with k.use(*S['roof']), k.at(0, h + 0.15, -2.1, PI / 2): pitched(k, 4.2, w, w * 0.7, over=0.2, t=0.12, sag=0, gable=S['wall'], n=3)
            with k.use('gold', GILT): finial(k, 0, h + 0.1 + w * 0.7, 0.1, 0.5)


def stack(k, x, y, z, h=5, c='#b08a70', fam='masonry'):
    with k.use(fam, c): k.box(x, y, z, 1.3, h, 0.9, b=0, skip='b')
    with k.use('trim', CREAM): k.box(x, y + h - 0.5, z, 1.5, 0.2, 1.1, b=0); k.box(x, y + h, z, 1.6, 0.2, 1.2, b=0)
    with k.use('stucco', '#a8603a'):
        for s in (-0.3, 0.3): k.lathe([(0.18, 0), (0.14, 0.5), (0.19, 0.62), (0, 0.62)], x + s, y + h + 0.2, z, 6)


def cresting(k, x0, x1, y, z):
    with k.use('metal', IRON):
        k.box((x0 + x1) / 2, y + 0.5, z, x1 - x0, 0.05, 0.05, b=0)
        n = int((x1 - x0) / 0.5)
        for i in range(n + 1): k.lathe([(0.05, 0), (0.03, 0.6), (0.08, 0.7), (0, 0.95)], x0 + i * (x1 - x0) / n, y, z, 4)


def mansard(k, h, S, rh=4.0):
    with k.use(*S['roof']):
        G = lambda ins, yy: [(-W / 2 - 0.3 + ins, h + yy, 0.3 - ins), (W / 2 + 0.3 - ins, h + yy, 0.3 - ins), (W / 2 + 0.3 - ins, h + yy, -D - 0.3 + ins), (-W / 2 - 0.3 + ins, h + yy, -D - 0.3 + ins)]
        R_ = [G(0, 0), G(0.5, 0.6), G(0.9, rh * 0.6), G(1.5, rh), G(4.5, rh + 1.2)]
        for i in range(4):
            j = (i + 1) % 4; A = np.array([[r[i], r[j]] for r in R_])
            k.grid(A[:4]); k.grid(A[3:])
        k.poly(R_[-1])
    with k.use('gold', GILT): k.sweep([(0.08, -0.1), (0.12, 0), (0, 0.12)], [R_[3][3], R_[3][0], R_[3][1], R_[3][2]])
    with k.fine(): cresting(k, -W / 2 + 1.4, W / 2 - 1.4, h + rh, -1.2)


def dutch_gable(k, h, S, gh=6.0):
    """Curved Flemish gable facing the street."""
    L = [(-W / 2, h), (-W / 2, h + 0.8)]
    for t in np.linspace(0, 1, 9): L.append((-W / 2 + 0.6 + (W / 2 - 2.0) * (t * t * (3 - 2 * t)), h + 1.0 + (gh - 2.2) * t))
    L += [(-1.4, h + gh - 0.6)] + [(px, h + gh - 0.6 + py * 0.7) for px, py in arc(0, 0, 1.4, PI, PI / 2, 5)][1:]
    out = L + [(-px, py) for px, py in reversed(L[:-1])]
    o = opening(0, h + 0.8, 1.8, 2.8, 'round', 10); r = circle(0.5, 12, 0, h + 4.6)
    with k.use(*S['wall']): k.prism(out, -0.5, 0, [o, r])
    pane(k, o, -0.3); pane(k, r, -0.3)
    with k.use('paint', CREAM): glazing(k, 0, h + 0.8, 1.8, 2.8, 'round', -0.3, 2, 2)
    with k.use(*S['trim']):
        mould(k, out, [(0.1, -0.55), (0.15, 0.05), (0.05, 0.15), (-0.2, 0.12), (-0.25, 0)]); architrave(k, o, 0.16, 0.1); architrave(k, r, 0.14, 0.1, closed=True)
        for s in (-1, 1):
            k.box(s * (W / 2 - 0.3), h, -0.2, 0.7, 1.3, 0.7, b=0.03); finial(k, s * (W / 2 - 0.3), h + 1.3, -0.2, 1.0)
            with k.fine(): scroll(k, s * 2.6, h + 1.6, 0.05, 1.3, -s, 0.07)
    with k.use('gold', GILT): finial(k, 0, h + gh + 0.4, -0.2, 1.0)
    with k.use(*S['roof']), k.at(0, h, -D / 2 - 0.3, PI / 2): pitched(k, D - 0.6, W - 1.0, gh - 1.0, over=0.2, gable=S['wall'])


def stepped_gable(k, h, S, steps=5):
    sw, sh = (W / 2 - 1.0) / steps, 1.2; L = [(-W / 2, h)]
    for i in range(steps): L += [(-W / 2 + i * sw, h + (i + 1) * sh), (-W / 2 + (i + 1) * sw, h + (i + 1) * sh)]
    top = h + (steps + 1) * sh; L += [(-1.0, top)]
    out = L + [(-px, py) for px, py in reversed(L)]
    os_ = [opening(x, h + 0.7, 1.3, 2.4, 'gothic', 6) for x in (-1.8, 0, 1.8)] + [opening(0, h + 3.8, 1.0, 1.8, 'gothic', 6)]
    with k.use(*S['wall']): k.prism(out, -0.5, 0, os_)
    for o, (x, y, w, hh) in zip(os_, [(-1.8, h + 0.7, 1.3, 2.4), (0, h + 0.7, 1.3, 2.4), (1.8, h + 0.7, 1.3, 2.4), (0, h + 3.8, 1.0, 1.8)]):
        pane(k, o, -0.3)
        with k.use(*S['trim']): architrave(k, o, 0.14, 0.1, rich=False); glazing(k, x, y, w, hh, 'gothic', -0.3, 2, 1, 0.08, flat=True)
    with k.use(*S['trim']):
        for i in range(steps):
            for s in (-1, 1):
                k.box(s * (W / 2 - (i + 0.5) * sw), h + (i + 1) * sh, -0.25, sw + 0.15, 0.15, 0.7, b=0)
                with k.fine(i % 2 == 1): pinnacle(k, s * (W / 2 - i * sw - 0.2), h + (i + 1) * sh + 0.15, -0.25, 0.3, 1.0)
        k.box(0, top, -0.25, 2.2, 0.18, 0.7, b=0); pinnacle(k, 0, top + 0.18, -0.25, 0.5, 2.2)
    with k.use(*S['roof']), k.at(0, h, -D / 2 - 0.3, PI / 2): pitched(k, D - 0.6, W - 0.6, steps * sh, over=0.1, gable=S['wall'], flare=0.1)


def round_turret(k, x, y, z, r, h, S, rh=None):
    rh = rh or r * 3.2
    with k.use(*S['trim']): k.lathe([(0.1, -r * 1.5), (r * 0.4, -r * 1.1), (r * 0.45, -r * 0.9), (r * 0.8, -r * 0.5), (r * 0.85, -r * 0.3), (r * 1.08, 0), (r * 1.08, 0.25), (r, 0.3)], x, y, z, 16)
    with k.use(*S['wall']): k.cyl(x, y + 0.3, z, r, h - 0.3, n=16, cap=False)
    for f in range(int(h / 4)):
        for a in (-0.9, 0, 0.9):
            with k.at(x + math.sin(a + 0.6) * r, y + f * 4 + 0.9, z + math.cos(a + 0.6) * r, a + 0.6):
                o = opening(0, 0, 0.9, 2.0, 'round', 6); pane(k, o, 0.04)
                with k.use(*S['trim']): architrave(k, o, 0.13, 0.14, -0.05, rich=False); fbox(k, 0, -0.15, -0.05, 1.2, 0.15, 0.25)
                with k.use('paint', CREAM): glazing(k, 0, 0, 0.9, 2.0, 'round', 0.04, 2, 2, 0.04, False, True)
        with k.use(*S['trim']): k.lathe([(r, 0), (r + 0.12, 0.1), (r + 0.12, 0.25), (r, 0.35)], x, y + f * 4 + 3.8, z, 16)
    with k.use(*S['trim']): k.lathe([(r, -0.5), (r * 1.1, -0.3), (r * 1.2, 0), (r * 1.2, 0.1)], x, y + h, z, 16)
    with k.use(*S['roof']): cone_roof(k, x, y + h + 0.1, z, r * 1.1, rh, 16, 1.15, 1.5)
    with k.use('gold', GILT): finial(k, x, y + h + rh - 0.2, z, 1.4)
    pennant(k, x, y + h + rh + 1.5, z, 2.2, S['acc'], 0.5)


def parapet(k, h, S, kind='bal'):
    with k.use('masonry', '#a89c8c'): k.face((-W / 2, h, 0), (W, 0, 0), (0, 0, -D))
    with k.use(*S['trim']):
        if kind == 'bal':
            balusters(k, (-W / 2 + 0.3, h, 0), (W / 2 - 0.3, h, 0), 1.1, 0.5, 0.3)
            for x in (-W / 2 + 0.3, -2, 2, W / 2 - 0.3):
                k.box(x, h, 0, 0.6, 1.25, 0.6, b=0.03); k.lathe([(0.15, 0), (0.1, 0.2), (0.28, 0.5), (0.2, 0.75), (0.05, 0.9), (0, 1.1)], x, h + 1.25, 0, 8, hard=70)
        else:
            k.box(0, h, -0.2, W, 0.7, 0.5, b=0)
            for i in range(8): k.box(-W / 2 + 0.75 + i * 1.5, h + 0.7, -0.2, 0.85, 0.8, 0.5, b=0.03)
    with k.use(*S['wall']):
        for s in (-1, 1): k.box(s * (W / 2 - 0.2), h, -D / 2, 0.4, 0.9, D, b=0, skip='b')


def half_timber(k, S, h):
    """Exposed framing over the upper storeys."""
    with k.use('rough', '#5a3e2c', jit=0.1):
        for f in range(S['floors']):
            y = G0 + f * 4
            fbox(k, 0, y, 0, W, 0.28, 0.1); fbox(k, 0, y + 3.75, 0, W, 0.25, 0.1)
            for x in np.linspace(-W / 2 + 0.15, W / 2 - 0.15, 4): fbox(k, x, y, 0, 0.26, 4, 0.1)
            for i in range(3):
                cx = -W / 2 + 0.5 + (i + 0.5) * (W - 1) / 3
                for s in (-1, 1):
                    fbox(k, cx + s * 1.0, y, 0, 0.18, 4, 0.08); bar(k, (cx + s * 1.75, y + 0.3), (cx + s * 1.05, y + 1.8), 0.16, 0, 0.08); bar(k, (cx + s * 1.75, y + 3.7), (cx + s * 1.05, y + 2.4), 0.16, 0, 0.08)
                bar(k, (cx - 0.9, y + 0.3), (cx + 0.9, y + 0.65), 0.12, 0, 0.07)


def st(c): return ('stucco', c)
def ms(c='#e6d8c0'): return ('masonry', c)
def tr(c=CREAM): return ('trim', c)


STYLES = [
    # 0 couture house: pale stone, three arches, domed hood, balustrade
    dict(wall=ms('#eadcc4'), base=ms('#e0d0b4'), trim=tr('#f6eedf'), roof=('scales', '#6a7088'), acc='#2e4a34', room='gowns', floors=2, bays=4, ws=(1.4, 2.6), head='key', hood='#7a1e2e', plant='spiral', balc='all', stonebalc=1, top='bal', sstyle=1, bloom=BLOOMS[0]),
    # 1 potion shop in ochre stucco under a mansard
    dict(wall=st('#e2b888'), base=('painted', '#3e5a6a'), trim=tr('#f4e6cc'), roof=('scales', '#5a6a80'), acc='#34505e', room='potions', floors=2, bays=3, win='seg', shop='seg', head='hood', shut='#4a7080', boxes=1, bloom=BLOOMS[2], awn=('#3e6a7a', '#f0e6d0'), top='mansard', edge='quoin', frame=None),
    # 2 patisserie with a Flemish gable
    dict(wall=st('#e8b8b0'), base=st('#f0d8cc'), trim=tr('#fff4ec'), roof=('roof', '#b0603e'), acc='#b04a6a', room='cakes', floors=1, bays=3, head='key', awn=('#d86a8a', '#fff0f0', 'dome'), top='dutch', bloom=BLOOMS[0], boxes=2, plant='flowers', bars=('paint', '#fff4ec')),
    # 3 gothic bookshop in warm brick
    dict(wall=('brick', '#b87a5a'), base=ms('#cdbfa8'), trim=tr('#e6d8c0'), roof=('scales', '#7a4a3a'), acc='#5a2a24', room='books', floors=2, bays=3, win='gothic', shop='gothic', ws=(1.7, 2.8), head='point', top='stepped', edge='quoin', sash=('trim', '#e6d8c0'), bars=('painted', '#5a2a24'), modil=False),
    # 4 grand hotel with a corner turret
    dict(wall=ms('#e8dcc8'), base=ms('#d8c8b0'), trim=tr('#f8f0e2'), roof=('scales', '#4e7a70'), acc='#6a1e2a', room='gifts', floors=3, bays=3, win='flat', ws=(1.5, 2.5), head='ped', balc='mid', stonebalc=1, hood='#6a1e2a', top='turret', midpil=1, plant='spiral', sstyle=1),
    # 5 flat-roofed palazzo (roof at 13.8)
    dict(wall=st('#e6cfa8'), base=ms('#dccab0'), trim=tr('#f6ecd8'), roof=('roof', '#a8603e'), acc='#2c4a8a', room='china', floors=2, bays=3, win='flat', shop='seg', ws=(1.6, 2.5), head='ped', juliet=1, top='flat', awn=('#2c4a8a', '#f0e6d0'), edge='quoin'),
    # 6 half-timbered cobbler
    dict(wall=('daub', '#efe2c8'), base=ms('#c8b8a0'), trim=('rough', '#5a3e2c'), roof=('roof', '#9a5034'), acc='#6a3a20', room='shoes', floors=2, bays=3, win='flat', shop='seg', ws=(1.6, 2.2), top='timber', edge='none', modil=False, boxes=2, bloom=BLOOMS[1], bars=('painted', '#4a3020'), sframe=('painted', '#4a3020'), lay='side'),
    # 7 cafe in sage with striped awnings
    dict(wall=st('#c4ccb0'), base=('painted', '#6a2a2a'), trim=tr('#f6f0e0'), roof=('roof', '#b8683e'), acc='#7a2a2a', room='cafe', floors=2, bays=3, win='round', head='key', awn=('#b83a30', '#f4ecdc'), wawn=('#b83a30', '#f4ecdc'), top='hip', balc='mid', bloom=BLOOMS[3], plant='flowers'),
    # 8 florist, lavender, oriel windows
    dict(wall=st('#cfc4dc'), base=st('#e8e0ec'), trim=tr('#fbf6ff'), roof=('scales', '#6a5a80'), acc='#5a3a7a', room='flowers', floors=2, bays=3, win='round', top='oriel', bloom=BLOOMS[2], plant='flowers', awn=('#7a5aa0', '#f4ecf8', 'dome'), bars=('paint', '#fbf6ff'), ivy=1),
    # 9 armourer's hall, crenellated
    dict(wall=ms('#d4c4ac'), base=ms('#c4b49c'), trim=tr('#e8dcc8'), roof=('scales', '#8a4a34'), acc='#8a2a24', room='armour', floors=2, bays=3, win='gothic', shop='round', ws=(1.8, 2.8), head='point', top='crenel', edge='quoin', sash=('trim', '#e8dcc8'), lay='narrow', sstyle=1),
]
for S in STYLES: S.pop('frame', None)


def house(k, i):
    S = STYLES[i]; top = S['top']
    with k.obj(f'lib_shop{i}', solo=True, aodist=2.0, h=G0 + S['floors'] * 4):
        with k.shaded(weather(0, 2.5, 0.18, 0.05, 0.5)):
            storefront(k, S)
            skip = {(0, 0), (0, 2), (1, 0), (1, 2)} if top == 'oriel' else set()
            h = storeys(k, S, skip)
            if top == 'bal':
                parapet(k, h, S)
                with k.use(*S['trim']):
                    relief(k, [(-2.6, h), (2.6, h)] + [(px, h + 1.0 + py * 0.6) for px, py in arc(0, 0, 2.6, 0, PI, 10)], -0.2, 0.5)
                with k.use('gold', GILT): mould(k, circle(0.7, 16, 0, h + 1.4), [(0.15, 0), (0.1, 0.12), (0, 0.1)], 0.3, True)
                with k.use('paint', S['acc']): k.shape(circle(0.7, 16, 0, h + 1.4), 0.33)
                with k.use('gold', GILT): relief(k, star(0.5, 8, 0.5, 0, h + 1.4), 0.33, 0.06)
                with k.use(*S['roof']): curved_roof(k, W - 3, D - 4, 3, 0, h, -D / 2 - 1, 0.2)
            elif top == 'mansard':
                mansard(k, h, S)
                for x in (-3.6, 0, 3.6): lucarne(k, x, h + 0.7, 0.0, S)
                stack(k, -4, h, -8, 6.5)
            elif top == 'dutch': dutch_gable(k, h, S, 6.5); stack(k, 3.5, h, -8, 6)
            elif top == 'stepped': stepped_gable(k, h, S); stack(k, -3.5, h, -9, 6.5, '#a06a50')
            elif top == 'turret':
                with k.use(*S['roof']): curved_roof(k, W, D, 5.5, 0, h, -D / 2, 0.5)
                round_turret(k, W / 2 - 1.6, h - 8, -0.9, 2.1, 11, S, 8)
                for x in (-3.6, 0): lucarne(k, x, h + 0.9, -0.4, S, kind='flat')
                with k.use('gold', GILT): finial(k, 0, h + 5.4, -D / 2, 1.5)
            elif top == 'flat':
                parapet(k, h, S, 'bal')
                with k.use(*S['trim']): pediment(k, 5, 1.6, 0.5, 0, h + 0.05, 0.45)
            elif top == 'timber':
                half_timber(k, S, h)
                with k.use(*S['roof']), k.at(0, h, -D / 2, PI / 2): pitched(k, D, W, 6.5, over=0.9, t=0.25, flare=0.3, sag=0.3, gable=S['wall'])
                o = opening(0, h + 0.8, 1.6, 2.0, 'flat'); pane(k, o, 0.03)
                with k.use('rough', '#5a3e2c'):
                    architrave(k, o, 0.16, 0.12, rich=False); glazing(k, 0, h + 0.8, 1.6, 2.0, 'flat', 0.03, 3, 2, 0.06)
                    fbox(k, 0, h + 3.0, 0, 0.24, 3.0, 0.1); fbox(k, 0, h + 3.0, 0, 6.4, 0.22, 0.1)
                    for s in (-1, 1): bar(k, (s * 3.6, h + 0.2), (s * 1.2, h + 3.0), 0.2, 0, 0.1); bar(k, (s * 1.2, h), (s * 1.2, h + 3.0), 0.2, 0, 0.1)
                    k.box(0, h + 4.6, 0.8, 0.25, 0.25, 1.8, b=0)
                with k.use('gold', GILT):  # a giant boot hangs from the hoist
                    with k.at(0, h + 3.2, 1.5, PI / 2): k.prism([(-0.3, 1.0), (0.15, 1.0), (0.15, 0.4), (0.6, 0.25), (0.65, 0), (-0.35, 0)], -0.12, 0.12, b=0.04)
                stack(k, 3, h, -7, 6.5)
            elif top == 'hip':
                with k.use(*S['roof']): curved_roof(k, W, D, 4.5, 0, h, -D / 2, 0.7, 0.35)
                for x in (-2.5, 2.5): lucarne(k, x, h + 0.8, -0.5, S, kind='flat')
                stack(k, 3.5, h, -8, 5.5)
            elif top == 'oriel':
                for x in (-3.67, 3.67): oriel(k, x, G0 + 0.9, 3.0, 6.4, S, 1.0)
                with k.use(*S['roof']): curved_roof(k, W, D, 5, 0, h, -D / 2, 0.5, 0.3)
                lucarne(k, 0, h + 0.8, -0.4, S, 2.0, 2.2)
                ivy(k, 0, G0 + 0.2, 3.5, 5, 0.05, cols=BLOOMS[2])
            elif top == 'crenel':
                parapet(k, h, S, 'crenel')
                with k.use(*S['roof']): curved_roof(k, W - 2, D - 3, 6, 0, h, -D / 2 - 0.5, 0.2, 0.2)
                for s in (-1, 1):
                    with k.use(*S['trim']): pinnacle(k, s * (W / 2 - 0.4), h, -0.3, 0.8, 4.5, True)
                    cloth_banner(k, s * 1.83, h - 1.0, 0.2, 0.9, 3.2, S['acc'], '#e0b040', 'diamond')
                flag(k, 0, h + 5.5, -D / 2 - 0.5, 4, S['acc'], '#e0b040', 2.5)
