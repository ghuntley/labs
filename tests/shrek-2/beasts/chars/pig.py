"""The three little pigs: Horst in a hard hat, Dieter in a chef's toque, Heimlich in a farmer's cap. Built at twice life size."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from beast import *

PINK, PINK2, ROSE = '#e2b8ac', '#d8a89c', '#d08a80'
H, K = 2.0, 3.5
O = A(0, 1.63, 0.03)
SN = A(0, -0.034, 0.132)       # centre of the snout disc
SD = norm((0, 0.18, 1))


def clay():
    c = Clay(); c.k = 0.03
    c.cone((0, -0.17, -0.012), (0, -0.06, -0.010), 0.104, 0.090, k=0.04)
    c.ell((0, 0.012, -0.012), (0.086, 0.088, 0.088), k=0.03)
    c.ell((0, -0.052, 0.0), (0.096, 0.074, 0.086), k=0.035)
    c.ell((0.052, -0.062, 0.030), (0.046, 0.046, 0.048), k=0.03, sym=True)      # jowls
    c.cone((0, -0.040, 0.04), SN - SD * 0.034, 0.046, 0.028, k=0.03, flat=(1.12, 0.92))
    c.cone((0, 0.012, 0.066), SN - SD * 0.04 + A(0, 0.010, 0), 0.02, 0.02, k=0.025)   # bridge
    c.ell((0, -0.092, 0.062), (0.036, 0.024, 0.036), k=0.025)                   # chin
    I = eye_socket(c, (0.041, 0.0, 0.058), 0.017, (0.28, 0.02, 1), brow=0.9, cheek=0.8)
    return c, I


def coat(t):
    t.mix(PINK2, np.clip(0.5 + fbm(t.P, 3, 3, 2), 0, 1) * 0.5)
    t.mix('#e8c4b8', sstep(0.0, 0.6, t.N[:, 2]) * sstep(1.4, 1.0, t.y) * 0.5)
    t.mul(1 + 0.03 * fbm(t.P, 60, 2, 5))
    w = worley(t.P, 90, 3); t.h = t.h - sstep(0.3, 0.0, w[:, 0]) * 0.0012


def face(sk):
    c, I = clay()

    def paint(t, Q, L):
        coat(t)
        d = (L - SN) @ SD; rr = np.linalg.norm((L - SN) - np.outer(d, SD), axis=1)
        disc = sstep(-0.04, -0.01, d) * sstep(0.05, 0.04, rr)
        t.mix(ROSE, disc * 0.5)
        t.mix(ROSE, falloff(Q, A(0.06, -0.05, 0.07), 0.045) * 0.45)
        # wrinkles over the snout
        wr = np.sin(d * 420) * sstep(-0.06, -0.04, d) * sstep(-0.012, -0.02, d) * sstep(0.05, 0.03, rr)
        t.h = t.h + wr * 0.0012
    path = lip_path(c, (0, -0.076, 0.11), (0.044, -0.070, 0.07), ctr=(0, -0.076, 0.03), lift=0.004)
    fp = critter(c, I, sk, O, K, dict(col=PINK, lip='#b87870', lipA=0.5, seamA=0.9, shadow='#a86a60', socketA=0.25, liner='#5a3028', linerA=0.8, rough=0.55, mottle=0.03, dk=0.8),
                 chin=-0.115, crown=0.10, W=0.095, zc=-0.01, neck=-0.128, chart=dome_chart(c, -0.128, 0.10, 0.105, zc=-0.01, zn=-0.012), chin_at=(0, -0.112, 0.08),
                 eye=dict(up=28, lo=24, w_in=58, w_out=60, tilt=2, thick=0.14, up_pw=0.65, lo_pw=0.7),
                 mouth=dict(path=path, w=0.044, u=0.034, reach=(1.3, 0.012, 0.018), lip_u=0.003, lip_l=0.004, full_u=0.0005, full_l=0.0015, roll=0.003, depth=0.06, open_h=0.024, bagw=0.8),
                 jaw=dict(hinge=(0, -0.05, -0.01), open=22, neck=((0, -0.128, 0.0), (0, 1, 0.6)), neck_w=0.02),
                 topo=dict(r_mid=14, r_nk=2), rig=dict(fs=0.09, smile=1.0, browA=1.0, sneerA=0.6, pucker=0.7),
                 nose=tuple(SN), cheek=(0.06, -0.05, 0.07), paint=paint, brows={'3d': 1, 'col': '#a07464', 'w': 0.0032, 'y': 1.75, 'th': 0.0012}, lash=0.25,
                 teeth=dict(n=8, h=0.008, w=0.03, lower=True, over=0.15), res=0.8)
    # the snout disc rides on the muzzle
    d = Clay(); d.cyl((0, 0, -0.006), 0.033, 0.010, 0.006, 0.035, rot=(90, 0, 0), scale=(1.15, 1, 0.86), k=0.005); d.cone((0, 0, -0.012), (0, 0, -0.03), 0.028, 0.024, k=0.008, flat=(1.12, 0.9))
    d.ell((0.0145, 0.0, 0.006), (0.0078, 0.0098, 0.013), k=0.004, mode='sub', sym=True)
    m = d.mesh(0.002, tris=900); m.a['q'] = m.v.copy(); m.xform(t=SN, rot=frame(SD))
    def sp(t):
        q = t['q']; x = np.abs(q[:, 0]); r = np.hypot((x - 0.0145) / 0.0075, q[:, 1] / 0.0095)
        t.mix(PINK, sstep(-0.006, -0.03, q[:, 2]) * 0.7); t.mix('#4a1c18', sstep(1.25, 0.95, r))
        t.mul(1 + 0.05 * fbm(q, 300, 2, 3))
    stick(fp, m, M('skin', '#d89a8e', 0.35, [sp], p1=0.3), at=SN - SD * 0.02, gain=0.6, only=['sneer', 'jawOpen', 'smileL', 'smileR', 'frownL', 'frownR'])
    return fp


def ears(fp):
    ears_on(fp, (0.060, 0.056, -0.015), (0.8, 0.58, 0.12), 0.098, 0.038, ear_mat(PINK, '#c88a80', 'skin'), trans=0.7, spring='longEar',
            face=(0.2, 0.2, 1), th=0.2, n=10, seg=12, bend=(0.02, -0.03, 0.025), cup=0.45, shape=[(0, 0.65), (0.3, 1.0), (0.6, 0.9), (0.88, 0.5), (1, 0.1)])


def body(fp):
    b = biped(H, 0.46, 1.00, 0.33, 0.44, 1.36, 0.19, 0.13, neck=1.20, toe=0.14, stance=0.20, hz=0.0)
    b.trunk([(0.26, 0.06, 0.05, 0.05, 0), (0.30, 0.25, 0.23, 0.23, 0), (0.43, 0.39, 0.37, 0.34, 0.01), (0.62, 0.45, 0.45, 0.37, 0.02), (0.82, 0.43, 0.42, 0.36, 0.01),
             (1.00, 0.38, 0.36, 0.34, 0.0), (1.14, 0.32, 0.31, 0.31, -0.01), (1.24, 0.26, 0.25, 0.25, -0.01)], k=0.08)
    b.blob((0.16, 0.48, -0.20), (0.20, 0.20, 0.18), sym=True, k=0.08)
    graft(b, fp, 0.06)
    limbs(b, (0.115, 0.095, 0.072), (0.17, 0.125, 0.082), k=0.06)
    b.mesh(0.012, 7000)
    std_helpers(b, belly=((0, 0.68, 0.28), (0.38, 0.32, 0.3), 0.03))
    return b


def trotter(o, d, up, r=0.07, L=0.10):
    """Two-toed hoof from o along d."""
    d, up = norm(d), norm(up); s = norm(np.cross(d, up)); ms = []
    for sg in (1, -1):
        a = A(o) + s * sg * r * 0.42; e = a + d * L - up * r * 0.15
        m = turned([(r * 0.62, 0), (r * 0.68, 0.3 * L), (r * 0.6, 0.7 * L), (r * 0.45, 0.95 * L), (r * 0.1, L)], 10, a, frame_y(e - a, up), s=(0.78, 1, 1.15))
        m.a['t'] = np.clip(((m.v - a) @ d) / L, 0, 1); ms.append(m)
    return merge(ms)


HOOF = M('horn', '#8a6448', 0.4, [vary(0.12, 30), lambda t: t.mix('#5a3c28', sstep(0.5, 1.0, t['t']) * 0.6)])


def hat(kind):
    """Returns [(mesh, mat)] in head space, sitting on the crown."""
    out = []
    if kind == 'horst':
        m = turned([(0.050, -0.004), (0.062, -0.006), (0.064, -0.002), (0.054, 0.002), (0.052, 0.02), (0.044, 0.038), (0.026, 0.050), (0.001, 0.054)], 24, smooth=2, s=(0.95, 1, 1.12))
        ridge = tube([(0, 0.0, 0.062), (0, 0.035, 0.05), (0, 0.054, 0.0), (0, 0.035, -0.05), (0, 0.0, -0.062)], [0.006, 0.008, 0.009, 0.008, 0.006], 14, 6)
        out.append((merge([m, ridge]), M('paint', '#e0a818', 0.35, [vary(0.06, 20), stains('#8a7040', 0.35, 15, 0.25)])))
    elif kind == 'dieter':
        c = Clay(); c.cyl((0, 0.015, 0), 0.046, 0.02, 0.004, k=0.005)
        rng = np.random.default_rng(2)
        for i in range(8):
            a = i / 8 * 2 * np.pi; c.ball((math.cos(a) * 0.036, 0.062 + rng.uniform(-0.004, 0.004), math.sin(a) * 0.036), 0.030, k=0.012)
        c.ball((0, 0.078, 0), 0.036, k=0.012)
        m = c.mesh(0.004, tris=900); m.a['lp'] = m.v.copy()
        out.append((m, fabric('#ece8e0', 'cloth', 0.85, v=0.03, extra=[lambda t: setattr(t, 'h', t.h + np.sin(np.arctan2(t['lp'][:, 0], t['lp'][:, 2]) * 18) * 0.003 * sstep(0.04, 0.03, t['lp'][:, 1]))])))
    else:
        m = turned([(0.048, -0.004), (0.054, -0.002), (0.055, 0.012), (0.056, 0.03), (0.052, 0.046), (0.03, 0.054), (0.001, 0.055)], 24, smooth=2, s=(0.95, 1, 1.1))
        a = np.linspace(-1.2, 1.2, 12); G = []
        for f in (0, 0.5, 1):
            r = 0.052 + 0.036 * f * np.cos(a * 1.2) ** 0.7
            G.append(np.stack([np.sin(a) * r * 0.95, 0.004 - 0.012 * f - 0.004 * np.abs(a), np.cos(a) * r * 1.1], 1))
        v = solidify(grid(np.array(G), flip=True), 0.004)
        out.append((merge([m, v]), fabric('#5e6a3a', 'felt', 0.85, v=0.1, extra=[stains('#3e4428', 0.4, 12, 0.3), plaid('#4a542c', '#7a7a48', 0.05, 0.3)])))
    for m, _ in out: m.xform(t=(0, 0.084, -0.008), rot=(-6, 0, 4 if kind == 'heim' else 0), s=0.92)
    return out


def build(looks):
    fp = face(Skel())
    if os.environ.get('BEAST_HEAD'): ears(fp); check(fp, 'pig')
    b = body(fp); fp.sk = sk = b.sk; fp.place(); ears(fp)
    grip = stub_fingers(b, 0.12, 0.10, 0.10)
    std_sockets(b, grip, fp.W((0, 0.10, -0.01)), fp.W(fp.h.mouth_c))
    base = Look('pig:base', sk, H, scale=0.5)
    nw = neck_blend(-0.13, -0.06, 0.15, 0.5)
    bm = weld_neck(b, fp, nw, gap=0.04, rows=3, blend=0.15); b.rebind = 0.5
    base.add_face(fp, nw)
    bm.fill('p1', 0.12); body_uv(bm, 0.8)

    def skin(t):
        coat(t); t.mix(ROSE, sstep(0.62, 0.76, np.abs(t.x)) * 0.4)
        t.mix(ROSE, sstep(0.3, 0.15, t.y) * 0.35)
        nav = falloff(t.P, b.front(0, 0.70), A(0.02, 0.025, 0.05)); t.mix('#a86a60', nav * 0.7); t.h = t.h - nav * 0.01
    base.add(bm, M('skin', PINK, 0.55, [skin]), name='body')
    ha, ft = b['hand'], b['foot']
    base.add(trotter(ha - A(0.03, 0, 0), (1, 0, 0), (0, 1, 0), 0.074, 0.12), HOOF, 'hand_l', sym=True, name='trotter')
    base.add(trotter(A(ft[0], 0.14, ft[2]), (0, -1, 0.3), (0, 0.3, 1), 0.085, 0.135), HOOF, 'foot_l', sym=True, name='trotter')
    # corkscrew tail
    t0 = b.front(0, 0.62, -0.02, back=True); tt = np.linspace(0, 1, 30); an = tt * 2.2 * 2 * np.pi
    P = t0 + np.stack([np.sin(an) * 0.035 * sstep(0, 0.2, tt), (1 - np.cos(an)) * 0.035 * sstep(0, 0.2, tt) + tt * 0.03, -tt * 0.13], 1)
    tl = sweep(P, 0.022 - 0.012 * tt, 8, capn=2)
    for i in range(3): sk.set(f'tail{i + 1}', t0 + A(0, 0.01 * i, -0.05 * i))
    ch = sk.chain('curl', 'hips', [t0, t0 + A(0, 0.03, -0.08), t0 + A(0, 0.06, -0.16)], k='spring', s='plume', col=0, sway=0.15, hz=0.8, axis=[0, 0, 1])
    sk.along(tl, ['hips'] + ch, tl.a['t'], [0, 0.3, 0.8]); base.add(tl, soft(PINK), name='tail')
    base.meta.update(face_meta(fp, dict(iris='#5a3a20', iris2='#8a6030', size=0.62, pupil=0.4, sclera='#e4dcd0', fwd=0.1), sss='#ff5a40',
                               body=measure(b, faceSize=0.85), ears=dict(down=[0.2, 0, -0.6], back=[-0.5, 0, -0.2]),
                               face=dict(rest=rest(smile=0.25), gain=gain(jawOpen=1.3, smile=1.2, frown=1.3, browUp=1.2, browDn=1.2, browIn=1.2))))
    meta = share_base(b, base, 'pig', 1024, ssize=512)
    s0 = snap(sk)
    for lw in looks:
        lk = Look('pig:' + lw, sk, H, meta, scale=0.5)
        for m, mt in hat(lw): lk.add(to_world(fp, m), mt, 'head', name='hat')
        if lw == 'dieter': lk.meta['face'] = dict(meta['face'], rest=rest(smile=0.1, browIn=0.2))
        if lw == 'heim': lk.meta['face'] = dict(meta['face'], rest=rest(smile=0.4))
        emit(None, lk, base, 'pig_' + lw, 256); unsnap(sk, s0)


if __name__ == '__main__':
    main({'horst': build, 'dieter': build, 'heim': build})
