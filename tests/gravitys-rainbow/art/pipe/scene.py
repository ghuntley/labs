"""Optional helper for authoring a set in Python. Writes the scene.glb and scene.json that build.py reads.
Blender users can export the same two files themselves (see ../README.md).

    S = Scene('roof'); brick = S.mat('brick', ph='red_brick_03', depth=0.03)
    S.box(brick, (0, 0, 0), (4, 3, 0.3)); S.model('Barrel_01', (1, 0, 1), yaw=0.4)
    S.light('point', pos=(0, 2.5, 0), color=2700, power=6); S.save()
"""
import os, sys, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from common import WORK, lin
import glb, fetch


def xf(pos=(0, 0, 0), yaw=0.0, scale=1.0, pitch=0.0, roll=0.0):
    cy, sy, cp, sp, cr, sr = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    Y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]); X = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]); Z = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    M = np.eye(4); M[:3, :3] = (Y @ X @ Z) * np.broadcast_to(scale, 3); M[:3, 3] = pos; return M


class Scene:
    def __init__(s, id, **cfg):
        s.id, s.dir = id, f'{WORK}/{id}'; os.makedirs(s.dir, exist_ok=True)
        s.w = glb.Writer(); s.cfg = {'lights': [], 'include': [], **cfg}; s.n = 0; s.shared = {}

    def mat(s, name, color=None, rough=None, metal=None, **x):
        """x: ph= or acg= library id, map_c/map_n/map_e/height paths, and any material option."""
        pbr = {'baseColorFactor': [*(lin(color).tolist() if isinstance(color, str) else (color or [0.8, 0.8, 0.8])), 1][:4],
               'roughnessFactor': 0.7 if rough is None else rough, 'metallicFactor': metal or 0.0}
        if 'ph' in x or 'acg' in x:
            if color is not None: x['color'] = color
            if rough is not None: x['rough'] = rough
            if metal is not None: x['metal'] = metal
            if 'ph' in x and 'tile' not in x: x['tile'] = fetch.ph_size(x['ph'])
            x.setdefault('tile', 2.0)
        for k in ('map_c', 'map_n', 'map_e', 'height'):
            if k in x: x[k] = os.path.abspath(x[k])
        if 'map_c' in x and color is None: pbr['baseColorFactor'] = [1, 1, 1, 1]
        return s.w.material({'name': name, 'pbrMetallicRoughness': pbr, 'extras': x})

    def mesh(s, mat, P, N, UV, I, C=None, M=None, name=None, share=None, **x):
        """C: per-vertex mask (wear, dirt, wet, occlusion). share: key to reuse one mesh for instancing."""
        s.n += 1; name = name or f'm{s.n}'
        if share in s.shared: return s.w.node(name, s.shared[share], x or None, M)
        at = {'POSITION': np.asarray(P, np.float32), 'NORMAL': np.asarray(N, np.float32), 'TEXCOORD_0': np.asarray(UV, np.float32)}
        if C is not None: at['COLOR_0'] = np.asarray(C, np.float32)
        s.w.mesh(name, at, I, mat, x or None, M)
        if share is not None: s.shared[share] = len(s.w.g['meshes']) - 1

    def quad(s, mat, o, u, v, **x):
        """Rectangle from corner o along u and v; faces cross(u, v). UVs in metres."""
        o, u, v = (np.asarray(a, float) for a in (o, u, v)); n = np.cross(u, v); n /= np.linalg.norm(n); lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        s.mesh(mat, [o, o + u, o + u + v, o + v], [n] * 4, [[0, lv], [lu, lv], [lu, 0], [0, 0]], [[0, 1, 2], [0, 2, 3]], **x)

    def box(s, mat, lo, hi, skip='', **x):
        (a, b, c), (d, e, f) = lo, hi; X, Y, Z = (d - a, 0, 0), (0, e - b, 0), (0, 0, f - c)
        F = {'px': ((d, b, f), (0, 0, c - f), Y), 'nx': ((a, b, c), Z, Y), 'py': ((a, e, f), X, (0, 0, c - f)), 'ny': ((a, b, c), X, Z), 'pz': ((a, b, f), X, Y), 'nz': ((d, b, c), (a - d, 0, 0), Y)}
        P, N, UV, I = [], [], [], []
        for k, (o, u, v) in F.items():
            if k in skip: continue
            o, u, v = (np.array(q, float) for q in (o, u, v)); n = np.cross(u, v); n /= np.linalg.norm(n); lu, lv = np.linalg.norm(u), np.linalg.norm(v); i = len(P)
            P += [o, o + u, o + u + v, o + v]; N += [n] * 4; UV += [[0, lv], [lu, lv], [lu, 0], [0, 0]]; I += [[i, i + 1, i + 2], [i, i + 2, i + 3]]
        s.mesh(mat, P, N, UV, I, **x)

    def model(s, file, pos=(0, 0, 0), yaw=0.0, scale=1.0, M=None, mat=None, **x):
        """Places a glTF file, or a Poly Haven model by id. mat: {'*' or material name: options}."""
        if not os.path.exists(file): file = fetch.ph_model(file)
        M = xf(pos, yaw, scale) if M is None else M
        s.cfg['include'].append({'file': os.path.abspath(file), 'matrix': np.asarray(M).T.ravel().tolist(), 'x': x, 'mat': mat or {'*': {'size': 512}}})

    def light(s, type='point', **k): s.cfg['lights'].append({'type': type, **k})
    def shot(s, name, pos, at, fov=60): s.cfg.setdefault('shots', {})[name] = {'pos': list(pos), 'at': list(at), 'fov': fov}

    def save(s):
        s.w.save(f'{s.dir}/scene.glb'); json.dump(s.cfg, open(f'{s.dir}/scene.json', 'w'), indent=1, default=lambda o: o.tolist()); return s.dir
