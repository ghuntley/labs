"""The shared skeleton, read from the cast kit, with paths and small helpers for the motion build.
T-pose, facing +Z, the figure's left is +X, Y up, identity rest rotations."""
import json, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '../../../..'))
sys.dont_write_bytecode = True
sys.path.append(os.path.join(HERE, '../../tools'))
from pack import Pack  # noqa: E402,F401

SRC = os.environ.get('DC_SRC', '/tmp/src')
WORK = os.environ.get('DC_WORK', '/tmp/work')
OUT = os.environ.get('DC_OUT', f'{ROOT}/games/dark-city/assets/perform')
os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)
RB_REF = {'m': 'Male_Adult_08', 'f': 'Female_Adult_08'}

KIT = json.load(open(f'{ROOT}/games/dark-city/assets/cast/kit.json'))
BONES = KIT['bones']
TRACKS = BONES[:KIT['tracks'] if isinstance(KIT['tracks'], int) else len(KIT['tracks'])]
PARENT = {b: (BONES[p] if p >= 0 else None) for b, p in zip(BONES, KIT['parent'])}
RB = {'hips': 'Pelvis', 'spine': 'Spine', 'chest': 'Spine1', 'upperChest': 'Spine2', 'neck': 'Neck', 'head': 'Head'}
for s in 'LR':
    for b, r in [('shoulder', 'Clavicle'), ('upperArm', 'UpperArm'), ('foreArm', 'Forearm'), ('hand', 'Hand'), ('thigh', 'Thigh'), ('shin', 'Calf'), ('foot', 'Foot'), ('toe', 'Toe0')]:
        RB[b + s] = f'{s} {r}'


class Frame:
    def __init__(s, name):
        f = KIT['frames'][name]; s.name, s.h, s.sex = name, f['h'], f['sex']
        s.J = {b: np.array(j, float) for b, j in zip(BONES, f['joints'])}


def frame(name): return Frame(name)


def norm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def sstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def basis(d, ref):
    x = norm(d); y = norm(np.asarray(ref, float) - x * np.dot(ref, x)); return np.stack([x, y, np.cross(x, y)], 1)


def align(d0, r0, d1, r1): return basis(d1, r1) @ basis(d0, r0).T


def swing(a, b):
    a, b = norm(a), norm(b); v = np.cross(a, b); c = np.dot(a, b)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)
