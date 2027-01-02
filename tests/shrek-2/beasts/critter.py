"""Bodies on custom skeletons: tagged clay, automatic weights, wings and simple faces."""
from beast import *


class Beast:
    """A custom-rigged creature. Every clay primitive is tagged with the bone that carries it."""

    def __init__(self, H):
        self.H = H; self.sk = Skel('custom'); self.clay = Clay(); self.clay.k = H * 0.04; self.chains = {}

    def __getitem__(self, n): return self.sk[n if n in self.sk.pos else n + '_l']

    def bone(self, n, parent, p): self.sk.bone(n, parent, p); return n
    def pair(self, n, parent, p): self.sk.bone(n, parent, p, sym=True); return n

    def chain(self, prefix, parent, pts, sym=False):
        """Bones prefix1.. at pts[:-1]. Returns names (without side)."""
        names = []
        for i, p in enumerate(pts[:-1]):
            n = f'{prefix}{i + 1}'; self.sk.bone(n, parent if i == 0 else names[-1], p, sym); names.append(n)
        self.chains[prefix] = (names, np.asarray(pts, float)); return names

    def _t(self, b): return (b + '_l', True) if b + '_l' in self.sk.idx else (b, False)

    def ell(self, b, c, r, rot=None, k=None, **kw):
        t, s = self._t(b); self.clay.ell(c, r, rot, k=k, tag=t, sym=s, **kw); return self

    def seg(self, b, a, e, r0, r1=None, k=None, **kw):
        t, s = self._t(b); self.clay.cone(a, e, r0, r0 if r1 is None else r1, k=k, tag=t, sym=s, **kw); return self

    def limb(self, prefix, radii, k=None, **kw):
        """Flesh along a chain; radii has one value per joint."""
        names, P = self.chains[prefix]
        for i, n in enumerate(names): self.seg(n, P[i], P[i + 1], radii[i], radii[i + 1], k=k, **kw)
        return self

    def mesh(self, tris=6000, res=160, soft=None, it=8):
        m = self.clay.mesh(self.H / res, tris=tris).largest(); self.m = m
        self.weigh(m, soft, it); self._bvh = m.bvh(); return m

    def part(self, prefix, radii, tris=800, res=120, soft=None, extra=None):
        """A separate left limb mesh along a chain, weighted to it."""
        names, P = self.chains[prefix]; c = Clay(); c.k = radii[0] * 0.4
        for i, n in enumerate(names): c.cone(P[i], P[i + 1], radii[i], radii[i + 1], tag=n + '_l')
        if extra: extra(c)
        m = c.mesh(self.H / res, tris=tris).largest(); self.sk.from_clay(m, c, soft or radii[1] * 0.5, 6); return m

    def weigh(self, m, soft=None, it=8):
        return self.sk.from_clay(m, self.clay, soft or self.H * 0.025, it)

    def bind(self, m, it=2): return self.sk.transfer(m, self.m, it, self._bvh)

    def head(self, fp, at=(0, 0, 0)):
        """Adopt a face built on a scratch skeleton."""
        for n in ('jaw', 'eye_l', 'eye_r', 'ear_l', 'ear_r'):
            if n not in self.sk.idx: self.sk.bone(n, 'head', at)
        for n, spec in fp.sk.helpers.items(): self.sk.add(n, fp.sk.parent[n], fp.sk.pos[n], **spec)
        for n in ('ear_l', 'ear_r'): self.sk.set(n, fp.sk[n], sym=False)
        fp.sk = self.sk; fp.place(); return fp

    def sockets(self, mouth, top, hand=None, back=None, hand_bone='head'):
        sk = self.sk; sk.sock('mouth', 'head', mouth); sk.sock('head', 'head', top)
        h = A(mouth if hand is None else hand)
        for s, n in ((1, 'l'), (-1, 'r')):
            b = hand_bone + '_' + n if hand_bone + '_l' in sk.idx else hand_bone
            sk.sock('hand_' + n, b, h * A(s, 1, 1))
        bk = A(back) if back is not None else sk['hips'] + A(0, self.H * 0.15, 0)
        for n in ('back', 'saddle'): sk.sock(n, 'chest' if 'chest' in sk.idx else 'hips', bk)


def on_top(clay, P, d=(0, -1, 0), far=3.0):
    P = np.atleast_2d(A(P)); d = norm(d); D_ = np.tile(d, (len(P), 1)); Q = clay.hit(P - d * far, D_, far * 2)
    return Q, clay.n(Q, 0.004)


def wing(b, root, elbow, wrist, tips, anchor, r, parent='chest', scallop=0.25, n=6):
    """Left bat wing. Bones wing1 (shoulder), wing2 (elbow), wing3 (wrist). tips: finger ends from leading to trailing.
    anchor: where the membrane meets the body. Returns (bones mesh, membrane mesh), both weighted."""
    sk = b.sk; root, elbow, wrist, anchor = map(A, (root, elbow, wrist, anchor)); tips = [A(t) for t in tips]
    b.chain('wing', parent, [root, elbow, wrist, tips[0]], sym=True); b.wing_tip = [round(float(v), 4) for v in tips[0]]
    bones = [tube([root, elbow, wrist], [r * 1.3, r, r * 0.8], 10, 8), blob(wrist, r * 1.1, 8, 6), spike(wrist, wrist + norm(wrist - elbow) * r * 3 + A(0, r * 2, r), r * 0.7)]
    fingers = [bez(wrist, lerp(wrist, t, 0.5) + A(0, r * 1.5, 0), t, n=n + 1) for t in tips]
    for f in fingers: bones.append(sweep(f, np.linspace(r * 0.6, r * 0.15, n + 1), 6, capn=1))
    # inner edge from wrist back along the arm to the anchor
    inner = resample(np.array([wrist, elbow, root, anchor]), n + 1)
    ms = []
    edges = fingers + [inner]
    for i in range(len(edges) - 1):
        A_, B_ = edges[i], edges[i + 1]; G = []
        for u in np.linspace(0, 1, 5):
            row = lerp(A_, B_, u); pull = (wrist - row) * (scallop * math.sin(math.pi * u)) * (np.linspace(0, 1, n + 1) ** 2)[:, None]
            G.append(row + pull + A(0, -r * 0.8, 0) * math.sin(math.pi * u))
        G = np.array(G); G[:, 0] += (G[:, 1] - G[:, 0]) * 0.02
        ms.append(sheet(G))
    bm, mm = merge(bones), merge(ms)
    for m in (bm, mm):
        # weight by nearest arm segment, fading to the parent near the body
        def segd(a, e):
            d = e - a; t = np.clip(((m.v - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(m.v - (a + t[:, None] * d), axis=1), t
        d1, t1 = segd(root, elbow); d2, t2 = segd(elbow, wrist); d3 = np.min([segd(wrist, t)[0] for t in tips], 0)
        s = r * 4 + np.linalg.norm(wrist - root) * 0.12
        E = np.exp(-np.stack([d1, d2, d3], 1) / s) + 1e-6; E /= E.sum(1, keepdims=True)
        da = np.linalg.norm(m.v - anchor, axis=1); wa = sstep(np.linalg.norm(anchor - elbow) * 0.8, 0, da) * 0.8
        sk.blend(m, {'wing1_l': E[:, 0] * (1 - wa), 'wing2_l': E[:, 1] * (1 - wa), 'wing3_l': E[:, 2] * (1 - wa), parent: wa})
    return bm, mm


def feather_wing(b, root, elbow, wrist, tip, chord, parent='chest', n=9, back=(0, 0, -1), up=(0, 1, 0)):
    """Left feathered wing spread along +X. Returns a weighted mesh with 't' (0 root..1 tip) and 'f' (0 leading..1 trailing)."""
    sk = b.sk; root, elbow, wrist, tip, bk, up = map(A, (root, elbow, wrist, tip, back, up))
    b.chain('wing', parent, [root, elbow, wrist, tip], sym=True); b.wing_tip = [round(float(v), 4) for v in tip]
    L = curve([root, elbow, wrist, tip], 30); ms = []
    arm = sweep(L[:24], np.linspace(chord * 0.12, chord * 0.04, 24), 6, up=up, flat=0.6, capn=1); arm.fill('f', 0.0); ms.append(arm)
    for layer, (cnt, ln, off) in enumerate(((n, 1.0, 0.0), (n - 2, 0.55, 0.05))):
        for i in range(cnt):
            u = i / (cnt - 1); p = L[int(u * (22 if layer == 0 else 18))]
            d = norm(lerp(bk, norm(tip - wrist) + bk * 0.25, sstep(0.45, 1.0, u)))
            l = chord * ln * (0.8 + 0.5 * math.sin(min(1, u * 1.1) * 2.6))
            P = bez(p + up * chord * off, p + d * l * 0.5 + up * chord * (off + 0.06), p + d * l + up * chord * (off - 0.04), n=5)
            t = np.linspace(0, 1, 5); w = chord * (0.16 if layer == 0 else 0.17)
            f = sweep(P, w * np.interp(t, [0, 0.3, 0.8, 1], [0.6, 1, 0.85, 0.2]), 6, up=up, flat=0.12, cap=(False, False))
            f.a['f'] = f.a['t'] * ln; f.fill('t', u); ms.append(f)
    m = merge(ms)
    bind_path(sk, m, ['wing1_l', 'wing2_l', 'wing3_l'], [root, elbow, wrist, tip])
    return m


def spines(clay, pts, n, h, r, d=(0, -1, 0), lean=(0, 0, -0.5), prof=None, flat=0.5):
    """A row of spikes along the surface under `pts`."""
    Q, N = on_top(clay, curve(pts, n), d); ms = []
    for i, (q, nn) in enumerate(zip(Q, N)):
        u = i / max(n - 1, 1); k = prof(u) if prof else 0.4 + 0.6 * math.sin(math.pi * (0.1 + 0.85 * u))
        ms.append(spike(q - nn * r * 0.5, q + norm(nn + A(lean)) * h * k, r * (0.5 + 0.5 * k), flat=flat, up=(1, 0, 0)))
    return merge(ms)


def toes(c, d, n, L, r, spread=0.5, claw=0.5):
    """Claws fanning from c along d."""
    c, d = A(c), norm(d); s = norm(np.cross(d, (0, 1, 0)))
    return merge([spike(c + s * (i - (n - 1) / 2) * spread * r * 3 + d * L, c + s * (i - (n - 1) / 2) * spread * r * 4 + d * (L + L * claw) - A(0, r * 0.6, 0), r, bend=(0, r * 0.5, 0)) for i in range(n)])


def foot(b, bone, c, w, L, h, n=3, k=None):
    """Toed foot in clay, pointing +Z. Returns toe tips."""
    c = A(c); b.ell(bone, c, (w, h, L * 0.6), k=k); tips = []
    for i in range(n):
        o = (i - (n - 1) / 2) / max(n - 1, 1) * 2; e = c + A(o * w * 0.9, -h * 0.3, L * (1 - abs(o) * 0.2))
        b.seg(bone, c + A(o * w * 0.4, 0, 0), e, h * 0.7, h * 0.5, k=h * 0.4); tips.append(e)
    return tips


def talons(tips, L, r, d=(0, -0.3, 1)):
    d = norm(d); return merge([spike(A(t), A(t) + d * L, r, bend=(0, L * 0.25, 0)) for t in tips])


def spine_field(pts, radii, down=None):
    """Returns f(P) -> (s along the path in units, under 0..1 on the belly side, radial distance / radius).
    pts run from tail tip to head; the belly side is the one facing down and forward."""
    pts = np.asarray(pts, float); Q = curve(pts, 400)
    L0 = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
    R = np.interp(L / L[-1], L0 / L0[-1], radii)
    T = norm(np.gradient(Q, axis=0)); side = norm(np.cross(A(0, 1, 0), T) + A(0.3, 0, 0) * (np.abs(T[:, 1:2]) > 0.9)); B = norm(np.cross(side, T))   # belly direction
    tree = cKDTree(Q)

    def f(P):
        d, i = tree.query(P); rel = P - Q[i]; u = (rel * B[i]).sum(1) / np.maximum(d, 1e-6)
        return L[i], u, d / R[i]
    return f


def fangs(fp, n=7, h=0.012, r=0.004, inset=0.006, s0=0.08, s1=0.85, lower=True, col=None, over=0.1):
    """Pointed teeth following the lip line of a long muzzle."""
    hd = fp.h; up = hd.mouth_up; tm = M('gloss', col or fp.S['teeth'], 0.3, lambda t: t.mix('#b8a888', (1 - t['t']) * 0.5), dens=0.3)
    for side in ([1, -1] if lower else [1]):
        ms = []
        for sg in (1, -1):
            for i, s in enumerate(np.linspace(s0 + (0.04 if side < 0 else 0), s1, n)):
                p = hd.mouth_line(np.array([s * sg]))[0]; q = hd.mouth_line(np.array([(s + 0.02) * sg]))[0]
                inw = norm(np.cross(up, (q - p) * sg));
                if inw @ (A(0, p[1], hd.mouth_c[2] - 0.1) - p) < 0: inw = -inw
                ln = h * (1.5 if i == 1 and side > 0 else 1.0) * (1 - 0.4 * s) * (0.8 if side < 0 else 1)
                ins = inset + (r if side < 0 else 0); root = p + inw * ins + up * side * h * 0.9; tip = p + inw * (ins + r * 0.5) - up * side * (h * over + ln - h * 0.9)
                ms.append(spike(root, tip, r * (1 - 0.3 * s), seg=5, n=4))
        T = merge(ms); T.fill('ao', 0.8); fp.add(T, tm, fp.teeth_mo(T.v, side, h))
    fp.teeth_at = (hd.mouth_c + hd.mouth_in * inset * 2, hd.M['w'] * 0.6, h)


def flat_fin(pts, w, th=0.2, up=(1, 0, 0), n=8, seg=6, prof=None):
    """A flattened blade along a path (fins, crests, feathers)."""
    P = curve(pts, n); t = np.linspace(0, 1, n)
    r = w * (np.interp(t, *zip(*prof)) if prof else np.interp(t, [0, 0.3, 0.7, 1], [0.7, 1, 0.7, 0.05]))
    return sweep(P, r, seg, up=up, flat=th, capn=1)


def simple_eyes(sk, c, r, d=(0, 0, 1), **kw):
    """Place eye bones and return an eyes definition for faces without lids."""
    from scipy.spatial.transform import Rotation
    sk.set('eye_l', c); q = Rotation.from_matrix(frame(d)).as_quat()
    return dict(r=round(r, 5), q=[round(float(x), 5) for x in q], lidTop=0.9, lidBot=0.9, **kw)


def lids(lk, c, r, d, mat, bone='head', cover=0.15):
    """Eyelid shells over simple eyes that close with the blink shapes."""
    c = A(c); R = frame(d)
    for s, sf in ((1, 'L'), (-1, 'R')):
        X = A(s, 1, 1); cc = c * X; Rm = R if s > 0 else np.diag([-1., 1, 1]) @ R

        def shell(close):
            rows = []
            for v in np.linspace(0, 1, 6):
                el = math.radians(lerp(100, lerp(55 - cover * 100, -60, close), v))
                az = np.radians(np.linspace(-110, 110, 9))
                rows.append(cc + Head.sph(az, el, r * 1.12) @ Rm.T)
            m = grid(np.array(rows)); orient_out(m, cc); return m
        a, b, h = shell(0), shell(1), shell(0.45); b.f = h.f = a.f
        lk.add(a, mat, bone, 'face', morphs={'blink' + sf: b.v - a.v, 'squint' + sf: (h.v - a.v) * 0.8, 'browDn' + sf: (h.v - a.v) * 0.7, 'cheek' + sf: (h.v - a.v) * 0.3}, name='lid')
    lk.face_eyes = []
