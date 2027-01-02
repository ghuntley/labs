# The shared skeleton and how Rocketbox bipeds fold onto it.
# Model space: +y up, facing +z, the figure's left toward +x. The bind pose is a T-pose.
import os, sys, re, json, struct, zlib
import numpy as np
sys.dont_write_bytecode = True

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '../../../..'))
ASSETS = os.path.join(REPO, 'games/neuromancer/assets')
SRC = os.environ.get('NM_SRC', '/tmp/src')
WORK = os.environ.get('NM_CAST', '/tmp/cast')
os.makedirs(WORK, exist_ok=True)
if os.path.join(HERE, '../world') not in sys.path: sys.path.append(os.path.join(HERE, '../world'))

# The first 26 bones carry animation tracks; the rest are driven at runtime.
BONES = ['hips', 'spine', 'chest', 'chest2', 'neck', 'head', 'clavL', 'uaL', 'faL', 'handL', 'fingL', 'fing2L',
         'clavR', 'uaR', 'faR', 'handR', 'fingR', 'fing2R', 'thL', 'shL', 'ftL', 'toeL', 'thR', 'shR', 'ftR', 'toeR']
PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 9, 10, 3, 12, 13, 14, 15, 16, 0, 18, 19, 20, 0, 22, 23, 24]
NT = len(BONES)
B = {b: i for i, b in enumerate(BONES)}
def _extra(n, p): B[n] = len(BONES); BONES.append(n); PAR.append(B[p])
for s in 'LR':
    _extra('thumb' + s, 'hand' + s); _extra('thumb2' + s, 'thumb' + s); _extra('idx' + s, 'hand' + s); _extra('idx2' + s, 'idx' + s)
    _extra('twist' + s, 'fa' + s)
_extra('eyeL', 'head'); _extra('eyeR', 'head'); _extra('hair', 'head'); _extra('hair2', 'hair')
NB = len(BONES)

CORE = {'hips': 'Pelvis', 'spine': 'Spine', 'chest': 'Spine1', 'chest2': 'Spine2', 'neck': 'Neck', 'head': 'Head'}
LIMB = {'clav': 'Clavicle', 'ua': 'UpperArm', 'fa': 'Forearm', 'hand': 'Hand', 'fing': 'Finger2', 'fing2': 'Finger21',
        'th': 'Thigh', 'sh': 'Calf', 'ft': 'Foot', 'toe': 'Toe0', 'thumb': 'Finger0', 'thumb2': 'Finger01', 'idx': 'Finger1', 'idx2': 'Finger11'}
def src_name(b): return CORE[b] if b in CORE else f'{b[-1]} {LIMB[b[:-1]]}'
INV = {src_name(b): b for b in BONES if b in CORE or b[:-1] in LIMB}

def target(n):
    """Rig bone for a biped bone name (without the 'Bip01 ' prefix), or None to follow the parent."""
    if n in INV: return B[INV[n]]
    if n in ('LEye', 'REye'): return B['eye' + n[0]]
    m = re.match(r'([LR]) Finger(\d)(\d?)', n)
    if m:
        s, f, k = m.groups()
        base = {'0': 'thumb', '1': 'idx'}.get(f, 'fing')
        return B[base + ('2' if k else '') + s]
    if re.match(r'[LR] Toe', n): return B['toe' + n[0]]
    if re.match(r'[LRM][A-Z]', n): return B['head']
    return None

# Facial shapes: name -> {shape key: weight}
def both(a, b, w=1.0): return {a: w, b: w}
SHAPES = {
    'aa': {'AA_VI_10_aa': 1}, 'ee': {'AA_VI_11_E': 1}, 'oh': {'AA_VI_13_O': 1}, 'oo': {'AA_VI_14_U': 1},
    'mm': {'AA_VI_01_PP': 1}, 'ff': {'AA_VI_02_FF': 1}, 'ss': {'AA_VI_07_SS': 1}, 'ch': {'AA_VI_06_CH': 1},
    'blink': both('AK_09_EyeBlinkLeft', 'AK_10_EyeBlinkRight'),
    'smile': {**both('AK_44_MouthSmileLeft', 'AK_45_MouthSmileRight'), **both('AK_07_CheekSquintLeft', 'AK_08_CheekSquintRight', .6)},
    'frown': {**both('AK_30_MouthFrownLeft', 'AK_31_MouthFrownRight'), 'AK_42_MouthShrugLower': .4},
    'browDown': {**both('AK_01_BrowDownLeft', 'AK_02_BrowDownRight'), **both('AK_50_NoseSneerLeft', 'AK_51_NoseSneerRight', .25)},
    'browUp': {**both('AK_04_BrowOuterUpLeft', 'AK_05_BrowOuterUpRight'), 'AK_03_BrowInnerUp': .6},
    'worry': {'AK_03_BrowInnerUp': 1, **both('AK_01_BrowDownLeft', 'AK_02_BrowDownRight', .3)},
    'squint': both('AK_19_EyeSquintLeft', 'AK_20_EyeSquintRight'),
    'wide': both('AK_21_EyeWideLeft', 'AK_22_EyeWideRight'),
    'smirk': {'AK_44_MouthSmileLeft': .9, 'AK_28_MouthDimpleLeft': .6, 'AK_19_EyeSquintLeft': .3},
    'press': {**both('AK_36_MouthPressLeft', 'AK_37_MouthPressRight'), 'AK_40_MouthRollLower': .4},
}
SHAPE_NAMES = list(SHAPES)
# The source shapes are timid; these bring a weight of one to a clear expression.
GAIN = {'aa': .7, 'ee': 1.3, 'oh': 1.0, 'oo': 2.2, 'mm': 1.2, 'ff': 1.1, 'ss': 1.4, 'ch': 1.1, 'blink': 1.0, 'smile': 1.7, 'frown': 2.0, 'browDown': 1.8,
        'browUp': 1.7, 'worry': 1.3, 'squint': 2.6, 'wide': 2.2, 'smirk': 2.0, 'press': 1.3}

# ------------------------------------------------------------------ maths
C3 = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.]])   # Blender -> game
def conv(v): return np.asarray(v, float) @ C3.T
def norm(v): v = np.asarray(v, float); return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def sstep(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rot_between(a, b):
    a, b = norm(a), norm(b); v = np.cross(a, b); c = a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)
def axis_rot(ax, ang):
    ax = norm(ax); c, s = np.cos(ang), np.sin(ang)
    K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
    return np.eye(3) * c + s * K + (1 - c) * np.outer(ax, ax)
def frame(d, side):
    d = norm(d); s = norm(side - d * (side @ d)); return np.stack([d, s, np.cross(d, s)], 1)

# Limb directions of the T-pose the base clips were made for (left side).
REF = {'ua': (1, 0, -0.018), 'fa': (1, 0, 0.015), 'hand': (1, 0, 0.04), 'fing': (1, 0, -0.03), 'th': (0, -1, -0.0075), 'sh': (0, -1, -0.08)}
CHILD = {'ua': 'fa', 'fa': 'hand', 'hand': 'fing', 'fing': 'fing2', 'th': 'sh', 'sh': 'ft'}

def tpose(sj):
    """sj(name) -> biped joint in game space. Returns per-bone rotations and T-posed joints for the 26 tracked bones."""
    S = np.array([sj(src_name(b)) for b in BONES[:NT]]); T = S.copy(); R = np.tile(np.eye(3), (NT, 1, 1))
    for i in range(NT):
        b = BONES[i]; p = PAR[i]
        if p >= 0: T[i] = T[p] + R[p] @ (S[i] - S[p]); R[i] = R[p]
        k, s = b[:-1], b[-1]
        if k in CHILD:
            c = B[CHILD[k] + s]; d0 = S[c] - S[i]; d1 = np.array(REF[k], float) * (1 if s == 'L' else -1, 1, 1)
            if k in ('hand', 'fing'): R[i] = frame(d1, np.array([0, 0, 1.])) @ frame(d0, sj(f'{s} Finger1') - sj(f'{s} Finger4')).T
            elif k == 'fa':
                # share some of the wrist's twist along the forearm
                R0 = rot_between(d0, d1); Rh = frame(np.array(REF['hand']) * (1 if s == 'L' else -1, 1, 1), np.array([0, 0, 1.])) @ frame(S[B['fing' + s]] - S[c], sj(f'{s} Finger1') - sj(f'{s} Finger4')).T
                tw = Rh @ R0.T; R[i] = axis_rot([1, 0, 0], np.arctan2(tw[2, 1], tw[1, 1]) * 0.5) @ R0
            else: R[i] = rot_between(d0, d1)
        elif k == 'ft':
            d0 = S[B['toe' + s]] - S[i]; R[i] = axis_rot([0, 1, 0], -np.arctan2(d0[0], d0[2]))
    return S, R, T

# ------------------------------------------------------------------ container
class Pack:
    def __init__(s): s.buf = bytearray()
    def add(s, a, t=None):
        a = np.ascontiguousarray(a, dtype=t)
        while len(s.buf) % 4: s.buf.append(0)
        o = len(s.buf); s.buf += a.tobytes(); return [o, int(a.size)]
    def save(s, path, meta):
        h = json.dumps(meta, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, 'wb').write(zlib.compress(b'NMR1' + struct.pack('<I', len(h)) + h + bytes(s.buf), 9))
        return os.path.getsize(path)
def load(path):
    b = zlib.decompress(open(path, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]
    return json.loads(b[8:8 + n]), b[8 + n:]
def arr(buf, r, t): return np.frombuffer(buf, dtype=t, count=r[1], offset=r[0])
def delta(a): return np.diff(np.asarray(a).astype('<i4').reshape(len(a), -1).T, axis=1, prepend=0).astype('<i2')
