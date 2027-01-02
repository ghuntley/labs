"""Free-standing shared models. Origin at the base centre, front toward +Z.
Moving parts are named and carry extras read by js/props/models.js:
  hinge=[x,y,z] axis with angle (radians at open=1) and rest (angle when nothing is asked),
  stick=1 for a prop that holds a lid up, wheel=radius, sway=amplitude, breathe=amplitude, harness=1."""
import math, random
import numpy as np
from bits import *
import items as I
from sculpt import fbm, fetch, read_glb, reduce, smooth as msmooth

MODELS = {}


def model(**kw):
    def deco(fn): MODELS[fn.__name__] = (fn, kw); return fn
    return deco


def loop3(P, y): return np.array([(x, y, z) for x, z in P])


def rr(w, d, r, n=4, cx=0, cz=0): return rrect(w, d, r, n, cx, cz)


def rail(p, P, y, r, mat, sides=6, closed=True): return p.tube(loop3(P, y), r, sides, closed=closed, mat=mat)


def band(p, P, prof, mat, closed=True):
    """Sweep a (outward, y) profile round a closed (x, z) outline."""
    P = ccw(P); c = P.mean(0)
    # outward normal per point
    e = nrm(np.roll(P, -1, 0) - np.roll(P, 1, 0)) if closed else nrm(np.gradient(P, axis=0))
    n = np.c_[e[:, 1], -e[:, 0]]
    if (n * (P - c)).sum() < 0: n = -n
    G = np.array([[(x + nx * o, y, z + nz * o) for (x, z), (nx, nz) in zip(P, n)] for o, y in prof])
    return p.grid(G, out=lambda q: q - [c[0], np.mean([y for _, y in prof]), c[1]], wrap=closed, mat=mat)


def top(p, P, key, y, box=None, rough=.9, swap=False, ch=0):
    """Textured horizontal polygon. Image top faces -Z."""
    P = np.asarray(P, float); lo, hi = (P.min(0), P.max(0)) if box is None else (np.array(box[:2]), np.array(box[2:]))
    A, T = triangulate(ccw(P)); u = (A - lo) / (hi - lo)
    uv = uvf(R(key))(u[:, 1], u[:, 0]) if swap else uvf(R(key))(u[:, 0], 1 - u[:, 1])
    v = np.c_[A[:, 0], np.full(len(A), y), A[:, 1]]
    return p.add(v, T[:, ::-1], (0, 1, 0), uv, mat=lab(rough, ch))


def caster(m, name, c, r=.06, w=.035, mat=None):
    c = V(c); q = m.part(name, c, wheel=r)
    xcyl(q, [(0, -w / 2), (r * .8, -w / 2), (r, -w / 4), (r, w / 4), (r * .8, w / 2), (0, w / 2)], 14, c, mat=M['rubber'])
    xcyl(q, [(r * .5, -w / 2 - .002), (r * .5, w / 2 + .002)], 8, c, mat=M['steel'])
    q.box(c + [0, 0, 0], (w + .006, r * .9, r * .2), 0, mat=M['dark'])
    b = m.part()
    for s in (1, -1): b.box(c + [s * (w / 2 + .008), r * .5, 0], (.008, r * 1.2, r * .6), .002, mat=mat or M['brass'])
    b.cyl(c + [0, r, 0], c + [0, r * 1.6, 0], .02, seg=8, mat=mat or M['brass'])


def casters(m, x, z, r=.06, mat=None):
    for i, (sx, sz) in enumerate(((1, 1), (-1, 1), (1, -1), (-1, -1))): caster(m, f'wheel{i}', (sx * x, r, sz * z), r, mat=mat)


def pile(p, c, i, k, rad=.02, th=.0036, n=12):
    """Cheap chip stack: one cylinder with a striped edge."""
    h = k * th
    with p.at(c):
        r = R(f'chipe{i}'); segs = max(1, min(4, k // 4))
        for j in range(segs):
            p.lathe([(rad, h * j / segs), (rad, h * (j + 1) / segs)], n, a0=j * .7, uv=r, mat=lab(.4))
        disc(p, f'chip{i}', (0, h, 0), rad, (0, 1, 0), n, turn=i)


def suitcase(p, c, size, col, R_=None, kind='hard', tag=True):
    """A case lying or standing; size (x, y, z) with the handle on top."""
    w, h, d = size; thin = int(np.argmin(size))
    with p.at(c, R=np.eye(3) if R_ is None else R_):
        sh = M['plastic'](col, r=.38) if kind == 'hard' else M['cloth'](col)
        p.box((0, 0, 0), size, min(size) * .16, 2, mat=sh)
        s2 = np.array(size) * 1.008; s2[thin] = .012; p.box((0, 0, 0), s2, .004, mat=M['black'])
        ax = [i for i in range(3) if i != thin]
        if kind == 'hard':
            for s in (1, -1):
                for f in (-.25, 0, .25):
                    o = np.zeros(3); o[thin] = s * size[thin] / 2; o[ax[0]] = f * size[ax[0]]
                    q = np.zeros(3); q[thin] = .01; q[ax[0]] = .03; q[ax[1]] = size[ax[1]] * .75; p.box(o, q, .004, mat=sh)
        elif thin == 2: p.box((0, -h * .1, d / 2), (w * .75, h * .5, .04), .015, mat=M['cloth'](rgb(col) * .85))
        p.tube([(-.07, h / 2 - .01, 0), (-.06, h / 2 + .03, 0), (.06, h / 2 + .03, 0), (.07, h / 2 - .01, 0)], .011, 6, smooth=3, mat=M['leather']('#1e1a18'))
        if tag and thin == 2: label(p, 'tag', (w * .3, h * .3, d / 2 + .007), .05, .075)


# ------------------------------------------------------------------ the villa
@model(ao=.3)
def mattress(m):
    p = m.part(); w, h, d = 1.5, .25, 2.0
    nx, nz = 22, 28
    X, Z = np.meshgrid(np.linspace(-1, 1, nx), np.linspace(-1, 1, nz))
    def surf(sg):
        x, z = X * w / 2, Z * d / 2
        e = np.minimum(w / 2 - np.abs(x), d / 2 - np.abs(z))
        q = np.abs(np.sin((x + z) * 9)) * np.abs(np.sin((x - z) * 9))
        y = h / 2 + sg * (h / 2 - .03 * (1 - ss(0, .05, e)) + .008 * q * ss(0, .08, e) - .012 * np.exp(-(x ** 2 + z ** 2) * 2) * (sg > 0))
        return np.stack([x, y, z], -1)
    T_, B_ = surf(1), surf(-1)
    uv = uvf(R('quilt'))(X * .5 + .5, Z * .5 + .5)
    p.grid(T_, out=(0, 1, 0), uv=uv, mat=lab(.95)); p.grid(B_, out=(0, -1, 0), uv=uv, mat=lab(.95))
    edge = lambda G: np.vstack([G[0, :-1], G[:-1, -1], G[-1, :0:-1], G[:0:-1, 0]])
    a, b = edge(B_), edge(T_); out = nrm(a * [1, 0, 1]) * .012
    rows = [a + (b - a) * t + out * math.sin(t * PI) for t in np.linspace(0, 1, 6)]
    p.grid(np.array(rows), out=lambda q: q * [1, 0, 1], wrap=True, mat=M['cloth']('#d8d2c4'))
    for G in (a, b): p.tube(G[::2], .008, 5, closed=True, mat=M['cloth']('#b8a888'))
    mid = rows[2] + out * .3; p.grid(np.array([mid - [0, .02, 0], mid + [0, .02, 0]]), out=lambda q: q * [1, 0, 1], wrap=True, mat=M['cloth']('#8a6a48'))
    for s in (1, -1):
        for z in (-.45, .45): p.tube([(s * w / 2, h / 2, z - .1), (s * (w / 2 + .035), h / 2, z - .07), (s * (w / 2 + .035), h / 2, z + .07), (s * w / 2, h / 2, z + .1)], .01, 5, smooth=2, mat=M['cloth']('#8a6a48'))


def birdcage(m, w=.65, h=1.9, d=1.15, deck=.2, arch=True):
    p = m.part(); br = M['brass'](r=.25)
    casters(m, w / 2 - .08, d / 2 - .1, .065)
    if deck > .22:
        for sx in (1, -1):
            for sz in (1, -1): p.cyl((sx * (w / 2 - .08), .15, sz * (d / 2 - .1)), (sx * (w / 2 - .08), deck - .04, sz * (d / 2 - .1)), .02, seg=8, mat=br)
    P = rr(w, d, .06)
    p.slab(P, deck - .05, deck, bev=.01, mat=br)
    p.slab(rr(w - .05, d - .05, .04), deck, deck + .012, bev=.004, mat=M['carpet']('#7a1c22'))
    rail(p, rr(w + .01, d + .01, .065), deck - .025, .018, M['rubber'])
    if arch:
        for s in (1, -1):
            z = s * (d / 2 - .04); x = w / 2 - .03; y0 = h - .45
            pts = [(-x, deck, z), (-x, y0, z)] + [(-x * math.cos(a), y0 + .35 * math.sin(a), z) for a in np.linspace(.3, PI - .3, 9)] + [(x, y0, z), (x, deck, z)]
            p.tube(pts, .016, 8, mat=br)
            for sx in (1, -1):
                p.cyl((sx * x, deck, z), (sx * x, deck + .08, z), .03, .02, 10, mat=br)
                # scroll
                sc = [(sx * (x - .1 + .09 * (1 - t * .8) * math.cos(t * 7)), y0 - .05 + .09 * (1 - t * .8) * math.sin(t * 7), z) for t in np.linspace(0, 1, 16)]
                p.tube(sc, .007, 5, mat=br)
            p.cyl((-x, .95, z), (x, .95, z), .014, seg=8, mat=br)
        yb = h - .1
        p.cyl((0, yb, -d / 2 + .04), (0, yb, d / 2 - .04), .015, seg=8, mat=br)
        for s in (1, -1):
            p.ball((0, yb, s * (d / 2 - .04)), .03, 10, mat=br)
            with p.at(0, yb, s * (d / 2 - .04)): p.lathe([(.02, 0), (.012, .03), (.022, .05), (0, .1)], 10, mat=br)
    return p


@model(ao=.4)
def luggage_cart(m):
    p = birdcage(m)
    suitcase(p, (0, .35, -.2), (.5, .26, .66), '#6a2a24')
    suitcase(p, (.02, .6, -.22), (.44, .22, .58), '#2c3a4a', rotY(.12))
    suitcase(p, (0, .5, .32), (.42, .56, .24), '#8a6a44', rotX(-.08), 'soft')
    with p.at(0, 1.79, .2, ry=PI / 2): I.garment_bag(p)


def sleeper():
    """The body under the sheet, deck at y = 0 and head toward +Z: haunches, a dipped waist, shoulder blades, neck and a head with ears."""
    from sculpt import Sculpt
    s = Sculpt()
    s.ball((-.04, .3, -.46), (.25, .3, .25), .1)                      # haunches
    s.ball((.12, .25, -.45), (.16, .23, .22), .1)
    s.limb((-.06, .22, -.4), (-.05, .26, .1), .18, .22, .1)           # waist into the chest
    s.ball((-.04, .33, .13), (.25, .29, .24), .1)
    for x in (-.15, .07): s.ball((x, .55, .15), (.09, .12, .13), .06)  # shoulder blades
    s.limb((-.02, .28, .25), (.03, .36, .48), .14, .13, .07)          # neck
    s.ball((.04, .45, .56), (.19, .17, .16), .05)                     # head
    s.ball((.07, .38, .71), (.1, .09, .1), .06)
    for x in (-.08, .16): s.ball((x, .63, .53), (.06, .08, .055), .03)  # ears
    s.limb((-.1, .1, .25), (.08, .06, .8), .09, .06, .05)             # forelegs
    s.limb((.14, .12, .25), (.25, .06, .76), .09, .06, .05)
    s.limb((.2, .15, -.45), (.27, .07, -.15), .12, .07, .06)          # hind leg
    s.ball((-.03, .12, -.15), (.3, .2, .55), .1)                      # belly spread on the deck
    s.box((0, -.03, 0), (.42, .03, .87), .025, .01)                   # the deck
    return s


def blanket(size=(1.95, 2.6), cell=.032, turn=.08, shift=(0., -.05), frames=70, grow=.08, cut=.34):
    """Drop a sheet over the sleeper in Blender. Returns the settled grid and each point's distance from the hem."""
    import bpy
    sc = bpy.context.scene
    v, t = sleeper().mesh(.025)
    body = bl_obj('body', v, t); body.modifiers.new('c', 'COLLISION'); body.collision.thickness_outer = .012; body.collision.cloth_friction = 20
    nx, nz = int(size[0] / cell) + 1, int(size[1] / cell) + 1
    hu, hw = size[0] / 2, size[1] / 2
    U, W_ = np.meshgrid(np.linspace(-hu, hu, nx), np.linspace(-hw, hw, nz), indexing='ij')
    hem = np.minimum(hu - np.abs(U), hw - np.abs(W_))
    # round the corners off so that they clear the floor
    cu, cw = np.maximum(np.abs(U) - (hu - cut), 0) / cut, np.maximum(np.abs(W_) - (hw - cut), 0) / cut
    U = U - np.sign(U) * cu * (1 - np.sqrt(1 - cw ** 2 / 2)) * cut; W_ = W_ - np.sign(W_) * cw * (1 - np.sqrt(1 - cu ** 2 / 2)) * cut
    c, s_ = math.cos(turn), math.sin(turn)
    P = np.stack([U * c + W_ * s_ + shift[0], np.full(U.shape, .78), -U * s_ + W_ * c + shift[1]], -1).reshape(-1, 3)
    P[:, 1] += (fbm(P, 3, 2, 4) - .5) * .1
    i = np.arange(nx * nz).reshape(nx, nz)
    quads = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new('sheet'); me.from_pydata(to_b(P).tolist(), [], quads.tolist()); me.update()
    ob = bpy.data.objects.new('sheet', me); sc.collection.objects.link(ob)
    cl = ob.modifiers.new('cloth', 'CLOTH'); st = cl.settings
    st.quality = 6; st.mass = .3; st.tension_stiffness = 15; st.compression_stiffness = 15; st.shear_stiffness = 5; st.bending_stiffness = .12
    st.air_damping = 2; st.shrink_min = -grow
    cs = cl.collision_settings; cs.collision_quality = 3; cs.distance_min = .01; cs.use_self_collision = True; cs.self_distance_min = .008
    cl.point_cache.frame_start = 1; cl.point_cache.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    out = np.empty(nx * nz * 3, np.float32); ev.vertices.foreach_get('co', out)
    sc.frame_set(1); bl_drop(ob); bl_drop(body)
    return settle(to_g(out.reshape(nx, nz, 3)), v), hem


def settle(G, v, k=.85, cell=.02):
    """Press the stretches that bridged a dip down toward the body, keeping their folds, and add a few loose creases."""
    from scipy import ndimage
    lo = np.array([-1., -1.4]); n = (101, 141)
    def field(p):
        H = np.full(n, -.5); ij = np.clip(np.round((p[:, [0, 2]] - lo) / cell).astype(int), 0, np.array(n) - 1)
        np.maximum.at(H, (ij[:, 0], ij[:, 1]), p[:, 1]); return ndimage.maximum_filter(H, 3)
    r = 15; i, j = np.mgrid[-r:r + 1, -r:r + 1]; dist = np.hypot(i, j) * cell
    B = ndimage.gaussian_filter(ndimage.grey_dilation(field(v), footprint=dist <= r * cell, structure=-2.2 * dist), 2) + .025
    C = ndimage.gaussian_filter(field(G.reshape(-1, 3)), 2)
    gap = ndimage.gaussian_filter(np.clip(C - B, 0, .3) * ss(.1, .35, B), 2.5) * k
    at = lambda F: ndimage.map_coordinates(F, [(G[..., 0] - lo[0]) / cell, (G[..., 2] - lo[1]) / cell], order=1, mode='nearest')
    g, top = at(gap), at(C)
    w = ss(.05, 1., np.clip(G[..., 1] / np.maximum(top, .1), 0, 1))
    out = G.copy(); out[..., 1] -= ndimage.gaussian_filter(g * w, 1., mode='nearest')
    N = gridnormals(out)
    if N[..., 1].mean() < 0: N = -N
    rng = np.random.default_rng(5); F = np.zeros(out.shape[:2])
    for _ in range(14):
        c = out[rng.integers(8, len(out) - 8), rng.integers(8, out.shape[1] - 8)]; d = nrm(rng.normal(size=3))
        q = out - c; u = q @ d; e = np.linalg.norm(q - u[..., None] * d, axis=-1); wd = rng.uniform(.025, .04)
        F += rng.uniform(.008, .016) * np.exp(-(u / rng.uniform(.15, .3)) ** 2) * (np.exp(-(e / wd) ** 2) - .5 * np.exp(-((e - wd * 2) / wd) ** 2))
    out += N * (F * ss(.1, .3, out[..., 1]))[..., None]
    # gather in whatever flares wide of the cart
    for a, lim in ((0, .46), (2, .92)):
        x = np.abs(out[..., a]); out[..., a] = np.sign(out[..., a]) * np.where(x > lim, lim + (x - lim) * .5, x)
    return out


@model(ao=.5)
def covered_cart(m):
    w, d, deck = .8, 1.7, .28
    p = birdcage(m, w, 1.5, d, deck, arch=False)
    br = M['brass'](r=.25)
    # push handle at the back, bowed out around the sheet
    z, x, hh = -(d / 2 - .03), w / 2 - .06, 1.12
    p.tube(fillet([(-x, deck - .03, z), (-x - .12, deck + .02, z - .12), (-x - .12, hh, z - .14), (x + .12, hh, z - .14), (x + .12, deck + .02, z - .12), (x, deck - .03, z)], .1, 5, False), .016, 8, mat=br)
    # a sheet dropped over the shape of a sleeping tiger
    from scipy import ndimage
    G, hem = blanket()
    G = G + [0, deck + .005, 0]
    G[..., 1] = np.where(G[..., 1] < .1, .1 - .07 * (1 - np.exp((G[..., 1] - .1) / .07)), G[..., 1])
    N = gridnormals(G)
    if N[..., 1].mean() < 0: N = -N
    S = np.stack([ndimage.gaussian_filter(G[..., i], 2.5, mode='nearest') for i in range(3)], -1)
    cav = ((G - S) * N).sum(-1)
    q = m.part('load', (0, deck, 0), breathe=.012, noao=1)
    col = np.where(((hem > .05) & (hem < .1))[..., None], rgb('#c4d0e0'), rgb('#f6f8fc'))
    k = q.grid(G, out=(0, 1, 0), c=col, mat=Mat('#ffffff', .85, 0, 'cloth', 0, 'linen'))
    bake_ao(m, .35, 16, floor=0., strength=.55, least=.55, only=['load'], occluders=['load', 'body'])
    k.ao = np.clip(k.ao * (1 + np.clip(cav.ravel() * 10, -.3, .1)), .5, 1)
    # a striped tail slips out at the back corner
    pts = spline([(.2, deck + .08, -.62), (.34, deck + .02, -.76), (.5, deck - .06, -.86), (.55, .14, -.88), (.52, .05, -1.0), (.42, .05, -1.1)], 6)
    t = m.part('tail', pts[0], sway=.05)
    rad = np.linspace(.045, .03, len(pts)); rad[-3:] *= [.95, .8, .4]
    a = np.linspace(0, 2 * PI, 10, endpoint=False)
    T = nrm(np.gradient(pts, axis=0)); S = nrm(np.cross(T, [0, 1, 0])); Up = np.cross(S, T)
    TG = pts[:, None] + (S[:, None] * np.cos(a)[None, :, None] + Up[:, None] * np.sin(a)[None, :, None]) * rad[:, None, None]
    k = np.arange(len(pts)); stripe = ((k % 5) < 2) | (k > len(pts) - 6)
    C = np.where(stripe[:, None], rgb('#1c1410'), rgb('#c8782c'))[:, None].repeat(10, 1)
    t.solid(TG, c=C, mat=M['felt']('#ffffff'))
    # and two big paws at the front
    for paw in (V(.26, deck + .05, .8), V(.1, deck + .05, .84)):
        paw_at(p, paw)


def paw_at(p, paw):
    p.ball(paw, (.075, .055, .1), 12, mat=M['felt']('#d8a060'))
    for i in range(4): p.ball(paw + [(-.045 + i * .03), -.015, .085 - abs(i - 1.5) * .012], (.022, .028, .03), 8, mat=M['felt']('#e6d2b0'))


STATUE = 'https://mint.gg/free-3d-models/download/zeus-marble-statue.glb'


@model(ao=.6)
def statue(m):
    """A classical marble figure with one arm raised, crowned with a laurel and set on a plinth."""
    p = m.part(); d = read_glb(fetch(STATUE, 'mint/zeus-marble-statue.glb'))
    v = d['v'] - [0, d['v'][:, 1].min(), 0]
    base = v[v[:, 1] < .05]; c = (base.min(0) + base.max(0)) / 2; v = v - [c[0], 0, c[2]]
    plinth = .55; k = (3.0 - plinth) / v[:, 1].max(); v = v * k + [0, plinth, 0]
    half = np.abs(v[v[:, 1] < plinth + .05][:, [0, 2]]).max(0)
    v, t = weld(v, d['t'], 1e-4); v, t = reduce(v, t, 14000, sym=False)
    n = vnormals(v, t)
    # weathering gathers in the hollows and low down
    cav = ((msmooth(v, t, 6) - v) * n).sum(1)
    grime = np.clip(cav * 120, 0, 1) * .35 + (fbm(v * [2, .6, 2], 3, 3, 9) - .5) * .25 + .12 * (1 - ss(plinth, plinth + .8, v[:, 1]))
    col = rgb('#e6e1d8') * (1 - np.clip(grime, 0, .5))[:, None] * [1, .99, .97]
    p.add(v, t, n, c=col, mat=Mat('#ffffff', .38, 0, 'marble', 0, 'stone'))
    # plinth
    mb = M['marble']('#d9d4ca', r=.35); dk = M['marble']('#8c867c', r=.3)
    hx, hz = half[0] + .06, half[1] + .06
    sq = lambda e: rr(2 * (hx + e), 2 * (hz + e), .01, 1)
    p.slab(sq(.06), 0, .1, bev=.012, mat=dk); p.slab(sq(.03), .1, .15, bev=.015, mat=mb)
    p.slab(sq(-.02), .15, plinth - .1, bev=.008, mat=mb)
    for s in (1, -1):
        p.box((0, .3, s * (hz - .02)), (hx * 1.4, .2, .012), .004, mat=dk); p.box((s * (hx - .02), .3, 0), (.012, .2, hz * 1.4), .004, mat=dk)
    p.slab(sq(.02), plinth - .1, plinth - .05, bev=.015, mat=mb); p.slab(sq(.05), plinth - .05, plinth, bev=.012, mat=dk)
    # laurel wreath round the head: the highest mass away from the raised arm
    hand = v[np.argmax(v[:, 1])]
    cand = v[(np.linalg.norm((v - hand)[:, [0, 2]], axis=1) > .45)]
    crown = cand[:, 1].max(); ring_ = cand[(cand[:, 1] < crown - .05) & (cand[:, 1] > crown - .1)]
    hc = (ring_.min(0) + ring_.max(0)) / 2; hr = np.ptp(ring_[:, [0, 2]], 0) / 2
    g = M['gold'](r=.35)
    with p.at(hc[0], crown - .085, hc[2], rx=-.3):
        for s in (1, -1):
            for i in range(12):
                a = PI - s * (.15 + i * .235); o = V(math.sin(a) * (hr[0] + .015), 0, math.cos(a) * (hr[1] + .015))
                for up in (1, -1):
                    with p.at(o, ry=a):
                        with p.at(rz=-s * .5 * up): p.ball((-s * .025, 0, 0), (.032, .011, .006), 6, mat=g)
    with p.at(hc[0], crown - .085, hc[2], rx=-.3):
        p.tube([((hr[0] + .014) * math.sin(a), 0, (hr[1] + .014) * math.cos(a)) for a in np.linspace(0, 2 * PI, 24, endpoint=False)], .006, 5, closed=True, mat=g)


def charred(p, fn, seed=0):
    """Build with fn into a scratch part and scorch its colours."""
    q = Part(); q.q = p.q; fn(q)
    for g, L in q.g.items():
        for k in L:
            n = fbm(k.v, 6, 4, seed); f = fbm(k.v, 30, 2, seed + 1)
            heat = n + (k.v[:, 1] - .5) * .3 - k.v[:, 0] * .45 + .03
            burn = ss(.47, .56, heat)
            ch = rgb('#1c1612') * (.6 + f[:, None] * 1.4) + (ss(.6, .75, f) * .1)[:, None]
            scorch = k.c * (1 - .65 * ss(.36, .5, heat))[:, None]
            k.c = scorch * (1 - burn[:, None]) + ch * burn[:, None]; k.s[:, 0] = np.maximum(k.s[:, 0], .6 + .35 * burn)
    p.merge(q)


@model(ao=.3)
def chair_burnt(m):
    """A club armchair that has been on fire: charred upholstery, bared frame and springs."""
    p = m.part(); rng = random.Random(3)
    up = M['cloth']('#b89a50'); wd = M['wood']('#3a2416')
    def lump(amp, f=8, seed=0):
        return lambda G: G + (np.stack([fbm(G.reshape(-1, 3), f, 3, seed + i) for i in range(3)], -1).reshape(G.shape) - .5) * amp
    def frame(q):
        for sx in (1, -1):
            for sz in (1, -1): q.cyl((sx * .23, 0, sz * .22), (sx * .23, .14, sz * .22), .018, .028, 8, mat=wd)
        soft(q, (0, .2, 0), (.6, .16, .56), .25, 12, lump(.01, 8, 5), up)
        # left arm survives, right arm is eaten away
        soft(q, (.25, .42, 0), (.14, .4, .58), .5, 12, lump(.02, 8, 1), up)
        soft(q, (-.25, .33, .08), (.13, .2, .4), .5, 12, lump(.06, 9, 2), up)
        def back(G):
            G = lump(.03, 7, 3)(G); G[..., 1] -= .12 * (G[..., 0] / .3) ** 2 * ss(0, .3, G[..., 1])
            bite = ss(.05, -.25, G[..., 0]) * ss(-.1, .3, G[..., 1]); G[..., 1] -= bite * .25; return G
        with q.at(0, .6, -.22, rx=-.12): soft(q, (0, 0, 0), (.62, .72, .16), .45, 18, back, up)
        def seat(G):
            G = lump(.03, 9, 4)(G); hole = np.exp(-(((G[..., 0] + .06) / .12) ** 2 + ((G[..., 2] - .02) / .12) ** 2)); G[..., 1] -= hole * .07 * (G[..., 1] > 0); return G
        soft(q, (0, .34, .06), (.4, .14, .46), .4, 14, seat, up)
    charred(p, frame, 7)
    # bared frame
    ch = Mat('#1e1814', .9, 0, 'wood', 0)
    p.beam((-.25, .25, -.2), (-.25, .78, -.27), .035, .035, mat=ch); p.beam((-.25, .78, -.27), (-.05, .88, -.29), .03, .03, mat=ch)
    p.beam((-.25, .25, .22), (-.25, .58, .22), .035, .035, mat=ch); p.beam((-.25, .58, .24), (-.25, .59, -.23), .04, .03, mat=ch)
    p.beam((-.25, .62, -.25), (-.1, .63, -.25), .025, .025, mat=ch)
    # springs
    for i, (x, z) in enumerate(((-.1, .0), (-.02, .06), (-.08, .1))):
        t = np.linspace(0, 1, 40); r = .03 - .012 * np.sin(t * PI)
        p.tube(np.c_[x + r * np.cos(t * 28), .3 + t * .12, z + r * np.sin(t * 28)], .003, 4, mat=M['iron']('#4a3a30'))
    for i in range(7):
        blobmesh(p, (rng.uniform(-.15, .12), .39, rng.uniform(-.1, .2)), (.04, .025, .04), .4, 4, i, 8, M['foam'](rng.choice(['#6a5a3a', '#3a3028', '#8a7a50'])))
    for i in range(10):
        a = rng.uniform(2, 4.5); r = rng.uniform(.3, .36)
        with p.at(math.cos(a) * r, .006, math.sin(a) * r, ry=rng.uniform(0, 3)): p.box((0, 0, 0), (rng.uniform(.02, .06), .012, rng.uniform(.02, .05)), .003, mat=ch)


@model(ao=.08)
def bottle_pins(m):
    p = m.part(); rng = random.Random(5); gap = .2
    for row in range(4):
        for i in range(row + 1):
            x = (i - row / 2) * gap; z = .3 - row * gap * .87
            with p.at(x + rng.uniform(-.01, .01), 0, z + rng.uniform(-.01, .01), ry=rng.uniform(-.6, .6)): I.champ_b(p, 10)


@model(ao=.05)
def champagne_bottle(m): I.champ_b(m.part())


@model(ao=.05)
def bottle_empty(m):
    p = m.part(); g = Mat('#1c3018', .08)
    p.lathe([(0, .012), (.025, 0), (.036, .004), (.038, .015), (.038, .17)], 18, mat=g)
    turned(p, [(.038, .17), (.034, .195), (.017, .225), (.014, .25), (.014, .272), (.0155, .274), (.0155, .282), (.014, .285)], 18, 3, mat=g)
    p.lathe([(.014, .285), (.011, .285), (.011, .24), (0, .24)], 12, mat=Mat('#050805', .3))
    wrap(p, 'champ', .0386, .06, .14, a0=PI * .1, arc=PI * .8, seg=12, rough=.6, col='#e8d8c0')


@model(ao=.08)
def pizza_box(m):
    p = m.part(); s, h = .4, .045; cb = M['card']('#e6dccb'); inner = M['card']('#b8946a')
    p.box((0, .003, 0), (s, .006, s), .001, mat=inner)
    for sg in (1, -1):
        p.box((sg * (s / 2 - .003), h / 2, 0), (.006, h, s), .001, mat=cb); p.box((0, h / 2, sg * (s / 2 - .003)), (s, h, .006), .001, mat=cb)
    # what's left of the pizza
    sl = Part(); sl.q = .4; I.pizza(sl)
    for i in (0, 1, 2, 4, 5):
        with p.at(0, .016, 0, ry=i * PI / 4):
            with p.at(0, 0, -.17, rx=PI / 2, sc=(.85, 1, .8)): p.merge(sl)
    lid = m.part('lid', (0, h, -s / 2), hinge=[-1, 0, 0], angle=1.9)
    lid.box((0, h + .003, 0), (s + .008, .006, s + .008), .001, mat=cb)
    lid.box((0, h - .0005, 0), (s - .01, .002, s - .01), 0, mat=inner)
    for sg in (1, -1): lid.box((sg * (s / 2 + .002), h - .012, 0), (.004, .03, s), .001, mat=cb)
    lid.box((0, h - .015, s / 2 + .002), (s + .008, .036, .004), .001, mat=cb)
    label(lid, 'pizzabox', (0, h + .0065, 0), s, s, (0, 1, 0), (0, 0, -1), .8)


@model(ao=.04)
def chips_pile(m):
    p = m.part(); rng = random.Random(8)
    spots = [(0, 0, 24), (.043, .01, 18), (-.04, .02, 20), (.01, -.044, 15), (-.03, -.035, 12), (.02, .045, 10), (.07, -.03, 8), (-.075, -.01, 6), (.065, .05, 5)]
    for i, (x, z, k) in enumerate(spots): pile(p, (x, 0, z), i % 6, k)
    for i in range(12):
        a = rng.uniform(0, 6.3); r = rng.uniform(.09, .11)
        chip(p, (math.cos(a) * r, .002 + (i % 3) * .0037, math.sin(a) * r), i % 6, n=12, R_=rotY(a) @ rotX(.25 if i % 4 == 0 else 0))


@model(ao=.05)
def cards_house(m):
    p = m.part(); w, h = .063, .088; lean = .36; n = 0; rng = random.Random(1)
    span = 2 * h * math.sin(lean); rise = h * math.cos(lean); y = 0
    for lvl, k in enumerate((4, 3, 2, 1)):
        for i in range(k):
            x = (i - (k - 1) / 2) * (span + .004)
            for z in (-.034, .034):
                for s in (1, -1):
                    pcard(p, (x + s * span / 4, y + rise / 2, z), n, rotY(PI / 2) @ rotX(-s * lean) @ rotZ(rng.uniform(-.03, .03))); n += 1
        y += rise
        if k > 1:
            for i in range(k - 1):
                x = (i - (k - 2) / 2) * (span + .004)
                for z in (-.03, .03): pcard(p, (x, y + .001, z), n, rotX(-PI / 2) @ rotZ(PI / 2 + rng.uniform(-.05, .05))); n += 1
            y += .002


@model(ao=.05)
def balloon(m):
    p = m.part()
    p.lathe([(0, 0), (.04, 0), (.045, .01), (.03, .04), (.01, .05), (0, .05)], 12, mat=M['gold'](r=.3))
    q = m.part('float', (0, .05, 0), sway=.06)
    pts = [(.012 * math.sin(t * 9), .05 + t * 1.17, .012 * math.cos(t * 7)) for t in np.linspace(0, 1, 16)]
    q.tube(pts, .0015, 3, caps=False, mat=M['gloss']('#e8e8e8'))
    with q.at(0, 1.22, 0):
        prof = [(0, 0), (.012, 0), (.006, .012), (.03, .03), (.1, .1), (.145, .19), (.15, .25), (.125, .32), (.07, .365), (0, .38)]
        turned(q, prof, 28, 3, mat=M['car'])


@model(ao=.05)
def snapshot(m):
    p = m.part()
    with p.at(0, .004, 0, rx=-PI / 2):
        sheet(p, .15, .1, 'photo2', nx=6, ny=4, bend=lambda u, v: .008 * (u - .5) ** 2 * 4 + .003 * v, rough=.15, col='#f6f6f2', th=.001)


# ------------------------------------------------------------------ street
@model(ao=.15)
def cone(m):
    p = m.part(); o = M['plastic']('#e8561a', r=.5, w=1)
    p.slab(rr(.36, .36, .05), 0, .03, bev=.01, mat=M['rubber']('#2a2422'))
    r = lambda y: lerp(.135, .028, (y - .03) / .67)
    p.lathe([(0, .03), (.15, .03), (r(.05), .05), (r(.69), .69), (.022, .7), (.015, .7), (.015, .66), (0, .66)], 20, mat=o)
    for y0, y1 in ((.3, .4), (.47, .6)): p.lathe([(r(y0) + .002, y0), (r(y1) + .002, y1)], 20, mat=Mat('#e8e8e4', .3, .2, 'grain', 1))


@model(ao=.3)
def barrier(m):
    p = m.part(); wd = M['paint']('#e8e6e0'); w = 1.8
    for s in (1, -1):
        x = s * .7
        for f in (1, -1): p.beam((x, 0, f * .24), (x, .98, 0), .06, .035, mat=wd)
        p.beam((x, .3, -.17), (x, .3, .17), .02, .03, .003, mat=M['steel'])
        for f in (1, -1): p.box((x + .0, .05, f * .23), (.16, .1, .12), .04, 2, mat=M['cloth']('#b8a888'))
    for y in (.82, .52):
        for f in (1, -1):
            z = f * (.24 * (1 - y / .98) + .035)
            with p.at(0, y, z, rx=-f * .24):
                p.box((0, 0, 0), (w, .2, .025), .005, mat=wd)
                label(p, 'hazard', (0, 0, f * .0135), w - .02, .19, (0, 0, f), rough=.4)
    p.box((-.7, 1.0, 0), (.08, .08, .08), .01, mat=M['plastic']('#e8b020'))
    zcyl(p, [(0, -.03), (.07, -.03), (.08, 0), (.07, .03), (0, .03)], 16, (-.7, 1.1, 0), mat=lamp('#ffa020', 11))


@model(ao=.25)
def trash_can(m):
    p = m.part(); g = M['paint']('#2e4a3a')
    p.lathe([(0, 0), (.24, 0), (.25, .02), (.25, .08), (.22, .08)], 24, mat=g)
    p.lathe([(.21, .05), (.21, .8), (.2, .8), (.2, .1)], 20, mat=M['black'](r=.6))
    for i in range(20):
        a = i / 20 * 2 * PI
        with p.at(ry=a): p.box((0, .44, .245), (.05, .74, .012), .003, mat=g)
    for y in (.2, .68): p.lathe([(.25, y), (.258, y + .005), (.258, y + .04), (.25, y + .045)], 28, mat=g)
    turned(p, [(.25, .8), (.275, .81), (.275, .84), (.25, .86), (.2, .92), (.13, .95), (.12, .94), (.12, .88)], 28, 2, mat=g)
    p.lathe([(.12, .88), (0, .86)], 16, mat=Mat('#0a0a0a', .9))


@model(ao=.2)
def hydrant(m):
    p = m.part(); y = M['enamel']('#d8a81c', r=.35); s = M['alu']('#c8c8c4', r=.4, m=.6)
    p.lathe([(0, 0), (.16, 0), (.16, .04), (.12, .06), (.11, .1), (.105, .55), (.14, .56), (.14, .6), (.11, .61)], 20, mat=y)
    turned(p, [(.115, .61), (.11, .66), (.08, .72), (.04, .75), (0, .755)], 20, 3, mat=s)
    p.lathe([(.03, .74), (.03, .8), (0, .8)], 5, sharp=20, mat=s)
    for i in range(8):
        a = i / 8 * 2 * PI
        for r, yy in ((.14, .04), (.125, .6)): p.cyl((r * math.cos(a), yy, r * math.sin(a)), (r * math.cos(a), yy + .015, r * math.sin(a)), .01, seg=6, mat=s)
    def nozzle(d, r, L):
        with p.at((0, .42, 0), R=basis(d)):
            p.lathe([(r * 1.3, .08), (r, .12), (r, L)], 14, mat=y)
            p.lathe([(r * 1.15, L), (r * 1.15, L + .03), (r * .8, L + .045), (0, L + .05)], 14, mat=s)
            p.lathe([(r * .4, L + .04), (r * .4, L + .07), (0, L + .07)], 5, sharp=20, mat=s)
    nozzle((1, 0, 0), .04, .14); nozzle((-1, 0, 0), .04, .14); nozzle((0, 0, 1), .06, .14)
    for i in range(8):
        a = i / 8 * 2 * PI + .4
        with p.at(ry=a): p.box((0, .3, .106), (.015, .36, .01), .003, mat=y)


# ------------------------------------------------------------------ casino
WOOD = M['varnish']('#4a2616'); PAD = M['leather']('#1c1a1a'); GILT = M['gold'](r=.28)


@model(ao=.3)
def slot_machine(m):
    p = m.part(); body = M['gloss']('#1a1a20', r=.25); side = M['enamel']('#6a1420')
    p.box((0, .3, -.05), (.62, .6, .56), .015, mat=M['black'])
    p.box((0, .05, .235), (.6, .1, .02), .005, mat=M['chrome'])
    prof = [(-.33, .6), (.2, .6), (.33, .78), (.33, .84), (.12, .92), (.06, 1.5), (.1, 1.52), (.1, 1.74), (-.3, 1.74), (-.33, 1.6)]
    p.side(fillet(prof, .03, 3), -.31, .31, bev=.015, mat=body)
    for s in (1, -1):
        p.side(inset(ccw(fillet(prof, .03, 3)), .04), s * .31 - .004, s * .31 + .004, mat=side)
        p.tube([(s * .318, y, z) for z, y in prof[1:8]], .01, 5, mat=lamp('#ffb040', 9))
    # screen
    d = nrm(V(0, .06, .58)); c = V(0, 1.21, .09) + d * .004
    with p.at(c, R=look(d)):
        p.box((0, 0, 0), (.56, .54, .02), .008, mat=M['chrome'])
        p.decal(R('slot0'), .48, .46, z=.012, mat=lab(.15, SCREEN))
    label(p, 'slottop', (0, 1.63, .104), .56, .2, rough=.2, ch=SCREEN)
    label(p, 'slot1', (0, .69, .268), .4, .16, nrm(V(0, -.13, .18)), rough=.2, ch=SCREEN, r=sub(R('slot1'), 0, 0, 1, .24))
    # button deck
    d2 = nrm(V(0, .21, .08))
    with p.at(V(0, .88, .225), R=look(d2, (0, 0, -1))):
        p.box((0, 0, 0), (.58, .2, .015), .005, mat=M['steel'])
        for i, col in enumerate(('#e8e8e8', '#e8e8e8', '#e8e8e8', '#e8c020', '#30c060')):
            p.box((-.22 + i * .085, 0, .012), (.06, .04, .015), .005, mat=lamp(col, SCREEN))
        zcyl(p, [(.045, 0), (.045, .02), (.035, .028), (0, .03)], 16, (.22, 0, .005), mat=lamp('#ff3020', SCREEN))
    p.box((.2, .72, .27), (.08, .05, .04), .005, mat=M['black'])
    p.lathe([(.03, 1.74), (.03, 1.8), (0, 1.8)], 10, mat=lamp('#ff4020', 11))
    # lever
    xcyl(p, [(0, 0), (.06, 0), (.06, .04), (.04, .05), (0, .05)], 14, (.31, 1.0, -.05), mat=M['chrome'])
    lv = m.part('lever', (.35, 1.0, -.05), hinge=[1, 0, 0], angle=1.1)
    lv.tube([(.35, 1.0, -.05), (.39, 1.0, -.05), (.4, 1.1, -.05), (.4, 1.38, -.05)], .012, 8, smooth=3, mat=M['chrome'])
    lv.ball((.4, 1.41, -.05), .04, 14, mat=M['gloss']('#c01818'))


def halfmoon(rx, rz, z0, n=32, e=0): return np.array([(math.cos(PI * i / n) * (rx - e), z0 + math.sin(PI * i / n) * (rz - e)) for i in range(n + 1)])


@model(ao=.5)
def blackjack_table(m):
    """Dealer at -Z, players round the curve at +Z, as on the casino floor."""
    p = m.part(); Z0, H = -.7, .95; hm = lambda e=0, n=32: halfmoon(1.3, 1.4, Z0, n, e)
    p.slab(hm(.5, 20), 0, .1, bev=.01, mat=M['black'])
    p.slab(hm(.45, 20), .08, .74, bev=.02, mat=WOOD)
    for i in range(1, 12):
        a = PI * i / 12; x, z = math.cos(a) * .85, Z0 + math.sin(a) * .95
        p.cyl((x, .12, z), (x, .72, z), .012, seg=5, mat=GILT)
    p.slab(hm(.12), .72, .92, bev=.02, mat=WOOD)
    p.tube(loop3(hm(.12), .77), .012, 5, mat=GILT)
    p.tube(loop3(hm(.25), .2), .02, 8, mat=GILT)
    for a in (.3, PI / 2, 2.84): p.cyl((math.cos(a) * .85, .2, Z0 + math.sin(a) * .95), (math.cos(a) * 1.05, .2, Z0 + math.sin(a) * 1.15), .015, seg=6, mat=GILT)
    F = halfmoon(1.2, 1.3, Z0)
    p.slab(F, H - .04, H - .002, mat=M['felt']('#b89870'))
    top(p, F, 'felt_bj', H, (-1.2, Z0, 1.2, Z0 + 1.3))
    p.sweep(loop3(halfmoon(1.22, 1.32, Z0 + .02, 40), H - .01), [(-.07, -.05), (-.08, 0), (-.06, .04), (0, .06), (.06, .04), (.08, 0), (.07, -.05)], mat=PAD)
    p.box((0, H - .025, Z0 + .015), (2.58, .06, .05), .01, mat=WOOD)
    # chip tray
    p.box((0, H + .005, Z0 + .2), (.8, .03, .3), .008, mat=M['steel'])
    rng = random.Random(4)
    for i in range(10):
        x = -.34 + i * .0755; L = .12 + rng.random() * .12
        with p.at(x, H + .025, Z0 + .08, rx=PI / 2): pile(p, (0, 0, 0), i % 6, int(L / .0036), .024, n=10)
    # shoe, discard holder, limit sign
    with p.at(.75, H, Z0 + .22, ry=-.5):
        p.side([(-.15, 0), (.15, 0), (.15, .02), (-.05, .12), (-.15, .12)], -.06, .06, bev=.008, mat=M['gloss']('#141414'))
        with p.at(0, .075, .05, rx=-PI / 2 + .46): pcard(p, (0, 0, 0), 0, rotY(PI))
    with p.at(-.75, H, Z0 + .2, ry=.4):
        p.box((0, .005, 0), (.09, .01, .12), .003, mat=M['gloss']('#8a1a1a')); p.box((0, .06, -.055), (.09, .12, .01), .003, mat=M['gloss']('#8a1a1a'))
        p.box((0, .03, 0), (.064, .04, .089), .001, mat=M['paper']); pcard(p, (0, .051, 0), 2, rotX(PI / 2))
    with p.at(1.0, H, Z0 + .12, ry=-.3):
        p.box((0, .05, 0), (.14, .1, .02), .005, mat=GILT); p.box((0, .05, .011), (.11, .07, .002), 0, mat=lamp('#c02020', SCREEN))
    # a few bets in play
    for i, a in enumerate((.55 + 1 * (PI - 1.1) / 4, PI / 2, .55 + 3 * (PI - 1.1) / 4)):
        x, z = math.cos(a) * .98, Z0 + math.sin(a) * 1.04
        pile(p, (x, H, z), i * 2, 5 + i * 3)
        for j in range(2): pcard(p, (x * .82 + j * .03, H + .002 + j * .001, Z0 + (z - Z0) * .82), i * 2 + j, rotY(PI / 2 - a + j * .2) @ rotX(-PI / 2))
    for j in range(2): pcard(p, (j * .07 - .03, H + .002, Z0 + .45), 5 + j, rotX(-PI / 2 if j else PI / 2))


@model(ao=.5)
def craps_table(m):
    """Long axis along Z, as on the casino floor."""
    p = m.part(); w, d = 1.8, 4.0; H = .8
    p.slab(rr(w - .6, d - .8, .3, 5), 0, .56, bev=.02, mat=WOOD)
    p.slab(rr(w - .66, d - .86, .28, 5), 0, .08, mat=M['black'])
    p.slab(rr(w - .1, d - .1, .4, 6), .55, H - .01, bev=.02, mat=WOOD)
    rail(p, rr(w - .1, d - .1, .4, 6), .6, .015, GILT)
    rail(p, rr(w - .4, d - .6, .35, 6), .18, .02, GILT, 8)
    for s in (1, -1):
        for z in (-1.2, 0, 1.2): p.cyl((s * .58, .18, z), (s * .7, .18, z), .015, seg=6, mat=GILT)
    F = rr(1.6, 3.8, .35, 6)
    top(p, F, 'felt_craps', H, (-.8, -1.9, .8, 1.9), swap=True)
    # walls and chip rail
    W_ = rr(1.62, 3.82, .36, 6)
    G = np.array([loop3(W_, H - .01), loop3(W_, .97)]); p.grid(G, out=lambda q: -q * [1, 0, 1], wrap=True, mat=M['rubber']('#1e1e1e'))
    O = rr(1.72, 3.92, .41, 6)
    G = np.array([loop3(O, H - .02), loop3(O, .97)]); p.grid(G, out=lambda q: q * [1, 0, 1], wrap=True, mat=WOOD)
    band(p, rr(1.66, 3.86, .38, 6), [(-.06, .96), (-.07, .99), (-.05, 1.0), (-.03, .985), (.03, .985), (.05, 1.0), (.08, .99), (.08, .96), (-.06, .96)], M['varnish']('#5a2e1a'))
    rng = random.Random(6)
    for i in range(18): pile(p, (-.62 + (i % 3) * .048, H, -.3 + (i // 3) * .05), i % 6, rng.randint(8, 20), .022, n=10)
    for i in range(14): pile(p, (rng.uniform(-.4, .55), H, rng.choice((-1, 1)) * rng.uniform(.7, 1.6)), i % 6, rng.randint(2, 8), .022, n=10)
    die(p, (.2, H + .012, 1.3), .024, rotY(.5)); die(p, (.27, H + .012, 1.36), .024, rotY(1.3) @ rotX(PI / 2))
    with p.at(.3, H, -.75): p.lathe([(0, 0), (.04, 0), (.04, .012), (0, .012)], 16, mat=M['gloss']('#f0f0f0'))
    # stick
    p.tube([(.75, 1.02, .1), (.3, H + .02, .5), (.0, H + .015, .75)], .008, 5, mat=M['wood']('#a87a48'))
    p.tube([(.0, H + .015, .75), (-.08, H + .015, .85), (-.05, H + .015, .93), (.03, H + .015, .92)], .008, 5, smooth=3, mat=M['wood']('#a87a48'))


# ------------------------------------------------------------------ furniture
@model(ao=.5)
def piano(m):
    """Grand piano, keyboard toward +Z."""
    p = m.part(); lac = Mat('#0c0c0e', .12, 0, 'none', 5)
    w = 1.5; zf, zb = .72, -1.0
    # outline in (x, z): straight bass side at -X
    curve_ = spline([(w / 2, zf), (w / 2, .35), (.5, -.05), (.2, -.4), (.08, -.75), (-.2, zb), (-.55, zb + .02), (-w / 2, zb + .25), (-w / 2, -.3)], 5)
    O = np.vstack([curve_, [(-w / 2, zf)]]); O = ccw(O)
    y0, y1 = .64, .96
    Inn = inset(O, .05)
    p.slab(O, y0, y0 + .04, bev=.01, mat=lac)
    G = np.array([loop3(O, y0 + .02), loop3(O, y1)]); p.grid(G, out=lambda q: q - [-.1, .8, -.1], wrap=True, mat=lac)
    G = np.array([loop3(Inn, y0 + .1), loop3(Inn, y1)]); p.grid(G, out=lambda q: -(q - [-.1, .8, -.1]), wrap=True, mat=lac)
    G = np.array([loop3(O, y1), loop3(Inn, y1)]); p.grid(G, out=(0, 1, 0), wrap=True, mat=lac)
    # soundboard, plate and strings
    p.slab(Inn, y0 + .1, y0 + .14, mat=M['wood']('#c89a60', r=.4))
    p.slab(inset(O, .09), y0 + .14, y0 + .16, mat=M['gold']('#b89048', r=.4, m=.8))
    for i in range(40):
        u = i / 39; x = lerp(-.62, .62, u); L = lerp(1.45, .35, u ** .8)
        p.box((x, y0 + .17, zf - .15 - L / 2), (.012, .004, L), 0, mat=M['copper'] if i < 10 else M['steel'])
    for i in range(4):
        x = lerp(-.5, .5, i / 3); p.beam((x, y0 + .18, zf - .1), (x - .1, y0 + .18, zf - .1 - lerp(1.4, .5, i / 3)), .03, .03, .005, mat=M['gold']('#b89048', r=.4, m=.8))
    # keybed and keys
    p.box((0, .68, zf + .13), (w, .08, .28), .01, mat=lac)
    for s in (1, -1): p.box((s * (w / 2 - .06), .75, zf + .13), (.12, .1, .28), .015, 2, mat=lac)
    p.box((0, .73, zf + .17), (1.24, .025, .16), .002, mat=M['ceramic']('#f2eee2', r=.25))
    label(p, 'keys_piano', (0, .7435, zf + .17), 1.24, .16, (0, 1, 0), (0, 0, -1), .25)
    kw = 1.24 / 52
    for i in range(51):
        if i % 7 in (0, 2, 3, 5, 6): p.box((-.62 + (i + 1) * kw, .75, zf + .14), (kw * .55, .014, .1), 0, mat=lac)
    p.box((0, .8, zf + .06), (1.26, .12, .06), .01, mat=lac)
    p.box((0, .745, zf + .09), (1.24, .006, .01), 0, mat=M['felt']('#8a1018'))
    # front flap and music desk
    p.box((0, y1 + .01, zf - .14), (w, .02, .3), .006, mat=lac)
    with p.at(0, y1 + .02, zf - .2, rx=-.25):
        p.box((0, .15, 0), (.8, .3, .015), .005, mat=lac); p.box((0, .01, .03), (.8, .02, .06), .005, mat=lac)
        for s in (1, -1): label(p, 'sheet', (s * .11, .16, .009), .21, .27, rough=.8)
    # lid, hinged on the bass side
    lidO = ccw(np.vstack([[(w / 2, zf - .29)], [q for q in curve_ if q[1] < zf - .29], [(-w / 2, zf - .29)]]))
    lid = m.part('lid', (-w / 2, y1, 0), hinge=[0, 0, 1], angle=.6, rest=.6)
    lid.slab(lidO, y1, y1 + .022, bev=.006, mat=lac)
    prop = m.part('stick', (.55, y1, .3), stick=1)
    prop.cyl((.55, y1, .3), (.55, y1 + 1, .3), .012, seg=6, mat=lac)
    # legs and lyre
    for x, z in ((-.62, zf + .05), (.62, zf + .05), (-.35, zb + .2)):
        with p.at(x, 0, z):
            p.lathe([(.03, .06), (.04, .1), (.035, .15), (.06, .55), (.07, .58), (.07, y0)], 4, a0=PI / 4, sharp=30, mat=lac)
            p.cyl((-.02, .03, 0), (.02, .03, 0), .03, seg=10, mat=GILT)
    for s in (1, -1): p.beam((s * .08, .12, zf - .15), (s * .1, y0, zf - .15), .03, .04, mat=lac)
    p.box((0, .1, zf - .15), (.28, .06, .1), .01, mat=lac)
    for i in (-1, 0, 1): p.box((i * .07, .08, zf - .06), (.03, .012, .1), .004, mat=GILT)


@model(ao=.2)
def luggage(m):
    p = m.part(); col = '#34485e'
    suitcase(p, (0, .36, 0), (.46, .62, .27), col)
    for s in (1, -1):
        for f in (1, -1):
            p.cyl((s * .17 - .012, .03, f * .08), (s * .17 + .012, .03, f * .08), .03, seg=10, mat=M['rubber'])
        p.cyl((s * .09, .6, -.1), (s * .09, .7, -.1), .01, seg=6, mat=M['alu'])
    p.box((0, .705, -.1), (.22, .03, .035), .01, mat=M['black'])


@model(ao=.2)
def luggage_flat(m):
    """The same case lying open for packing."""
    p = m.part(); sh = M['plastic']('#34485e', r=.38); w, d, h = .6, .4, .11
    p.box((0, h / 2, 0), (w, h, d), .025, 2, mat=sh)
    p.box((0, h - .004, 0), (w - .03, .012, d - .03), .004, mat=M['cloth']('#8a8478'))
    for i, (x, z, c) in enumerate(((-.14, -.08, '#c8d4e0'), (-.14, .09, '#e8e0d0'), (.13, 0, '#6a5a48'), (.14, .1, '#8a3a34'))):
        soft(p, (x, h + .015 + (i == 3) * .02, z), (.24, .04, .16 if i != 2 else .3), .4, 6, mat=M['knit'](c))
    p.tube([(-.07, h / 2, d / 2 - .01), (-.06, h / 2, d / 2 + .03), (.06, h / 2, d / 2 + .03), (.07, h / 2, d / 2 - .01)], .011, 6, smooth=3, mat=M['leather']('#1e1a18'))
    lid = m.part('lid', (0, h, -d / 2), hinge=[-1, 0, 0], angle=1.75, rest=1.75)
    lid.box((0, h + .04, 0), (w, .08, d), .025, 2, mat=sh)
    lid.box((0, h + .002, 0), (w - .04, .008, d - .04), .003, mat=M['cloth']('#8a8478'))
    for z in (-.1, 0, .1): lid.box((0, h + .08, z), (.45, .01, .03), .004, mat=sh)


@model(ao=.3)
def wedding_chair(m):
    p = m.part(); g = M['paint']('#d8c090', r=.35, m=.3, w=2); s = .2
    for sx in (1, -1):
        p.cyl((sx * s, 0, s), (sx * s, .45, s), .014, .018, 8, mat=g)
        p.tube([(sx * s, 0, -s - .03), (sx * s, .45, -s), (sx * s, .9, -s - .05)], [.014, .018, .015], 8, smooth=4, mat=g)
        p.ball((sx * s, .91, -s - .05), .02, 8, mat=g)
        p.cyl((sx * s, .18, s), (sx * s, .18, -s - .015), .009, seg=6, mat=g)
        for y in (.1, .3): p.ball((sx * s, y, s), .02, 8, mat=g)
    for z in (s, -s): p.cyl((-s, .43, z), (s, .43, z), .015, seg=6, mat=g); p.cyl((-s, .22, z), (s, .22, z), .009, seg=6, mat=g)
    for sx in (1, -1): p.cyl((sx * s, .43, -s), (sx * s, .43, s), .015, seg=6, mat=g)
    for y in (.58, .72, .87):
        z = -s - .05 * (y - .45) / .45; p.cyl((-s, y, z), (s, y, z), .012, seg=6, mat=g)
    for i in range(5):
        x = -.13 + i * .065; p.cyl((x, .58, -s - .015), (x, .87, -s - .047), .007, seg=5, mat=g)
    soft(p, (0, .465, 0), (.42, .05, .42), .3, 8, mat=M['cloth']('#f2eee6'))
    # sash and bow
    ch = M['cloth']('#e8c8c0', r=.6)
    p.box((0, .72, -s - .03), (.44, .09, .05), .02, mat=ch)
    for sx in (1, -1):
        with p.at(sx * .07, .72, -s - .07, rz=sx * .3): soft(p, (0, 0, 0), (.13, .08, .03), .6, 6, mat=ch)
        with p.at(sx * .05, .55, -s - .07, rz=sx * .15): p.box((0, 0, 0), (.06, .32, .006), .002, mat=ch)
    p.ball((0, .72, -s - .075), .025, 8, mat=ch)


@model(ao=.4)
def table_round(m):
    p = m.part(); r, h = .8, .76
    n, k = 80, 8; a = np.linspace(0, 2 * PI, n, endpoint=False)
    rows = [(0, h), (.4, h), (r - .03, h), (r, h - .01), (r + .01, h - .04)] + [(r + .01 + .05 * t, h - .04 - t * (h - .06)) for t in np.linspace(.1, 1, k)]
    G = []
    for i, (rad, y) in enumerate(rows):
        t = clamp((h - .04 - y) / (h - .06))
        f = (np.sin(a * 16) * .6 + np.sin(a * 27 + 1) * .4) * .025 * t ** .8
        G.append(np.c_[(rad + f) * np.cos(a), np.full(n, y) + .01 * np.sin(a * 16) * t, (rad + f) * np.sin(a)])
    p.grid(np.array(G), out=lambda q: q - [0, .3, 0], wrap=True, mat=M['cloth']('#f4f0e8'))
    # centrepiece and place settings
    with p.at(0, h, 0):
        p.lathe([(0, 0), (.2, 0), (.2, .006), (0, .006)], 24, mat=M['chrome'](r=.15))
        vessel(p, [(.05, .006), (.07, .08), (.05, .18), (.06, .22)], .004, 16, mat=GLASS)
        bq = Part(); bq.q = .5; I.bouquet(bq)
        with p.at(0, .2, 0, sc=1.3): p.merge(bq)
        for i in range(3):
            b = i * 2.1 + .3; c = V(.15 * math.cos(b), .006, .15 * math.sin(b))
            p.cyl(c, c + [0, .05, 0], .025, seg=10, mat=M['ceramic']('#f0e8d8')); p.ball(c + [0, .062, 0], (.006, .012, .006), 6, mat=lamp('#ffb050'))
    for i in range(8):
        b = i / 8 * 2 * PI
        with p.at(0, h, 0, ry=b):
            with p.at(0, 0, .62):
                p.lathe([(0, 0), (.15, 0), (.16, .01), (.15, .012), (0, .008)], 20, mat=GILT)
                p.lathe([(0, .008), (.08, .008), (.12, .022), (.115, .024), (.07, .014), (0, .014)], 18, mat=M['ceramic'])
                with p.at(0, .03, 0, ry=.6): soft(p, (0, 0, 0), (.1, .03, .1), .4, 4, mat=M['cloth']('#c8a878'))
            for s in (1, -1): p.box((s * .19, .003, .62), (.015, .004, .18), 0, mat=M['chrome'])
            with p.at(.14, 0, .45):
                p.lathe([(0, 0), (.035, 0), (.005, .01), (.005, .09), (.035, .13), (.03, .2)], 10, mat=GLASS)


# ------------------------------------------------------------------ for the baby
def shell(p, prof, w, depth, mat, inner, n=16):
    """A padded bucket: prof is the (z, y) line of the seat from front lip to head top."""
    P = spline(prof, 4); T = nrm(np.gradient(P, axis=0)); N = np.c_[-T[:, 1], T[:, 0]]
    if (N[len(N) // 2] @ [.3, 1]).sum() < 0: N = -N
    u = np.linspace(0, 1, len(P))
    def grid(off):
        G = []
        for i, (c, nn) in enumerate(zip(P, N)):
            ww = w(u[i]) if callable(w) else w; dd = depth(u[i]) if callable(depth) else depth
            row = []
            for s in np.linspace(-1, 1, n):
                a = abs(s); x = s * ww; lift = dd * ss(.55, 1, a) ** 1.3
                q = c + nn * (lift - off); row.append((x * (1 + off * 3), q[1], q[0]))
            G.append(row)
        return np.array(G)
    A, B = grid(0), grid(.035)
    mid = V(0, P[:, 1].mean() + .15, P[:, 0].mean() + .15)
    p.grid(A, out=lambda q: mid - q, mat=inner); p.grid(B, out=lambda q: q - mid, mat=mat)
    for e in (0, -1):
        p.tube(A[:, e] * .5 + B[:, e] * .5, .022, 6, mat=inner)
        p.tube((A[e] + B[e]) / 2, .022, 6, mat=inner)
    return P, N


@model(ao=.2)
def car_seat(m):
    """Infant carrier. The baby sits with his base at (0, .12, .02)."""
    p = m.part(); sh = M['plastic']('#3a3e46'); pad = M['cloth']('#7f93a8'); trim = M['cloth']('#c8d2dc')
    prof = [(.3, .17), (.2, .14), (.05, .115), (-.06, .13), (-.11, .24), (-.16, .4), (-.21, .57)]
    shell(p, prof, lambda u: .17 + .04 * math.sin(u * PI), lambda u: .06 + .1 * math.sin(min(1, u * 1.2) * PI) ** .7, sh, pad)
    # rocker base
    for s in (1, -1):
        arc = [(z, .5 * (z - .02) ** 2) for z in np.linspace(-.25, .28, 10)]
        p.side(arc + [(.25, .12), (.0, .1), (-.12, .16), (-.2, .3)], s * .13 - .015, s * .13 + .015, bev=.005, mat=sh)
    p.box((0, .07, .02), (.26, .03, .3), .01, mat=sh)
    # head cushion
    with p.at(0, .46, -.165, rx=-.3): soft(p, (0, 0, .01), (.24, .16, .04), .5, 8, mat=trim)
    # carry handle swung back
    pts = [(.235 * math.cos(a), .24 + .1 * math.sin(a), -.02 - .3 * math.sin(a)) for a in np.linspace(0, PI, 17)]
    p.tube(pts, .016, 8, mat=sh); p.tube(pts[6:11], .022, 8, mat=M['rubber'])
    for s in (1, -1): xcyl(p, [(0, -.015), (.04, -.015), (.04, .015), (0, .015)], 14, (s * .225, .24, -.02), mat=sh)
    # canopy folded behind the head
    a = np.linspace(0, PI, 15); G = []
    for t in np.linspace(0, 1, 6):
        el = lerp(1.75, 2.5, t); G.append([(.23 * math.cos(b), .3 + .32 * math.sin(b) * math.sin(el), -.05 + .3 * math.sin(b) * math.cos(el)) for b in a])
    p.grid(np.array(G), out=lambda q: q - [0, .3, -.05], both=True, mat=M['cloth']('#5a6e86'))
    # harness
    hs = m.part('harness', (0, 0, 0), harness=1)
    belt = M['cloth']('#2a2c30')
    for s in (1, -1):
        strap(hs, [(s * .06, .37, -.13), (s * .065, .385, -.03), (s * .06, .33, .07), (s * .045, .25, .125), (s * .02, .19, .15)], .028, .006, up=(0, .3, 1))
        strap(hs, [(s * .16, .16, .0), (s * .13, .2, .1), (s * .03, .19, .15)], .028, .006, up=(0, .5, 1))
    hs.box((0, .19, .155), (.055, .045, .02), .008, mat=M['plastic']('#c8c8c8')); hs.box((0, .19, .166), (.025, .02, .005), .002, mat=M['plastic']('#c02020'))
    hs.box((0, .29, .105), (.11, .022, .015), .005, mat=M['plastic']('#c8c8c8'))


@model(ao=.3)
def stroller(m):
    """The baby sits with his base at (0, .45, 0)."""
    p = m.part(); fr = M['alu']('#b0b4b8'); cl = M['cloth']('#4a6a5a'); pad = M['cloth']('#d8d0c0')
    for i, (x, z, r) in enumerate(((.24, .3, .08), (-.24, .3, .08), (.25, -.28, .11), (-.25, -.28, .11))):
        q = m.part(f'wheel{i}', (x, r, z), wheel=r)
        ring(q, (x, r, z), r - .015, .016, 'x', 20, 6, mat=M['rubber'])
        xcyl(q, [(0, -.02), (.025, -.02), (.025, .02), (0, .02)], 10, (x, r, z), mat=fr)
        for j in range(5):
            a = j / 5 * 2 * PI; q.cyl((x, r, z), (x, r + (r - .02) * math.cos(a), z + (r - .02) * math.sin(a)), .006, seg=4, mat=fr)
    for s in (1, -1):
        x = s * .21
        p.tube([(x, .08, .3), (x, .4, .1), (x, .62, -.05), (x, 1.0, -.4)], .013, 8, smooth=3, mat=fr)
        p.tube([(x, .11, -.28), (x, .35, -.15), (x, .55, .0)], .013, 8, smooth=3, mat=fr)
        p.cyl((x, .2, .22), (x, .2, -.24), .01, seg=6, mat=fr)
        xcyl(p, [(0, -.02), (.035, -.02), (.035, .02), (0, .02)], 12, (x, .56, -.01), mat=M['black'])
    p.cyl((-.25, .11, -.28), (.25, .11, -.28), .01, seg=6, mat=fr)
    p.tube(fillet([(-.21, 1.0, -.4), (-.18, 1.04, -.43), (.18, 1.04, -.43), (.21, 1.0, -.4)], .04, 3, False), .018, 8, mat=M['rubber'])
    p.box((0, .25, 0), (.36, .1, .4), .03, 2, mat=M['cloth']('#2a2a2c'))
    prof = [(.3, .36), (.22, .44), (.05, .445), (-.08, .46), (-.14, .58), (-.2, .76), (-.25, .92)]
    shell(p, prof, .18, lambda u: .03 + .09 * ss(.1, .5, u), cl, pad)
    p.tube([(-.2, .58, .0), (-.17, .64, .2), (0, .65, .25), (.17, .64, .2), (.2, .58, .0)], .018, 8, smooth=4, mat=M['leather']('#6a4a30'))
    a = np.linspace(0, PI, 17); G = []
    for t in np.linspace(0, 1, 8):
        el = lerp(1.2, 2.7, t); G.append([(.22 * math.cos(b), .72 + .36 * math.sin(b) * math.sin(el), -.12 + .3 * math.sin(b) * math.cos(el)) for b in a])
    G = np.array(G); p.grid(G, out=lambda q: q - [0, .72, -.12], both=True, mat=cl)
    p.tube(G[0], .01, 5, mat=pad)


@model(ao=.3)
def high_chair(m):
    """The baby sits with his base at (0, .55, 0)."""
    p = m.part(); wd = M['wood']('#c8a078', r=.5); wh = M['plastic']('#f0eee8', r=.35); pad = M['cloth']('#a8c8b8')
    for sx in (1, -1):
        for sz in (1, -1):
            p.cyl((sx * .23, 0, sz * .25), (sx * .14, .52, sz * .13), .016, .02, 8, mat=wd)
            p.ball((sx * .23, .012, sz * .25), .02, 8, mat=M['rubber'])
        p.cyl((sx * .2, .2, .2), (sx * .2, .2, -.2), .01, seg=6, mat=wd)
    p.cyl((-.2, .2, -.2), (.2, .2, -.2), .01, seg=6, mat=wd)
    p.box((0, .36, .24), (.3, .02, .1), .008, mat=wd)
    for sx in (1, -1): p.cyl((sx * .12, .36, .22), (sx * .13, .52, .12), .01, seg=6, mat=wd)
    prof = [(.2, .53), (.1, .545), (-.06, .55), (-.12, .62), (-.15, .8), (-.17, .98)]
    shell(p, prof, .17, lambda u: .05 + .1 * math.sin(u * PI) ** .6, wh, pad)
    for s in (1, -1): p.box((s * .19, .7, .08), (.04, .03, .3), .012, mat=wh)
    tr = m.part('tray', (0, .72, .22))
    tr.slab(rr(.5, .28, .1, 5, 0, .24), .72, .74, bev=.008, mat=wh)
    band(tr, rr(.5, .28, .1, 5, 0, .24), [(-.01, .735), (-.008, .76), (.004, .76), (.004, .735)], wh)
