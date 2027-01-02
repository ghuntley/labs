"""Regenerates the codec fixtures in assets/light/geo/ used by test/light-geo.test.mjs.
python3 tests/book-kit/tools/light/geo_fixture.py"""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../py'))
import kitgeo, kitpack

OUT = os.path.join(HERE, '../../assets/light/geo')


def torus(R=0.5, r=0.2, n=48, m=24):
    u, v = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, m + 1), indexing='ij')
    a, b = u * 2 * np.pi, v * 2 * np.pi
    nrm = np.stack([np.cos(a) * np.cos(b), np.sin(b), np.sin(a) * np.cos(b)], -1).reshape(-1, 3)
    pos = nrm * r + np.stack([np.cos(a), 0 * a, np.sin(a)], -1).reshape(-1, 3) * R
    i, j = np.meshgrid(np.arange(n), np.arange(m), indexing='ij')
    q = (i * (m + 1) + j).ravel()
    idx = np.concatenate([np.c_[q, q + 1, q + m + 1], np.c_[q + 1, q + m + 2, q + m + 1]])
    uv = np.c_[u.ravel(), v.ravel()]
    k = len(pos)
    col = np.c_[uv, np.full(k, 0.5), np.ones(k)]
    mask = np.c_[uv[:, 0], uv[:, 1], np.zeros(k), np.ones(k)]
    joints = np.c_[np.floor(uv[:, 0] * 7), np.full(k, 8), np.zeros((k, 2))].astype(np.uint8)
    w = uv[:, 1]
    weights = np.c_[w, 1 - w, np.zeros((k, 2))]
    mat = (pos[idx].mean(1)[:, 1] < 0).astype(int)
    delta = np.where(pos[:, 1:2] > 0.1, nrm * 0.05, 0)
    mesh = kitgeo.Mesh(pos, idx, nrm, uv, mat=mat, materials=['brass', ('wood_oak', {'wear': 0.3})], uv1=uv * 0.5 + 0.25,
                       col=col, mask=mask, joints=joints, weights=weights, wind=uv[:, 0] * 2, part=np.floor(uv[:, 1] * 3).astype(np.uint8),
                       sockets={'top': [0, 0.2, 0]}, meta={'name': 'torus'}, morphs={'puff': delta})
    assert [m for m, _ in mesh.materials] == ["brass", "wood_oak"]
    return kitgeo.tangents(mesh)


def main():
    os.makedirs(OUT, exist_ok=True)
    t = torus()
    # winding check: faces agree with normals
    p = t.pos[t.idx]
    assert (np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]) * t.nrm[t.idx[:, 0]]).sum(1).min() > 0
    kitgeo.save(t, f'{OUT}/torus.raw.bin', raw=True)
    kitgeo.save(t, f'{OUT}/torus.keep.bin', keep_order=True)
    print('torus', kitgeo.save(t, f'{OUT}/torus.bin', lods=3), 'raw', os.path.getsize(f'{OUT}/torus.raw.bin'))
    back = kitgeo.load(f'{OUT}/torus.bin')
    assert len(back.lods) >= 2 and back.tris == t.tris
    # a large, far-off mesh exercises 32-bit positions and metric UVs, embedded beside another
    g = np.stack(np.meshgrid(np.linspace(-100, 100, 20), np.linspace(0, 150, 20)), -1).reshape(-1, 2)
    pos = np.c_[g[:, 0] + 1000, np.sin(g[:, 0] * 0.1), g[:, 1]]
    i, j = np.meshgrid(np.arange(19), np.arange(19), indexing='ij')
    q = (i * 20 + j).ravel()
    big = kitgeo.Mesh(pos, np.r_[np.c_[q, q + 20, q + 1], np.c_[q + 1, q + 20, q + 21]], uv=g, material='grass')
    pk = kitpack.Pack(kind='bundle')
    pk.meta['meshes'] = {'big': kitgeo.encode(pk, big, 'big', keep_order=True), 'small': kitgeo.encode(pk, t, 'small')}
    pk.add('bigpos', pos.astype(np.float32))
    pk.save(f'{OUT}/bundle.bin')
    # fallback encoding
    lib = kitgeo.lib()
    kitgeo._lib = None
    kitgeo.save(t, f'{OUT}/torus.fallback.bin', keep_order=True)
    assert np.abs(kitgeo.load(f'{OUT}/torus.fallback.bin').pos - t.pos).max() < 1e-4
    kitgeo._lib = lib


main()
