"""Canonical skeleton shared by every shared character.
T-pose, facing +Z, character's left is +X, Y up, identity rest rotations."""
import numpy as np

BONES = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head']
PARENT = {'hips': None, 'spine': 'hips', 'chest': 'spine', 'upperChest': 'chest', 'neck': 'upperChest', 'head': 'neck'}
for s in 'LR':
    for b, p in [('shoulder', 'upperChest'), ('upperArm', 'shoulder' + s), ('foreArm', 'upperArm' + s), ('hand', 'foreArm' + s),
                 ('thumb', 'hand' + s), ('thumb2', 'thumb' + s), ('index', 'hand' + s), ('index2', 'index' + s), ('fingers', 'hand' + s), ('fingers2', 'fingers' + s)]:
        BONES.append(b + s); PARENT[b + s] = p
for s in 'LR':
    for b, p in [('thigh', 'hips'), ('shin', 'thigh' + s), ('foot', 'shin' + s), ('toe', 'foot' + s)]:
        BONES.append(b + s); PARENT[b + s] = p
BI = {b: i for i, b in enumerate(BONES)}

# MakeHuman game_engine bone -> canonical
MH = {'pelvis': 'hips', 'Root': 'hips', 'spine_01': 'spine', 'spine_02': 'chest', 'spine_03': 'upperChest', 'neck_01': 'neck', 'head': 'head'}
for s, m in (('L', 'l'), ('R', 'r')):
    MH.update({f'clavicle_{m}': 'shoulder' + s, f'upperarm_{m}': 'upperArm' + s, f'lowerarm_{m}': 'foreArm' + s, f'hand_{m}': 'hand' + s,
               f'thumb_01_{m}': 'thumb' + s, f'thumb_02_{m}': 'thumb2' + s, f'thumb_03_{m}': 'thumb2' + s,
               f'index_01_{m}': 'index' + s, f'index_02_{m}': 'index2' + s, f'index_03_{m}': 'index2' + s,
               f'thigh_{m}': 'thigh' + s, f'calf_{m}': 'shin' + s, f'foot_{m}': 'foot' + s, f'ball_{m}': 'toe' + s})
    for f in ('middle', 'ring', 'pinky'):
        MH[f'{f}_01_{m}'] = 'fingers' + s; MH[f'{f}_02_{m}'] = 'fingers2' + s; MH[f'{f}_03_{m}'] = 'fingers2' + s


def norm(v):
    v = np.asarray(v, float); n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-12)


def frame(d, ref):
    """Rotation whose columns are (d, ref', d x ref')."""
    x = norm(d); y = np.asarray(ref, float) - x * np.dot(ref, x); y = norm(y); z = np.cross(x, y)
    return np.stack([x, y, z], 1)


def align(d0, r0, d1, r1):
    """Rotation taking direction d0/ref r0 onto d1/r1."""
    return frame(d1, r1) @ frame(d0, r0).T


def swing(a, b):
    a, b = norm(a), norm(b); v = np.cross(a, b); c = np.dot(a, b)
    if c < -0.9999:
        ax = norm(np.cross(a, [1, 0, 0] if abs(a[0]) < 0.9 else [0, 1, 0])); return 2 * np.outer(ax, ax) - np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def rot(axis, deg):
    a = np.radians(deg); x, y, z = norm(axis); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])

# Bones shipped to the game. Fingers are curled once and merged into the hand;
# four skirt bones let the hem of a bolt swing.
GAME = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head'] + \
       [b + s for s in 'LR' for b in ('shoulder', 'upperArm', 'foreArm', 'hand')] + \
       [b + s for s in 'LR' for b in ('thigh', 'shin', 'foot', 'toe')]
SKIRT = ['skirtF', 'skirtB', 'skirtL', 'skirtR']
GI = {b: i for i, b in enumerate(GAME + SKIRT)}
GPARENT = [GI[PARENT[b]] if PARENT[b] else -1 for b in GAME] + [0] * 4
