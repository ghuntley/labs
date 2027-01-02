# Converts CC0 Poly Haven scans (textures, HDRIs) into game textures.
# python3 scans.py <cache dir> <out dir>
import sys, os, json, glob
import numpy as np
from PIL import Image, ImageEnhance

SRC, OUT = sys.argv[1], sys.argv[2]
TEX = {  # game name: (poly haven id, size, tint)
    'ground': ('forest_leaves_02', 1024, (0.95, 1.0, 0.9)),
    'litter': ('forest_leaves_04', 1024, (1, 1, 1)),
    'moss': ('brown_mud_leaves_01', 1024, (0.9, 0.97, 0.9)),
    'mud': ('mud_forest', 1024, (1.3, 1.25, 1.2)),
    'grass': ('leafy_grass', 1024, (0.85, 1.05, 0.8)),
    'bark': ('jolcham_oak_bark_01', 1024, (1.25, 1.2, 1.15)),
    'bark2': ('bark_brown_02', 512, (1, 1, 1)),
    'rock': ('mossy_rock', 512, (1, 1, 1)),
    'soil': ('excavated_soil_wall', 768, (0.8, 0.85, 0.95)),
    'deck': ('metal_plate', 512, (1.1, 1.1, 1.15)),
    'plate': ('metal_plate_02', 512, (1.3, 1.3, 1.35)),
    'paint': ('blue_metal_plate', 512, None),
    'cloth': ('rough_linen', 512, None),
    'cliff': ('rock_face_03', 512, (1, 1, 1)),
}
ENV = {'env_forest': 'rainforest_trail', 'env_ship': 'hangar_interior', 'env_lab': 'moon_lab', 'env_sky': 'kloofendal_48d_partly_cloudy_puresky', 'env_dusk': 'qwantani_dusk_1_puresky', 'env_night': 'kloppenheim_02_puresky'}
BG = {'bg_forest': 'rainforest_trail', 'bg_sky': 'kloofendal_48d_partly_cloudy_puresky', 'bg_dusk': 'qwantani_dusk_1_puresky'}

GROUND = ('ground', 'litter', 'moss', 'mud', 'grass')  # seen closest, so their normals keep full size

def find(a, k):
    g = glob.glob(f'{SRC}/{a}/{k}.*'); return g[0] if g else None

def textures():
    for name, (a, n, tint) in TEX.items():
        d = np.asarray(Image.open(find(a, 'Diffuse')).convert('RGB').resize((n, n), Image.LANCZOS), float)/255
        if tint is None:
            l = d.mean(-1, keepdims=True); d = np.repeat(np.clip(0.62+(l-l.mean())*1.2, 0, 1), 3, -1)
        else: d = np.clip(d*np.array(tint), 0, 1)
        Image.fromarray((d*255).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=78, method=5)
        m = 1024 if name in GROUND else 512
        Image.open(find(a, 'nor_gl')).convert('RGB').resize((m, m), Image.LANCZOS).save(f'{OUT}/{name}_n.webp', quality=70 if m > 512 else 80, method=5)
        arm = find(a, 'arm')
        if arm: im = Image.open(arm).convert('RGB')
        else:
            r = Image.open(find(a, 'Rough')).convert('L'); ao = Image.open(find(a, 'AO')).convert('L') if find(a, 'AO') else Image.new('L', r.size, 255)
            im = Image.merge('RGB', (ao.resize(r.size), r, Image.new('L', r.size, 0)))
        im.resize((256, 256), Image.LANCZOS).save(f'{OUT}/{name}_r.webp', quality=80)

LEVEL = {'deck': 0.3, 'plate': 0.4, 'paint': 0.5, 'bark': 0.12, 'soil': 0.14}  # how broad a swell is levelled away

def lift(h, mean=0.6):
    """Stretches relief to the full range and raises its middle, so most of the surface sits near the top."""
    lo, hi = np.percentile(h, (1.5, 99))
    h = np.clip((h-lo)/(hi-lo), 0, 1)
    g = np.clip(np.log(mean)/np.log(np.clip(np.median(h), 0.05, 0.95)), 0.4, 2.5)
    return h**g

def from_normals(nm):
    """Recovers relief from an OpenGL normal map by least-squares integration."""
    n = nm*2-1; z = np.maximum(n[..., 2], 0.2)
    gx, gy = -n[..., 0]/z, n[..., 1]/z
    H, W = gx.shape; fy, fx = np.meshgrid(np.fft.fftfreq(H)*2*np.pi, np.fft.fftfreq(W)*2*np.pi, indexing='ij')
    d = fx**2+fy**2+1e-3
    return np.real(np.fft.ifft2((-1j*fx*np.fft.fft2(gx)-1j*fy*np.fft.fft2(gy))/d))

def heights(work='/tmp/work'):
    """Relief for parallax occlusion mapping: the scan's displacement, levelled and stretched to the full range."""
    from scipy import ndimage
    out = lambda name, h: Image.fromarray((np.clip(h, 0, 1)*255+0.5).astype(np.uint8)).save(f'{OUT}/{name}_h.webp', quality=85, method=5)
    for name, (a, n, tint) in TEX.items():
        m = 512 if n >= 768 or name in ('mud', 'grass', 'soil', 'bark2', 'deck', 'plate') else 256
        h = np.asarray(Image.open(find(a, 'Displacement')).convert('L').resize((m, m), Image.LANCZOS), float)/255
        h = h-(0.4 if name in LEVEL else 0.7)*ndimage.gaussian_filter(h, m*LEVEL.get(name, 0.1), mode='wrap')
        h = ndimage.gaussian_filter(h, 1.8 if name in GROUND else 0.9, mode='wrap')  # single leaves would stretch into spikes
        out(name, lift(h, 0.7 if name in ('plate', 'paint') else 0.58))
    for name in ('s_rocks', 's_stump', 's_log'):  # scanned models carry no displacement, so it is read back from their normals
        j = json.load(open(f'{work}/{name}.json')); m = 512
        nm = np.asarray(Image.open(j['n']).convert('RGB').resize((m, m), Image.LANCZOS), float)/255
        h = from_normals(nm); h = h-ndimage.gaussian_filter(h, 10); s = h.std(); h = np.clip(h, -3*s, 3*s)
        out(name, lift(ndimage.gaussian_filter(h, 1.0), 0.6))

def read_hdr(p):
    b = open(p, 'rb').read(); i = b.index(b'\n\n')+2; j = b.index(b'\n', i)
    _, h, _, w = b[i:j].split(); h, w = int(h), int(w); d = np.frombuffer(b, np.uint8, offset=j+1)
    out = np.zeros((h, w, 4), np.uint8); o = 0; mv = d.tobytes()
    for y in range(h):
        o += 4
        for c in range(4):
            x = 0; row = bytearray()
            while x < w:
                n = mv[o]; o += 1
                if n > 128: n -= 128; row += bytes([mv[o]])*n; o += 1
                else: row += mv[o:o+n]; o += n
                x += n
            out[y, :, c] = np.frombuffer(bytes(row), np.uint8)
    e = out[..., 3].astype(np.float32); f = np.where(e > 0, np.ldexp(1.0, (e-136).astype(np.int32)), 0)
    return out[..., :3]*f[..., None]

def write_hdr(p, img):
    h, w, _ = img.shape; m = img.max(-1)
    mant, ex = np.frexp(m); sc = np.where(m > 1e-32, mant*256/np.maximum(m, 1e-32), 0)
    rgbe = np.zeros((h, w, 4), np.uint8); rgbe[..., :3] = np.clip(img*sc[..., None], 0, 255); rgbe[..., 3] = np.where(m > 1e-32, ex+128, 0)
    with open(p, 'wb') as f:
        f.write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n' % (h, w))
        for y in range(h):
            f.write(bytes([2, 2, w >> 8, w & 255]))
            for c in range(4):
                row = rgbe[y, :, c].tobytes()
                for x in range(0, w, 128): ch = row[x:x+128]; f.write(bytes([len(ch)])+ch)

def envs():
    for name, a in ENV.items():
        img = read_hdr(f'{SRC}/{a}/1k.hdr')
        h, w, _ = img.shape; k = w//256
        small = img.reshape(h//k, k, w//k, k, 3).mean((1, 3))
        lum = small.mean(); small = np.minimum(small/lum*0.5, 12)  # normalise and tame the sun
        write_hdr(f'{OUT}/{name}.hdr', small.astype(np.float32))
    for name, a in BG.items():
        img = read_hdr(f'{SRC}/{a}/2k.hdr')
        img = img/np.median(img.mean(-1))*0.22
        x = img*1.0; t = (x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14)
        t = np.clip(t, 0, 1)**(1/2.2)
        Image.fromarray((t*255).astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=68, method=5)


def model_textures(work='/tmp/work'):
    for f in glob.glob(f'{work}/s_*.json'):
        name = os.path.basename(f)[:-5]; j = json.load(open(f))
        n = 512
        d = Image.open(j['d']).convert('RGB').resize((n, n), Image.LANCZOS)
        if j['a']: d.putalpha(Image.open(j['a']).convert('L').resize((n, n), Image.LANCZOS))
        d.save(f'{OUT}/{name}.webp', quality=80, method=5)
        k = 512 if name in ('s_rocks', 's_stump', 's_log', 's_crate', 's_cabinet', 's_drum') else 256
        if j['n']: Image.open(j['n']).convert('RGB').resize((k, k), Image.LANCZOS).save(f'{OUT}/{name}_n.webp', quality=80)
        if j.get('r'):
            im = Image.open(j['r']).convert('RGB').resize((256, 256), Image.LANCZOS)
            if '_rough' in j['r']:  # roughness alone: no occlusion, no metal
                r = im.getchannel(1); im = Image.merge('RGB', (Image.new('L', r.size, 255), r, Image.new('L', r.size, 0)))
            im.save(f'{OUT}/{name}_r.webp', quality=80)

if __name__ == '__main__':
    if len(sys.argv) > 3 and sys.argv[3] == 'heights': heights()
    elif len(sys.argv) > 3 and sys.argv[3] == 'textures': textures()
    elif len(sys.argv) > 3: model_textures(sys.argv[3])
    else: textures(); heights(); envs()
