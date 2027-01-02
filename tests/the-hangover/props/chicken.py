"""The chicken: a white hen rebuilt from Microsoft Rocketbox "Bird_Chicken_White_01" (MIT). The mesh is
smoothed, the plumage whitened, and a fuller comb, wattles, tail feathers and spread wings are added.
blender -b --python chicken.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sculpt import *
from PIL import Image
import bpy

URL = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animals/Bird_Chicken_White_01/'
BONES = [('body', 'Spine', 'root'), ('neck', 'Neck', 'body'), ('neck1', 'Neck1', 'neck'), ('neck2', 'Neck2', 'neck1'), ('head', 'Head', 'neck2'),
         ('jaw', 'Mouth', 'head'), ('tail', 'Tail', 'body')]
ALIAS = {'Pelvis': 'body', 'L Clavicle': 'body', 'R Clavicle': 'body'}
for S in 'LR':
    BONES += [('thigh' + S, f'{S} Thigh', 'body'), ('shin' + S, f'{S} Calf', 'thigh' + S), ('shank' + S, f'{S} Foot', 'shin' + S), ('toe' + S, f'{S} Toe0', 'shank' + S)]
    ALIAS[f'{S} Toe1'] = 'toe' + S
    for b in ('UpperArm', 'Forearm', 'Hand', 'Finger0'): ALIAS[f'{S} {b}'] = 'body'
WHITE = rgb('#eeebe4'); RED = rgb('#c8202a')
# free corner of the texture used for added feathers
PATCH = (.02, .02, .16, .30)


def load():
    bl_clear()
    bpy.ops.import_scene.fbx(filepath=fetch(URL + 'Export/Bird_Chicken_White_01.fbx', 'rb/Bird_Chicken_White_01.fbx'))
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ob = next(o for o in bpy.data.objects if o.type == 'MESH')
    J = {b.name.split(' ', 1)[1]: to_g(np.array(arm.matrix_world @ b.head_local)) for b in arm.data.bones}
    for m in list(ob.modifiers): ob.modifiers.remove(m)
    m = ob.modifiers.new('s', 'SUBSURF'); m.levels = 1; m.uv_smooth = 'PRESERVE_BOUNDARIES'
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = .55
    bl_apply(ob); me = ob.data; me.calc_loop_triangles()
    v, t = bl_get(ob)
    names = {src: n for n, src, _ in BONES}; names.update(ALIAS)
    order = [n for n, _, _ in BONES]
    W = np.zeros((len(v), len(order))); gi = {g.index: order.index(names[g.name.split(' ', 1)[1]]) for g in ob.vertex_groups}
    for vt in me.vertices:
        for g in vt.groups: W[vt.index, gi[g.group]] += g.weight
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    li = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', li)
    U = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', U); U = U.reshape(-1, 2)
    return v, t, U[li].reshape(-1, 3, 2).astype(float), W, J


def tex(k): return np.asarray(Image.open(fetch(URL + f'Textures/chicken_white_{k}.tga', f'rb/chicken_white_{k}.tga')).convert('RGB'), float) / 255


def feather(o, d, side, L, w, bend=0., n=5, m=3):
    """A single feather card. Returns grid (n, m, 3) and uv in 0..1."""
    o, d, side = V(o), nrm(d), nrm(side); up = nrm(np.cross(d, side))
    u = np.linspace(0, 1, n)[:, None]; s = np.linspace(-1, 1, m)[None]
    prof = np.sin(np.clip(u * .92 + .08, 0, 1) * PI) ** .6 * (1 - .25 * u) + .05
    G = o + d * (u * L)[..., None] + side * (s * w * prof)[..., None] + up * (bend * u * u * L - .25 * w * np.abs(s) * prof)[..., None]
    return G, np.stack([s * .5 + .5 + 0 * u, u + 0 * s], -1)


def build():
    v, t, TU, W0, J = load()
    off = V(0, -v[:, 1].min(), 0); v = v + off; J = {k: p + off for k, p in J.items()}
    rig = Rig(); rig.add('root', None, (0, 0, 0))
    for n, src, par in BONES: rig.add(n, par, J[src] if n != 'body' else J['Pelvis'])
    for sg, S in ((1, 'L'), (-1, 'R')):
        sh = V(sg * .05, .255, .045); rig.add('wing' + S, 'body', sh); rig.add('wingtip' + S, 'wing' + S, sh + [sg * .12, 0, .01])
    W = np.zeros((len(v), len(rig.names))); W[:, 1:1 + W0.shape[1]] = W0
    wi = lambda *ns: sum(W[:, rig.i(n)] for n in ns)

    col, bump, spec = tex('color'), tex('bump'), tex('specular')
    S_ = col.shape[0]
    key = np.c_[t.ravel(), np.round(TU.reshape(-1, 2) * 8192)].astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    src = t.ravel()[first]; T = inv.reshape(-1, 3); uv = TU.reshape(-1, 2)[first].copy(); uv[:, 1] = 1 - uv[:, 1]

    # ---- repaint: clean white plumage, red face, yellow legs and beak
    legs = wi('shankL', 'shankR', 'toeL', 'toeR'); head = wi('head', 'jaw')
    R, hit = raster(uv, T, np.c_[v, legs, head, wi('shinL', 'shinR')][src], S_)
    P = R[..., :3]; legm = ss(.3, .7, R[..., 3]); headm = ss(.2, .6, R[..., 4])
    L = col @ [.3, .59, .11]
    red = ss(.12, .25, col[..., 0] - col[..., 1]) * headm
    red = ndimage.gaussian_filter(red, 1.2)
    # keep the eyes and the beak
    yy, xx = np.mgrid[0:S_, 0:S_] / S_
    eye = np.zeros_like(L)
    for ex in (342 / 1024, 682 / 1024): eye = np.maximum(eye, 1 - ss(.009, .014, np.hypot(xx - ex, yy - 115 / 1024)))
    beak = ss(.192, .2, P[..., 2]) * headm
    beak = np.maximum(beak, ((np.abs(xx - .5) < .07) & (yy > .7) & (yy < .94)).astype(float))
    low = ndimage.gaussian_filter(L, 24); fine = L - ndimage.gaussian_filter(L, 6)
    tone = np.clip(.95 + np.clip(L - low, -.08, .1) * .5 + fine * .6 + (low - .45) * .15, .78, 1.05)
    out = WHITE * tone[..., None]
    out = mixc(out, np.clip(col * [1.25, .7, .7], 0, 1), red)
    out = mixc(out, col * 1.1, eye)
    legc = rgb('#d9a441') * np.clip(.55 + L * 1.6, .5, 1.2)[..., None]
    out = mixc(out, legc, np.maximum(legm, beak * (1 - red)))
    out = dilate(out, hit)
    rough = .72 - .3 * np.clip(spec.mean(-1), 0, 1) * .6; rough = rough * (1 - red) + .45 * red; rough = rough * (1 - eye) + .1 * eye
    rough = rough * (1 - legm) + .55 * legm
    nm = bump[..., :2] * 2 - 1; nm[..., 1] *= -1   # OpenGL green up -> image space
    nm = nm * .8 + normal_from_height(fine, 6) * (1 - legm[..., None])
    # feather patch
    x0, y0, x1, y1 = [int(q * S_) for q in PATCH]
    fu, fv = np.meshgrid(np.linspace(-1, 1, x1 - x0), np.linspace(0, 1, y1 - y0))
    barb = np.sin((fv * 60 - np.abs(fu) * 14)) * .5 + .5; shaft = np.exp(-(fu / .06) ** 2)
    ft = .9 + .1 * fv + .03 * barb + .06 * shaft - .08 * np.abs(fu) ** 3
    out[y0:y1, x0:x1] = WHITE * ft[..., None]; rough[y0:y1, x0:x1] = .7
    nm[y0:y1, x0:x1] = normal_from_height(barb * .4 + shaft * 2, 1.5)
    webp(out, 'chicken.webp', 85)
    half = lambda a: a.reshape(S_ // 2, 2, S_ // 2, 2, *a.shape[2:]).mean((1, 3))
    webp(np.dstack([np.clip(half(nm), -1, 1) * .5 + .5, half(rough)]), 'chicken_n.webp', 80)

    hv = v[head > .6]

    n = vnormals(v, t); tree = bvh(v, t)
    ao = .45 + .55 * smooth(ao_rays(v, n, tree, 16, .08, .002, floor=0.), t, 2)
    body = Body('chicken', rig)
    body.add('coat', v[src], n[src], T, W[src], uv, np.c_[np.ones((len(src), 3)), ao[src]])

    fuv = lambda q: np.stack([PATCH[0] + .005 + q[..., 0] * (PATCH[2] - PATCH[0] - .01), PATCH[1] + .005 + q[..., 1] * (PATCH[3] - PATCH[1] - .01)], -1)

    def cards(lst, Wf, nrmf):
        Vs, Ns, Us, Ts, Ws = [], [], [], [], []; o = 0
        for G, q in lst:
            r, c = G.shape[:2]; g = G.reshape(-1, 3); tt = gridtri(r, c)
            nn = nrmf(g); gn = vnormals(g, tt); gn = np.where((gn * nn).sum(1, keepdims=True) < 0, -gn, gn)
            Vs.append(g); Ns.append(nrm(gn * .5 + nn)); Us.append(fuv(q).reshape(-1, 2)); Ts.append(tt + o); Ws.append(Wf(g)); o += len(g)
        Vs = np.vstack(Vs); body.add('feather', Vs, np.vstack(Ns), np.vstack(Ts), np.vstack(Ws), np.vstack(Us), np.c_[np.ones((len(Vs), 3)), np.full(len(Vs), .9)])

    rng = np.random.default_rng(4)
    # a few tail feathers to break up the outline
    tv = v[wi('tail') > .5]; tb = rig['tail']; tip = tv[np.argmax(np.linalg.norm(tv - tb, axis=1))]; ax = nrm(tip - tb)
    fan = []
    for i in range(7):
        a = (i - 3) / 3; d = nrm(rotX(-.25 + abs(a) * .3) @ ax + [a * .18, 0, 0])
        o = tb + ax * .07 + V(a * .008, 0, 0)
        fan.append(feather(o, d, nrm(np.cross(d, [1, 0, 0])), .1 - abs(a) * .015, .016, 0))
    cards(fan, lambda g: rig.rigid(len(g), 'tail'), lambda g: nrm((g - (tb + [0, -.08, .06])) * [3, 1, 1]))

    # spread wings, modelled open along X
    for sg, S in ((1, 'L'), (-1, 'R')):
        sh, wr = rig['wing' + S], rig['wingtip' + S]; lst = []
        for i in range(9):   # secondaries
            u = i / 8; o = sh + (wr - sh) * u + [0, .002 * (1 - u), .0]
            lst.append(feather(o, (sg * (.1 + .3 * u), -.05, -1), (sg, 0, 0), .12 + .02 * u, .02, .08 * sg))
        for i in range(8):   # primaries
            u = i / 7; a = .35 + u * 1.15; o = wr + [sg * .07 * u, -.001 * i, -.005 * u]
            lst.append(feather(o, (sg * math.sin(a), -.08, -math.cos(a)), (sg * math.cos(a), 0, math.sin(a)), .15 + .05 * math.sin(u * 2.6), .018, .1 * sg))
        for i in range(10):  # coverts
            u = i / 9; o = sh + V(sg * .19 * u, .008, .012 - .01 * u)
            lst.append(feather(o, (sg * (.2 + .8 * u), -.05, -1), (sg, 0, 0), .07, .022, .1 * sg))
        def wf(g, sg=sg, S=S, wr=wr):
            k = ss(wr[0] * sg - .02, wr[0] * sg + .03, g[:, 0] * sg); w = np.zeros((len(g), len(rig.names))); w[:, rig.i('wing' + S)] = 1 - k; w[:, rig.i('wingtip' + S)] = k; return w
        cards(lst, wf, lambda g: np.tile([0, 1., 0], (len(g), 1)))
        arm = Part(); arm.m(Mat(WHITE * .95, .8)); arm.tube([sh - [sg * .02, 0, 0], wr, wr + [sg * .08, -.004, -.01]], [.014, .01, .004], 6, smooth=2)
        body.part('hard', arm, None, wf)

    # comb and wattles
    hp = Part(); hp.m(Mat(RED, .45))
    def top(z):
        h_ = tree.ray_cast((0, .6, z), (0, -1, 0)); return h_[0][1] if h_[0] is not None else None
    zs = np.linspace(.142, .198, 48); ys = np.array([top(z) for z in zs]); ys = ndimage.gaussian_filter1d(ys, 3)
    G = []
    for i, z in enumerate(zs):
        u = i / 47; env_ = math.sin(PI * (.08 + .9 * u)) ** .7
        spike = max(0., math.cos((u * 5 - .5) * 2 * PI)) ** 2
        hgt = (.016 * env_ + .012 * spike * env_) + .002
        yb = ys[i] - .008; th = .004 * (.4 + .6 * env_)
        a = np.linspace(0, 2 * PI, 8, endpoint=False); up = .5 + .5 * np.sin(a)
        G.append(np.c_[th * np.cos(a) * (1 - .6 * up) + .005 * up * up * (1 - u), yb + (hgt + .008) * up, np.full(8, z) - .008 * up * (1 - u)])
    hp.solid(np.array(G))
    wz = .186; h_ = tree.ray_cast((0, .3, wz), (0, 1, 0)); wy = h_[0][1] if h_[0] is not None else J['Mouth'][1] - .01
    for sg in (1, -1):
        with hp.at(sg * .0045, wy - .006, wz - .004, rx=.3): hp.ball((0, 0, 0), (.004, .012, .008), 12)
    body.part('hard', hp, 'head')

    r3 = lambda p: [round(float(x), 3) for x in p]
    body.extra = dict(eye=r3((0, J['Head'][1] + .01, J['Head'][2] + .03)), beak=r3((0, J['Mouth'][1], hv[:, 2].max())))
    body.save('chicken.glb')


if __name__ == '__main__': build()
