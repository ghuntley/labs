"""Textures every face shares."""
import numpy as np, cv2
from geo import *
import skin, lashes, model, lids, detail
from skin import blur, blob


def small(a, n=512): return cv2.resize(np.asarray(a, np.float32), (n, n), interpolation=cv2.INTER_AREA)


def head_masks():
    """R occlusion, G roughness, B scattering: 0 inside the head, 0.4..0.6 how freely light spreads, above that how thin the flesh is."""
    F = skin.fields(); C = skin.common(); P = F['P'].astype(float)
    ext = 1 - F['inside'].astype(float); lips = C['lips']
    ao = np.clip(1 - (1 - F['wide']) * 2.2, 0.2, 1) * np.clip(F['ao'], 0, 1) ** 0.7
    ao = lerp(ao * (1 - 0.1 * C['z_socket']), 0.25, F['sock'])
    ao = lerp(0.8, ao, ss(0.0, 0.04, F['dneck']))
    water = np.exp(-(F['dlo'] / 0.0014) ** 2) * 0.8
    tzone = np.clip(0.9 * C['z_nose'] + 0.5 * blob(P, [0, 0.29, 0.13], [0.008, 0.02, 0.03]) + 0.6 * C['z_fore'] + 0.4 * C['z_chin'] + 0.3 * blob(P, [0.045, 0.285, 0.105], [0.015, 0.01, 0.04]), 0, 1)
    rough = 0.56 - 0.12 * tzone - 0.16 * lips + 0.03 * C['z_under'] + 0.015 * C['sn'][3] + 0.015 * C['sn'][5]
    rough = rough - 0.01 + detail.donor(1024)['rough'] * 0.4 * (1 - lips)
    rough = lerp(rough, 0.22, np.maximum(water, F['socket']))
    sss = np.clip(0.5 * F['ears'] + 0.6 * F['nose'] + 0.5 * lips + 0.4 * C['z_cheek'], 0, 1)
    thin = skin.thin_skin()
    sss = np.where(thin > 0.02, 0.6 + 0.4 * thin, 0.4 + 0.2 * sss) * ext
    return np.stack([ao, np.clip(rough, 0.1, 1), sss], -1)


def build():
    save_img(small(head_masks(), 1024), 'kit/mask.webp', 88)
    save_img(small(np.stack(skin.wrinkle_canvas(), -1)), 'kit/wrinkle.webp', 85)
    save_img(detail.pore_tile(), 'kit/pores.webp', 90)
    # one atlas: eye on the left, mouth on the right, lashes beneath
    lash = lashes.texture()[:384]
    lash = np.repeat(cv2.resize(lash.astype(np.float32), (1024, 256), interpolation=cv2.INTER_AREA)[..., None], 3, -1)
    save_img(np.concatenate([np.concatenate([detail.eye_tex(), skin.mouth_tex()], 1), lash], 0), 'kit/face.webp', 90)
