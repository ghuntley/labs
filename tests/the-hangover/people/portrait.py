"""Heads with an identity of their own: a GNM head fitted to generated portraits of an invented adult
(fitface.py), wearing the portraits' skin, with real eyes, teeth and lashes, grafted onto a body.
A Portrait offers what head.Head offers, so grooms, hats and bodies work with either."""
import functools, hashlib, json, types
import numpy as np, cv2
from lib import *
from human import *
from mesh import *
import head as HD
import skull as G
import complexion as CX
import emote, anatomy as AN
from complexion import gb, mb, lin, srgb, up

FACES = os.environ.get('FACES', f'{HERE}/faces')


def load_fit(who):
    d = f'{FACES}/{who}'; f = dict(np.load(f'{d}/fit.npz'))
    f['imgs'] = [load(f'{d}/{v[1:]}', None, 'RGB')[:, ::-1].copy() if v.startswith('~') else load(f'{d}/{v}', None, 'RGB') for v in map(str, f['views'])]
    f['key'] = hashlib.sha1(open(f'{d}/fit.npz', 'rb').read()).hexdigest()[:10]
    return f


def iris_colour(f, V, J):
    """The colour of the irises in the frontal portrait."""
    v = CX.View.__new__(CX.View); v.M, v.K = f['M'][0].astype(float), f['K'][0].astype(float); out = []
    for j in (2, 3):
        a = np.linspace(0, 2 * np.pi, 48, endpoint=False); a = a[np.abs(np.sin(a)) < .6]
        for r in (.0032, .0038, .0044):
            P = J[j] + np.stack([np.cos(a) * r, np.sin(a) * r, np.full(len(a), .014)], 1); out.append(CX.look(f['imgs'][0], v.proj(P)[0]))
    return np.median(np.concatenate(out), 0)


@functools.lru_cache(None)
def topology(hi=12000, mid=4200, far=1300):
    """Render topology shared by every fitted head: three levels over one set of vertices."""
    def make():
        H = G.head(); V = H.V; src, uv, T = G.split_uv(G.skinT(), G.skin_uv())
        P = V.copy()
        for c, r, g in ((np.array([0, .265, .12]), .06, 1.8), (H.J[2] + [0, 0, .01], .015, 1.5), (H.J[3] + [0, 0, .01], .015, 1.5), (np.array([0, .232, .13]), .02, 1.4)):
            d = V - c; L = np.linalg.norm(d, axis=1) + 1e-9; P = P + d / L[:, None] * ((g - 1) * r * np.tanh(L / r))[:, None]
        lock = np.zeros(H.n, bool)
        for sg in (1, -1): lock[np.concatenate(G.margins(sg))] = True
        lock[np.concatenate(G.mouth_loop())] = True
        N = vnorm(V, G.skinT())
        A = np.c_[uv, N[src] * .3]; w = [.5, .5, .3, .3, .3]
        a = simplify(P[src], T, hi, A, w, lock[src], .05)
        b = simplify(P[src], a, mid, A, w, lock[src], .1)
        c = simplify(P[src], b, far, A, w, None, .3)
        return src, uv, a, b, c
    return G.cached(f'topo1_{hi}_{mid}_{far}', make)


@functools.lru_cache(None)
def mouth_topology(hi=2200, mid=700):
    def make():
        H = G.head(); T, uv = AN.mouth_mesh(); V = H.V
        keep = (V[T][:, :, 2] > .078).all(1); src, u, t = G.split_uv(T[keep], uv[keep])
        lost = np.zeros(H.n, bool); lost[AN.lost_tooth()] = True
        # the tooth that can vanish keeps its own vertices
        lt = lost[src[t]].sum(1) >= 2
        own, ot = sub(t[lt]); ot = ot + len(src); rest = t[~lt]
        a = np.concatenate([simplify(V[src], rest, hi - lt.sum(), u, [.3, .3], None, .1), ot])
        b = np.concatenate([simplify(V[src], rest, mid - lt.sum(), u, [.3, .3], None, .3, ['Permissive']), ot])
        return np.r_[src, src[own]], np.r_[u, u[own]], a, b, np.r_[np.zeros(len(src)), np.ones(len(own))]
    return G.cached(f'mtopo2_{hi}_{mid}', make)


class Portrait(HD.Head):
    def __init__(s, b, name, who, sex='male', seed=0, res=2048, scale=1., lift=0., fwd=0., adj=None, gain=1., keep=.5, lid=(0, 0), form_=None,
                 tone=None, amt=.6, sat=1., expo=1., delight=.8, eye=None, eye2=None, red=0., lash=1., donor=None, haircol=None, quick=False, lod=None, views=None, side=1., **kw):
        s.b, s.B, s.name, s.who, s.sex, s.seed = b, b.B, name, who, sex, seed
        s.hero, s.tier, s.quick, s.N = True, 0, quick, res; s.used = ['gnm']; s.meta = {}; s.parts, s.cards = [], []; s.opt = kw
        s.S = types.SimpleNamespace(female=sex == 'female', child=False); s.mirror = False; s.lod = lod or (12000, 4200, 1300)
        H = s.H = G.head(); f = s.f = load_fit(who)
        c = f['identity'].astype(float); c[170:] *= .3
        if gain != 1: m = G.mean_identity(0. if sex == 'female' else 1.); c = m + (c - m) * gain
        if kw.get('fem'): c = c + (G.mean_identity(0.) - G.mean_identity(1.)) * kw['fem']
        c = G.adjust(c, **(adj or {}))
        typ = G.adjust(G.mean_identity(0. if sex == 'female' else 1., kw.get('eth', (0, 0, 1, 0))), **(adj or {}))
        V = H.V + G.calm(H.ident(c), H.ident(typ)) + H.delta(f['expression'][0]) * keep * (1 - G.unseen()[:, None]) + AN.tidy_teeth(); J = H.joints(c)
        if kw.get('rest'): V = V + G.ease(G.xr().xr(kw['rest']), 4, emote.soft())
        V[H.g('upper_teeth_and_gums')] += [0, -.0015, .0008]   # the front teeth show when speaking
        V[H.g('eyes')] = (H.V + H.ident(c))[H.g('eyes')]
        V = emote.settle(V, J, AN.IRIS, kw.get('settle', 1.))
        if any(lid): V = emote.lids(V, J, *lid)
        # the rig mirrors one eye onto the other
        e = np.array([(J[2, 0] - J[3, 0]) / 2, (J[2, 1] + J[3, 1]) / 2, (J[2, 2] + J[3, 2]) / 2])
        for sg, j in ((1, 2), (-1, 3)):
            d = e * [sg, 1, 1] - J[j]; w = ss(.03, .016, np.linalg.norm(V - J[j], axis=1)) * (H.g('skin') | H.g('eyes')); V = V + d * w[:, None]; J[j] = e * [sg, 1, 1]
        o = e * [0, 1, 1]
        if form_:
            D = HD.form(V - o, 1., **form_); D = G.ease(D, 6)
            for comp in ('upper_teeth_and_gums', 'lower_teeth_and_gums', 'tongue'): D[H.g(comp)] = D[np.concatenate(G.mouth_loop())].mean(0)
            D[H.g('eyes')] = 0; V = V + D
        s.gV, s.gJ, s.go = V, J, o
        k = b.hs * .068 / .072; s.sc = s.k = (1 + (np.clip(k, .8, 1.25) - 1) * .6) * scale * 1.03
        s.lash = lash; s.look = dict(tone=tone, amt=amt, sat=sat, expo=expo, delight=delight, donor=donor, views=views, side=side)
        s.eyecol = hexc(eye) if eye is not None else None; s.eye2, s.red = eye2, red; s._hair = haircol
        s.place(lift, fwd); s.graft(); s.maps()

    def to(s, P): return (np.asarray(P) - s.go) * s.sc + s.o

    # ------------------------------------------------------------ onto the body
    def place(s, lift, fwd):
        b = s.b; L = layout(); s.rim = b.v[L['rim']]; s.rc = np.array([0, s.rim[:, 1].mean(), (s.rim[:, 2].min() + s.rim[:, 2].max()) / 2])
        # line the middle of the neck up with the body's
        H = s.H; y = -.14; q = (s.gV - s.go) * s.sc; ring = q[H.g('skin_exterior') & (np.abs(q[:, 1] - y * s.sc) < .008) & (np.abs(q[:, 0]) < .03)]
        zc = (ring[:, 2].min() + ring[:, 2].max()) / 2
        bv = b.v[:NBODY]; br = bv[(np.abs(bv[:, 1] - (b.eye[1] + y * s.sc)) < .012) & (np.abs(bv[:, 0]) < .03) & (wsum(b.W[:NBODY], ['neck', 'head']) > .3)]
        bz = (br[:, 2].min() + br[:, 2].max()) / 2 if len(br) > 4 else s.rc[2]
        s.o = np.array([0, b.eye[1] + lift, bz - zc + fwd]); s.v = s.to(s.gV)

    def graft(s):
        b, B, H = s.b, s.B, s.H; k = s.k
        T = G.skinT(); uv = G.skin_uv()
        s.t, s.cuv = T.copy(), uv; s.cls = np.where(H.g('mouth_sock')[T].all(1), 1, 0)
        C = b.v[B.T].mean(1); NT_ = B.T[(C[:, 1] > s.rc[1] - .1) & (C[:, 1] < s.rc[1] + .1) & (np.abs(C[:, 0]) < .16)]
        i, w = scatter(b.v, NT_, 40000, 5); SP = s.SP = interp(b.v, NT_, i, w); SN = s.SN = norm(interp(b.n, NT_, i, w)); SW = interp(b.W, NT_, i, w)
        tree = s.ntree = cKDTree(SP)
        ang = lambda p: np.arctan2(p[..., 0], p[..., 2] - s.rc[2]); ra = ang(s.rim); o = np.argsort(ra); ra, R = ra[o], s.rim[o]
        rimh = lambda P: P[:, 1] - HD.around(ang(P), ra, R[:, 1:2])[:, 0]
        hv = rimh(s.v); ext = H.g('skin_exterior')
        # how much belongs to the head: everything above the jaw
        q = s.gV - s.go; hw = np.maximum(H.W[:, 1:].sum(1), ss(-.15, -.11, q[:, 1]) * ss(-.12, -.06, q[:, 2]))
        hw = np.maximum(hw, G.ease(H.g('hockey_mask') * 1., 6))
        s.cut = (hv[T] < -.03).all(1) & (hw[T] < .5).all(1); s.cls[s.cut] = 9
        skin = np.unique(T[~s.cut])
        # draw the neck onto the body's, tucking its end under the skin
        P = s.v[skin]; h = hv[skin]
        d = np.stack([np.sin(ang(P)), 0 * h, np.cos(ang(P))], 1)
        bb = BVH(b.v, NT_); ctr = np.stack([0 * h, P[:, 1], np.full(len(h), s.rc[2])], 1)
        t, hit, _ = bb.cast(ctr + d * .2, -d, .2); rad = np.linalg.norm((P - ctr)[:, [0, 2]], axis=1)
        tgt = ctr + d * (.2 - t + mix(.0015, -.006, ss(.006, -.012, h)))[:, None]
        conf = ss(.07 * k, .005, h) * ss(.9, .4, hw[skin]) * (hit >= 0)
        conf = np.maximum(conf, ss(.01, -.01, h) * (hit >= 0))
        mv = np.zeros_like(s.v); mv[skin] = (tgt - P) * conf[:, None]
        known = np.zeros(H.n); known[skin] = (hit >= 0) * 1.
        mv = G.spread(mv, known * 2, np.zeros(H.n), 1.5); mv[~H.g('skin')] = 0
        s.v = s.v + mv
        W = np.zeros((H.n, NB), np.float32); W[:, BI['head']] = 1
        _, j = tree.query(s.v[skin], k=8); f = (ss(.09 * k, .0, h) * ss(1, .5, hw[skin]))[:, None]
        W[skin] = W[skin] * (1 - f) + SW[j].mean(1) * f
        W = G.ease(W.astype(float), 6).astype(np.float32); W[~H.g('skin')] = rigid(1, 'head'); s.W = W / np.maximum(W.sum(1, keepdims=True), 1e-6)
        s.neckh = np.where(H.g('skin'), hv, 1.)
        # how far up the neck the body's look carries; never onto the jaw
        s.neckw = np.where(H.g('skin'), G.ease(ss(.9, .3, H.W[:, 1:].sum(1)), 8), 0.)
        s.pivot = s.to(s.gJ[1]) * [0, 1, 1]
        s.shapes = list(emote.SHAPES); s.E = {}
        if not s.quick:
            fade = np.where(H.g('skin'), ss(.0, .05, hv), 1.)[:, None] * s.sc
            for n, e in emote.shapes().items(): s.E[n] = (emote.blink(s.gV, s.gJ) if n == 'blink' else e) * fade
        s.measure()

    def measure(s):
        v, k, H = s.v, s.k, s.H; s.skinT = s.t[s.cls == 0]; P = v[np.unique(s.skinT)]; s.bvh = BVH(v, s.skinT)
        s.eyeL = s.to(s.gJ[2]); s.eyeRad = G.EYE_R * s.sc; s.eyeFront = s.eyeL[2] + .016 * s.sc; s.eye = s.o.copy()
        L = G.landmarks(v); s.L = L
        u, l = G.mouth_loop(); my = (G.height_at(v[u])(0.) + G.height_at(v[l])(0.)) / 2
        s.mouth = np.array([0, my, max(s.fz(0, my + .006 * k), s.fz(0, my - .006 * k))]); s.mouthW = (L[54, 0] - L[48, 0]) / 2
        s.nose = L[30] * [0, 1, 1]; s.chin = L[8] * [0, 1, 1] + [0, -.008 * k, -.012 * k]
        band = P[np.abs(P[:, 1] - (s.eye[1] + .045 * k)) < .012 * k]; s.top = P[:, 1].max()
        s.skull = np.array([0, s.eye[1] + .02 * k, (band[:, 2].min() + band[:, 2].max()) / 2])
        s.skullR = np.array([np.percentile(np.abs(band[:, 0]), 98), s.top - s.skull[1], np.ptp(band[:, 2]) / 2])

    def uv_along(s, o, d):
        """Texture coordinates where rays meet the skin; -1 on a miss."""
        if not hasattr(s, '_uvb'):
            m = s.cls == 0; T = s.t[m]; s._uvb = (BVH(s.v[T].reshape(-1, 3), np.arange(T.size).reshape(-1, 3)), s.cuv[m].reshape(-1, 2))
        b, uv = s._uvb; _, hit, w = b.cast(o, d, .6); return np.where(hit[:, None] >= 0, b.at(uv, hit, w), -1)

    def surface(s):
        if not hasattr(s, '_surf'):
            i, t = sub(s.skinT[s.H.g('skin_exterior')[s.skinT].all(1)]); s._surf = (i, s.v[i], t, vnorm(s.v, s.skinT)[i]); s._tree = cKDTree(s.v[i])
        return s._surf

    # ------------------------------------------------------------ skin
    def baked(s, n):
        f, o = s.f, s.look; H = s.H
        def make():
            base = H.V + H.ident(f['identity']); vs = []
            for i, im in enumerate(f['imgs']):
                if o['views'] and i not in o['views']: continue
                vs.append(CX.View(im, base + H.delta(f['expression'][i]), f['M'][i], f['K'][i], f['lm'][i], f['lmi'], f['lmw'][i].astype(float)))
            c, w = CX.bake(vs, n, None, 2.5 / max(o['side'], .05), o['delight'])
            return c.astype(np.float16), w.astype(np.float16)
        c, w = G.cached('bake1_' + hashlib.sha1(repr((f['key'], n, o['delight'], o['views'], o['side'])).encode()).hexdigest()[:12], make)
        return c.astype(np.float32), w.astype(np.float32)

    def maps(s):
        H, N = s.H, s.N; o = s.look
        if s.quick:
            c, w = s.baked(512); F = CX.fields(512); m = (F['cheek'] > .5) & (w > .5)
            s.tone = s.grade(np.median(c[m], 0)[None, None], np.median(c[m], 0))[0, 0]; s._nt = s.tone * .97; s.haircol = hexc(s._hair or '#3a2a20'); return
        tx = s.tx = G.texels(N); F = s.F = CX.fields(N); R = CX.regions()
        s.pos = tx(s.v); s.n3 = norm(tx(vnorm(s.v, G.skinT()))).astype(np.float32); s.nh = tx(s.neckh); s.nw = tx(s.neckw); s.cov = tx.cov.copy()
        q = (s.pos - s.eye) / s.k; s.x, s.y, s.z = q[..., 0], q[..., 1], q[..., 2]; s.ax = np.abs(s.x)
        s.my = (s.mouth[1] - s.eye[1]) / s.k; s.front = ss(-.07, -.035, s.z).astype(np.float32); s.ex = s.eyeL[0] / s.k
        c, w = s.baked(N)
        ext = F['ext']; s.outer = (ext > .5).astype(np.float32) * s.cov
        s.inner = F['sock'] > .5; s.ball = np.zeros_like(s.cov); s.loose = s.ball
        s.ears = F['ears']; s.lips = np.clip(gb(F['lips'], N / 700) * 1.3, 0, 1)
        s.cheekm = (F['cheek'] > .5) & (w > .5) & s.cov & (F['P'][..., 1] > .255)
        ref = np.median(c[s.cheekm], 0)
        # what the portraits show of hair and beard
        L = CX.Y(c); rel = L / CX.Y(ref); P = F['P']
        ch = c / (c.sum(-1, keepdims=True) + 1e-4); rc = ref / ref.sum(); odd = np.linalg.norm(ch - rc, axis=-1)
        s.rel = rel; s.seen = w
        scalp = s.scalp(P)
        unlike = np.maximum(ss(.62, .4, rel), ss(.05, .1, odd))
        if s.opt.get('lighthair'): unlike = np.maximum(unlike, np.maximum(ss(.025, .05, odd), ss(.0, .015, scalp) * .9))
        if s.opt.get('unhair'): unlike = np.maximum(unlike, ss(.8, .6, rel))
        zone = ss(-.03, -.005, scalp)
        if s.opt.get('unhair'):
            # sideburns and loose locks reach well below the hairline beside the face
            az = np.abs(np.arctan2(P[..., 0], P[..., 2] - .03))
            zone = np.maximum(zone, ss(.75, 1., az) * ss(.2, .24, P[..., 1]) * ss(.015, .03, F['dlid']) * (1 - np.clip(F['brow'] * 2.5, 0, 1)))
            unlike = np.maximum(unlike, gb(unlike.astype(np.float32), N / 250) * 1.8)
        s.photohair = (gb(np.clip(unlike * zone, 0, 1) * (1 - F['ears']), N / 600) * (w > .3)).astype(np.float32)
        hm = (s.photohair > .6) & (scalp > 0)
        s.haircol = hexc(s._hair) if s._hair else (srgb(np.median(c[hm], 0)) if hm.sum() > 200 else hexc('#3a2a20'))
        s.browm = (gb(ss(.75, .45, rel) * np.clip(F['brow'] * 2.5, 0, 1) * ss(.004, .009, F['dup']), N / 800)).astype(np.float32)
        # completion: broad tone carried outward, fine detail borrowed
        clean = (w * (1 - np.clip(s.photohair * 2, 0, 1)) * (1 - np.clip(s.lips * 2 + s.browm * 2, 0, 1)) * ss(.004, .012, F['dlid']) * (1 - F['ears'] * .7)).astype(np.float32)
        clean = clean * ss(.5, .75, rel) * ss(1.6, 1.3, rel) if not s.opt.get('bearded') else clean * ss(.6, .8, rel)
        base = CX.spread_fill(c, clean * (clean > .5), N)
        base = mix(base, ref * .97, (ss(.3, .8, 1 - gb(clean, N / 12)) * .6)[..., None])
        dn = lin(CX.donor(o['donor'] or f"middleage_{'caucasian'}_{s.sex}", N)); dl = CX.Y(dn)
        dref = np.median(dn[s.cheekm], 0); dn = dn / dref
        broad = mb(dn, s.cov * ext, N / 40); fine = np.clip(dn / np.maximum(broad, 1e-3), .6, 1.5)
        gr = CX.tile(CX.grain_tile(c, (F['fore'] > .6) * (w > .8) * (s.photohair < .1), 256 if N >= 2048 else 128), N)
        # ears keep the donor's modelling; elsewhere only a whisper of it
        earw = np.clip(gb(F['ears'], N / 300), 0, 1)[..., None]
        filler = base * mix(1 + (fine - 1) * .5 + gr[..., None] * .8, np.clip(dn, .4, 1.4) * [1.02, .95, .93], earw)
        keep = w * (1 - s.opt.get('unhair', 0) * s.photohair)
        # below the jaw the portraits stretch and show collars
        tn = G.texels(N)(vnorm(H.V, G.skinT()))
        low = ss(.2, .175, P[..., 1]) * ss(.125, .1, P[..., 2]) + ss(.17, .15, P[..., 1])
        keep = keep * (1 - np.clip(low, 0, 1) * s.opt.get('neckcut', .85)) * (1 - .7 * ss(-.3, -.7, tn[..., 1]) * (P[..., 1] < .23))
        keep = np.where(F['ears'] > .5, keep * s.opt.get('ears', .5), keep)
        keep = gb(keep, N / 400)
        # narrow gaps inside what was seen, as along the jaw, take the colour on either side of them
        G_ = 256; ks, cs = up(keep, G_), up(c, G_)
        around_ = gb(ks, 7); near = gb(cs * ks[..., None], 7) / np.maximum(around_, 1e-4)[..., None]
        closed = cv2.morphologyEx(ks, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25)))
        gap = up(np.clip(gb(closed, 3) * 1.3, 0, 1) * ss(.05, .25, around_), N) * ext
        filler = mix(filler, up(near, N) * (1 + gr[..., None] * .6), gap[..., None])
        s.trust = np.clip(gb(keep, N / 150) * 1.4 - .4, 0, 1).astype(np.float32)
        col = mix(filler, c, np.clip(keep, 0, 1)[..., None])
        if s.opt.get('even'):
            # away from the middle of the face, broad patches of light and dark are leftovers of the portrait's lighting
            sm = up(col, 256); mk = up((ext * (1 - np.clip(s.lips * 2 + s.browm * 2 + s.photohair * 2, 0, 1))).astype(np.float32), 256)
            lo = gb(sm * mk[..., None], 5) / np.maximum(gb(mk, 5), 1e-3)[..., None]
            far = ss(.04, .062, np.abs(P[..., 0])) + ss(.21, .19, P[..., 1]) + ss(.24, .21, P[..., 1]) * ss(.025, .045, np.abs(P[..., 0]))
            far = np.clip(far, 0, 1) * (1 - F['ears']) * (1 - np.clip(s.photohair * 2, 0, 1)) * ext * s.opt['even']
            gain = np.clip(ref * .95 / np.maximum(lo, 1e-3), .6, 1.8)
            col = col * mix(1., up(gain, N), far[..., None])
        # the rims of the lids and the inner corners
        dl_ = F['dlid']; upper = (F['dup'] < F['dlo']).astype(np.float32)
        # lashes caught in the portrait would smear across a closing lid: give the lid clean skin
        lidz = (ss(.007, .003, F['dup']) * upper * ext).astype(np.float32)
        src_ = ((F['dup'] > .007) & (F['dup'] < .013) & (upper > 0) & (ext > .5)).astype(np.float32)
        lidc = CX.spread_fill(col, src_, N) * [.98, .93, .92] * (1 + gr[..., None] * .5)
        col = mix(col, lidc, (lidz * s.opt.get('cleanlid', .85))[..., None])
        rim = ss(.0016, .0003, dl_) * ext
        # the lash line runs along the front edge of the upper lid's rim
        line = ss(.0042, .0024, F['dup']) * upper * ext * ss(.002, .008, F['dinner'])
        col = mix(col, col * [.36, .3, .28], (np.maximum(rim * upper, line * .8) * .75 * s.opt.get('liner', 1.))[..., None])
        col = mix(col, col * [1.02, .8, .78], (ss(.002, .0004, F['dlo']) * ext * (1 - upper) * .6)[..., None])
        car = ss(.006, .001, F['dinner']) * .6
        col = mix(col, lin(np.array([.62, .36, .33])) * (CX.Y(ref) / .35) ** .5, car[..., None])
        col = np.where((F['socket'] > .5)[..., None], lin(np.array([.55, .33, .3])) * (CX.Y(ref) / .35) ** .5, col)
        col = np.where((F['nostril'] > .5)[..., None], ref * np.array([.22, .12, .1]), col)
        # inside the lips
        lipc = np.median(c[(F['lips'] > .8) & (w > .5)], 0) if ((F['lips'] > .8) & (w > .5)).sum() > 50 else ref * [.9, .6, .6]
        inner_lip = (ext < .5) & (F['dmouth'] < .03)
        col = np.where(inner_lip[..., None], lipc * (.75 * ss(.03, .0, F['dmouth']) + .1)[..., None], col)
        s.col = s.grade(col, ref); s.ref = s.tone = s.grade(ref[None, None], ref)[0, 0]
        if s.opt.get('clarity'):
            # bring out the mottling and fine lines the portrait holds
            L_ = lum(s.col); u_ = N / 2048; calm_ = (s.trust * ext * (1 - s.lips))[..., None]
            s.col = np.clip(s.col + ((L_ - gb(L_, 14 * u_)) * .8 + (L_ - gb(L_, 3 * u_)) * .5)[..., None] * calm_ * s.opt['clarity'], 0, 1).astype(np.float32)
        s.lipc = s.grade(lipc[None, None], ref)[0, 0]
        s.h = np.zeros((N, N), np.float32); s.matte = np.zeros((N, N), np.float32); s.gloss = np.full((N, N), .5, np.float32)
        s.sethair(np.zeros((N, N)))
        s.relief(); s._nt = s.tone * .97

    def grade(s, c, ref):
        o = s.look; g = np.ones(3, np.float32)
        if o['tone'] is not None: g = (lin(hexc(o['tone'])) / ref) ** o['amt']
        c = c * g * o['expo']; l = CX.Y(c)[..., None]; return srgb(np.maximum(l + (c - l) * o['sat'], 0))

    def scalp(s, P):
        """Roughly how far inside the hairline a template point lies."""
        az = np.abs(np.arctan2(P[..., 0], P[..., 2] - .03))
        return P[..., 1] - np.interp(az, [0, .5, .8, 1.1, 1.3, 1.5, 1.8, 2.1, 2.5, 3.15], [.372, .368, .355, .325, .285, .305, .305, .26, .225, .215])

    def nz(s, f, seed=0): return noise(s.N, s.N / f, s.seed + seed)

    def relief(s):
        """Relief and cavity read from the fine light and dark of the skin itself."""
        N, F = s.N, s.F; u = N / 2048; L = lum(s.col)
        fine = L - gb(L, 2.5 * u); mid = gb(L, 2.5 * u) - gb(L, 9 * u); wide = gb(L, 9 * u) - gb(L, 30 * u)
        calm = (1 - .8 * np.clip(s.browm * 1.5 + s.photohair, 0, 1)) * ss(.002, .008, F['dlid']) * ss(.001, .004, F['dmouth']) * F['ext']
        calm = calm * (1 - .6 * np.clip(F['nose'] * ss(.275, .26, F['P'][..., 1]), 0, 1))
        st = s.opt.get('relief', 1.)
        # broad light and dark near the edge of what was seen is shadow, not shape
        inner_ = np.clip(gb(s.trust, N / 60) * 2 - 1, 0, 1) * np.clip(F['face'] * 1.5, 0, 1)
        hgt = (np.tanh(fine / .04) * .5 * (.4 + .6 * s.trust) + np.tanh(mid / .05) * 1.1 * s.trust + np.tanh(wide / .06) * 1.1 * inner_) * calm * st
        # fine creases across the lips
        P = F['P']; rng = np.random.default_rng(s.seed); xs = np.cumsum(rng.uniform(.001, .0022, 60)) - .03; ll = np.zeros(L.shape, np.float32); m = s.lips > .05
        px, py = P[m][:, 0], P[m][:, 1]; v = np.zeros(len(px))
        for x0 in xs[xs < .03]:
            for sg in (1, -1):
                c = .232 + sg * .004; v -= ((py > .232) == (sg > 0)) * rng.uniform(.3, 1) * np.exp(-((px - x0 - rng.normal(0, .15) * (py - c)) / .0004) ** 2) * np.exp(-((py - c) / .004) ** 2)
        ll[m] = v
        crease = np.exp(-((F['dup'] - .0065) / .0014) ** 2) * (F['dup'] < F['dlo']) * ss(.004, .012, F['dinner']) * F['ext']
        s.hgt = (hgt * (1 - .6 * s.lips) + ll * s.lips * .8 - crease * .8).astype(np.float32)
        s.cav = np.clip(1 + (np.minimum(fine, 0) * 6 + np.minimum(mid, 0) * 3 * s.trust) * calm, .5, 1).astype(np.float32)

    # ------------------------------------------------------------ dressing
    def jaw(s):
        """The lower face laid out around a vertical axis, with the ear and jaw line read from this head."""
        import groom
        J = groom.Jaw(s); H = s.H
        ear = s.v[H.g('ears') & (s.v[:, 0] > 0)]; J.ear = float(np.percentile(J.coord(ear)[0], 3)) + .07
        # the jaw line follows the landmarks along the mandible
        L = s.L[:17]; az, y, _ = J.coord(L); o = np.argsort(az); e = np.interp(J.az, az[o], y[o]) - .006
        e0 = e[J.NA // 2]; J.edge = ndimage.gaussian_filter1d(e0 + np.minimum(e - e0, .012 + .03 * ss(.6, 1.5, np.abs(J.az))), 3, mode='nearest')
        return J

    def stubble(s, col=None, amt=.5, **k):
        """Short hairs over the jaw, drawn one by one."""
        import groom
        col = hexc(col) if col is not None else s.haircol * .8; N = s.N
        J = s.jaw(); g = 512; Pg = up(s.pos, g).reshape(-1, 3).astype(float)
        k = {'cheek': -.004, 'neck': -.004, **k}
        def dens_(P):
            d, l = groom.beard_zone(s, J, P, **k); q = (P - s.mouth) / s.k
            d = d + fbm3(q * 40, s.seed, 2) * .004
            # thickest on the lip and chin, thinning up the cheek and down the neck
            core = np.exp(-((q[:, 0] / .04) ** 2 + ((q[:, 1] + .015) / .05) ** 2)) * ss(-.08, -.03, q[:, 2])
            return ss(-.014, .022, d) * (.6 + .4 * core) * (.85 + .3 * fbm3(q * 25, s.seed + 4, 2))
        m = (up(dens_(Pg).reshape(g, g), N) * (1 - np.clip(gb(s.lips, N / 500) * 1.6, 0, 1)) * s.outer * ss(.001, .005, s.F['dmouth']) * (1 - s.ears)).astype(np.float32)
        def dens(az, y):
            P = J.at(az, y, J.look(J.skin, az, y)); _, ll = groom.beard_zone(s, J, P, **k); return dens_(P) * ss(0, .004, ll)
        _, a = groom.strokes(J, s, 110000, .0018, s.seed + 9, .6, where=dens, S=(2048, 1024))
        A = np.zeros(N * N, np.float32); sel = m.ravel() > .01; A[sel] = groom.on_jaw(J, a, s.pos.reshape(-1, 3)[sel].astype(float)); A = A.reshape(N, N)
        s.mul(gb(m, N / 300) * amt, [.8, .8, .85])
        s.col = over(s.col, col, np.clip(m * amt * .2 + A * amt * .8, 0, 1)); s.matte = np.maximum(s.matte, m * amt * .6); s.hgt = s.hgt + A * amt * .3
        return s

    def weather(s, **k):
        burn = k.pop('burn', 0)
        super().weather(**k)
        if burn: s.burn(burn)
        return s

    def burn(s, amt=1.):
        """Sunburn: deepest where the sun strikes, blotchy, paler in the eye sockets and creases, peeling in places."""
        N = s.N; F = s.F; n3 = gb(s.n3, N / 100)
        sun = np.clip(n3 @ norm([0, .55, .85]) * .8 + .35, 0, 1)
        blot = np.clip(.75 + .25 * s.nz(30, 51) + .12 * s.nz(120, 52), .3, 1.2)
        m = np.clip(.35 + sun * blot * (.45 + .55 * F['wide']) * (1 - .6 * np.clip(F['orbit'] * 1.5, 0, 1)) + .3 * F['ears'], 0, 1) * amt * s.outer * (1 - s.lips * .5)
        m = mix(m, .6 * amt, np.clip(s.nw * 1.2, 0, 1)) * s.outer
        tint = np.array([1.05, .52, .5]) - 1
        c = lin(s.col); c = c * (1 + tint * m[..., None]); s.col = srgb(c)
        s._nt = srgb(lin(s.necktone) * (1 + tint * .6 * amt))   # the body reddens too
        peel = ss(1.6, 2.4, s.nz(160, 53) + .6 * s.nz(40, 54)) * np.clip(F['nose'] * 1.5 + F['fore'] * .6 + F['cheek'] * .5, 0, 1) * amt
        s.col = over(s.col, np.clip(s.col * 1.25 + .08, 0, 1), peel * .5); s.hgt = s.hgt + peel * 1.5; s.matte = np.maximum(s.matte, peel * .6)
        s.red = max(s.red, .6 * amt); return s

    def lived(s, amt=1.):
        """The uneven colour of real skin: blood in cheeks, nose and ears, faint mottling, a few freckles and blemishes."""
        F = s.F; N = s.N; skin = s.outer * (1 - s.lips) * ss(.003, .01, F['dlid'])
        P = F['P']; bl = lambda c, r: CX.blob(P, np.array(c), np.array(r))
        flush = np.clip(bl([.042, .272, .11], [.02, .016, .04]) + .8 * bl([0, .265, .15], [.014, .014, .03]) + .6 * F['ears'] + .4 * F['chin'], 0, 1)
        mott = np.clip(.5 + .5 * s.nz(50, 71) + .25 * s.nz(140, 72), 0, 1.5)
        c = lin(s.col)
        red = (flush * (.5 + .6 * mott) + .35 * np.clip(mott - .6, 0, 1)) * amt * skin
        c = c * (1 - red[..., None] * np.array([0, .16, .15]))
        sallow = np.clip(s.nz(25, 73) * .5, 0, 1) * amt * skin
        c = c * (1 - sallow[..., None] * np.array([.03, .04, .09]))
        rng = np.random.default_rng(s.seed + 74); spots = np.zeros((N, N), np.float32)
        for cnt, rad, k in ((900, 2.2, .5), (60, 5, .8)):
            m = np.zeros((N, N), np.float32); m[rng.integers(0, N, cnt), rng.integers(0, N, cnt)] = rng.uniform(.4, 1, cnt)
            spots += gb(m, rad * N / 2048) * (2 * np.pi * (rad * N / 2048) ** 2) * k
        spots = np.clip(spots, 0, 1) * (.25 + .75 * np.clip(flush * 1.5 + F['fore'] * .5, 0, 1)) * amt * skin
        c = c * (1 - spots[..., None] * np.array([.18, .28, .34]))
        s.col = srgb(c); s.hgt = s.hgt + (s.nz(90, 75) * .25 + spots * .5) * amt * skin
        return s

    def makeup(s, lip=None, amt=.6, liner=0., shadow=None, blush=0.):
        F = s.F; N = s.N; upper = (F['dup'] < F['dlo']).astype(np.float32) * F['ext']
        if lip:
            L = lum(s.col); m = np.clip(gb(F['lips'], N / 900) * 1.5 - .2, 0, 1) * F['ext']
            ref = np.median(L[m > .7]) if (m > .7).sum() > 50 else .4
            s.col = over(s.col, np.clip(hexc(lip) * np.clip(L / max(ref, .05), .6, 1.4)[..., None], 0, 1), m * amt).astype(np.float32)
            s.glossy = m * amt
        if liner:
            m = ss(.0055, .0025, F['dup']) * upper * ss(.003, .012, F['dinner']) + ss(.0025, .001, F['dlo']) * (1 - upper) * F['ext'] * .35
            s.mul(m * liner, [.35, .32, .32])
        if shadow:
            m = ss(.016, .004, F['dup']) * upper * ss(.0, .01, F['dinner'])
            s.col = over(s.col, s.col * (hexc(shadow) / max(lum(hexc(shadow)), .05)) * .6, m * .5).astype(np.float32)
        if blush: s.mul(CX.blob(F['P'], np.array([.045, .275, .1]), np.array([.02, .014, .04])) * blush, [1.03, .86, .88])
        return s

    def earrings(s, col='#d8b050', drop=.012, r=.005):
        from mesh import solid
        k = s.k; G_ = []
        for sg in (1, -1):
            E = s.v[s.H.g('ears') & (s.v[:, 0] * sg > 0)]; c = E[E[:, 1].argmin()] + [sg * .002, .004 * k, 0]
            G_.append(blob(c + [sg * .002, 0, 0], (.0025 * k,) * 3, 8, 6))
            if drop > .006: G_.append(tube([c + [sg * .002, 0, 0], c + [sg * .002, -drop * k, 0]], .0008 * k, 5))
            G_.append(blob(c + [sg * .002, -drop * k, 0], (r * k, r * 1.3 * k, r * k), 10, 8))
        g = merge(G_); s.add(solid('earrings', g, col, rigid(len(g[0]), 'head'), 'metal')); return s

    def tired(s, amt=1.):
        F = s.F; m = np.clip(F['under'] * 1.3, 0, 1) * ss(.0, .006, F['dlo']) * ss(.03, .012, F['dlo'])
        s.mul(m * amt, [.86, .8, .86]); s.red = max(s.red, .5 * amt); return s

    # ------------------------------------------------------------ build
    def build(s):
        import strands
        b, k, N, H, F = s.b, s.k, s.N, s.H, s.F; R = CX.regions(); u = N / 2048
        join = (np.maximum(ss(.07, .01, s.nh) * np.clip(s.nw * 1.3, 0, 1), ss(.025, .005, s.nh)) * s.outer).astype(np.float32)
        if hasattr(s, 'beardm'): join = join * (1 - s.beardm * ss(-.005, .02, s.nh))
        s.col = over(s.col, s.necktone, join)
        P = F['P']; bl = lambda c, r: CX.blob(P, np.array(c), np.array(r))
        tz = np.clip(.9 * F['nose'] + .6 * F['fore'] + .4 * F['chin'] + .35 * bl([.045, .285, .105], [.015, .01, .04]), 0, 1)
        hairy = np.clip(np.maximum.reduce([s.hairm, s.matte, s.browm * .8]), 0, 1)
        rough = s.opt.get('rough', .56) - .1 * tz + .03 * F['under'] - .13 * s.lips + (1 - s.cav) * .5 + .02 * s.nz(60, 61)
        if hasattr(s, 'glossy'): rough = rough - .12 * s.glossy
        water = np.exp(-(F['dlo'] / .0013) ** 2) * (F['dlo'] < F['dup']) * F['ext']
        rough = mix(rough, .22, np.maximum(water * .8, F['socket']))
        rough = mix(mix(rough, .55, join), .78, hairy)
        hgt = (s.hgt + gb(s.h, 3 * u) * 2) * (1 - join) * (1 - s.hairm * .7)
        nrm = bump(gb(hgt, .8 * u), 1.1 * u)
        cov = ndimage.binary_dilation(s.cov, iterations=2)
        col, nrm, rough = fill(np.clip(s.col, 0, 1).astype(np.float32), cov), fill(nrm, cov), fill(rough.astype(np.float32), cov)
        # per head: cavity and occlusion, how thin the flesh is, how much micro detail and stubble
        ao = np.clip(F['ao'], 0, 1) ** .8 * np.clip(1 - (1 - F['wide']) * 1.2, .4, 1) * s.cav
        ao = 1 - (1 - ao) * s.opt.get('ao', 1.)
        ao = mix(ao, .3, F['sock']); ao = mix(ao, 1., join)
        detail = np.clip(.45 + .55 * np.clip(F['nose'] + F['cheek'] + F['fore'] * .6, 0, 1), 0, 1) * s.opt.get('pores', 1.) * (1 - hairy) * (1 - s.lips) * ss(.002, .008, F['dlid']) * F['ext']
        aux = fill(np.stack([ao, F['thin'] * (1 - hairy), detail], -1).astype(np.float32), cov)

        # the strip below the skin
        mc, mr, mcov = AN.mouth_tex(2048); hh = mc.shape[0]; y0 = 2048 - hh
        strip = np.zeros((hh, 2048, 3), np.float32); strip[:] = .5; sr = np.full((hh, 2048), .5, np.float32)
        strip[mcov] = mc[mcov]; sr[mcov] = mr[mcov]
        strip = fill(strip, mcov); sr = fill(sr, mcov)
        def rect(box): x, y, w, h = box; return slice(int(round((1 - y - h) * 2048)) - y0, int(round((1 - y) * 2048)) - y0), slice(int(round(x * 2048)), int(round((x + w) * 2048)))
        ry, rx = rect(G.EYE_BOX); en = ry.stop - ry.start
        ec = s.eyecol if s.eyecol is not None else np.clip(iris_colour(s.f, s.gV, s.gJ) * 1.15, .12, .7)
        strip[ry, rx] = AN.eye_tex(en, ec, s.eye2, s.red); sr[ry, rx] = .1
        extras = [p for p in s.parts]
        if extras: s.pack_extras(extras, strip, sr, rect(G.EXTRA_BOX))
        def put(img, src):
            h2 = int(round(hh * N / 2048)); src = cv2.resize(src, (N, h2), interpolation=cv2.INTER_AREA)
            keep = s.cov[N - h2:]; img[N - h2:] = np.where(keep[..., None] if img.ndim == 3 else keep, img[N - h2:], src); return img
        col = put(col, strip); rough = put(rough, sr); nrm = put(nrm, np.zeros((hh, 2048, 2), np.float32)); aux = put(aux, np.tile(np.array([1, 0, 0], np.float32), (hh, 2048, 1)))
        s.maps_out = (col, np.concatenate([.5 + .5 * np.clip(nrm, -1, 1), rough[..., None]], -1), aux)

        # skin
        src, uv, a, m_, c = topology(*s.lod)
        gone = np.zeros(H.n, bool); gone[np.setdiff1d(np.unique(s.t[s.cut]), np.unique(s.t[~s.cut]))] = True
        a, m_, c = (t[~gone[src[t]].any(1)] for t in (a, m_, c))
        used = np.unique(np.concatenate([a, m_, c])); rank = np.zeros(len(src), int); rank[used] = np.arange(len(used)); i = src[used]
        vn = vnorm(s.v, s.t[~s.cut]); n3 = vn[i]
        _, j = s.ntree.query(s.v[i]); f = (ss(.05, 0, s.neckh[i]) * np.maximum(s.neckw[i], ss(.02, 0, s.neckh[i])))[:, None]; n3 = norm(n3 * (1 - f) + s.SN[j] * f)
        sk = Part('skin', s.v[i], rank[a], uv[used], s.W[i], n3, kind='skin', E={n: e[i] for n, e in s.E.items()}); sk.midI, sk.farI = rank[m_], rank[c]
        hm = sample(s.hairm, sk.uv); sk.vkind = np.where(hm > .97, KIND['hair'], KIND['skin'])
        # how near the join with the body this skin is; the shader eases toward the body's shading there
        sk.x = np.stack([np.maximum(ss(.07, .005, s.neckh[i]) * np.clip(s.neckw[i] * 1.3, 0, 1), ss(.025, .005, s.neckh[i])), R['curve'][i], np.zeros(len(i)), np.zeros(len(i))], 1)
        sk.vkind[H.g('mouth_sock')[i]] = KIND['mouth']
        q = (sk.v - s.eye) / k; ax = np.abs(q[:, 0]); fr = ss(-.08, -.03, q[:, 2])
        g = lambda x, y, rx, ry: np.exp(-(((ax - x) / rx) ** 2 + ((q[:, 1] - y) / ry) ** 2)) * fr
        sk.aux = np.clip(.5 + .6 * g(0, -.025, .06, .045) + .4 * g(0, .045, .05, .02) + .4 * R['ears'][i], 0, 1) * (1 - hm * .8) * (1 - .5 * g(.032, 0, .02, .012))
        sk.aux = mix(sk.aux, .8, sk.x[:, 0])
        sk.aux2 = np.exp(-(((q[:, 0] - .036) / .022) ** 2 + ((q[:, 1] + .012) / .018) ** 2)) * fr
        sk.ao = np.where(H.g('mouth_sock')[i], .3, 1.)
        # what shades this skin beyond the shared maps: hair overhead
        occ = [(x.v, x.t) for x in s.cards if x.name in ('hair', 'beard')] + [(x.v, x.t) for x in s.parts if not getattr(s, 'hidden', False)]
        if occ:
            V_, T_, _ = merge([(x, t, np.zeros((len(x), 2))) for x, t in occ]); o = BVH(V_, T_).ao(sk.v, sk.n, 16, .05 * k, .002)
            sk.ao = sk.ao * (.62 + .38 * o)
        parts = [sk]

        # eyes, turned so that the iris sits in the opening with its top just under the lid
        ev, et, euv = AN.eyeball(); ev2, et2, euv2 = AN.eyeball(12)
        o = s.opening = emote.opening(s.gV, s.gJ); ir = AN.IRIS / G.EYE_R
        aim = np.clip(min(o[0] - ir * .72, max((o[0] + o[1]) / 2 + .07, o[1] + ir * .95)), -.3, .1); s.aim = aim
        Rt = rot([1, 0, 0], -np.arcsin(aim)); ev, ev2 = ev @ Rt.T, ev2 @ Rt.T
        for sg, j, bone in ((1, 2, 'eyeL'), (-1, 3, 'eyeR')):
            V2 = np.concatenate([ev, ev2]); U2 = np.concatenate([euv, euv2]); U2 = U2 * [sg, 1] + [sg < 0, 0]
            p = Part('eye', s.to(V2 + s.gJ[j]), et, G.in_box(U2, G.EYE_BOX), rigid(len(V2), bone), norm(V2), kind='eye')
            p.midI = et2 + len(ev); p.farI = p.midI; p.aux = np.zeros(len(V2)); parts.append(p)

        # the wet line along the lower lids
        tv = AN.tear_points(s.gV, s.gJ); tt, tf = AN.tear_mesh(); tc = np.where(tv[:, :1] > 0, s.gJ[2], s.gJ[3])
        tt = outward(tv, tt, s.gJ[2] * [0, 1, 1] - [0, .02, 0])
        tn = norm(norm(tv - tc) + np.array([0, 1., 0]) * (1.6 - 1.4 * tf)[:, None])
        E = {n: d for n, e in s.E.items() for d in [AN.tear_points(s.gV + e / s.sc, s.gJ) - tv] if np.abs(d).max() > 2e-4}
        tp = Part('tear', s.to(tv), tt, G.in_box(np.tile([.5, .12], (len(tv), 1)), G.EYE_BOX), rigid(len(tv), 'head'), tn, kind='tear', E={n: d * s.sc for n, d in E.items()})
        tp.midI = tp.farI = np.zeros((0, 3), int); tp.aux2 = tf; parts.append(tp)

        # teeth, gums, tongue
        ms, mu, ma, mm, gone_ = mouth_topology(); used = np.unique(np.concatenate([ma, mm])); rank = np.zeros(len(ms), int); rank[used] = np.arange(len(used)); i = ms[used]
        T, _ = AN.mouth_mesh()
        mo = Part('mouth', s.v[i], rank[ma], mu[used], rigid(len(i), 'head'), vnorm(s.v, T)[i], kind='mouth', E={n: e[i] for n, e in s.E.items() if np.abs(e[i]).max() > 3e-4})
        mo.midI, mo.farI = rank[mm], np.zeros((0, 3), int)
        mo.vkind = np.where(H.g('teeth')[i] | (gone_[used] > 0), KIND['tooth'], KIND['mouth'])
        mo.ao = np.clip((.25 + .75 * ss(.085, .125, H.V[i, 2])) * (1 - .3 * ss(.01, .028, np.abs(H.V[i, 0]))), 0, 1)
        mo.aux2 = gone_[used]
        parts.append(mo)
        for p in extras:
            p.midI = simplify(p.v, p.t, max(100, len(p.t) // 2), err=.05) if len(p.t) > 300 else p.t; p.farI = simplify(p.v, p.t, max(60, len(p.t) // 5), err=.2) if len(p.t) > 300 else p.t
            parts.append(p)
        for p in parts: p.auv = np.stack([p.uv[:, 0], 1 - p.uv[:, 1]], 1)

        # lashes
        if s.lash:
            L0 = AN.lash_points(s.gV, s.gJ, s.lash); luv, lt = AN.lash_mesh()
            E = {}
            for n, e in s.E.items():
                d = AN.lash_points(s.gV + e / s.sc, s.gJ, s.lash, 1. if n == 'blink' else 0.) - L0
                if np.abs(d).max() > 4e-4: E[n] = d * s.sc
            lp = Part('lash', s.to(L0), lt, strands.cell_uv('lash', luv[:, 0], 1 - luv[:, 1]), rigid(len(L0), 'head'), np.tile([0, .3, 1.], (len(L0), 1)), kind='hair', alpha=True, E=E)
            lp.vtint = np.zeros(len(L0)); lp.midI = lt; lp.farI = np.zeros((0, 3), int); lp.x = np.tile([0, 0, .5, 0], (len(L0), 1))
            s.cards.insert(0, lp)
        for c in s.cards:
            c.auv = np.stack([c.uv[:, 0], 1 - c.uv[:, 1]], 1)
            if getattr(s, 'fibres', None) and getattr(c, 'underI', None) is None: c.underI = c.t
            if getattr(c, 'midI', None) is None: c.midI = c.t
            if getattr(c, 'farI', None) is None: c.farI = np.zeros((0, 3), int)
        # how far each shape parts the lips
        s.meta['gape'] = {n: round(max(emote.gape(s.gV, e / s.sc), 0), 4) for n, e in s.E.items() if n in emote.LOWER}
        return parts

    def pack_extras(s, extras, strip, sr, rect):
        ry, rx = rect; h, w = ry.stop - ry.start, rx.stop - rx.start; A = 512
        C, Nm = atlas(extras, A); strip[ry, rx] = cv2.resize(C[..., :3], (w, h), interpolation=cv2.INTER_AREA); sr[ry, rx] = cv2.resize(Nm[..., 2], (w, h), interpolation=cv2.INTER_AREA)
        x, y, bw, bh = G.EXTRA_BOX
        for p in extras: p.uv = np.stack([x + p.auv[:, 0] * bw, y + (1 - p.auv[:, 1]) * bh], 1)

    def fit(s):
        f = super().fit(); H = s.H; k = s.k
        ear = s.v[H.g('ears') & (s.v[:, 0] > 0)]
        top = ear[ear[:, 1] > np.percentile(ear[:, 1], 85)]
        f['ear'] = r4([top[:, 0].min() + .001, top[:, 1].mean() - .008 * k, np.percentile(top[:, 2], 60)])
        # glasses rest just clear of lashes, brow and cheek
        e = s.eyeL; ex = max(e[0], .03 * k) + .002
        xs, ys = np.meshgrid(np.linspace(-.02, .024, 9) * k, np.linspace(-.016, .016, 7) * k)
        z = s.fzs(ex + xs, e[1] + ys) + .012 * k * ((ex + xs) / (.07 * k)) ** 2
        z = np.where(ex + xs < .016 * k, -1, z)
        f['front'] = round(float(max(z.max() + .001, s.eyeFront + .006)), 4)
        f['bridge'] = round(float(min(s.fz(0, e[1] + .006 * k), f['front'] + .006)), 4)
        v = s.v[H.g('skin_exterior') & ~H.g('ears')]; q = (v - s.eye) / k
        f['temple'] = round(float(np.abs(v[(np.abs(q[:, 1] - .008) < .01) & (q[:, 2] > -.05) & (q[:, 2] < -.01), 0]).max()), 4)
        # the opening of the eye, for shading the eyeball under the lids
        f['lid'] = r4(s.opening); f['iris'] = round(float(s.aim), 3); f['irisR'] = round(AN.IRIS / G.EYE_R, 3)
        return f

    def save(s):
        import strands
        parts = s.build(); col, nrm, aux = s.maps_out; N = s.N; size = 0
        base = getattr(s, 'base', None)
        pk = Pack(id=s.name, fit=s.fit(), hair=r4(s.haircol), beard=r4(getattr(s, 'beardcol', s.haircol)), tone=r4(s.necktone), real=1, groom=1, **s.meta)
        pk.meta['hairTex'] = strands.FILE; size += strands.save_sheet() + CX.save_common()
        # phones load the 1K maps; desktop tiers load the full ones from hd/
        root = base or s.name; src = getattr(s, 'colof', s.name)
        hd = N > 1024
        if src != s.name: pk.meta['tex'] = f'h/{src}.webp'
        else:
            size += save(up(col, min(N, 1024)), f'h/{s.name}.webp', 84)
            if N > 1024: size += save(col, f'hd/{s.name}.webp', s.opt.get('q', 86))
        if base: pk.meta['nTex'] = f'h/{root}_n.webp'
        else:
            nr = s.opt.get('nres', N)
            size += save(up(nrm, min(nr, 768)), f'h/{s.name}_n.webp', 80)
            if nr > 768: size += save(up(nrm, nr), f'hd/{s.name}_n.webp', 82)
            size += save(up(aux, 1024), f'h/{s.name}_c.webp', 82)
        pk.meta['cTex'] = f'h/{root}_c.webp'
        if hd: pk.meta['hd'] = [f'hd/{src}.webp', f'hd/{root}_n.webp']
        if base:
            pk.meta['base'] = base; pk.meta['mesh'] = [emit(pk, 'o', s.parts, s.shapes, fine=True)] if s.parts and not getattr(s, 'hidden', False) else []
        else: pk.meta['mesh'] = [emit(pk, 'o', parts, s.shapes, fine=True)]
        if s.cards: m = emit(pk, 'a', s.cards, s.shapes, 0, fine=True); m['alpha'] = 1; pk.meta['mesh'].append(m)
        if getattr(s, 'fibres', None):
            import fibres
            of = getattr(s, 'fibof', s.name); pk.meta['fib'] = f'hd/{of}_g.bin'
            if of == s.name: size += fibres.save(s, pk.meta['fib'])
        return size + pk.save(f'h/{s.name}.bin')
