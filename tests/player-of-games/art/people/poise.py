"""Everyday posture for conversation. The source library stands like a fighter, so standing,
talking and kneeling clips are posed here, in units of hip height on an average skeleton."""
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from rig import PARENT, norm, align
from mocap import Clip, TRACKS

# Average rest offsets of the cast, in hip heights.
_O = {'spine': (0, .09, -.03), 'chest': (0, .15, .01), 'upperChest': (0, .15, -.01), 'neck': (0, .21, .04), 'head': (0, .11, .04),
      'shoulder': (.025, .14, .05), 'upperArm': (.19, -.03, -.005), 'foreArm': (.285, 0, 0), 'hand': (.285, 0, 0),
      'thigh': (.122, -.005, -.01), 'shin': (0, -.435, 0), 'foot': (0, -.475, 0), 'toe': (0, -.07, .13)}
OFF = {b: np.array(_O[b[:-1]]) * [1 if b[-1] == 'L' else -1, 1, 1] if b not in _O else np.array(_O[b], float) for b in TRACKS[1:]}
ANKLE = 0.085
UPPER = ['spine', 'chest', 'upperChest', 'neck', 'head']
ARMS = [b + s for s in 'LR' for b in ('shoulder', 'upperArm', 'foreArm', 'hand')]
V = lambda *a: np.array(a, float)


def R(pitch=0, yaw=0, roll=0):
    """Degrees. pitch > 0 leans forward, yaw > 0 turns left, roll > 0 tips toward the right."""
    return Rot.from_euler('YXZ', [yaw, pitch, roll], degrees=True).as_matrix()


def part(M, k): return Rot.from_rotvec(Rot.from_matrix(M).as_rotvec() * k).as_matrix()
def mix(A, B, k): return A @ part(A.T @ B, k)
def ease(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)
def env(t, a, b, c, d): return ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)))
def lerp(a, b, k): return np.asarray(a, float) * (1 - k) + np.asarray(b, float) * k


def ik(a, t, l1, l2, pole):
    d = t - a; n = np.linalg.norm(d); u = d / n
    n = min(max(n, 1e-3), (l1 + l2) * 0.9995)
    x = (l1 * l1 - l2 * l2 + n * n) / (2 * n); h = np.sqrt(max(0, l1 * l1 - x * x))
    p = norm(pole - u * np.dot(pole, u))
    return a + u * x + p * h, a + u * n


class Pose:
    def __init__(self, root=(0, .985, 0), hips=None):
        self.root = np.array(root, float); self.W = {b: np.eye(3) for b in TRACKS}; self.P = {'hips': self.root}
        if hips is not None: self.W['hips'] = hips
        self.fk()

    def fk(self):
        for b in TRACKS[1:]: self.P[b] = self.P[PARENT[b]] + self.W[PARENT[b]] @ OFF[b]
        return self

    def torso(self, lean=2, yaw=0, roll=0, nod=0, look=0, tilt=0):
        H = self.W['hips']
        for b, k in (('spine', .3), ('chest', .65), ('upperChest', 1)): self.W[b] = H @ R(lean * k, yaw * k, roll * k)
        C = self.W['upperChest']
        self.W['neck'] = C @ R(nod * .4, look * .4, tilt * .4); self.W['head'] = C @ R(nod, look, tilt)
        return self.fk()

    def leg(self, s, foot, yaw=None, pole=None, pitch=0, toe=0):
        sg = 1 if s == 'L' else -1; yaw = sg * 10 if yaw is None else yaw
        F = R(0, yaw); a = self.P['thigh' + s]
        pole = F @ V(sg * .1, 0, 1) if pole is None else np.asarray(pole, float)
        k, e = ik(a, np.asarray(foot, float), .435, .475, pole)
        side = norm(np.cross(pole, norm(e - a)))
        self.W['thigh' + s] = align(V(0, -1, 0), V(1, 0, 0), k - a, side)
        self.W['shin' + s] = align(V(0, -1, 0), V(1, 0, 0), e - k, side)
        self.W['foot' + s] = R(pitch, yaw); self.W['toe' + s] = R(pitch + toe, yaw)
        return self.fk()

    def arm(self, s, reach, pole=(.3, -1, -.4), palm=(-1, 0, 0), point=None, lift=0, fwd=0):
        """reach: wrist offset from the shoulder in arm lengths. Vectors are given for the left arm
        (x outward) in chest space and mirrored for the right."""
        sg = 1 if s == 'L' else -1; C = self.W['upperChest']
        w = lambda v: C @ (np.asarray(v, float) * [sg, 1, 1])
        self.W['shoulder' + s] = C @ R(0, -sg * fwd, sg * lift); self.fk()
        a = self.P['upperArm' + s]; out = V(sg, 0, 0)
        e, h = ik(a, a + w(reach) * .57, .285, .285, w(pole))
        u, f = norm(e - a), norm(h - e)
        hinge = np.cross(u, f)
        if np.linalg.norm(hinge) < .05: hinge = np.cross(u, w(pole) * -1)
        hinge = norm(hinge)
        self.W['upperArm' + s] = align(out, V(0, -sg, 0), u, hinge)
        pn = w(palm); back = -norm(pn - f * np.dot(pn, f))
        nat = align(out, V(0, -sg, 0), f, hinge)
        want = align(out, V(0, 1, 0), f, back)
        self.W['foreArm' + s] = mix(nat, want, .6)
        d = f if point is None else norm(w(point))
        self.W['hand' + s] = align(out, V(0, 1, 0), d, -pn)
        return self.fk()


# ------------------------------------------------------------------ arm shapes
def hang(sway=0, out=0): return dict(reach=(.13 + out, -.965, .06 + sway), pole=(.3, 0, -1), palm=(-1, 0, -.25), point=(.02, -1, .18))
def behind(): return dict(reach=(-.27, -.78, -.3), pole=(.6, 0, -.8), palm=(0, 0, 1), point=(-1, -.5, 0))
def clasp(s='L'): return dict(reach=(-.27, -.72, .36 + (.04 if s == 'L' else 0)), pole=(.7, -.3, -.6), palm=(-.6, 0, -1), point=(-1, -.6, .2))
def hip(): return dict(reach=(-.02, -.66, .02), pole=(1, 0, -.35), palm=(-1, -.2, 0), point=(-.5, -.6, .6))
def chin(): return dict(reach=(-.3, .12, .42), pole=(.1, -1, .5), palm=(0, .3, -1), point=(-.3, 1, -.3))
def under(): return dict(reach=(-.5, -.45, .4), pole=(.4, -1, 0), palm=(0, 1, -.3), point=(-1, .1, 0))
def talk(k=0, wide=0, up=0): return dict(reach=(.02 + wide, -.5 + up + .06 * k, .62), pole=(.5, -1, -.3), palm=(-.6, .7, .2), point=(-.15 + wide, .25 + .2 * k, 1))
def offer(): return dict(reach=(-.12, -.5, .75), pole=(.5, -1, -.2), palm=(-1, 0, 0), point=(-.1, 0, 1))
def raise_(): return dict(reach=(.3, .15, .55), pole=(.6, -1, 0), palm=(0, 0, 1), point=(.1, 1, .1))
def shrug(): return dict(reach=(.5, -.45, .45), pole=(.3, -1, -.3), palm=(0, 1, .2), point=(.8, .2, .6), lift=9)
def point(): return dict(reach=(-.05, -.12, .95), pole=(.5, -1, 0), palm=(-.7, -.7, 0), point=(-.05, .05, 1))
def strike(): return dict(reach=(-.35, .25, .85), pole=(.8, -.6, 0), palm=(-1, 0, .3), point=(-.5, .5, .7))
def wind(): return dict(reach=(.55, .3, .3), pole=(.8, -.6, -.2), palm=(-.5, 0, 1), point=(.3, 1, .3))
def lap(): return dict(reach=(-.12, -.78, .5), pole=(.5, -.5, -.7), palm=(0, -1, 0), point=(-.2, -.5, 1))


def blend(a, b, k):
    out = {}
    for key in set(a) | set(b):
        dflt = {'lift': 0, 'fwd': 0, 'pole': (.3, -1, -.4), 'palm': (-1, 0, 0)}
        x = a.get(key, dflt.get(key, norm(a['reach']))); y = b.get(key, dflt.get(key, norm(b['reach'])))
        out[key] = lerp(x, y, k)
    return out


def stand(ph=0, weight=1, wide=0, lean=2, yaw=0, nod=0, look=0, tilt=0, sway=1):
    """Weight on one leg, drifting slowly. ph runs 0..1 around a loop."""
    s = np.sin(ph * 2 * np.pi) * sway; b = np.sin(ph * 4 * np.pi)
    x = weight * .035 + s * .012
    p = Pose((x, .978 + b * .002, 0), R(0, -4 * weight, 3 * weight))
    p.torso(lean + b * .6, yaw + 4 * weight + s * 1.5, -5 * weight - s, nod + b * .8, look, tilt)
    for side, sg in (('L', 1), ('R', -1)):
        free = max(0, -sg * weight)
        p.leg(side, (sg * (.125 + wide + free * .03), ANKLE, free * .1 - .01), sg * (9 + free * 8))
    return p


def bake(fn, secs, fps=12, loop=True):
    n = int(round(secs * fps)); ts = [i / fps for i in range(n if loop else n + 1)]
    P = [fn(t, t / secs) for t in ts]
    return Clip({b: np.stack([p.W[b] for p in P]) for b in TRACKS}, np.stack([p.root for p in P]), {}, fps)


def both(p, a, b=None): return p.arm('L', **a).arm('R', **(b or a))


def borrow(src, keep=ARMS, upright=.8, base=None):
    """The upper body of a captured clip, straightened and set on relaxed legs."""
    secs = (len(src) - 1) / src.fps
    ref = {b: src.W[b][0] for b in TRACKS}
    fix = {b: part(ref[b].T, upright) for b in UPPER}

    def fn(t, ph):
        i = min(len(src) - 1, int(round(t * src.fps)))
        p = base()
        for b in UPPER: p.W[b] = fix[b] @ src.W[b][i]
        p.W['spine'] = mix(p.W['hips'], p.W['chest'], .5)
        D = p.W['upperChest'] @ src.W['upperChest'][i].T
        for b in keep: p.W[b] = D @ src.W[b][i]
        p.fk()
        return p
    return fn, secs


def kneel(both_knees=False):
    def fn(t, ph):
        b = np.sin(ph * 2 * np.pi)
        p = Pose((0, .56, 0), R(4))
        p.torso(8 + b, 0, 0, 14)
        if both_knees:
            for s, sg in (('L', 1), ('R', -1)): p.leg(s, (sg * .14, .13, -.36), 0, (0, -.6, 1), 70, -70)
            both(p, dict(reach=(.02, -.93, .25), pole=(.5, 0, -1), palm=(-1, 0, 0), point=(-.1, -1, .4)))
        else:
            p.leg('L', (.17, ANKLE, .42), 8, (0, 1, .6))
            p.leg('R', (-.15, .13, -.40), 0, (0, -.7, 1), 70, -70)
            p.arm('L', **lap()).arm('R', **hang(.05))
        return p
    return fn


def topple(t, ph):
    """Locked rigid, tipping onto the face."""
    k = min(1, t / .9) ** 2.2; a = 84 * k + (2 * np.sin((t - .9) * 18) * max(0, 1 - (t - .9) * 4) if t > .9 else 0)
    M = R(a); piv = V(0, .0, .1)
    root = piv + M @ (V(0, .99, 0) - piv) + V(0, .12 * k, -.7 * k)
    p = Pose(root, M)
    for b in TRACKS: p.W[b] = M
    p.fk()
    p.W['head'] = M @ R(-10 * k, 50 * k)
    both(p, dict(reach=(.2, -.95, .12), pole=(.3, 0, -1), palm=(-1, 0, 0)))
    return p


def clips(U1, U2):
    S = lambda ph, k=1, o=0: np.sin((ph * k + o) * 2 * np.pi)
    out = {}
    loop = lambda n, secs, fn: out.__setitem__(n, (bake(fn, secs), True))
    once = lambda n, secs, fn: out.__setitem__(n, (bake(fn, secs, 20, False), False))

    loop('idle', 6, lambda t, ph: both(stand(ph), hang(.02 * S(ph)), hang(.02 * S(ph, 1, .3))))
    loop('idle2', 6, lambda t, ph: both(stand(ph, -1), hang(.02 * S(ph)), hang(.02 * S(ph, 1, .3))))
    loop('behind', 6, lambda t, ph: both(stand(ph, .4, .02, lean=-1, nod=-3), behind()))
    loop('clasp', 6, lambda t, ph: both(stand(ph, .5, lean=3, nod=3), clasp('L'), clasp('R')))
    loop('akimbo', 6, lambda t, ph: both(stand(ph, 1, .02, lean=0, tilt=3), hip(), hang(.02 * S(ph))))
    loop('ponder', 6, lambda t, ph: both(stand(ph, -1, lean=3, nod=8, look=6 * S(ph)), under(), chin()))
    loop('attention', 6, lambda t, ph: both(stand(ph, 0, .03, lean=0, nod=-2, sway=.3), hang(0, .04)))
    loop('low', 6, lambda t, ph: both(stand(ph, .6, lean=9, nod=16), dict(hang(.08), lift=-3), dict(hang(.1), lift=-3)))

    # conversation: one hand, both hands, an insistent hand
    def chat(t, ph):
        k = env(ph, .0, .15, .7, .95); g = S(ph, 3)
        p = stand(ph, 1, lean=3 + 2 * k, yaw=-4 * k, nod=2 * g * k, look=3 * S(ph))
        return both(p, hang(.02 * S(ph)), blend(hang(), talk(g, .08 * S(ph, 1.5)), k))
    loop('chat', 4.5, chat)

    def explain(t, ph):
        k = env(ph, 0, .15, .8, 1); g = S(ph, 3)
        p = stand(ph, -1, lean=4 + 2 * k, nod=2 * g * k, tilt=3 * S(ph))
        return both(p, blend(hang(), talk(g, .12 + .08 * S(ph)), k), blend(hang(), talk(-g, .12 + .08 * S(ph)), k))
    loop('explain', 4.5, explain)

    def insist(t, ph):
        k = env(ph, 0, .1, .85, 1); g = S(ph, 4)
        p = stand(ph, 0, .04, lean=7 + 2 * g, yaw=5 * k, nod=4 + 3 * g)
        return both(p, dict(hang(.1, .06)), blend(hang(), talk(g * 1.6, -.05, .12), k))
    loop('insist', 3.2, insist)

    def quiet(t, ph):
        k = env(ph, 0, .2, .6, .9) * .7
        return both(stand(ph, 1, lean=5, nod=8 + 2 * S(ph, 2)), hang(.05), blend(hang(.05), talk(S(ph, 2) * .5, -.05, -.12), k))
    loop('quiet', 4.5, quiet)

    # gestures
    def gesture(name, secs, shape, side='R', hold=(.25, .65), **body):
        def fn(t, ph):
            k = env(ph, 0, hold[0], hold[1], 1)
            p = stand(0, 1, **{a: b * k + {'lean': 2}.get(a, 0) for a, b in body.items()})
            sh = shape(t, ph) if callable(shape) else shape
            for s in 'LR': p.arm(s, **(blend(hang(), sh, k) if s in side else hang()))
            return p
        once(name, secs, fn)

    def nodf(t, ph):
        k = env(ph, 0, .15, .7, 1); return both(stand(0, 1, nod=k * (8 + 10 * S(ph, 2, -.25))), hang())
    once('nod', 1.3, nodf)
    def upnod(t, ph):
        k = env(ph, 0, .2, .5, 1); return both(stand(0, 1, nod=-16 * k, lean=2 - 3 * k), hang())
    once('upnod', 1.2, upnod)
    def shake(t, ph):
        k = env(ph, 0, .15, .75, 1); return both(stand(0, 1, look=20 * k * S(ph, 2.5), nod=5 * k), hang())
    once('shake', 1.5, shake)
    def bow(t, ph):
        k = env(ph, 0, .3, .6, 1); return both(stand(0, 1 - k, lean=2 + 28 * k, nod=12 * k), blend(hang(), hang(.25), k))
    once('bow', 2.0, bow)
    gesture('offer', 2.2, lambda t, ph: dict(offer(), reach=(-.12, -.5 + .04 * S(ph, 4), .75)), lean=6)
    gesture('hands', 2.4, raise_(), 'LR')
    gesture('shrug', 1.8, shrug(), 'LR', tilt=6, lean=-2)
    gesture('point', 2.0, point(), lean=5, yaw=8)

    def slap(t, ph):
        a, b, c = ease(ph / .25), ease((ph - .25) / .12), ease((ph - .55) / .45)
        sh = blend(blend(blend(hang(), wind(), a), strike(), b), hang(), c)
        return stand(0, 0, .03, lean=3 + 6 * b * (1 - c), yaw=(-20 * a + 45 * b) * (1 - c)).arm('L', **hang()).arm('R', **sh)
    once('slap', 1.1, slap)

    def flinch(t, ph):
        k = env(ph, 0, .15, .3, 1)
        return both(stand(0, 1, lean=2 - 12 * k, nod=-14 * k, look=18 * k), blend(hang(), dict(reach=(.25, -.75, .4), pole=(.5, -.5, -.7), palm=(-1, 0, 0)), k))
    once('flinch', .8, flinch)

    loop('kneel', 4, kneel()); loop('kneel2', 4, kneel(True))
    once('topple', 1.3, topple)

    # captured upper bodies on the same footing
    for n, U, src, lp in (('fold', U2, 'Idle_FoldArms_Loop', True), ('talk', U1, 'Idle_Talking_Loop', True), 
                          ('interact', U1, 'Interact', False)):
        fn, secs = borrow(U.clip(src, 20), base=lambda: stand(0, 1))
        out[n] = (bake(fn, secs, 20, lp), lp)
    return out
