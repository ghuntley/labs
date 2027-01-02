# Fits Rocketbox animals onto one shared quadruped rig that js/gfx/beasts.js walks procedurally.
# Mules are horses with longer ears; lopers and dragons are stretched, given a third pair of legs
# and dressed with spines, horns and a frill.
#   python3 tests/time-enough-for-love/art/beasts.py <cache dir> [names...]
import sys, os, json, glob, re, math
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack, GAME

CACHE = sys.argv[1]
BASE = ['body', 'chest', 'neck', 'neck2', 'head', 'jaw', 'earL', 'earR', 'tail', 'tail2']
BPAR = {'body': None, 'chest': 'body', 'neck': 'chest', 'neck2': 'neck', 'head': 'neck2', 'jaw': 'head', 'earL': 'head', 'earR': 'head', 'tail': 'body', 'tail2': 'tail'}
for l, p in (('fl', 'chest'), ('fr', 'chest'), ('bl', 'body'), ('br', 'body'), ('ml', 'chest'), ('mr', 'chest')):
    BPAR.update({l + '0': p, l + '1': l + '0', l + '2': l + '1'})
LEGS4 = [f'{l}{i}' for l in ('fl', 'fr', 'bl', 'br') for i in range(3)]
FRONT = [l for l in LEGS4 if l[0] == 'f']
hexc = lambda c: np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def conv(v): return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)


def target(n):
    n = n.split(' ', 1)[1].lower()
    if n in ('pelvis', 'spine'): return 'body', n == 'pelvis'
    if n in ('spine1', 'spine2') or 'clavicle' in n or 'helper' in n: return 'chest', n == 'spine1'
    if n == 'neck': return 'neck', True
    if n in ('neck1', 'neck2'): return 'neck2', n == 'neck1'
    if 'mouth' in n: return 'jaw', True
    if n.startswith('ear'): return 'ear' + n[-1].upper(), True
    if n.startswith('tail'): return ('tail', n == 'tail') if n in ('tail', 'tail1') else ('tail2', n == 'tail2')
    m = re.match(r'([lr]) (.*)', n)
    if m:
        s, k = m.groups()
        if k in ('upperarm', 'forearm', 'hand', 'finger0', 'finger01'):
            return f'f{s}' + str({'upperarm': 0, 'forearm': 1}.get(k, 2)), k in ('upperarm', 'forearm', 'hand')
        return f'b{s}' + str({'thigh': 0, 'calf': 1}.get(k, 2)), k in ('thigh', 'calf', 'foot')
    return 'head', n == 'head'


class Beast:
    def __init__(self, name):
        d = np.load(f'{CACHE}/rawan/{name}.npz'); m = json.loads(str(d['meta']))
        self.bones = BASE + LEGS4; self.B = {b: i for i, b in enumerate(self.bones)}
        J = conv(d['J']); M = np.zeros((len(J), len(self.B))); self.J = {}
        for i, n in enumerate(m['bones']):
            t, root = target(n); M[i, self.B[t]] = 1
            if root or t not in self.J: self.J[t] = J[i].copy()
        self.J = {b: self.J.get(b, self.J.get('tail' if b == 'tail2' else 'head')).copy() for b in self.bones}
        self.P, self.N, self.UV = conv(d['P']).astype(float), conv(d['N']).astype(float), d['UV'].astype(float)
        W = d['W'] @ M; W /= W.sum(1, keepdims=True) + 1e-9; W[W.sum(1) == 0, 0] = 1; self.W = W
        self.img = np.asarray(Image.open(glob.glob(f'{CACHE}/an/{name}/*color.tga')[0]).convert('RGB').resize((1024, 1024), Image.LANCZOS), np.float32) / 255
        self.bump = np.asarray(Image.open(glob.glob(f'{CACHE}/an/{name}/*bump.tga')[0]).convert('L').resize((512, 512), Image.LANCZOS), np.float32) / 255
        self.mat = np.full(len(self.P), 0)
        self.sw = []

    def w(self, *bs): return sum(self.W[:, self.B[b]] for b in bs)
    def part(self, *bs): return self.P[self.w(*bs) > .5]

    def scale(self, k):
        k = np.broadcast_to(np.asarray(k, float), 3); self.P = self.P * k
        self.J = {b: j * k for b, j in self.J.items()}
        n = self.N / k; self.N = n / np.linalg.norm(n, axis=1, keepdims=True)

    def grow(self, bs, k, wide=None):
        """Enlarge the part carried by some bones, about the first one's joint."""
        bs = [bs] if isinstance(bs, str) else bs
        w = self.w(*bs)[:, None]; o = self.J[bs[0]].copy()
        if wide is None: f = lambda d: d * (k - 1)
        else:
            sel = self.P[w[:, 0] > .5] - o; ax = sel[np.argmax(np.linalg.norm(sel, axis=1))]; ax = ax / np.linalg.norm(ax)
            f = lambda d: ((d @ ax)[..., None] * ax) * (k - 1) + (d - (d @ ax)[..., None] * ax) * (wide - 1)
        self.P = self.P + f(self.P - o) * w
        for b in bs[1:]: self.J[b] = self.J[b] + f(self.J[b] - o)

    def swing(self, bs, a):
        """Rotate a part about the x axis: positive lowers the front and raises the back."""
        c, s = math.cos(a), math.sin(a); R = np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
        w = self.w(*bs)[:, None]; o = self.J[bs[0]].copy()
        self.P = self.P + (((self.P - o) @ R.T + o) - self.P) * w
        self.N = self.N * (1 - w) + (self.N @ R.T) * w
        for b in bs: self.J[b] = (self.J[b] - o) @ R.T + o

    def tint(self, mul=(1, 1, 1), sat=1., gain=1.):
        L = self.img.mean(-1, keepdims=True); self.img = np.clip((L + (self.img - L) * sat) * np.array(mul) * gain, 0, 1)

    def recolor(self, dark, light, stripes=0, scales=0):
        L = self.img.mean(-1); lo, hi = np.percentile(L, 3), np.percentile(L, 97)
        L = np.clip((L - lo) / (hi - lo + 1e-3), 0, 1)[..., None]
        out = hexc(dark) * (1 - L) + hexc(light) * L
        r = np.random.default_rng(3)
        if stripes:
            n = ndimage.gaussian_filter(r.standard_normal((1024, 1024)), (40, 7), mode='wrap'); n /= n.std()
            out = out * (1 - .4 * stripes * np.clip(n - .3, 0, 1.2))[..., None]
        if scales:
            pts = r.uniform(0, 512, (scales, 2)); g = np.stack(np.mgrid[0:512, 0:512], -1).reshape(-1, 2)
            dd, _ = cKDTree(pts, boxsize=512).query(g, 2); e = np.clip((dd[:, 1] - dd[:, 0]) / 6, 0, 1).reshape(512, 512)
            self.bump = .4 * self.bump + .6 * e
            out = out * (.6 + .5 * np.kron(e, np.ones((2, 2))))[..., None]
        self.img = np.clip(out, 0, 1); self.mat[:] = 0

    def six(self, stretch=1.5):
        """Lengthen the barrel and add a middle pair of legs."""
        z0, z1 = self.J['bl0'][2], self.J['fl0'][2]; span = z1 - z0; add = span * (stretch - 1)
        f = lambda z: z + np.clip((z - z0) / span, 0, 1) * add
        legs, front = self.w(*LEGS4), self.w(*FRONT)
        idx = np.repeat(front.reshape(-1, 3).min(1) > .35, 3)
        LP, LN, LU, LW, LM = self.P[idx].copy(), self.N[idx].copy(), self.UV[idx].copy(), self.W[idx].copy(), self.mat[idx].copy()
        keep = np.where(front > .3, self.P[:, 2] + add, self.P[:, 2])
        self.P[:, 2] = f(self.P[:, 2]) * (1 - legs) + keep * legs
        mid = (z0 + z1 + add) / 2 + .05 * span
        for b in self.bones:
            j = self.J[b].copy(); j[2] = j[2] + add if b in FRONT else j[2] if b in LEGS4 else float(f(j[2])); self.J[b] = j
        nb = len(self.bones); W2 = np.zeros((len(LP), nb + 6))
        for k, s in enumerate('lr'):
            for i in range(3):
                j = self.J[f'f{s}{i}'].copy(); j[2] += mid - (z1 + add); self.J[f'm{s}{i}'] = j
                W2[:, nb + k * 3 + i] = LW[:, self.B[f'f{s}{i}']]
        W2[:, 1] = 1 - W2.sum(1)
        LP[:, 2] += mid - z1
        self.W = np.concatenate([np.concatenate([self.W, np.zeros((len(self.W), 6))], 1), W2])
        self.P, self.N, self.UV, self.mat = (np.concatenate([a, b]) for a, b in ((self.P, LP), (self.N, LN), (self.UV, LU), (self.mat, LM)))
        self.bones = self.bones + [f'm{s}{i}' for s in 'lr' for i in range(3)]; self.B = {b: i for i, b in enumerate(self.bones)}

    # ---- added parts, painted from swatches laid along the bottom of the atlas
    def swatch(self, c):
        if not self.sw:
            self.img = np.concatenate([self.img[np.linspace(0, 1023, 896).astype(int)], np.zeros((128, 1024, 3), np.float32)])
            self.bump = np.concatenate([self.bump[np.linspace(0, 511, 448).astype(int)], np.full((64, 512), .5, np.float32)])
            self.UV[:, 1] = .125 + np.clip(self.UV[:, 1], 0, 1) * .875
        i = len(self.sw); self.sw.append(c)
        g = np.linspace(1.15, .55, 128)[:, None, None]; n = ndimage.gaussian_filter(np.random.default_rng(i).standard_normal((128, 128)), (6, 1.5))
        self.img[896:, i * 128:(i + 1) * 128] = np.clip(hexc(c) * g * (1 + n[..., None] * 1.2), 0, 1)
        return i

    def grid(self, f, nu, nv, bone, sw, two=False):
        G = np.array([[(*f(i / nu, j / nv), i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)])
        a, b, c, d = G[:-1, :-1], G[:-1, 1:], G[1:, 1:], G[1:, :-1]
        T = np.concatenate([np.stack([a, b, c], 2), np.stack([a, c, d], 2)]).reshape(-1, 3, 5)
        if two: T = np.concatenate([T, T[:, ::-1]])
        P = T[..., :3]; n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
        N = np.repeat(n, 3, 0)
        if not two:
            _, inv = np.unique(np.round(P.reshape(-1, 3) * 500).astype(int), axis=0, return_inverse=True); inv = inv.ravel()
            acc = np.zeros((inv.max() + 1, 3)); np.add.at(acc, inv, N); N = acc[inv]
        uv = T[..., 3:].reshape(-1, 2); uv = np.stack([(sw + .1 + .8 * uv[:, 0]) / 8, (.1 + .8 * uv[:, 1]) / 8], 1)
        W = np.zeros((len(N), len(self.bones))); W[:, self.B[bone]] = 1
        self.P, self.N, self.UV, self.W, self.mat = (np.concatenate([x, y]) for x, y in ((self.P, P.reshape(-1, 3)), (self.N, N), (self.UV, uv), (self.W, W), (self.mat, np.full(len(N), 2))))

    def horn(self, a, b, r, bone, sw, bend=(0, 0, 0), flat=1.):
        a, b, bend = (np.asarray(v, float) for v in (a, b, bend)); ax = b - a; ax /= np.linalg.norm(ax)
        u = np.cross(ax, [0, 1, 0] if abs(ax[1]) < .9 else [0, 0, 1]); u /= np.linalg.norm(u); v = np.cross(ax, u)
        def f(s, t):
            c = a + (b - a) * t + bend * math.sin(t * math.pi); rr = r * (1 - t) ** .8 + 1e-4; th = s * 2 * math.pi
            return c + u * math.cos(th) * rr * flat + v * math.sin(th) * rr
        self.grid(f, 8, 5, bone, sw)

    def top(self, z, tol=.15):
        s = self.P[(np.abs(self.P[:, 2] - z) < tol) & (np.abs(self.P[:, 0]) < .3 * self.J['body'][1])]
        return s[:, 1].max()

    def save(self, name, size=512, kind='hoof', rough=.8):
        c = (self.J['bl0'][2] + self.J['fl0'][2]) / 2
        self.P[:, 2] -= c
        J = np.array([self.J[b] - [0, 0, c] for b in self.bones])
        sc = float(np.abs(self.P).max()) * 1.05
        idx = np.argsort(-self.W, 1)[:, :4]; w = np.take_along_axis(self.W, idx, 1); w /= w.sum(1, keepdims=True) + 1e-9
        w8 = np.round(w * 255).astype(int); w8[:, 0] += 255 - w8.sum(1); idx[w8 == 0] = 0
        N = self.N / (np.linalg.norm(self.N, axis=1, keepdims=True) + 1e-9)
        rec = np.zeros(len(self.P), [('p', '<i2', 3), ('n', 'i1', 3), ('m', 'u1'), ('uv', '<u2', 2), ('j', 'u1', 4), ('w', 'u1', 4)])
        rec['p'] = np.round(self.P / sc * 32767); rec['n'] = np.round(N * 127); rec['m'] = self.mat
        rec['uv'] = np.round(np.clip(self.UV, 0, 1) * 8191); rec['j'] = idx; rec['w'] = w8
        _, first, inv = np.unique(rec, return_index=True, return_inverse=True)
        order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); v = rec[first[order]]; I = rank[inv.ravel()]
        dl = lambda a: np.diff(np.asarray(a).astype('<i4').T, axis=1, prepend=0).astype('<i2')
        hd = self.part('head'); eye = [0, float(np.median(hd[:, 1])), float(np.percentile(hd[:, 2], 60))]
        pk = Pack()
        meta = {'beast': kind, 'bones': self.bones, 'par': [self.bones.index(BPAR[b]) if BPAR[b] else -1 for b in self.bones], 'J': np.round(J, 4).ravel().tolist(), 'sc': sc,
                'eye': [round(e, 3) for e in eye], 'h': round(float(self.P[:, 1].max()), 3), 'len': round(float(np.ptp(self.P[:, 2])), 3), 's': 1, 'op': len(I),
                'p': pk.add(dl(v['p'])), 'nr': pk.add(v['n'].T), 'rm': pk.add(np.stack([np.full(len(v), int(rough * 255)), v['m']]), 'u1'),
                'uv': pk.add(dl(v['uv'])), 'j': pk.add(v['j'].T), 'w': pk.add(v['w'].T), 'i': pk.add(dl(I[:, None]))}
        out = f'{GAME}/assets/cast/{name}'
        pk.save(out + '.bin', meta)
        Image.fromarray((self.img * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS).save(out + '.webp', quality=82)
        gy, gx = np.gradient(ndimage.gaussian_filter(self.bump, .7))
        n = np.stack([.5 - gx * 3, .5 + gy * 3, np.zeros_like(gx)], -1)
        Image.fromarray((np.clip(n, 0, 1) * 255).astype(np.uint8)).save(out + '_n.webp', quality=70)
        print(name, len(v), 'verts', meta['h'], meta['len'])


R = {}
def beast(f): R[f.__name__] = f; return f
TAIL = ['tail', 'tail2']
HEAD = ['head', 'jaw', 'earL', 'earR']


def mule_from(src, k=.9):
    b = Beast(src); b.scale((k * 1.05, k, k)); b.swing(TAIL, -.9); b.swing(['tail2'], -.4)
    b.grow(HEAD, 1.1)
    for e in ('earL', 'earR'): b.grow(e, 2.1, 1.5)
    return b


@beast
def buck():
    b = mule_from('Horse_Brown_01', .95); b.tint((1.0, .95, .9), .85); b.save('buck', 1024)

@beast
def mule():
    b = mule_from('Horse_LightBrown_01'); b.tint((.8, .75, .72), .7); b.save('mule')

@beast
def mule2():
    b = Beast('Donkey_Grey_01'); b.scale(1.15); b.swing(TAIL, -.9); b.swing(['tail2'], -.4); b.tint((1.05, .95, .85), 1.3); b.save('mule2')

@beast
def bull():
    b = Beast('Bull_Brown_01'); b.scale(1.1); b.tint((.75, .65, .6)); b.save('bull')

@beast
def cow():
    b = Beast('Cow_Brown_01'); b.save('cow')

@beast
def dog():
    b = Beast('Dog_GermanShepard_01'); b.save('dog', kind='paw')

@beast
def dog2():
    b = Beast('Dog_Beagle_01'); b.scale(1.25); b.save('dog2', kind='paw')

@beast
def goat():
    b = Beast('Goat_Brown_01'); b.save('goat')

@beast
def loper():
    b = Beast('Dog_GermanShepard_01'); b.scale((1.5, 1.4, 1.5)); b.six(1.6)
    b.swing(TAIL, .7); b.grow(TAIL, 1.3, 1.4)
    b.grow(HEAD, 1.3); b.grow('earL', .2); b.grow('earR', .2)
    b.recolor('#1c1814', '#a08a6a', 1)
    sw = b.swatch('#c8b898')
    zs = np.linspace(b.J['bl0'][2] - .1, b.J['neck2'][2], 11); ys = [b.top(z, .06) - .03 for z in zs]
    for i, (z, y) in enumerate(zip(zs, ys)):
        h = .1 + .1 * math.sin(i / 10 * math.pi)
        bone = 'neck2' if z > b.J['neck2'][2] - .05 else 'neck' if z > b.J['fl0'][2] else 'chest' if z > b.J['chest'][2] else 'body'
        b.horn((0, y, z), (0, y + h, z - h * .8), .045, bone, sw, flat=.5)
    b.save('loper', kind='paw')

@beast
def dragon():
    b = Beast('Bull_Brown_01'); b.scale((2.4, 1.75, 2.0)); b.six(1.7)
    b.grow(TAIL, .05)
    b.grow(HEAD, 1.35); b.grow('earL', .2); b.grow('earR', .2)
    b.recolor('#2a2a1c', '#a49a70', .5, 1800)
    bone, hide, skin = b.swatch('#cfc2a0'), b.swatch('#7a5a40'), b.swatch('#6a6648')
    t0 = b.J['tail'] + [0, -.75, .5]
    b.horn(t0, t0 + [0, -1.2, -4.2], .75, 'body', skin, (0, -.2, 0), flat=.8)
    hd = b.part('head'); c = hd.mean(0); top = hd[:, 1].max(); front = hd[:, 2].max(); back = hd[:, 2].min()
    zs = np.linspace(b.J['tail'][2], b.J['fl0'][2], 12); ys = [b.top(z, .12) - .08 for z in zs]
    o = np.array([0, c[1] + .05, back + .15])
    def frill(u, v):
        a = (u - .5) * 3.6; r = .25 + v * (1.1 + .1 * math.sin(u * 40))
        return o + [math.sin(a) * r * 1.15, math.cos(a) * r * .9, -v * .8 + .3 * v * v]
    b.grid(frill, 24, 4, 'head', hide, True)
    for u in np.linspace(.05, .95, 9):
        e = np.array(frill(u, 1)); b.horn(e, e + (e - o) * .2, .07, 'head', bone)
    for s in (-1, 1): b.horn((s * .22, top - .2, c[2]), (s * .4, top + .35, front + .7), .13, 'head', bone, (0, -.12, 0))
    b.horn((0, c[1] - .05, front - .15), (0, c[1] + .35, front + .15), .1, 'head', bone)
    for i, (z, y) in enumerate(zip(zs, ys)):
        h = .2 + .25 * math.sin(i / 11 * math.pi); bn = 'chest' if z > b.J['chest'][2] else 'body'
        for s in (-1, 1): b.horn((s * .18, y - .05, z), (s * .3, y + h, z - .2), .16, bn, bone, flat=.6)
    b.save('dragon', 1024, rough=.6)


if __name__ == '__main__':
    for n in sys.argv[2:] or list(R): R[n]()
