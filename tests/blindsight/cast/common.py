"""Paths and small helpers shared by the cast build."""
import os, sys
import numpy as np

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, '..', 'art')
if ART not in sys.path: sys.path.append(ART)
from pack import Pack, OUT, save_img  # noqa: E402

SRC = os.environ.get('BS_SRC', '/tmp/wit/src')
WORK = os.path.join(os.environ.get('BS_WORK', '/tmp/bs/work'), 'cast')
# Generated portraits of invented adults. They cannot be rebuilt, so they live outside the repository.
FACES = os.environ.get('BS_FACES', '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/blindsight/overhaul/shared/cast')
DEST = os.path.join(OUT, 'people')
for d in (WORK, DEST): os.makedirs(d, exist_ok=True)


def norm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def sstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def hexc(h):
    if not isinstance(h, str): return np.asarray(h, float)
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def lum(c): return c[..., 0] * 0.3 + c[..., 1] * 0.59 + c[..., 2] * 0.11


def r4(v, n=4): return [round(float(x), n) for x in np.ravel(v)]
