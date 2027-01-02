# Procedural tiling layers made for the Earth sets.
import numpy as np, math
from common import rnd
from gentex import gen, pnoise, blur, cavity, uv, col, sstep, mix, h2n
def grey(v): return np.repeat(np.asarray(v, np.float32)[..., None], 3, 2)
