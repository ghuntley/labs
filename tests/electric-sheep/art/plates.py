# Encode path-traced plates for the browser: reversible HDR colour, depth, probe and irradiance.
# python3 plates.py <render dir> <out dir> [names...]     or   plates.py --preview <render dir> <name>
import sys, os, json, glob
import numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack

def enc(c):
    c = np.maximum(np.nan_to_num(c.astype(np.float32)), 0); c = np.minimum(c, 47)
    return (c / (1 + c)) ** (1 / 2.2)

def aces(x):
    i = np.array([[.59719, .35458, .04823], [.07600, .90834, .01566], [.02840, .13383, .83777]])
    o = np.array([[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]])
    x = (x * .8) @ i.T; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081)
    return np.clip(x @ o.T, 0, 1) ** (1 / 2.2)

def u8(a): return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)

def sh(env):
    """Project an equirect probe (centre = -z, right = +x) to 9 cosine-convolved coefficients / pi."""
    h, w, _ = env.shape
    v = (np.arange(h) + .5) / h; u = (np.arange(w) + .5) / w
    th = (0.5 - v) * np.pi; ph = (u - .5) * 2 * np.pi
    T, P = np.meshgrid(th, ph, indexing='ij')
    x, y, z = np.sin(P) * np.cos(T), np.sin(T), -np.cos(P) * np.cos(T)
    wgt = np.cos(T) * (2 * np.pi / w) * (np.pi / h)
    B = [.282095 * np.ones_like(x), .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)]
    A = [1, 2 / 3, 2 / 3, 2 / 3] + [1 / 4] * 5
    e = np.minimum(env, 20)
    return [round(float((b * wgt * e[..., c]).sum() * a), 4) for b, a in zip(B, A) for c in range(3)]

def rays(meta, w, h, crop=(0, 0, 1, 1)):
    f = np.array(meta['fwd']); f /= np.linalg.norm(f); r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, f)
    t = np.tan(np.radians(meta['hfov']) / 2)
    x = ((crop[0] + (np.arange(w) + .5) / w * crop[2]) * 2 - 1) * t; y = (1 - (crop[1] + (np.arange(h) + .5) / h * crop[3]) * 2) * t / meta['aspect']
    X, Y = np.meshgrid(x, y)
    return f + X[..., None] * r + Y[..., None] * u  # scaled so that forward component is 1

def develop(src, n, meta, crop=None):
    if crop:
        img = np.load(f'{src}/{n}_i.npy').astype(np.float32)
        d = cv2.resize(np.load(f'{src}/{n}_id.npy').astype(np.float32), img.shape[1::-1], interpolation=cv2.INTER_NEAREST) if meta.get('fog') else None
    else: img = np.load(f'{src}/{n}.npy').astype(np.float32); d = np.load(f'{src}/{n}_d.npy').astype(np.float32)
    F = meta.get('fog')
    if F:
        h, w = img.shape[:2]; R = rays(meta, w, h, crop or (0, 0, 1, 1)); L = np.linalg.norm(R, axis=-1); dist = d * L
        cam = np.array(meta['cam']); py = cam[1] + R[..., 1] * np.minimum(d, 3000)
        dd = np.maximum(dist - F['start'], 0)
        dens = F['density'] * (np.exp(-np.maximum(py - F['base'], 0) * F['height']) if F['height'] else 1)
        f = np.minimum(1 - np.exp(-dd * dens), F['maxf'])
        col = np.ones_like(img) * np.array(F['col'], np.float32) * meta.get('exposure', 1)
        if F.get('sun'):
            s = np.array(F['sun']); s /= np.linalg.norm(s)
            g = np.clip((R / L[..., None]) @ s, 0, 1) ** 6
            col = col * (1 + F['sunk'] * g[..., None])
        sky = d > 3500
        if F.get('sky') is not None: f = np.where(sky, F['sky'], f)
        else: f = np.where(sky, np.clip(1 - R[..., 1] / L * 4, 0, 1) * F['maxf'], f)
        img = img * (1 - f[..., None]) + col * f[..., None]
    g = meta.get('grade')
    if g:
        img = img * np.array(g.get('mul', [1, 1, 1]), np.float32)
        if 'sat' in g: l = img.mean(-1, keepdims=True); img = np.maximum(l + (img - l) * g['sat'], 0)
    return img * meta.get('gain', 1.0), d

def encode(src, out, n):
    os.makedirs(out, exist_ok=True)
    meta = json.load(open(f'{src}/{n}.json')); img, d = develop(src, n, meta)
    if os.path.exists(f'{src}/{n}_i.crop'):
        crop = json.load(open(f'{src}/{n}_i.crop')); ins, _ = develop(src, n, meta, crop)
        Image.fromarray(u8(enc(ins))).save(f'{out}/{n}_i.webp', quality=86, method=6); meta['insert'] = crop
        Image.fromarray(u8(aces(ins))).save(f'{src}/{n}_i.jpg', quality=90)
    gain = meta.pop('gain', 1.0); meta.pop('grade', None); ex = meta.pop('exposure', 1.0)
    if meta.get('fog'): meta['fog']['col'] = [round(c * ex * gain, 4) for c in meta['fog']['col']]
    Image.fromarray(u8(enc(img))).save(f'{out}/{n}.webp', quality=88, method=6)
    if d.shape[1] > 480: d = cv2.resize(d, (480, round(480 * d.shape[0] / d.shape[1])), interpolation=cv2.INTER_NEAREST)
    d = cv2.medianBlur(d, 3)
    far = float(min(np.percentile(d, 99.5) * 1.05, meta.get('far', 400))); near = max(0.2, float(d.min()) * 0.95)
    q = np.round((np.log(np.clip(d, near, far)) - np.log(near)) / (np.log(far) - np.log(near)) * 4095).astype(np.uint16)
    env = np.minimum(np.load(f'{src}/{n}_e.npy').astype(np.float32) * gain, 40)
    Image.fromarray(u8(enc(env))).save(f'{out}/{n}_e.webp', quality=85)
    meta.update(near=near, far=far, dw=d.shape[1], dh=d.shape[0], sh=sh(env))
    pk = Pack(**meta); pk.add('d', q, '<u2'); pk.save(f'{out}/{n}.bin')
    Image.fromarray(u8(aces(img))).save(f'{src}/{n}.jpg', quality=90)

if __name__ == '__main__':
    if sys.argv[1] == '--preview':
        for n in sys.argv[3:]:
            img, _ = develop(sys.argv[2], n, json.load(open(f'{sys.argv[2]}/{n}.json')))
            print(n, 'mean', img.mean().round(3), 'median', np.median(img).round(3), 'p99', np.percentile(img, 99).round(2))
            Image.fromarray(u8(aces(img))).save(f'{sys.argv[2]}/{n}_p.jpg', quality=88)
    else:
        src, out = sys.argv[1:3]
        for n in sys.argv[3:] or [os.path.basename(f)[:-5] for f in sorted(glob.glob(f'{src}/*.json'))]: encode(src, out, n); print('encoded', n)
