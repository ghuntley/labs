"""The facial shapes every fitted head carries, built from GNM's facial actions and typical expressions.
js/people/face.js mixes them into expressions and speech."""
import functools
import numpy as np
from lib import *
import skull as G

# name: ({action: weight}, {typical expression: weight}). An expression ending in :L or :R acts on that side only.
SHAPES = {
    # speech
    'open': ({'jaw_drop': .45, 'upper_lip_raiser': .6, 'lower_lip_depressor': .2}, {}),
    'oo': ({'jaw_drop': .25, 'lip_funneler': .45, 'lip_pucker': .35}, {}),
    'ee': ({'jaw_drop': .12, 'lip_stretcher': .6, 'lip_corner_puller': .12, 'upper_lip_raiser': .5, 'lower_lip_depressor': .4}, {}),
    'mm': ({'lip_pressor': .8, 'lip_suck': .2, 'chin_raiser_b': .08}, {}),
    'ff': ({'jaw_drop': .08, 'lip_suck_lb': 1.2, 'lip_suck_rb': 1.2, 'upper_lip_raiser': 1., 'chin_raiser_b': .3, 'jaw_thrust': -.3}, {}),
    'ch': ({'jaw_drop': .06, 'lip_funneler': .4, 'upper_lip_raiser': .3, 'lower_lip_depressor': .25, 'lip_pucker': .15}, {}),
    'lipUp': ({'upper_lip_raiser': .9}, {}),
    'lipDown': ({'lower_lip_depressor': .9}, {}),
    'tongue': ({}, {}),
    # eyes and brows
    'blink': ({}, {}),
    'squint': ({'lid_tightener': .9, 'cheek_raiser': .45}, {}),
    'wide': ({'upper_lid_raiser': .75}, {}),
    'lookUp': ({'eyes_look_up': 1.6, 'upper_lid_raiser': .2}, {}),
    'lookDown': ({'eyes_look_down': 1.}, {}),
    'lookL': ({'eyes_look_left': 1.3}, {}),
    'lookR': ({'eyes_look_right': 1.3}, {}),
    'browUp': ({'outer_brow_raiser': 1., 'inner_brow_raiser': .7}, {}),
    'browUpL': ({'outer_brow_raiser_l': 1.3, 'inner_brow_raiser_l': .35}, {}),
    'browUpR': ({'outer_brow_raiser_r': 1.3, 'inner_brow_raiser_r': .35}, {}),
    'browIn': ({'inner_brow_raiser': 1.1, 'brow_lowerer': .3}, {}),
    'browDown': ({'brow_lowerer': 1.1}, {}),
    'browDownL': ({'brow_lowerer_l': 1.1, 'lid_tightener_l': .3}, {}),
    'browDownR': ({'brow_lowerer_r': 1.1, 'lid_tightener_r': .3}, {}),
    # cheeks and mouth
    'cheek': ({'cheek_raiser': 1.}, {}),
    'smileL': ({'lip_corner_puller_l': .42, 'cheek_raiser_l': .4, 'dimpler_l': .15}, {'happy:L': .4}),
    'smileR': ({'lip_corner_puller_r': .42, 'cheek_raiser_r': .4, 'dimpler_r': .15}, {'happy:R': .4}),
    'frown': ({'lip_corner_depressor': .8, 'chin_raiser_b': .15}, {}),
    'sneer': ({'nose_wrinkler': .7, 'upper_lip_raiser': .45}, {}),
    'sneerL': ({'nose_wrinkler_l': .7, 'upper_lip_raiser_l': .65, 'cheek_raiser_l': .3}, {}),
    'stretch': ({'lip_stretcher': 1., 'lower_lip_depressor': .5, 'jaw_drop': .08}, {}),
    'press': ({'lip_pressor': 1., 'lip_tightener': .5, 'chin_raiser_b': .2}, {}),
    'pucker': ({'lip_pucker': .8, 'lip_funneler': .15}, {}),
    'chin': ({'chin_raiser_b': .5, 'chin_raiser_t': .35}, {}),
    'mouthL': ({'mouth_left': .45, 'jaw_sideways_left': .3}, {}),
    'mouthR': ({'mouth_right': .45, 'jaw_sideways_right': .3}, {}),
    # what a full, toothy smile adds to smileL and smileR: the upper lip lifts off the teeth and the lower follows their curve
    'grin': ({'upper_lip_raiser': .4, 'chin_raiser_b': .15}, {'happy': .8, 'smile_wide': .4}),
}
SPEECH = ('open', 'oo', 'ee', 'mm', 'ff', 'ch', 'lipUp', 'lipDown', 'tongue')
LOWER = SPEECH + ('smileL', 'smileR', 'frown', 'sneer', 'sneerL', 'stretch', 'press', 'pucker', 'chin', 'mouthL', 'mouthR', 'cheek', 'grin')


@functools.lru_cache(None)
def soft():
    """Where displacement is eased so that folds do not pinch: away from lips and lids."""
    H = G.head(); keep = H.g('upper_lip', 'lower_lip', 'mouth_sock', 'eye_sockets').astype(float)
    keep = np.maximum(keep, ss(.008, .003, np.minimum(G.lid_dist(1), G.lid_dist(-1))))
    return (1 - np.clip(G.ease(keep, 4) * 3, 0, 1)) * H.g('skin_exterior')


def tongue_up():
    H = G.head(); V = H.V; t = H.g('tongue'); D = np.zeros_like(V)
    z = V[t, 2]; u = ss(np.percentile(z, 35), z.max(), z)
    D[t] = np.stack([0 * u, .009 * u ** 1.5, .004 * u], 1); return D


@functools.lru_cache(None)
def shapes():
    def make():
        H, X = G.head(), G.xr(); out = {}
        for n, (a, e) in SHAPES.items():
            d = X.xr(a) if a else np.zeros_like(H.V)
            for k, w in e.items():
                k, _, side = k.partition(':'); x = G.expression(k) * w
                if side: x = x * ss(-.012, .02, H.V[:, 0] * (1 if side == 'L' else -1))[:, None]
                d = d + x
            if n not in SPEECH and not n.startswith('look'): d = G.ease(d, 10 if n.startswith('smile') else 5, soft())
            if n == 'tongue': d = tongue_up()
            if n == 'grin':
                d = d - (out['smileL'] + out['smileR']) * .7
                d = d * ss(.285, .265, H.V[:, 1])[:, None]
            d[H.g('eyes')] = 0; out[n] = d.astype(np.float32)
        return out
    import hashlib
    return G.cached('shapes_' + hashlib.sha1(repr(SHAPES).encode()).hexdigest()[:8], make)


def blink(V, J):
    """Closes the lids of this face along one clean line over the eyeball."""
    H = G.head(); ext = H.g('skin_exterior'); skin = H.g('skin'); R = G.EYE_R
    W = V + G.xr().xr({'eyes_closed': 1.})
    fix = np.zeros_like(V); w = np.zeros(len(V)); hold = np.ones(len(V)); zone = np.zeros(len(V))
    for sg, j in ((1, 2), (-1, 3)):
        c = J[j]; u, l = G.margins(sg); t = np.linspace(0, 1, 200)
        lo, hi = G.height_at(G.curve(V[l], t)), G.height_at(G.curve(V[u], t)); x0, x1 = V[u[0], 0], V[u[-1], 0]
        fr = lambda x: np.clip((x - x0) / (x1 - x0), 0, 1)
        seam = lambda x: lo(x) + .22 * np.maximum(hi(x) - lo(x), 0) * np.sin(np.pi * fr(x)) ** .5
        for ids, s in ((l, -1), (u, 1)):
            P, R0 = W[ids], V[ids]; f = fr(R0[:, 0]); arc = np.sin(np.pi * f)
            x = mix(R0[:, 0], P[:, 0], .5); y = seam(x) - s * .0004 * arc ** .5
            r0 = np.linalg.norm(R0 - c, axis=1); r = mix(r0, np.maximum(r0, R + .0003), arc)
            z = c[2] + np.sqrt(np.maximum(r ** 2 - (x - c[0]) ** 2 - (y - c[1]) ** 2, (.3 * r) ** 2))
            z = mix(R0[:, 2], z, ss(0, .25, np.minimum(f, 1 - f)))
            fix[ids] = np.stack([x, y, z], 1) - P; w[ids] = 30
        d = G.lid_dist(sg)
        hold = np.minimum(hold, np.where(skin, ss(.008, .02, d), 1.)); zone = np.maximum(zone, ss(.016, .006, d) * ext * ss(.0005, .003, d))
    W = W + G.spread(fix, w, hold * 2 + .01) * skin[:, None]
    W = G.ease(G.taubin(W, 12, zone), 4, zone * .6)
    for sg, j in ((1, 2), (-1, 3)):
        c = J[j]; rel = W - c; r = np.linalg.norm(rel, axis=1)
        need = np.minimum(R + .0005 + .0014 * ss(0, .004, G.lid_dist(sg)), np.maximum(np.linalg.norm(V - c, axis=1), R + .0005))
        push = np.where(ext & (r < .03) & (rel[:, 2] > 0), np.maximum(need - r, 0), 0)
        for _ in range(6): push = np.maximum(push, G.ease(push, 1))
        W = W + norm(rel) * push[:, None]
    D = W - V; D[~skin] = 0; return D


def lids(V, J, up=0., down=0.):
    """Slides the upper lids up and the lower lids down over the eyeballs, in metres."""
    H = G.head(); skin = H.g('skin'); D = np.zeros_like(V); t = np.linspace(0, 1, 100)
    for sg, j in ((1, 2), (-1, 3)):
        c = J[j]; u, l = G.margins(sg); U, L = G.curve(V[u], t), G.curve(V[l], t)
        du, dl = G.lid_dist(sg, 'up'), G.lid_dist(sg, 'lo'); near = skin & (np.minimum(du, dl) < .02)
        f = np.clip((V[:, 0] - U[0, 0]) / (U[-1, 0] - U[0, 0]), 0, 1); prof = np.sin(np.pi * f) ** 1.1
        mid = (G.height_at(U)(V[:, 0]) + G.height_at(L)(V[:, 0])) / 2
        upper = G.ease(np.where(np.minimum(du, dl) < .004, du < dl, V[:, 1] > mid).astype(float), 2)
        dy = (upper * np.exp(-(du / .009) ** 2) * up - (1 - upper) * np.exp(-(dl / .008) ** 2) * down) * prof * near
        rel = V - c; a = dy / np.maximum(np.hypot(rel[:, 1], rel[:, 2]), .006); cs, sn = np.cos(a), np.sin(a)
        Q = rel.copy(); Q[:, 1] = rel[:, 1] * cs + rel[:, 2] * sn; Q[:, 2] = rel[:, 2] * cs - rel[:, 1] * sn
        D += Q - rel
    return V + D


def settle(V, J, iris, amt=1.):
    """Brings the lids to a relaxed opening: the lower lid meets the foot of the iris and the upper covers its top."""
    o = opening(V, J) * G.EYE_R; h = o[0] - o[1]
    rise = np.clip(-iris * 1.02 - o[1], 0, .001) * amt; fall = np.clip(h - rise - iris * 1.65, 0, .0006) * amt
    return lids(V, J, -fall, -rise) if rise + fall > 1e-4 else V


def gape(V, D):
    """How far a shape parts the lips at the middle, in metres."""
    u, l = G.mouth_loop(); W = V + D; x = V[u, 0].mean()
    return float((G.height_at(W[u])(x) - G.height_at(W[l])(x)) - (G.height_at(V[u])(x) - G.height_at(V[l])(x)))


def opening(V, J, n=160, ext=.036):
    """The visible opening of the eyes seen from the front, in eyeball radii: top, bottom, inner, outer."""
    out = []
    for sg, j in ((1, 2), (-1, 3)):
        c = J[j]; T = G.extT(); T = T[(np.abs(V[T] - c) < ext).all(2).any(1)]; Q = V - c
        h = Hits(np.stack([(Q[:, 0] / ext + .5) * n, (.5 - Q[:, 1] / ext) * n], 1), T, n, n, -Q[:, 2], 0)
        g = ((np.arange(n) + .5) / n - .5) * ext; x, y = np.meshgrid(g, -g); rr = np.hypot(x, y)
        vis = (rr < G.EYE_R) & (-h.z < np.sqrt(np.maximum(G.EYE_R ** 2 - rr ** 2, 0)))
        mid = vis[:, n // 2 - 5:n // 2 + 5].any(1); xs = sg * x[vis]
        out.append([y[mid, 0].max(), y[mid, 0].min(), xs.min(), xs.max()])
    return np.mean(out, 0) / G.EYE_R
