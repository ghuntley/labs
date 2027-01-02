"""The eight face shapes of the kit (FACE in js/chars.js) on the GNM head."""
import functools
import numpy as np
from geo import *
import gnmhead as gnm, lids

# (OpenXR weights, {semantic expression: weight}), in the order of FACE.
SHAPES = {
    'open':   ({'jaw_drop': 0.4, 'upper_lip_raiser': 0.4, 'lower_lip_depressor': 0.08, 'lip_stretcher': 0.12}, {}),
    'round':  ({'lip_funneler': 0.55, 'lip_pucker': 0.3, 'upper_lip_raiser': 0.15}, {}),
    'wide':   ({'lip_stretcher': 0.6, 'lip_corner_puller': 0.25, 'lower_lip_depressor': 0.1, 'upper_lip_raiser': 0.25}, {}),
    'blink':  ({'eyes_closed': 1.0}, {}),
    'smile':  ({'lip_corner_puller': 0.4, 'cheek_raiser': 0.3}, {'happy': 0.45}),
    'frown':  ({'brow_lowerer': 1.0, 'lid_tightener': 0.45, 'nose_wrinkler': 0.3, 'lip_pressor': 0.4, 'lip_corner_depressor': 0.3}, {}),
    'sorrow': ({'inner_brow_raiser': 1.0, 'brow_lowerer': 0.25, 'lip_corner_depressor': 0.7, 'chin_raiser_b': 0.4}, {}),
    'raise':  ({'inner_brow_raiser': 0.6, 'outer_brow_raiser': 1.0, 'upper_lid_raiser': 0.5}, {}),
}


@functools.lru_cache(None)
def soft_mask():
    H = gnm.head(); A = lids.adj()
    keep = H.g('upper_lip', 'lower_lip', 'mouth_sock', 'eye_sockets').astype(float)
    keep = np.maximum(keep, ss(0.008, 0.003, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))))
    return (1 - np.clip(smooth(keep, A, 4) * 3, 0, 1)) * H.g('skin_exterior')


@functools.lru_cache(None)
def morphs():
    """(8, vertices, 3) offsets on the template."""
    def make():
        import graft
        H, X = gnm.head(), gnm.xr(); out = []
        _, neck = graft.zones()
        for name, (xr, sem) in SHAPES.items():
            d = X.xr(xr)
            for s, w in sem.items(): d = d + H.delta(gnm.expression(s)) * w
            if name in ('smile', 'frown', 'sorrow', 'raise'): d = smooth(d, lids.adj(), 5, 0.5, mask=soft_mask())
            if name == 'blink': d = lids.close(H.V, H.J, d)
            d[H.g('eyes')] = 0
            out.append(d * (1 - neck)[:, None])
        return np.array(out)
    return cached('morphs3', make)


def blink(V, J):
    return lids.close(V, J, gnm.xr().xr({'eyes_closed': 1.0}))
