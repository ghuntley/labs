"""A dove, and a crow from the same body. Built five times life size."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from critter import *

WHITE, SHADE = '#f0eeea', '#cfcfd4'
H = 1.5
HC = A(0, 1.20, 0.24)


def feather(a, b, w, up=(0, 1, 0), bend=0.03):
    a, b = A(a), A(b); return flat_fin([a, lerp(a, b, 0.5) + A(up) * bend, b], w, 0.12, up=up, n=6, prof=[(0, 0.5), (0.3, 1), (0.8, 0.9), (1, 0.25)])


def build(looks):
    b = Beast(H); b.clay.k = 0.12; sk = b.sk
    b.bone('hips', None, (0, 0.62, -0.10)); b.bone('chest', 'hips', (0, 0.72, 0.05))
    b.chain('neck', 'chest', [(0, 0.88, 0.14), (0, 1.10, 0.22)]); b.bone('head', 'neck1', (0, 1.10, 0.22))
    b.bone('jaw', 'head', HC + A(0, -0.05, 0.16)); b.pair('eye', 'head', (0, 0, 0))
    TP = [(0, 0.56, -0.40), (0, 0.48, -0.70), (0, 0.40, -1.0)]; b.chain('tail', 'hips', TP)
    LG = [(0.14, 0.45, -0.02), (0.14, 0.26, -0.06), (0.14, 0.04, 0.0)]; b.chain('bleg', 'hips', LG, sym=True)
    b.ell('hips', (0, 0.62, -0.14), (0.32, 0.30, 0.42), (-15, 0, 0)); b.ell('chest', (0, 0.70, 0.10), (0.32, 0.33, 0.32))
    b.seg('tail1', (0, 0.60, -0.35), (0, 0.52, -0.62), 0.2, 0.08)
    b.seg('neck1', (0, 0.85, 0.14), (0, 1.12, 0.22), 0.22, 0.16)
    b.ell('head', HC, (0.21, 0.21, 0.23), k=0.08)
    b.seg('bleg1', LG[0], LG[1], 0.12, 0.06, k=0.06)
    bm = b.mesh(2500, 110, soft=0.06, it=8)
    lk = Look('dove:base', sk, H, scale=0.2)

    def plum(t):
        t.mix(SHADE, np.clip(0.3 + fbm(t.P, 4, 2, 1), 0, 1) * 0.5); t.mix(SHADE, sstep(0.0, -0.8, t.N[:, 1]) * 0.5)
        w = worley(t.P * A(1, 1.4, 1), 16, 3); t.h = t.h + (1 - w[:, 0]) * 0.006; t.mul(0.95 + 0.06 * (1 - w[:, 0]))
    fm = M('feather', WHITE, 0.7, [plum], mask=1.0)
    qm = M('feather', WHITE, 0.7, [lambda t: (t.mix(SHADE, t['t'] * 0.7), t.mul(0.97 + 0.03 * np.sin(t.u * 200)))], mask=1.0, dens=0.6)
    body_uv(bm, 0.7); lk.add(bm, fm, name='body')
    tail = merge([feather((0, 0.54, -0.5), (i * 0.11, 0.40 + abs(i) * 0.01, -1.15 + abs(i) * 0.03), 0.09) for i in range(-3, 4)])
    bind_path(sk, tail, ['tail1', 'tail2'], TP, root='hips'); lk.add(tail, qm, name='tail')
    wm = feather_wing(b, (0.24, 0.86, 0.08), (0.65, 0.90, 0.02), (1.05, 0.92, 0.12), (1.75, 0.92, -0.05), 0.55, n=11)
    G = np.array([[lerp(A(x, 0.9, z), A(x * 0.97, 0.88, z - ch), v) + A(0, 0.04 * math.sin(math.pi * v), 0) for v in np.linspace(0, 1, 4)] for x, z, ch in ((0.2, 0.1, 0.45), (0.65, 0.05, 0.5), (1.05, 0.14, 0.5), (1.4, 0.06, 0.35), (1.72, -0.05, 0.05))])
    wm = merge([wm, sheet(G)]); bind_path(sk, wm, ['wing1_l', 'wing2_l', 'wing3_l'], [(0.24, 0.86, 0.08), (0.65, 0.90, 0.02), (1.05, 0.92, 0.12), (1.75, 0.92, -0.05)])
    lk.add(wm, qm, sym=True, name='wing')
    # folded wings shown on the ground
    b.pair('fold', 'chest', (0.28, 0.72, -0.05))
    fw = merge([blob((0.30, 0.70, -0.12), (0.09, 0.2, 0.40), 12, 8, (-18, -8, 0))] + [feather((0.30, 0.72 - i * 0.07, -0.3), (0.16 + i * 0.02, 0.52 - i * 0.02, -0.85 + i * 0.08), 0.08, up=(1, 0.3, 0), bend=0.01) for i in range(3)])
    lk.add(fw, qm, 'fold_l', sym=True, name='folded')
    # legs
    f = A(LG[2]); leg = [tube([LG[1], f], 0.03, 4, 6)] + [tube([f, f + A(o, -0.015, 0.2 - abs(o) * 0.4)], [0.025, 0.015], 3, 5) for o in (-0.1, 0, 0.1)] + [tube([f, f + A(0, -0.015, -0.12)], [0.022, 0.012], 3, 5)]
    lk.add(merge(leg), M('feather', '#e08a80', 0.5, mask=1.0), 'bleg2_l', sym=True, name='leg')
    # beak
    r0 = HC + A(0, -0.04, 0.19); tip = r0 + A(0, -0.04, 0.18)
    up = spike(r0 + A(0, 0.02, 0), tip, 0.045, bend=(0, 0.02, 0), seg=8, n=6, flat=0.8); lo = spike(r0 - A(0, 0.02, 0), tip - A(0, 0.015, 0.03), 0.036, seg=8, n=5, flat=0.6)
    bmat = M('feather', '#e0a090', 0.4, [lambda t: t.mix('#8a7068', sstep(0.5, 1, t['t']) * 0.7)], mask=1.0)
    hinge = sk['jaw']; op = rot_about(lo.v, hinge, A(1, 0, 0), math.radians(28)) - lo.v
    lk.add(up, bmat, 'head', 'face', morphs={'jawOpen': rot_about(up.v, hinge, A(1, 0, 0), math.radians(-6)) - up.v}, name='beak')
    lk.add(lo, bmat, 'head', 'face', morphs={'jawOpen': op, 'funnel': op * 0.3, 'wide': op * 0.2}, name='beak')
    ec, er, ed = HC + A(0.15, 0.04, 0.10), 0.062, (0.75, 0.05, 0.65)
    eyes = simple_eyes(sk, ec, er, ed, iris='#3a2414', iris2='#6a4020', size=0.75, pupil=0.6, sclera='#f0ece4', fwd=0.2, range=0.6)
    lids(lk, ec, er, ed, M('feather', WHITE, 0.7, mask=1.0))
    b.sockets(tip, HC + A(0, 0.21, 0), hand=(0.0, -0.12, 0.25), hand_bone='bleg2', back=(0, 0.95, -0.1))
    lk.meta.update(eyes=eyes, jawRad=0.5, sss='#e0c0b0', body=dict(faceSize=0.6, eyeY=1.24, hipY=0.62), reach=1.5, dims=dict(wingTip=b.wing_tip), frame=dict(at=[0, 0.75, -0.1], ext=2.6),
                   face=dict(gain=dict(jawOpen=1.4)))
    meta = share_base(None, lk, 'dove', 512, ssize=256)
    for lw in looks:
        o = Look('dove:' + lw, sk, H, meta, scale=0.2)
        if lw == 'crow': o.meta['coat'] = '#2a2c34'
        if not PREVIEW: o.save()


if __name__ == '__main__':
    main({'dove': build, 'crow': build})
