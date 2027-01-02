"""Writes gathered meshes to a .glb and compresses it with meshopt (gltf-transform).
Vertex colours are stored halved (extras.gain = 2) to leave headroom for tints and worn edges; alpha holds baked occlusion."""
import json, os, struct, subprocess, sys, tempfile
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from mats import MATS

OUT = os.path.abspath(os.path.join(HERE, '../../../../games/shrek-2/assets/potion'))
GAIN = 2.0
UVR = 64.0


class GLB:
    def __init__(s):
        s.j = dict(asset=dict(version='2.0', generator='s2-potion'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[])
        s.bin = bytearray(); s.mats = {}; s.total = 0

    def view(s, a, target):
        b = np.ascontiguousarray(a).tobytes()
        while len(s.bin) % 4: s.bin.append(0)
        s.j['bufferViews'].append(dict(buffer=0, byteOffset=len(s.bin), byteLength=len(b), target=target)); s.bin += b
        return len(s.j['bufferViews']) - 1

    def acc(s, a, kind, ctype=5126, target=34962, norm=False, mm=False):
        d = dict(bufferView=s.view(a, target), componentType=ctype, count=len(a), type=kind)
        if norm: d['normalized'] = True
        if mm: d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        s.j['accessors'].append(d); return len(s.j['accessors']) - 1

    def material(s, m):
        if m not in s.mats:
            d = MATS[m]; ex = dict(pot=m, gain=GAIN, uvs=1 if d.get('atlas') else UVR * (d['scale'] if 'lib' in d else 1))
            s.mats[m] = len(s.j['materials'])
            s.j['materials'].append(dict(name=('lib_' + d['lib'] + '__' + m) if 'lib' in d else 'pot_' + m, extras=ex, pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=0, roughnessFactor=.8)))
        return s.mats[m]

    def add(s, name, G, extras=None, origin=None, ao_mix=.8):
        prims = []
        for m, g in G.items():
            P, N, UV, C = g['P'], g['N'], g['UV'].copy(), g['C'].copy()
            if not len(P): continue
            AO = np.round(((1 - ao_mix) + ao_mix * g['AO']) * 24) / 24 if 'AO' in g else np.ones(C.shape[:2])
            if origin is not None: P = P - np.array(origin)
            if not MATS[m].get('atlas'):
                # bring each chunk near the origin in whole tiles so quantised UVs stay precise
                I = g['I']; _, inv = np.unique(I, return_inverse=True); inv = inv.ravel()
                lo = np.full((inv.max() + 1, 2), np.inf); np.minimum.at(lo, inv, UV.min(1))
                UV -= np.floor(lo[inv])[:, None]
                if UV.max() > UVR:  # very long runs: shift triangle by triangle
                    big = UV.max((1, 2)) > UVR; UV[big] -= np.floor(UV[big].min(1))[:, None]
                UV = np.clip(UV, 0, UVR) / UVR
            # UVs keep v pointing up: the runtime loads its textures flipped.
            col = np.clip(C / GAIN, 0, 1)
            # sRGB-ish encoding keeps precision in the darks
            col = np.sqrt(col)
            key = np.concatenate([np.round(P * 2000), np.round(N * 60), np.round(UV * 65535), np.round(col * 255), np.round(AO * 255)[..., None]], -1).reshape(-1, 12).astype(np.int64)
            _, first, idx = np.unique(key, axis=0, return_index=True, return_inverse=True); idx = idx.ravel()
            f = lambda a: a.reshape(-1, a.shape[-1])[first]
            c8 = np.concatenate([np.round(f(col) * 255), np.round(AO.reshape(-1, 1)[first] * 255)], 1).astype(np.uint8)
            at = dict(POSITION=s.acc(f(P).astype(np.float32), 'VEC3', mm=True), NORMAL=s.acc(f(N).astype(np.float32), 'VEC3'),
                      TEXCOORD_0=s.acc(np.round(np.clip(f(UV), 0, 1) * 65535).astype(np.uint16), 'VEC2', 5123, norm=True), COLOR_0=s.acc(c8, 'VEC4', 5121, norm=True))
            ind = s.acc(idx.astype(np.uint32 if len(first) > 65535 else np.uint16), 'SCALAR', 5125 if len(first) > 65535 else 5123, 34963)
            prims.append(dict(attributes=at, indices=ind, material=s.material(m)))
            s.total += len(P)
        s.j['meshes'].append(dict(name=name, primitives=prims))
        node = dict(name=name, mesh=len(s.j['meshes']) - 1)
        if extras: node['extras'] = extras
        s.j['nodes'].append(node); s.j['scenes'][0]['nodes'].append(len(s.j['nodes']) - 1)

    def save(s, name, extras=None):
        if extras: s.j['scenes'][0]['extras'] = extras
        while len(s.bin) % 4: s.bin.append(0)
        s.j['buffers'] = [dict(byteLength=len(s.bin))]
        js = json.dumps(s.j, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
        raw = struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(s.bin)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(s.bin), 0x004E4942) + bytes(s.bin)
        tmp = f'/tmp/pot_{name}.glb'; open(tmp, 'wb').write(raw)
        out = f'{OUT}/{name}.glb'
        subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), tmp, out], check=True)
        print(f'== {name}.glb {s.total} tris, {len(raw) / 1e6:.1f} MB -> {os.path.getsize(out) / 1e6:.2f} MB', flush=True)


def export(name, meshes, extras=None):
    """meshes: {node: (gathered, extras)}"""
    g = GLB()
    for k, v in meshes.items():
        G, ex = v if isinstance(v, tuple) else (v, None); g.add(k, G, ex)
    g.save(name, extras)
