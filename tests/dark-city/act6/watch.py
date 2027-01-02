"""Models the pocket watch in Blender and bakes its occlusion.
   blender -b --python watch.py [-- preview]
   python3 watchtex.py        then paints its maps and packs watch.bin
A hunter-cased silver watch: coin-edged middle, stepped bezel, fluted crown, bow, swivel clasp and curb chain.
The dial has radius 1 and faces +Z; the crown sits CROWN radians above three o'clock."""
import os, sys, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from mathutils import Vector
import bpy, bmesh
from common import WORK, CASE, CROWN, BACK, MID, SUB_Y, SUB_R, LID_OPEN
from bl import *

# Where each surface lies in the atlas (u0, v0, u1, v1). watchtex.py paints the same rectangles.
R = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'watch_uv.json')))
HINGE = V(-CASE - .015, 0, .07)


def dome(r, z0, h, n=14, p=2.2):
    t = np.linspace(0, 1, n + 1); return np.c_[r * t, z0 + h * (1 - t ** p)]


def case(q):
    S = 128 if q > .6 else 56
    m = Mesh()
    sm = lambda pts, r=.012: fillet(pts, r, 2) if q > .6 else np.array(pts, float)
    # back cover, engine turned
    back = dome(1.02, -.40, BACK + .40, 14 if q > .6 else 6)
    m.lathe(back, S, axis='z', uvrect=R['back'])
    # the middle: a step, the coin edge, a groove
    m.lathe(sm([(1.02, -.40), (1.07, -.385), (1.105, -.35), (1.11, -.325), (1.10, -.315), (1.135, -.30), (1.155, -.27), (CASE - .012, -.25)]), S, axis='z', uvrect=R['band0'])
    teeth = 150 if q > .6 else 0
    if teeth:
        m.lathe([(CASE - .012, -.25), (CASE, -.235), (CASE, -.115), (CASE - .012, -.10)], teeth * 2, axis='z', uvrect=R['coin'],
                mod=lambda r, h, a: r - .012 * (np.round(a / TAU * teeth * 2) % 2))
    else: m.lathe([(CASE - .012, -.25), (CASE, -.235), (CASE, -.115), (CASE - .012, -.10)], S, axis='z', uvrect=R['coin'])
    m.lathe(sm([(CASE - .012, -.10), (1.15, -.07), (1.125, -.045), (1.105, -.04), (1.10, -.02)]), S, axis='z', uvrect=R['band1'])
    # bezel, in two steps with a bead
    m.lathe(sm([(1.10, -.02), (1.125, -.01), (1.135, .015), (1.125, .04), (1.105, .05), (1.105, .07), (1.09, .10), (1.06, .125), (1.035, .13), (1.02, .12), (1.012, .10), (1.0, .085), (.998, .0)], .01), S, axis='z', uvrect=R['bezel'])
    # the sunk wall of the seconds dial
    with m.at(move(0, SUB_Y, 0)): m.lathe([(SUB_R, .0), (SUB_R, -.03)], 64 if q > .6 else 24, axis='z', uvrect=R['plain'], mat=1)

    # pendant and crown
    with m.at(chain(move(0, 0, MID), rot('z', CROWN - PI / 2))):
        k = 48 if q > .6 else 16
        m.lathe(sm([(.24, 1.08), (.235, 1.17), (.2, 1.2), (.165, 1.215), (.16, 1.25), (.175, 1.26), (.175, 1.29), (.155, 1.30), (.15, 1.47), (.17, 1.48), (.17, 1.51), (.1, 1.52)]), k, uvrect=R['pendant'])
        fl = 40 if q > .6 else 0
        cr = [(.1, 1.515), (.2, 1.52), (.235, 1.535), (.25, 1.56), (.255, 1.62), (.25, 1.68), (.235, 1.705), (.2, 1.72), (.12, 1.735), (0, 1.74)]
        if fl: m.lathe(cr, fl * 3, uvrect=R['crown'], mod=lambda r, h, a: r * (1 - .045 * (np.round(a / TAU * fl * 3) % 3 == 0) * (r > .22)))
        else: m.lathe(cr, 16, uvrect=R['crown'])
        # the bow: a wide, slightly squared loop pinned into the pendant
        half = [(.15, 1.36), (.24, 1.37), (.36, 1.42), (.44, 1.52), (.45, 1.64), (.40, 1.75), (.28, 1.82), (.12, 1.845)]
        pts = [(-x, y) for x, y in half] + [(x, y) for x, y in half[::-1]]
        path = spline([(x, y, 0) for x, y in pts], 6 if q > .6 else 2)
        m.tube(path, lambda t: .04 + .016 * math.sin(t * PI) ** 2, 14 if q > .6 else 6, up=(0, 0, 1), uvrect=R['bow'], flat=1.15)
        for s in (-1, 1):
            with m.at(chain(move(s * .15, 1.36, 0), rot('z', -s * PI / 2))): m.lathe([(.07, -.02), (.075, .03), (.06, .07), (.04, .09)], 16 if q > .6 else 8, uvrect=R['plain'])
    # hinge knuckles
    with m.at(chain(rot('z', CROWN), move(*HINGE))):
        for i in (-1, 0, 1):
            with m.at(move(0, i * .15 - .07, 0)): m.lathe([(0, 0), (.045, 0), (.055, .012), (.055, .128), (.045, .14), (0, .14)], 16 if q > .6 else 8, uvrect=R['plain'])
    return m


def lid(q):
    """Hinged at the origin, closing toward +X."""
    S = 128 if q > .6 else 48
    m = Mesh()
    with m.at(move(-HINGE[0], 0, -HINGE[2])):
        m.lathe([(1.10, .06), (1.125, .065), (1.14, .085), (1.14, .11), (1.125, .135), (1.10, .15)], S, axis='z', uvrect=R['lidrim'])
        m.lathe(dome(1.10, .15, .26, 16 if q > .6 else 6, 2.4)[::-1], S, axis='z', uvrect=R['lidout'])
        inner = dome(1.03, .085, .27, 14 if q > .6 else 6, 2.4)
        m.lathe(inner, S, axis='z', uvrect=R['lidin'])
        m.lathe([(1.03, .085), (1.04, .06), (1.06, .05), (1.08, .05), (1.10, .06)], S, axis='z', uvrect=R['lidrim'])
        # the catch
        with m.at(chain(move(1.12, 0, .1), rot('z', -PI / 2))): m.lathe([(.06, 0), (.06, .03), (.04, .05), (0, .055)], 16, uvrect=R['plain'])
    return m


def clasp(q):
    """Swivel clasp hanging along -Y from the origin."""
    m = Mesh(); k = 24 if q > .6 else 10; t = 10 if q > .6 else 5
    hook = spline([(.0, -.42, 0), (-.02, -.30, 0), (-.09, -.18, 0), (-.11, -.05, 0), (-.07, .06, 0), (.02, .10, 0), (.10, .05, 0), (.12, -.06, 0), (.09, -.14, 0)], 5 if q > .6 else 2)
    m.tube(hook, lambda u: .05 - .025 * u, t, up=(0, 0, 1), uvrect=R['bow'])
    m.tube([(.085, -.14, 0), (.03, -.36, 0)], .018, 6, uvrect=R['plain'])
    m.tube([(.05, -.28, 0), (.13, -.30, 0)], .02, 6, uvrect=R['plain'])
    with m.at(rot('z', PI)):
        m.lathe([(0, .38), (.05, .38), (.07, .42), (.07, .46), (.11, .48), (.12, .52), (.10, .55), (.085, .56), (.08, .74), (.06, .80), (.04, .82), (.06, .84), (.06, .87), (0, .88)], k, uvrect=R['pendant'])
    ring = np.c_[.11 * np.sin(np.linspace(0, TAU, 25)[:-1]), -1.0 + .13 * np.cos(np.linspace(0, TAU, 25)[:-1]), np.zeros(24)]
    m.tube(ring if q > .6 else ring[::2], .03, t, closed=True, up=(0, 0, 1), uvrect=R['link'])
    return m


def link_mesh(q):
    m = Mesh(); n = 20 if q > .6 else 10
    a = np.linspace(0, TAU, n + 1)[:-1]
    # a curb link, twisted so that it lies flat against its neighbours
    x, y = .085 * np.cos(a), .14 * np.sin(a); z = .03 * np.sin(2 * a)
    m.tube(np.c_[x, y, z], .032, 8 if q > .6 else 5, closed=True, up=(0, 0, 1), uvrect=R['link'])
    return m


def blade(length, w, tail, th=.012, q=1.):
    """A tapered hand with a bevelled spine, pointing +Y."""
    m = Mesh()
    ys = np.array([-tail, -tail * .8, -tail * .3, 0, length * .15, length * .6, length * .9, length])
    ws = np.array([.2, .9, .8, 1.25, 1.0, .62, .3, .04]) * w
    G = np.array([[(-a, y, 0), (-a * .55, y, th), (a * .55, y, th), (a, y, 0), (0, y, -th * .4), (-a, y, 0)] for y, a in zip(ys, ws)])
    u0, v0, u1, v1 = R['steel']
    uv = np.stack(np.meshgrid(np.linspace(u0, u1, 6), np.linspace(v0, v1, len(ys))), -1)
    m.grid(G, uv)
    m.lathe([(w * 2.6, -th * .3), (w * 2.6, th), (w * 2.2, th * 1.6), (0, th * 1.8)], 32 if q > .6 else 12, axis='z', uvrect=R['steel'])
    return m


def hands(q):
    k = 32 if q > .6 else 12
    hour = blade(.58, .026, .13, q=q)
    minute = blade(.88, .019, .16, q=q)
    minute.lathe([(.045, .015), (.045, .03), (.035, .042), (.015, .05), (0, .052)], k, axis='z', uvrect=R['brass'], mat=1)
    sec = blade(SUB_R * .9, .0065, SUB_R * .32, .006, q)
    with sec.at(move(0, -SUB_R * .3, 0)): sec.lathe([(.014, 0), (.014, .006), (0, .007)], 16, axis='z', uvrect=R['steel'])
    sec.lathe([(.013, .008), (.011, .014), (0, .016)], 16, axis='z', uvrect=R['brass'], mat=1)
    return hour, minute, sec


def disc(r, hole=None, dome_h=0., seg=128, rings=16):
    """A slightly domed face with planar UVs."""
    m = Mesh()
    a = np.linspace(0, TAU, seg + 1)[:-1]; t = np.linspace(0, 1, rings + 1)
    G = np.array([[(r * s * math.cos(b), r * s * math.sin(b), dome_h * (1 - s * s)) for b in a] for s in t])
    if hole is None:
        m.grid(G, G[..., :2] / r * .5 + .5, wrap=True, flip=True); return m
    bm = bmesh.new()
    outer = [bm.verts.new((r * math.cos(b), r * math.sin(b), 0)) for b in a]
    cx, cy, cr = hole; n = seg // 2
    inner = [bm.verts.new((cx + cr * math.cos(b), cy + cr * math.sin(b), 0)) for b in np.linspace(0, TAU, n + 1)[:-1]]
    E = [bm.edges.new((L[i], L[(i + 1) % len(L)])) for L in (outer, inner) for i in range(len(L))]
    bmesh.ops.triangle_fill(bm, edges=E, use_beauty=True)
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if not e.is_boundary], cuts=3 if seg > 64 else 1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for f in bm.faces:
        if f.normal.z < 0: f.normal_flip()
    for v in bm.verts: v.co.z = dome_h * (1 - (v.co.x ** 2 + v.co.y ** 2) / r ** 2)
    bm.verts.index_update(); v = np.array([x.co[:] for x in bm.verts]); f = [[x.index for x in q.verts] for q in bm.faces]; bm.free()
    return m.add(v, f, v[:, :2] / r * .5 + .5)


def drape(start, tree, n=26, step=.19):
    """The chain leaves the clasp, lies across the fingers and drops off the edge of the hand."""
    t = np.linspace(0, 1, 40)
    x = start[0] - .25 * t - .5 * t ** 2; y = start[1] - 4.6 * t
    top = np.full(len(t), -9.)
    if tree:
        for i in range(len(t)):
            for dx in (-.1, 0, .1):
                h = tree.ray_cast(Vector((x[i] + dx, y[i], 6)), Vector((0, 0, -1)), 12)[0]
                if h is not None: top[i] = max(top[i], h.z + .09)
    z = np.maximum(top, start[2] - 3.2 * np.maximum(t - .45, 0) * 3 - .3 * t)
    z[0] = start[2]
    # a chain bridges hollows
    for _ in range(30):
        z[1:-1] = np.maximum(top[1:-1], (z[:-2] + 2 * z[1:-1] + z[2:]) / 4); z[1:-1] = np.maximum(z[1:-1], np.maximum(z[:-2], z[2:]) - .12)
    return resample(np.c_[x, y, z], step)[:n]


def build(q, tag, out, tree):
    silver = material('silver', (.8, .8, .78), 1, .22); other = material('other', (.9, .9, .85), 0, .3)
    parts = {}
    def put(name, m, sharp=40):
        ob = m.obj(name + tag, sharp=sharp, mats=(silver, other)); parts[name] = ob; return ob
    put('case', case(q), 35); put('lid', lid(q), 40); put('clasp', clasp(q)); put('link', link_mesh(q), 80)
    h, mi, s = hands(q); put('hour', h, 30); put('minute', mi, 30); put('second', s, 30)
    seg = 128 if q > .6 else 48
    put('dial', disc(1.0, (0, SUB_Y, SUB_R), .0, seg), 80)
    put('sub', disc(SUB_R, None, .0, seg // 2, 4), 80)
    put('glass', disc(1.012, None, .17, seg, 12 if q > .6 else 4), 80)
    for name, ob in parts.items():
        e = extract(ob, world=False)
        for k in ('p', 'n', 'uv', 't'): out[f'{name}{tag}.{k}'] = e[k]
    return parts


def main():
    reset(); out = {}
    tree = None
    hp = f'{WORK}/hand.npz'
    if os.path.exists(hp):
        H = np.load(hp); tree = BVHTree.FromPolygons(H['p'].tolist(), H['t'].tolist())
    hi = build(1., '', out, tree); lo = build(.4, '~', out, tree)
    for ob in lo.values(): ob.hide_render = True
    # pose the parts as they will hang, for occlusion
    from mathutils import Matrix as Mx
    c, s = math.cos(CROWN), math.sin(CROWN)
    hook = V(c * 1.50 + s * .44, s * 1.50 - c * .44, MID)       # the lower shoulder of the bow
    hi['lid'].matrix_world = Mx(chain(rot('z', CROWN), move(*HINGE), rot('y', -LID_OPEN)).tolist())
    hi['clasp'].matrix_world = Mx(chain(move(*hook), rot('z', -.12), rot('y', .5)).tolist())
    hi['link'].location = (0, 0, 30)
    for k in ('hour', 'minute', 'second', 'glass', 'sub', 'dial'): hi[k].hide_render = True
    bpy.context.view_layer.update()
    # the clasp and link share atlas space with the bow, so only the case and lid are baked
    hi['clasp'].hide_render = True
    out['ao'] = bake(hi['case'], 'AO', 1024, 48, dist=.6)[..., 0]
    out['ao_lid'] = bake(hi['lid'], 'AO', 1024, 32, dist=.6)[..., 0]
    start = hook + V(-.12 * 1.1, -1.1, 0)
    path = drape(start, tree)
    out['chain'] = path; out['hook'] = hook; out['hinge'] = HINGE
    np.savez(f'{WORK}/watch.npz', **out)
    print({k: len(v) for k, v in out.items() if k.endswith('.t')})
    if 'preview' in sys.argv:
        for k, z in (('hour', .035), ('minute', .055), ('second', -.012), ('sub', -.03), ('dial', 0)):
            hi[k].hide_render = False; hi[k].location.z = z
            if k in ('second', 'sub'): hi[k].location.y = SUB_Y
        hi['dial'].data.materials[0] = material('d', (.9, .88, .8)); hi['sub'].data.materials[0] = material('d2', (.8, .78, .7))
        hi['clasp'].hide_render = False
        preview(f'{WORK}/watch_prev.png', (2.5, 1.5, 6), (.3, 0, 0), 50)


main()
