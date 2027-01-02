"""The mermaid washed up on the beach, seated with her tail stretched out in front of her."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from critter import *

SKIN, HAIR, HAIR2, TAIL, TAIL2, TOP = '#e8bca4', '#a8401a', '#d06a28', '#2e8a6a', '#1a5a58', '#6a4a9a'
H, K = 1.6, 1.1
O = A(0, 0.98, 0.02)


def face(sk):
    p = dict(W=0.076, crown=0.106, chin=-0.104, sq=2.1, jsq=2.0, cheekw=1.05, jaw=0.84, chinw=0.40, jawy=-0.076, taper=0.75, neck=0.042, zf=0.092, zb=-0.100, temple=0.1, bone=0.3,
             ex=0.034, er=0.018, brow=0.4, browy=0.025, cheek=1.4, cheeky=-0.030, socket=0.8, muzzle=1.05,
             ny=-0.039, nz=0.020, nw=0.015, ntip=0.0095, nbridge=0.0075, nroot=0.005, nup=0.002, nbump=-0.001, my=-0.066, mw=0.026, fold=0.1, necklen=0.07, neckfix=1,
             eye=dict(up=25, lo=20, tilt=5), mouth=dict(curve=0.002, lip_u=0.007, lip_l=0.0095), topo=dict(r_top=6, r_nk=4, c_side=8, c_ew=10, r_mid=8))
    return human(p, sk, O, K, SKIN, fem=True, skin=dict(socketA=0.12, lidA=0.25), brows=dict(col='#8a3418', w=0.0026), ears=0, hairline_=(line_long(), HAIR), teeth=dict(n=6))


def build(looks):
    fp = face(Skel())
    b = Beast(H); b.clay.k = 0.05
    b.bone('hips', None, (0, 0.16, 0)); b.bone('spine', 'hips', (0, 0.32, 0)); b.bone('chest', 'spine', (0, 0.50, 0))
    b.chain('neck', 'chest', [(0, 0.76, 0.0), fp.W((0, -0.07, -0.01))]); b.bone('head', 'neck1', fp.W((0, -0.07, -0.01))); b.head(fp)
    AR = [(0.17, 0.70, -0.01), (0.25, 0.44, -0.02), (0.24, 0.24, 0.16), (0.22, 0.19, 0.28)]
    b.chain('fleg', 'chest', AR, sym=True)
    TP = curve([(0, 0.16, 0.05), (0, 0.15, 0.30), (0.06, 0.13, 0.55), (0.14, 0.10, 0.78), (0.16, 0.09, 0.98), (0.12, 0.12, 1.15)], 6)
    b.chain('tail', 'hips', TP)
    b.ell('hips', (0, 0.17, 0.0), (0.17, 0.15, 0.14)); b.ell('spine', (0, 0.36, 0.0), (0.135, 0.16, 0.105)); b.ell('chest', (0, 0.57, 0.0), (0.155, 0.16, 0.115))
    b.seg('chest', (0, 0.69, -0.01), (0.15, 0.70, -0.01), 0.06, 0.05)
    b.clay.cone((0, 0.69, -0.01), (-0.15, 0.70, -0.01), 0.06, 0.05, tag='chest')
    b.seg('neck1', (0, 0.72, 0), fp.W((0, -0.12, -0.014)), 0.055, 0.046)
    b.limb('fleg', [0.048, 0.038, 0.03, 0.025], k=0.03)
    b.limb('tail', [0.16, 0.15, 0.125, 0.09, 0.055, 0.03], k=0.05)
    bm = b.mesh(3500, 180, soft=0.03, it=8)
    sk = b.sk; lk = Look('mermaid:mermaid', sk, H)
    ch, nl = fp.I['chin'], fp.I['p']['necklen']

    def nw(P, L):
        w = sstep(ch - nl, ch, L[:, 1]); return {'head': w, 'neck1': 1 - w}
    lk.add_face(fp, nw)

    def scales_(t):
        w = worley(t.P * A(1, 1, 1.2), 45, 3); e = sstep(0.0, 0.2, w[:, 1] - w[:, 0])
        t.mix(TAIL2, (1 - e) * 0.6); t.mix('#c8b040', sstep(0.6, 0.9, w[:, 2]) * 0.35); t.h = t.h + e * 0.003
    # one suit from the collar to the tail tip: a violet bodice over a green tail
    def suit(t):
        scales_(t); top = sstep(0.30, 0.33, t.y + 0.02 * np.sin(np.arctan2(t.x, t.z) * 8))
        col = t.col.copy(); t.col[:] = rgb(TOP); t.mix('#8a6ac0', np.clip(0.5 + fbm(t.P, 12, 3, 4), 0, 1) * 0.6); t.mul(0.9 + 0.1 * np.sin(t.y * 300))
        t.col = lerp(col, t.col, top[:, None]); t.mix('#e8d8c0', sstep(0.015, 0.0, np.abs(t.y + 0.02 * np.sin(np.arctan2(t.x, t.z) * 8) - 0.315)))
    body_uv(bm, 1.5); lk.add(bm, M('scale', TAIL, 0.35, [suit]), name='body')
    # hands
    wr, tip = A(AR[2]), A(AR[3]); d = norm(tip - wr)
    hd = merge([blob(wr + d * 0.05, (0.035, 0.016, 0.05), 10, 6, frame(d))] + [tube([wr + d * 0.08 + A(o, 0, 0), wr + d * 0.15 + A(o * 1.3, -0.01, 0)], [0.009, 0.007], 4, 5) for o in (-0.024, -0.008, 0.008, 0.024)]
               + [tube([wr + d * 0.03 + A(-0.03, 0, 0), wr + d * 0.09 + A(-0.055, 0, 0)], [0.01, 0.008], 4, 5)])
    lk.add(hd, soft(SKIN), 'fleg3_l', sym=True, name='hand')
    # tail fluke
    e = TP[-1]; td = norm(TP[-1] - TP[-2]); G = []
    for u in np.linspace(-1, 1, 13):
        L = 0.22 + 0.16 * abs(u); dirv = norm(td + A(u * 1.3, 0.25 * abs(u), 0))
        G.append([e - td * 0.04 + dirv * L * v + A(0, 0.015 * math.sin(u * 12) * v, 0) for v in np.linspace(0, 1, 5)])
    fin = sheet(np.array(G)); fin.a['t'] = fin.a['g'][:, 0]
    lk.add(fin, M('membrane', '#5ab89a', 0.4, [vary(0.15, 10, TAIL, 0.6), lambda t: t.mul(0.85 + 0.15 * np.sin(t['g'][:, 1] * 80))]), 'tail5', name='fluke')
    # pearl collar
    a = np.linspace(0, 2 * np.pi, 18, endpoint=False)
    lk.add(merge([blob((math.sin(q) * 0.062, 0.775 - 0.01 * math.cos(q), math.cos(q) * 0.062), 0.012, 8, 5) for q in a]), M('gloss', '#f0e8e0', 0.2), 'chest', name='pearls')
    # long red hair
    av = Clay(); av.ref(b.clay, 0.0, k=0, c=tuple(-fp.o / fp.k), scale=1 / fp.k)
    Hm, Cm = mane_bob(fp, L=0.36, vol=0.022, flip=0.0, wave=0.02, avoid=[av], n=8, w=0.04)
    hw = to_world(fp, Hm); f = sstep(0.86, 0.62, hw.v[:, 1]); sk.blend(hw, {'head': 1 - f, 'chest': f})
    lk.add(hw, hair_mat(HAIR, HAIR2, rough=0.45, dens=0.6), name='hair')
    if Cm is not None:
        cw = to_world(fp, Cm); bind_to(b, cw, hw); lk.add(cw, card_mat(HAIR, HAIR2), group='body:cards')
    b.sockets(fp.W(fp.h.mouth_c), fp.W((0, 0.11, 0)), hand=tuple(wr + d * 0.06), hand_bone='fleg3', back=(0, 0.6, -0.12))
    lk.meta.update(face_meta(fp, dict(iris='#3a8a70', iris2='#80c0a0', size=0.58, pupil=0.35, sclera='#e8e4dc'), sss='#ff5a40',
                             body=dict(faceSize=0.3, eyeY=0.98, hipY=0.16), reach=1.2, frame=dict(at=[0, 0.55, 0.5], ext=1.9),
                             face=dict(rest=rest(smile=0.4))))
    emit(None, lk, None, 'mermaid', 768, ssize=512)


if __name__ == '__main__':
    main({'mermaid': build})
