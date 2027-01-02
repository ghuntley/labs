# Relief for the organic baked models, used by parallax occlusion mapping.
#   python relief.py <workdir> [kit...]
# models/<kit>_h.webp  R height (1 = top), G how freely the march may travel
# (falls to 0 at the border of each UV island), B subsurface scattering.
import sys, os, json, glob, zlib, struct
import numpy as np, cv2
from PIL import Image
from scipy import ndimage
from common import out
from meshio import dilate, webp
from palette import MATS

# How deep each kind of surface is carved, and how much light passes through it.
DEPTH = {'paint': 0.8, 'hazard': 0.8, 'metal': 0.2, 'glass': 0, 'screen': 0, 'rib': 1, 'hide': 1, 'roe': 1, 'flesh': 0.7, 'fur': 1, 'calico': 0.5,
         'shark': 0.6, 'chitin': 1, 'ceramic': 0.5, 'tiles': 1, 'foil': 0.8, 'solar': 0.6, 'stone': 1, 'wood': 0.8, 'cloth': 0.7, 'leather': 0.5,
         'rust': 0.8, 'ice': 0.8, 'bark': 1, 'plain': 0.3}
LARGE = {'rocks'}
KITS = ['rocks', 'alien', 'tauran', 'grazer', 'shark']  # organic surfaces; hard kits carry modelled bevels
SCATTER = {'hide': 0.8, 'flesh': 1.0, 'roe': 0.6, 'shark': 0.4, 'cloth': 0.35, 'ice': 0.8, 'fur': 0.25, 'calico': 0.3, 'ceramic': 0.15}


def read_pack(path):
    raw = zlib.decompress(open(path, 'rb').read()); n = struct.unpack('<I', raw[4:8])[0]
    return json.loads(raw[8:8 + n]), raw[8 + n:]


def islands(kit, size):
    meta, buf = read_pack(out(f'models/{kit}.bin'))
    mask = np.zeros((size, size), np.uint8)
    for m in meta['objs'].values():
        get = lambda k, t: np.frombuffer(buf, t, m[k][1], m[k][0])
        uv = get('uv', np.uint16).reshape(-1, 2) / 65535 * size
        idx = get('i', np.uint16 if m['n'] < 65536 else np.uint32)
        end = max(g[1] + g[2] for g in m['g'])
        tris = np.round(uv[idx[:end]].reshape(-1, 3, 2) * 4).astype(np.int32)
        for t in tris:
            cv2.fillConvexPoly(mask, t, 1, shift=2)
    return mask


def integrate(nx, ny, sigma):
    """Height from tangent-space slopes (Frankot-Chellappa), keeping only local relief."""
    # image x runs right, image y runs down; OpenGL +y points up the image
    gx, gy = -nx, ny
    h, w = gx.shape
    fx, fy = np.fft.fftfreq(w)[None, :] * 2 * np.pi, np.fft.fftfreq(h)[:, None] * 2 * np.pi
    den = fx ** 2 + fy ** 2; den[0, 0] = 1
    Z = (-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / den
    Z *= 1 - np.exp(-den * sigma ** 2 / 2)
    Z[0, 0] = 0
    return np.real(np.fft.ifft2(Z)).astype(np.float32)


def one(work, kit):
    src = f'{work}/rocks_n.png' if kit == 'rocks' else None
    nimg = Image.open(src or out(f'models/{kit}_n.webp')).convert('RGB')
    size = 1024 if kit in LARGE else 768
    n = np.asarray(nimg.resize((size, size), Image.LANCZOS)).astype(np.float32) / 255 * 2 - 1
    mask = islands(kit, size)
    inner = cv2.erode(mask, np.ones((3, 3), np.uint8)).astype(np.float32)
    z = np.maximum(n[..., 2], 0.3)
    H = integrate(np.clip(n[..., 0] / z, -3, 3) * inner, np.clip(n[..., 1] / z, -3, 3) * inner, size / (40 if kit == 'rocks' else 90))
    depth = np.ones_like(H); scat = np.zeros_like(H)
    if kit != 'rocks':
        name = next(os.path.basename(f)[:-5] for f in glob.glob(f'{work}/*.json') if (lambda a, _, b: (a if b in ('', 'build') else b))(*os.path.basename(f)[:-5].partition('.')) == kit)
        info = json.load(open(f'{work}/{name}.json')); g = np.load(f'{work}/{name}_g.npz')
        ids = cv2.resize(np.round(g['id'][..., 0]).astype(np.float32), (size, size), interpolation=cv2.INTER_NEAREST).astype(int)
        over = info['cfg'].get('mats', {})
        D, Sc = [0.0], [0.0]
        for mn in info['mats']:
            m = {**MATS[mn], **over.get(mn, {})}
            D.append(0 if m.get('e', 0) >= 1 else DEPTH.get(m['k'], 0.3)); Sc.append(SCATTER.get(m['k'], 0))
        ids = dilate(ids, (ids > 0).astype(np.uint8))
        depth = cv2.GaussianBlur(np.array(D, np.float32)[ids], (0, 0), 1.5); scat = np.array(Sc, np.float32)[ids]
    sel = inner > 0
    lo, hi = np.percentile(H[sel], [2, 97])
    h = np.clip((H - lo) / max(hi - lo, 1e-6), 0, 1)
    h = 1 - (1 - h) * depth
    room = np.clip((ndimage.distance_transform_edt(mask) - 1) / (size / 128), 0, 1).astype(np.float32)
    h = dilate(h, mask)
    h = cv2.GaussianBlur(h, (0, 0), 0.7)
    webp(np.stack([h, room, scat], -1), out(f'models/{kit}_h.webp'), 75, 0.12)
    print(kit, size, os.path.getsize(out(f'models/{kit}_h.webp')) // 1000, 'kB')


if __name__ == '__main__':
    for k in sys.argv[2:] or KITS:
        one(sys.argv[1], k)
