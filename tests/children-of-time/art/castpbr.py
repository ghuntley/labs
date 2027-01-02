# Turns the Rocketbox gloss maps into PBR roughness maps for the cast. Run between cast.py and pack.mjs.
# python3 castpbr.py [src dir] [work dir]
import sys, os, glob, json, re
import numpy as np
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('COT_SRC', '/tmp/src')
WORK = (sys.argv[2] if len(sys.argv) > 2 else os.environ.get('COT_WORK', '/tmp/work')) + '/cast'
RANGE = {'head': (0.68, 0.3), 'body': (0.88, 0.45)}  # roughness where the gloss map is dark and where it is bright

for key, name in json.load(open(f'{SRC}/cast.json'))['cast'].items():
    d = glob.glob(f'{SRC}/rb/Assets/Avatars/*/{name}/Textures')[0]
    for f in sorted(glob.glob(f'{d}/*_specular*.tga')):
        part = re.search(r'_([a-z]+)_specular', os.path.basename(f)).group(1)
        if part == 'opacity': continue
        n = 256; g = np.asarray(Image.open(f).convert('L').resize((n, n), Image.LANCZOS), float)/255
        g = np.clip(g/max(0.12, np.percentile(g, 99)), 0, 1)**0.8
        hi, lo = RANGE.get(part, (0.6, 0.25)); r = hi+(lo-hi)*g
        mask = np.ones_like(r)
        if part == 'body':  # the red channel keeps the tint mask; bare skin and shoes are smoother than cloth
            mask = np.asarray(Image.open(f'{WORK}/{key}_body_m.png').convert('RGB').resize((n, n), Image.BILINEAR), float)[..., 0]/255
            r = np.clip(r-(1-mask)*0.15, 0.3, 0.95)
        Image.fromarray((np.dstack([mask, r, np.zeros_like(r)])*255+0.5).astype(np.uint8)).save(f'{WORK}/{key}_{part}_r.png')
        nf = sorted(glob.glob(f'{d}/*_{part}_normal*.tga'))
        if nf and part not in RANGE: Image.open(nf[0]).convert('RGB').resize((n, n), Image.LANCZOS).save(f'{WORK}/{key}_{part}_n2.png')
