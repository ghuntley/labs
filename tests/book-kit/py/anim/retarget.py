"""Retargets any humanoid Take onto the canonical rig.

  m = retarget(take)                         # automatic mapping, rest pose from the take
  cal = calibrate(rest, samples, mapping)    # one calibration shared by many takes of a source
  m = apply(cal, take)

Every canonical bone gets a fixed correction C so that W = R_source @ C is the rotation away
from the canonical T-pose.
"""
import re, os, sys, glob
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
import sources

LIMB_KEYS = ('clav', 'ua', 'fa', 'hand', 'th', 'sh', 'ft', 'toe')
CORE_KEYS = ('hips', 'spine', 'chest', 'chest2', 'neck', 'head')
FINGERS = ('thumb', 'idx', 'mid', 'ring', 'pinky')


def table(core, limb, fmt, fingers=None, ffmt=None):
    m = {k: v for k, v in zip(CORE_KEYS, core) if v}
    f = {}
    for s in 'LR':
        for k, v in zip(LIMB_KEYS, limb):
            if v: m[k + s] = fmt(s, v)
        if fingers: f[s] = [[ffmt(s, n, i) for i in range(3)] for n in fingers]
    return m, f


_MB = ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase')
_side = lambda s: 'Left' if s == 'L' else 'Right'
PRESETS = {
    'biped': table(('Bip01 Pelvis', 'Bip01 Spine', 'Bip01 Spine1', 'Bip01 Spine2', 'Bip01 Neck', 'Bip01 Head'),
                   ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0'), lambda s, v: f'Bip01 {s} {v}',
                   '01234', lambda s, n, i: f'Bip01 {s} Finger{n}{i or ""}'),
    'ue': table(('pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'),
                ('clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball'), lambda s, v: f'{v}_{s.lower()}',
                ('thumb', 'index', 'middle', 'ring', 'pinky'), lambda s, n, i: f'{n}_0{i + 1}_{s.lower()}'),
    'rigify': table(('DEF-hips', 'DEF-spine.001', 'DEF-spine.002', 'DEF-spine.003', 'DEF-neck', 'DEF-head'),
                    ('shoulder', 'upper_arm', 'forearm', 'hand', 'thigh', 'shin', 'foot', 'toe'), lambda s, v: f'DEF-{v}.{s}',
                    ('thumb', 'f_index', 'f_middle', 'f_ring', 'f_pinky'), lambda s, n, i: f'DEF-{n}.0{i + 1}.{s}'),
    'accad': table(('Hips', None, 'Spine', 'Spine1', 'Neck', 'Head'), _MB, lambda s, v: _side(s) + v),
    'cmu': table(('Hips', None, 'Spine', 'Spine1', None, 'Head'), _MB, lambda s, v: _side(s) + v),
    'mixamo': table(('mixamorig:Hips', 'mixamorig:Spine', 'mixamorig:Spine1', 'mixamorig:Spine2', 'mixamorig:Neck', 'mixamorig:Head'), _MB,
                    lambda s, v: 'mixamorig:' + _side(s) + v, ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky'), lambda s, n, i: f'mixamorig:{_side(s)}Hand{n}{i + 1}'),
    'style100': table(('Hips', 'Chest', 'Chest2', 'Chest4', 'Neck', 'Head'),
                      ('Collar', 'Shoulder', 'Elbow', 'Wrist', 'Hip', 'Knee', 'Ankle', 'Toe'), lambda s, v: _side(s) + v),
    'touche': table(('COG', 'spine_01', 'spine_02', 'sternum', 'neck', 'head'),
                    ('shoulder', 'arm', 'elbow', 'wrist', 'leg', 'knee', 'ankle', 'ball'), lambda s, v: f'{s.lower()}_{v}'),
    'vrmc': table(('Hips', 'Spine', None, 'Chest', 'Neck', 'Head'),
                  ('Shoulder', 'UpperArm', 'LowerArm', 'Hand', 'UpperLeg', 'LowerLeg', 'Foot', 'Toes'), lambda s, v: _side(s) + v),
    'soma': table(('Hips', 'Spine1', 'Spine2', 'Chest', 'Neck1', 'Head'),
                  ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'Leg', 'Shin', 'Foot', 'ToeBase'), lambda s, v: _side(s) + v,
                  ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky'), lambda s, n, i: f'{_side(s)}Hand{n}{i + (1 if n == "Thumb" else 2)}'),
    'kit': table(CORE_KEYS, LIMB_KEYS, lambda s, v: v + s),
    'vrm': table(('hips', 'spine', 'chest', 'upperChest', 'neck', 'head'),
                 ('shoulder', 'upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'toe'), lambda s, v: v + s),
}

# ------------------------------------------------------------------ automatic mapping
def split_name(n):
    """-> (side or '', lowercase stem without separators)."""
    n = re.sub(r'^.*[:|]', '', n)
    n = re.sub(r'^(Bip0?\d|DEF|ORG|mixamorig\d*|Armature|J_Bip|CC_Base|valvebiped)[ _\-.:]*', '', n, flags=re.I)
    n = re.sub(r'^Bip0?\d[ _]', '', n, flags=re.I)
    side = ''
    pats = [(r'(?i)left', 'L'), (r'(?i)right', 'R'), (r'(^|[ _.\-])[lL]($|[ _.\-])', 'L'), (r'(^|[ _.\-])[rR]($|[ _.\-])', 'R'),
            (r'(?<=[a-z0-9])L$', 'L'), (r'(?<=[a-z0-9])R$', 'R'), (r'^L(?=[A-Z])', 'L'), (r'^R(?=[A-Z])', 'R')]
    for p, s in pats:
        if re.search(p, n): side = s; n = re.sub(p, ' ', n, count=1); break
    return side, re.sub(r'[^a-z0-9]', '', n.lower())


def auto_map(take):
    names = set(take.names)
    best = max(PRESETS, key=lambda k: sum(v in names for v in PRESETS[k][0].values()))
    m, f = PRESETS[best]
    if sum(v in names for v in m.values()) >= len(m) - 2:
        m = {k: v for k, v in m.items() if v in names}
        if 'head' not in m: m['head'] = next(n for n in take.names if n.lower() == 'head')
        f = f if f and all(x in names for s in f for ch in f[s] for x in ch) else {}
        return m, f
    P = take.P0 if take.P0 is not None else take.P[0]
    kids = {i: [] for i in range(len(take.names))}
    for i, p in enumerate(take.parent):
        if p >= 0: kids[p].append(i)
    info = [split_name(n) for n in take.names]
    skip = re.compile(r'twist|roll|end|nub|tip|leaf|ik|pole|target|ctrl|helper|weapon|prop|attach|socket')
    pats = {'clav': r'clav|collar|shoulder', 'ua': r'upperarm|uparm|^arm$|^ua$|humerus', 'fa': r'forearm|lowerarm|loarm|elbow|^fa$|radius',
            'hand': r'^hand|wrist', 'th': r'thigh|upleg|upperleg|^th$|femur|^leg$|^hip$', 'sh': r'calf|shin|lowerleg|knee|^sh$|tibia|^loleg',
            'ft': r'foot|ankle|^ft$', 'toe': r'toe|ball'}
    m = {}
    for s in 'LR':
        cand = [i for i, (sd, st) in enumerate(info) if sd == s and not skip.search(st)]
        def find(k, among=cand):
            return next((i for i in among if re.search(pats[k], info[i][1])), None)
        got = {k: find(k) for k in LIMB_KEYS}
        # resolve naming clashes by hierarchy
        if got['fa'] is not None and got['ua'] is None: got['ua'] = take.parent[got['fa']]
        if got['ua'] is not None and got['clav'] == got['ua']: got['clav'] = None
        if got['sh'] is None and got['ft'] is not None:
            got['sh'] = take.parent[got['ft']]
            if got['th'] == got['sh'] or got['th'] is None: got['th'] = take.parent[got['sh']]
        if got['ua'] is not None and got['hand'] is not None and got['fa'] is None: got['fa'] = take.parent[got['hand']]
        for k, i in got.items():
            if i is not None and i >= 0: m[k + s] = take.names[i]
    def anc(i):
        out = []
        while i >= 0: out.append(i); i = take.parent[i]
        return out
    a, b = anc(take.idx[m['thL']]), set(anc(take.idx[m['thR']]))
    hips = next(i for i in a if i in b); m['hips'] = take.names[hips]
    head = next((i for i, (sd, st) in enumerate(info) if not sd and re.fullmatch(r'head\d*', st)), None)
    if head is None: head = next(i for i, (sd, st) in enumerate(info) if not sd and 'head' in st)
    m['head'] = take.names[head]
    chain = anc(head)[1:]; chain = chain[:chain.index(hips)][::-1] if hips in chain else chain[::-1]
    top = anc(take.idx[m.get('clavL', m['uaL'])])
    chest = next((i for i in top if i in chain), chain[-1])
    above = chain[chain.index(chest) + 1:]; below = chain[:chain.index(chest)]
    m['chest2'] = take.names[chest]
    if above: m['neck'] = take.names[above[0]]
    below = [i for i in below if np.linalg.norm(P[i] - P[hips]) > 1e-4] or below
    if len(below) >= 2: m['spine'] = take.names[below[0]]; m['chest'] = take.names[below[len(below) // 2]]
    elif below: m['chest'] = take.names[below[0]]
    f = {}
    fp = [r'thumb|finger0', r'index|idx|finger1', r'middle|mid|finger2', r'ring|finger3', r'pinky|little|finger4']
    for s in 'LR':
        ch = []
        for p in fp:
            c = [i for i, (sd, st) in enumerate(info) if sd == s and re.search(p, st) and not re.search(r'meta|carpal|end|nub|tip|leaf', st)]
            c.sort(key=lambda i: len(anc(i)))
            if len(c) >= 3: ch.append([take.names[i] for i in c[:3]])
        if len(ch) == 5: f[s] = ch
    if len(f) < 2: f = {}
    return m, f


# ------------------------------------------------------------------ calibration
class Cal:
    pass


def _get(take, m):
    return {k: take.r(v) for k, v in m.items()}, {k: take.p(v) for k, v in m.items()}


def body_frame(P):
    left = norm((P['thL'] - P['thR']).reshape(-1, 3).mean(0) * [1, 0, 1]); up = np.array([0, 1., 0])
    return np.stack([left, up, np.cross(left, up)], 1)


def leg_len(P):
    return np.mean([np.linalg.norm(P['sh' + s] - P['th' + s], axis=-1).mean() + np.linalg.norm(P['ft' + s] - P['sh' + s], axis=-1).mean() for s in 'LR'])


def hinge_from_samples(R, P, limb):
    u, l, e = LIMBS[limb]
    du, dl = norm(P[l] - P[u]), norm(P[e] - P[l])
    h = np.cross(du, dl); mag = np.linalg.norm(h, axis=1)
    sel = mag > 0.4
    if sel.sum() < 5: sel = mag > 0.2
    if sel.sum() < 3: return None
    hu = mv(T(R[u][sel]), norm(h[sel])).mean(0); hl = mv(T(R[l][sel]), norm(h[sel])).mean(0)
    if np.linalg.norm(hu) < 0.6: return None
    return norm(hu), norm(hl)


def calibrate(rest, samples=(), mapping=None, floor=None, hands='auto', hinge='auto'):
    """rest: (R0 dict-able Take with one or more frames of a neutral standing pose).
    samples: takes used to find elbow and knee hinges."""
    m, f = mapping or auto_map(rest)
    cal = Cal(); cal.map, cal.fing = m, f
    S, SP = _get(rest, m)
    body = body_frame(SP); cal.body = body
    C = {k: mean_rot(S[k]).T @ body for k in m}
    if samples:
        G = {k: np.concatenate([t.r(v) for t in samples]) for k, v in m.items()}
        GP = {k: np.concatenate([t.p(v) for t in samples]) for k, v in m.items()}
    else: G, GP = S, SP
    for limb, (u, l, e) in LIMBS.items():
        du, dl, ch = limb_dirs(limb)
        lu = norm(mv(T(G[u]), norm(GP[l] - GP[u])).mean(0)); ll = norm(mv(T(G[l]), norm(GP[e] - GP[l])).mean(0))
        hs = hinge_from_samples(G, GP, limb) if hinge in ('auto', 'samples') else None
        if hs is None:
            # hinge implied by the rest pose: swing the canonical limb onto the rest limb
            d0 = norm((SP[l] - SP[u]).mean(0)); hw = swing(body @ du, d0) @ (body @ ch)
            hs = (mean_rot(S[u]).T @ hw, mean_rot(S[l]).T @ hw)
        C[u] = frame(lu, hs[0]) @ frame(du, ch).T
        C[l] = frame(ll, hs[1]) @ frame(dl, ch).T
    for s, g in (('L', 1), ('R', -1)):
        h = 'hand' + s
        if f and hands == 'auto':
            fj = lambda i: rest.p(f[s][i][0])
            along = norm(mv(T(S[h]), norm(fj(2) - SP[h])).mean(0)); across = norm(mv(T(S[h]), norm(fj(1) - fj(4))).mean(0))
            C[h] = frame(along, across) @ frame([g, 0, 0.], [0, 0, 1.]).T
        elif hands == 'rest':
            pass
        else:
            # no fingers: assume the mean wrist is neutral and keep the forearm's roll
            rel = mean_rot(T(G['fa' + s]) @ G[h])
            Ch = rel.T @ C['fa' + s]
            end = rest.ends.get(m[h])
            if end is not None and np.linalg.norm(end) > 1e-6: Ch = frame(norm(end), Ch @ [0, 1., 0]) @ frame([g, 0, 0.], [0, 1., 0]).T
            C[h] = Ch
        ft, toe = 'ft' + s, 'toe' + s
        if toe in m:
            d = norm((SP[toe] - SP[ft]).mean(0) * [1, 0, 1]); up = np.array([0, 1., 0])
            fr = np.stack([np.cross(up, d), up, d], 1)
            C[ft] = mean_rot(S[ft]).T @ fr; C[toe] = mean_rot(S[toe]).T @ fr
    cal.C = C; cal.k = LEG / leg_len(SP)
    cal.floor = (SP['ftL'][:, 1].mean() + SP['ftR'][:, 1].mean()) / 2 if floor is None else floor
    cal.hands = hands
    cal.rest_fing = None
    if f:
        cal.rest_fing = {s: _curl_raw(rest, m, f, s).mean(0) for s in 'LR'}
    return cal


def _curl_raw(take, m, f, s):
    """Per-finger flexion angles (F,5) and spread, opposition."""
    w = take.p(m['hand' + s]); out = []
    pts = [[take.p(n) for n in ch] for ch in f[s]]
    for i, (a, b, c) in enumerate(pts):
        u, v, x = norm(a - w), norm(b - a), norm(c - b)
        end = None
        ci = take.idx[f[s][i][2]]
        kid = next((j for j, p in enumerate(take.parent) if p == ci), None)
        ang = np.arccos(np.clip((u * v).sum(-1), -1, 1)) + np.arccos(np.clip((v * x).sum(-1), -1, 1))
        out.append(ang)
    return np.stack(out, 1)


def finger_channels(cal, take, s):
    m, f = cal.map, cal.fing
    raw = _curl_raw(take, m, f, s)
    w = take.p(m['hand' + s]); pts = [[take.p(n) for n in ch] for ch in f[s]]
    g = 1 if s == 'L' else -1
    H = take.r(m['hand' + s]) @ cal.C['hand' + s]          # canonical hand frame
    loc = lambda p: mv(T(H), p - w) * [g, 1, 1]            # x along fingers, -y palm side, +z thumb side
    out = np.zeros((len(take), 7))
    for i in range(1, 5):
        a, b, c = (loc(p) for p in pts[i])
        v, x = norm(b - a), norm(c - b)
        a1 = np.arctan2(-v[:, 1], v[:, 0]); a2 = np.arctan2(-x[:, 1], x[:, 0])
        a2 = a1 + wrap(a2 - a1)
        out[:, i] = np.clip(a2 / 2.9, 0, 1)
    a, b, c = (loc(p) for p in pts[0])
    v, x = norm(b - a), norm(c - b)
    out[:, 0] = np.clip(np.arccos(np.clip((v * x).sum(-1), -1, 1)) / 1.0, 0, 1)
    t = norm(c - a)
    out[:, 6] = np.clip((-t[:, 1] - 0.25) / 0.6 + (-t[:, 2]) * 0.8, 0, 1)
    i1, i4 = norm(loc(pts[1][1]) - loc(pts[1][0])), norm(loc(pts[4][1]) - loc(pts[4][0]))
    sp = np.arctan2(i1[:, 2], i1[:, 0]) - np.arctan2(i4[:, 2], i4[:, 0])
    out[:, 5] = np.clip(sp / 0.6, 0, 1) * (1 - np.clip(out[:, 1:5].mean(1) * 1.6, 0, 1))
    return out


def apply(cal, take, floor=None, src=''):
    G, P = _get(take, cal.map)
    F = len(take); W = np.tile(np.eye(3), (F, NB, 1, 1)); have = set(cal.map)
    for k in have: W[:, B[k]] = G[k] @ cal.C[k]
    if 'chest' not in have: W[:, B['chest']] = slerp(W[:, 0], W[:, 3], 0.6)
    if 'spine' not in have: W[:, B['spine']] = slerp(W[:, 0], W[:, 2], 0.5)
    if 'neck' not in have: W[:, B['neck']] = slerp(W[:, 3], W[:, 5], 0.5)
    for s in 'LR':
        if 'clav' + s not in have: W[:, B['clav' + s]] = W[:, 3]
        if 'toe' + s not in have: W[:, B['toe' + s]] = W[:, B['ft' + s]]
        if cal.hands == 'follow': W[:, B['hand' + s]] = W[:, B['fa' + s]]
    k = cal.k; fl = cal.floor if floor is None else floor
    def place(p):
        q = p * k; q = q.copy(); q[..., 1] = (p[..., 1] - fl) * k + ANKLE; return q
    mid = place((P['thL'] + P['thR']) / 2)
    root = mid + mv(W[:, 0], J[0] - MID)
    m = Motion(W, root, take.fps)
    m.meta['src'] = src or take.src
    if cal.fing:
        for s, o in (('L', 0), ('R', 7)): m.c[:, o:o + 7] = finger_channels(cal, take, s)
    return m


def rest_take(take, which='rest'):
    if which == 'first': R, P = take.extra['first']
    elif which == 'rest': R, P = take.R0, take.P0
    else: return take
    return sources.Take(take.names, take.parent, R[None], P[None], take.fps, ends=take.ends)


def auto_floor(cal, take, pct=8):
    lo = np.minimum(take.p(cal.map['ftL'])[:, 1], take.p(cal.map['ftR'])[:, 1])
    return np.percentile(lo, pct)


def retarget(take, mapping=None, samples=None, floor='auto'):
    """One-call retargeting of an arbitrary humanoid take."""
    mp = mapping or auto_map(take)
    rest = rest_take(take) if take.R0 is not None else take.cut(0, 1)
    cal = calibrate(rest, samples or [take], mp)
    return apply(cal, take, auto_floor(cal, take) if floor == 'auto' else floor)


# ------------------------------------------------------------------ per-source front ends
_cache = {}


def _cached(key, fn):
    if key not in _cache: _cache[key] = fn()
    return _cache[key]


def rocketbox(name):
    d = f'{sources.SRC}/rbd'; sex = name[0]
    def mk():
        rest = sources.read_npz(f'{d}/{"Male_Adult_20" if sex == "m" else "Female_Adult_07"}.npz')
        smp = [sources.read_npz(f'{d}/{sex}_{x}.npz') for x in ('run_neutral', 'walk_neutral', 'gestic_talk_neutral_01', 'sit_chair_idle_neutral_01')]
        return calibrate(rest, smp, PRESETS['biped'])
    cal = _cached('rb' + sex, mk)
    t = sources.read_npz(f'{d}/{name}.npz')
    # takes differ slightly in leg length from the reference avatar
    P = {k: t.p(cal.map[k]) for k in ('thL', 'shL', 'ftL', 'thR', 'shR', 'ftR')}
    k0, f0 = cal.k, cal.floor
    cal.k = LEG / leg_len(P); cal.floor = f0 * k0 / cal.k
    try: return apply(cal, t, src='rocketbox')
    finally: cal.k, cal.floor = k0, f0


def ual_file(which):
    import fetch; return fetch.ual(which)


def ual(name, which=None):
    for w in ([which] if which else [1, 2]):
        g = _cached(f'g{w}', lambda: sources.Gltf(ual_file(w)))
        if name in g.anims: break
    else: raise KeyError(name)
    def mk():
        rest = g.take('A_TPose').cut(0, 1)
        smp = [g.take(n, 10) for n in list(g.anims)[1::3]]
        return calibrate(rest, smp, auto_map(rest))
    return apply(_cached(f'u{w}', mk), g.take(name), src='ual')


def accad(name, subject='Male2'):
    files = _cached('af' + subject, lambda: {os.path.basename(f)[len(subject) + 1:-4]: f for f in glob.glob(f'{sources.SRC}/accad/{subject}/**/*.bvh', recursive=True)})
    def mk():
        stand = sources.read_bvh(files[next(k for k in sorted(files) if k.endswith('_Stand'))])
        pick = [k for k in sorted(files) if re.search(r'_(Walk1?|Run|Crouch|PickUpBox|SwingArms|Swing|JabLeft|CrossRight|HookLeft|HookRight)$', k)]
        return calibrate(stand, [sources.read_bvh(files[k]) for k in pick], PRESETS['accad'])
    return apply(_cached('a' + subject, mk), sources.read_bvh(files[name]), src='accad')


def cmu(name, limit=60):
    t = sources.read_bvh(f'{sources.SRC}/cmu/{name}.bvh', first=1, limit=limit)
    cal = calibrate(rest_take(t, 'first'), [t], PRESETS['cmu'], hands='follow')
    m = apply(cal, t, auto_floor(cal, t), src='cmu')
    for s in 'LR':
        m.W[:, B['clav' + s]] = slerp(m.W[:, 3], m.W[:, B['clav' + s]], 0.6)
        m.W[:, B['toe' + s]] = m.W[:, B['ft' + s]]
    m.W = smooth_rot(m.W, 0.8); m.root = smooth(m.root, 0.8)
    return m


def style100(name):
    """100STYLE (CC BY 4.0) through the Project Motion conversion, e.g. 'neutral-sw'."""
    f = f'{sources.SRC}/pm/style-{name}.bvh'
    if not os.path.exists(f):
        import fetch; fetch.pm(f'100style/style-{name}.bvh')
    t = sources.read_bvh(f, limit=40)
    cal = calibrate(rest_take(t), [t], PRESETS['vrmc'], hands='follow')
    m = apply(cal, t, auto_floor(cal, t), src='100style')
    m.W = smooth_rot(m.W, 0.7); m.root = smooth(m.root, 0.7)
    return m


def gen(name):
    """Motion generated by generate.py."""
    t = sources.read_npz(f'{sources.SRC}/gen/{name}.npz')
    cal = _cached('gen', lambda: calibrate(rest_take(t), (), PRESETS['soma'], hinge='rest'))
    m = apply(cal, t, src='kimodo')
    m.hand('LR', 'relaxed')
    return m


def load(spec):
    """'rb:m_walk_neutral', 'ual:Sword_Idle', 'accad:B3_Walk', 'accad:Female1/B03_Walk1', 'cmu:90_18', or a file path."""
    kind, _, arg = spec.partition(':')
    key = re.sub(r'[^A-Za-z0-9_.-]', '_', spec)
    path = f'{sources.WORK}/raw/{key}.npz'
    if os.path.exists(path): return Motion.load(path)
    if kind == 'rb': m = rocketbox(arg)
    elif kind == 'ual': m = ual(arg)
    elif kind == 'accad': m = accad(*reversed(arg.split('/'))) if '/' in arg else accad(arg)
    elif kind == 'cmu': m = cmu(arg)
    elif kind == 'touche':
        import touche; m = touche.load(arg)
    elif kind == 'style': m = style100(arg)
    elif kind == 'gen': m = gen(arg)
    else:
        f, _, clip = spec.partition('#')
        if f.endswith('.bvh'): m = retarget(sources.read_bvh(f))
        elif f.endswith(('.glb', '.gltf')):
            g = sources.Gltf(f); m = retarget(g.take(clip or next(iter(g.anims))))
        else: m = retarget(sources.read_npz(f))
    m.save(path)
    return m
