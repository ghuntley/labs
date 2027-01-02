"""Pinocchio, as a wooden puppet and briefly as a real boy. Built at twice life size."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from beast import *

WOOD, WOOD2 = '#d8b48a', '#a87a4c'
SKIN = '#dcae8c'
HAIR, HAIR2 = '#5a4028', '#7a5c3c'
# The long nose of act 3 starts here (0.72 m up, 0.12 m forward at life size).
NOSE = A(0, 1.44, 0.24)
K = 1.95
NY = -0.034


def puppet_face(sk, o):
    c = Clay(); c.k = 0.02
    c.loft(silhouette([(-0.114, 0.012, 0.040, 0.010), (-0.108, 0.050, 0.068, -0.030), (-0.094, 0.070, 0.084, -0.060), (-0.060, 0.080, 0.090, -0.078),
                       (-0.010, 0.082, 0.092, -0.086), (0.035, 0.080, 0.088, -0.088), (0.070, 0.068, 0.072, -0.076), (0.095, 0.042, 0.044, -0.050), (0.106, 0.006, 0.004, -0.010)], 2.5), k=0.01)
    c.cone((0, -0.20, -0.01), (0, -0.06, -0.01), 0.024, 0.024, k=0.008)
    c.ell((0.046, -0.045, 0.058), (0.026, 0.024, 0.026), k=0.025, sym=True)
    c.ell((0, NY + 0.004, 0.088), (0.016, 0.022, 0.014), k=0.016)
    I = eye_socket(c, (0.037, 0.0, 0.068), 0.023, (0.12, 0, 1), brow=0.4, cheek=0.0, orbit=0.95)
    ch = neck_chart(c, -0.112, 0.106, 0.09, zc=0.0, neck=-0.14, zn=-0.01, tilt=30)
    my = -0.070
    eye = eye_spec(I, up=40, lo=36, w_in=58, w_out=58, tilt=0, up_pk=0.5, lo_pk=0.5, up_pw=0.5, lo_pw=0.5, thick=0.08, lid_up=26, lid_lo=20, crease=0.0, bulge=0.1, reach=(1.45, 1.5, 1.35))
    mouth = dict(y=my, w=0.032, curve=0.0, lip_u=0.004, lip_l=0.005, full_u=0.001, full_l=0.0015, bow=0.0, roll=0.003, gap=0.0003, depth=0.04, open_h=0.02, reach=(1.4, 0.016, 0.02), corner_in=0.0015)
    jaw = dict(hinge=(0, -0.04, 0.0), open=22, neck=((0, -0.125, 0.0), (0, 1, 0.6)), neck_w=0.02, corner=0.6)
    h = Head(c, ch, eye, mouth, jaw, res=0.85, chin=(0, -0.112, 0.04), r_mid=8, c_ew=12, c_side=12, r_top=8, r_nk=4, r_ch=4, c_m=12)
    r = FaceRig(h, cheek=(0.05, -0.045, 0.08), brow=(0.037, 0.036, 0.088), nose=(0, NY, 0.10), smile=1.1, browA=0.8, fs=0.08, U=0.03, sneerA=0.3, pucker=0.8)
    fp = FaceParts(h, r, sk, o, dict(cls='wood', col=WOOD, lip='#b88a64', lipA=0.4, lipR=0.5, blush='#d07060', blushA=0.55, blushR=0.36, noseA=0.0, shadow='#8a6040', socketA=0.3,
                                     lid=WOOD, lidA=0.3, liner='#5a3a24', linerA=0.7, rough=0.5, mottle=0.03, cavity='#2a140c', gum='#5a3020', tongue='#7a4030', teeth='#e8dcc0', mag=2.0, trans=0.0, dk=0.5), K)
    G = grain((0, 1, 0.1), 220, 0.025, 0.0001)

    def paint(t, Q, L):
        G(t)
        # carved hinge lines of the jaw
        x, y, z = Q[:, 0], Q[:, 1], Q[:, 2]
        ln = sstep(0.0016, 0.0004, np.abs(x - 0.033 - (my - y) * 0.1)) * sstep(my + 0.002, my - 0.004, y) * (z > 0.0)
        t.mix('#6a4428', ln * 0.7); t.h = t.h - ln * 0.0015
        t.mix(HAIR, sstep(0.045, 0.055, y + np.clip(-z, 0, 1) * 1.0) * 0.8)
    fp.brows([(0.018, 0.033), (0.031, 0.038), (0.046, 0.038), (0.057, 0.032)], 0.0028, 0.0010, col=HAIR, taper=(0.9, 1, 0.5))
    fp.skin(paint)
    fp.teeth(n=8, h=0.007, w=0.022, over=0.2); fp.tongue()
    # ears: carved discs
    e = dome((0.079, -0.022, -0.005), (1, 0, 0.1), 0.022, 0.5, 14, 4); e.v[:, 1] = -0.022 + (e.v[:, 1] + 0.022) * 1.3; e.normals(); e.fill('t', 1.0)
    fp.ears(e, (0.079, -0.022, -0.005), (0.09, -0.022, 0), wood(), spring=None)
    I.update(crown=0.106, chin=-0.118, W=0.078, zc=0.0, p=dict(necklen=0.04)); fp.I = I
    return fp


def wood(axis=(0, 1, 0), col=WOOD, extra=()):
    return M('wood', col, 0.5, [vary(0.05, 8), grain(axis, 120, 0.05, 0.0004)] + list(extra))


def real_face(sk, o):
    p = dict(W=0.078, crown=0.106, chin=-0.104, sq=2.1, jsq=2.0, cheekw=1.05, jaw=0.86, chinw=0.42, jawy=-0.076, taper=0.75, neck=0.040, zf=0.092, zb=-0.100, temple=0.1, bone=0.3,
             chinz=0.003, ex=0.035, er=0.0185, brow=0.4, browy=0.025, cheek=1.5, cheeky=-0.031, cheekx=0.6, socket=0.8,
             ny=-0.037, nz=0.020, nw=0.016, ntip=0.0105, nbridge=0.008, nroot=0.004, nup=0.003, nbump=-0.001, my=-0.064, mw=0.027, muzzle=1.1, fold=0.05, necklen=0.05, neckfix=1,
             eye=dict(up=24, lo=20), mouth=dict(curve=0.002, lip_u=0.006, lip_l=0.0085), topo=dict(r_top=8, r_nk=4))
    return human(p, sk, o, K, SKIN, skin=dict(socketA=0.12, blushA=0.45, lipA=0.5, lidA=0.2), brows=dict(w=0.0030, col=HAIR, arch=0.004), ears=1.0, lash=0.2,
                 paints=[lambda fp: freckles(fp, '#a0603c', 0.3)], hairline_=(line_short(), HAIR))


def hat():
    prof = [(0.06, 0.03), (0.078, 0.0), (0.10, -0.004), (0.130, -0.006), (0.138, -0.001), (0.135, 0.005), (0.11, 0.005), (0.080, 0.010), (0.062, 0.020), (0.048, 0.048), (0.034, 0.082), (0.022, 0.106), (0.011, 0.116), (0.001, 0.117)]
    m = turned(prof, 32, smooth=2); m.v[:, 2] *= 1.06
    a = np.arctan2(m.v[:, 0], m.v[:, 2]); rr = np.hypot(m.v[:, 0], m.v[:, 2]); m.v[:, 1] += 0.004 * np.sin(a * 2 + 1) * sstep(0.08, 0.14, rr); m.normals()
    return m


def bowl(fp, real):
    S = Scalp(fp.h.clay, (0, 0.0, -0.005), 0.1); rng = np.random.default_rng(3)
    line = lambda a: pchip([(0, 30), (40, 26), (70, 14), (100, 12), (140, -10), (180, -20)], np.abs((np.asarray(a, float) + 180) % 360 - 180))
    L = [cap(S, lambda a: line(a) + 6, 0.010, 32, 8)]
    n = 44 if real else 34
    for i in range(n):
        az = -180 + (i + 0.5) * 360 / n; e = float(line(az)) + rng.uniform(-2, 2)
        P = over(S, [(az, 70, 0.006), (az, lerp(70, e, 0.5), 0.013), (az + rng.uniform(-2, 2), e + 6, 0.016), (az, e - 1, 0.012)], 7)
        L.append(lock(P, 0.012 if real else 0.013, 0.006, center=S.c, taper=(0.7, 1.0, 0.3 if real else 0.75), seed=rng.random(), seg=6))
    m = groom_merge(L); return soften(m, S.c, 0.4)


def peg(a, b, r0, r1, seg=12):
    """Turned wooden limb segment."""
    return along([(r0 * 0.3, 0.0), (r0 * 0.85, 0.03), (r0, 0.10), (lerp(r0, r1, 0.5) * 1.06, 0.5), (r1, 0.90), (r1 * 0.85, 0.97), (r1 * 0.3, 1.0)], a, b, seg)


def build(looks):
    for lw in looks: one(lw)


def one(lw):
    real = lw == 'real'; H = 1.9
    o = A(0, NOSE[1] - NY * K, 0.03)
    fp = real_face(Skel(), o) if real else puppet_face(Skel(), o)
    check(fp, 'pin_' + lw)
    sy, hy = 1.19, 0.80
    b = biped(H, hy, sy, 0.14, 0.43, 1.36, 0.075, 0.11, neck=1.26, toe=0.10, stance=0.09, hz=0.01)
    sk = fp.sk = b.sk; fp.place()
    b.trunk([(0.72, 0.04, 0.03, 0.03, 0), (0.75, 0.11, 0.085, 0.085, 0), (0.82, 0.135, 0.10, 0.10, 0), (0.92, 0.125, 0.095, 0.09, 0), (1.05, 0.118, 0.088, 0.085, 0),
             (1.15, 0.125, 0.085, 0.085, 0), (1.21, 0.12, 0.07, 0.07, 0), (1.245, 0.07, 0.05, 0.05, 0.005), (1.29, 0.04, 0.04, 0.04, 0.01)], e=2.3)
    ua, fa, ha = b['upperarm'], b['forearm'], b['hand']; th, sh, ft = b['thigh'], b['shin'], b['foot']
    g = 1.35 if real else 1.0
    b.limb(ua, fa, [0.034 * g, 0.028 * g], 'upperarm', k=0.02); b.limb(fa, ha, [0.028 * g, 0.024 * g], 'forearm', k=0.015)
    b.limb(th, sh, [0.042 * g, 0.034 * g], 'thigh', k=0.02); b.limb(sh, ft, [0.034 * g, 0.028 * g], 'shin', k=0.015)
    b.mesh(0.008, 4000); b.rebind = 0
    if real: std_helpers(b)
    lk = Look('pinocchio:' + lw, sk, H, scale=0.5)
    hm, hi = hand(b, L=0.17, W=0.085, T=0.034, nf=4 if real else 3, fr=1.05 if real else 1.15, tris=700, wrist=0.026 * g, curl=0.15, spread=1.3, tip=0.95, knuckle=0.3, web=1.2)
    std_sockets(b, hi['grip'], fp.W((0, 0.106, 0)), fp.W(fp.h.mouth_c))
    sk.sock('carry', 'upperchest', (0, 1.0, 0.5))
    lk.add_face(fp, neck_w(fp) if real else None)

    # ---- nose on its own bone so the `nose` effect can stretch it
    if not real:
        z0 = fp.on(0.0, NY)[0][2] * K + o[2]
        root = A(0, NOSE[1] + 0.005, z0 - 0.03); tip = A(0, NOSE[1] - 0.005, z0 + 0.12)
        sk.add('nose', 'head', root, k='none')
        nm = along([(0.058, 0.0), (0.050, 0.2), (0.038, 0.5), (0.028, 0.82), (0.021, 0.94), (0.004, 1.0)], root, tip, 14)
        nm.a['duv'] = nm.a['uv'].copy()
        lk.add(nm, wood((0, 0, 1), '#d0a67a'), 'nose', name='nose')

    # ---- clothes
    shirt = fabric('#e6e2da', 'cloth', 0.8, v=0.04, extra=[vfolds(0.0015, 70, 0.05)])
    blue = fabric('#1f6c98', 'paint' if not real else 'cloth', 0.45 if not real else 0.8, v=0.05, extra=[edge_wear('#8ab0c8', 0.01, 0.4)])
    ys = np.linspace(1.275, 0.93, 12)
    G = drape(b, ys, 32, 0.006, hang=False); sm = cloth(G, True, 0.004, (True, False)); b.bind(sm, 3); lk.add(sm, shirt, name='shirt')
    # collar
    a = np.linspace(-np.pi, np.pi, 28, endpoint=False)
    ringp = lambda r, y, dz=0.0: np.stack([np.sin(a) * r, y + 0 * a, 0.01 + dz + np.cos(a) * r], 1)
    lk.add(cloth(np.array([ringp(0.05, 1.285), ringp(0.062, 1.275), ringp(0.085, 1.245)]), True, 0.004), shirt, 'upperchest', name='collar')
    # shorts: a round painted block
    c = Clay(); c.ell((0, 0.855, 0), (0.15, 0.14, 0.125), k=0.02, e=2.2); c.plane((0, 0.955, 0), (0, 1, 0), k=0.01)
    c.cone(th + A(0, 0.02, 0), lerp(th, sh, 0.36), 0.056, 0.050, k=0.03, sym=True)
    d = norm(sh - th)
    with c.group('sub', k=0.004):
        c.limb(lerp(th, sh, 0.40), lerp(th, sh, 0.8), 0.08, 0.08, sym=True)
    pm = c.mesh(0.007, tris=1400)
    lw_ = sstep(0.80, 0.70, pm.v[:, 1]) * sstep(0.0, 0.05, np.abs(pm.v[:, 0]))
    sk.blend(pm, {'hips': 1 - lw_, 'thigh_l': lw_ * (pm.v[:, 0] > 0), 'thigh_r': lw_ * (pm.v[:, 0] <= 0)})
    lk.add(pm, blue, name='shorts')
    # braces and buttons
    navy = fabric('#1e2438', 'cloth', 0.7)
    for s in (1, -1):
        P = []
        cc = A(s * 0.06, 1.13, 0)
        for y in (0.95, 1.03): P.append(b.front(s * 0.06, y, 0.011))
        for an in np.linspace(-0.3, np.pi + 0.3, 11):
            dd = A(0, math.sin(an), math.cos(an)); P.append(b.torso.hit([cc], [dd], 0.5, mode=1)[0] + dd * 0.011)
        for y in (1.03, 0.95): P.append(b.front(s * 0.06, y, 0.011, back=True))
        Q = curve(P, 28); st = band(Q, 0.026, 0.006, out=norm((Q - A(s * 0.06, 1.1, 0)) * A(0, 1, 1)), closed=False); b.bind(st, 2); lk.add(st, navy, name='brace')
    gold = metal('#d8a838', 0.35)
    lk.add(buttons(sm, [(0, y, 0) for y in (1.00, 1.08, 1.16)], 0.017, h=0.6, seg=10), gold, 'chest', name='buttons')
    lk.add(buttons(pm, [(s * 0.058, 0.925, 0) for s in (1, -1)], 0.016, h=0.6, seg=10), gold, 'hips', name='buttons')

    # ---- limbs
    sock = fabric('#e8e6e2', 'knit', 0.85, v=0.03)
    if real:
        flesh = soft(SKIN, extra=[])
        for m in (arm(b, 0.1, 1.0), legs(b, to=0.75, frm=0.2)):
            m.fill('p1', 0.2); lk.add(m, flesh, sym=True, name='limb')
        lk.add(arm(b, -0.05, 0.35, gap=0.012, thick=0.005, ease=lambda t: 0.012 * np.sin(np.pi * t)), shirt, sym=True, name='sleeve')
        lk.add(legs(b, frm=0.7, to=1.0, gap=0.006, thick=0.004, rows=6), sock, sym=True, name='sock')
        nk = along([(0.05, 0), (0.062, 0.5), (0.06, 1)], (0, 1.22, 0.0), fp.W((0, -0.13, -0.02)), 14); sk.blend(nk, {'neck': 0.6, 'upperchest': 0.4}); lk.add(nk, flesh, name='neck')
        lk.add(hm, glove_or_skin(SKIN), sym=True, name='hand')
    else:
        wx, wy, jw = wood((1, 0, 0)), wood((0, 1, 0)), wood((0, 1, 0), '#b88a5c')
        X = A(1, 0, 0)
        lk.add(peg(ua, fa - X * 0.012, 0.034, 0.028), wx, 'upperarm_l', sym=True)
        lk.add(peg(fa + X * 0.012, ha, 0.029, 0.024), wx, 'forearm_l', sym=True)
        lk.add(blob(ua, 0.038), jw, 'upperarm_l', sym=True); lk.add(blob(fa, 0.029), jw, {'upperarm_l': 0.5, 'forearm_l': 0.5}, sym=True)
        lk.add(peg(th, sh - d * 0.015, 0.042, 0.034), wy, 'thigh_l', sym=True)
        lk.add(blob(sh, 0.035), jw, {'thigh_l': 0.5, 'shin_l': 0.5}, sym=True)
        d2 = norm(ft - sh); mid = lerp(sh, ft, 0.55)
        lk.add(peg(sh + d2 * 0.015, mid + d2 * 0.02, 0.035, 0.030), wy, 'shin_l', sym=True)
        lk.add(along([(0.03, 0), (0.036, 0.02), (0.036, 0.12), (0.033, 0.15), (0.031, 0.9), (0.02, 1)], mid, ft + d2 * 0.02, 12), sock, 'shin_l', sym=True)
        lk.add(along([(0.045, 0), (0.045, 1)], (0, 1.22, 0.01), (0, 1.36, 0.01), 12), wy, 'neck', name='neck')
        lk.add(hm, fabric('#ecebe6', 'cloth', 0.7, v=0.03), sym=True, name='glove')
        lk.add(along([(0.026, 0), (0.036, 0.2), (0.036, 0.8), (0.03, 1)], ha - X * 0.035, ha + X * 0.01, 12), fabric('#ecebe6', 'cloth', 0.7), 'hand_l', sym=True)

    # shoes
    c = Clay(); x = ft[0]
    c.ell((x, 0.06, 0.06), (0.072, 0.07, 0.125), k=0.02, e=2.3); c.ell((x, 0.065, -0.02), (0.06, 0.07, 0.065), k=0.02); c.plane((x, 0, 0), (0, -1, 0), k=0.006)
    shoe = c.mesh(0.006, tris=500); shoe.a['sole'] = sstep(0.022, 0.014, shoe.v[:, 1]); foot_w(b, shoe)
    lk.add(shoe, M('gloss', '#8a1c18', 0.28, [vary(0.08, 20), lambda t: t.mix('#2a1410', t['sole'])]), sym=True, name='shoe')

    # hair and hat
    hmat = hair_mat(HAIR, HAIR2, rough=0.55) if real else M('wood', HAIR, 0.5, [vary(0.15, 30, HAIR2, 0.5), grain((0, 1, 0), 200, 0.2, 0.001)])
    if real:
        H_, C_ = wavy_crop(fp, vol=0.014, fore=0.012, n=56)
        lk.add(to_world(fp, H_), hmat, 'head', name='hair')
        if C_ is not None: lk.add(to_world(fp, C_), card_mat(HAIR, HAIR2), 'head', group='body:cards')
    else: lk.add(to_world(fp, bowl(fp, real)), hmat, 'head', name='hair')
    hm_ = hat().xform(t=(0, 0.072, -0.008), rot=(-6, 0, 3))
    if not real: lk.add(to_world(fp, hm_), M('paint', '#d8a818', 0.55, [vary(0.08, 20), stains('#a87810', 0.3, 12, 0.3)]), 'head', name='hat')

    lk.meta.update(face_meta(fp, dict(iris='#3c6c9c', iris2='#80a8c8', size=0.62 if not real else 0.62, pupil=0.35, sclera='#e8e4dc', range=0.6),
                             sss='#ff6040', body=measure(b, faceSize=0.56, armDown=76),
                             face=dict(rest=rest(smile=0.25 if real else 0.1), gain=gain(jawOpen=1.3, smile=1.2, frown=1.3, browUp=1.2, browIn=1.2))))
    if not real: lk.meta['nose'] = 1
    emit(b if real else None, lk, None, 'pinocchio_' + lw, 1024 if not real else 768, ssize=512)


if __name__ == '__main__':
    main({'puppet': build, 'real': build})
