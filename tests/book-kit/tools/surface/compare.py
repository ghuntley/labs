"""Renders the fixed shots of the surface test yard and lays them side by side.

  python tools/surface/compare.py <outdir> [--size 960x540] [--shots corner,cobbles,...] [--modes high,low,plain]

Writes <outdir>/<mode>/<shot>.jpg and <outdir>/<shot>.jpg with every mode in a row.
"""
import argparse, os, subprocess
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
MODES = {'high': ('high', '', 'high'), 'low': ('low', '', 'low'), 'medium': ('medium', '', 'medium'), 'ultra': ('ultra', '', 'ultra'), 'min': ('min', '', 'min'),
         'plain': ('high', 'mode=plain', 'plain normal mapping'), 'nopom': ('high', 'mode=nopom', 'relief off')}
ap = argparse.ArgumentParser()
ap.add_argument('out'); ap.add_argument('--size', default='960x540')
ap.add_argument('--shots', default='corner,cobbles,pillar,wet,scifi,curve,wide'); ap.add_argument('--modes', default='high,low,plain')
ap.add_argument('--settle', default='8')
a = ap.parse_args()
shots, modes = a.shots.split(','), a.modes.split(',')
for m in modes:
    tier, q, _ = MODES[m]
    subprocess.run(['node', os.path.join(HERE, 'shoot.mjs'), './surface.js', os.path.join(a.out, m), *[f'{s}:{tier}:{s}:{q}' for s in shots], '--size', a.size, '--settle', a.settle], check=True)
try:
    font = ImageFont.load_default(18)
except TypeError:
    font = ImageFont.load_default()
for s in shots:
    ims = [Image.open(os.path.join(a.out, m, s + '.jpg')).convert('RGB') for m in modes]
    w, h = ims[0].size
    sheet = Image.new('RGB', (w * len(ims), h))
    for i, (m, im) in enumerate(zip(modes, ims)):
        d = ImageDraw.Draw(im); t = MODES[m][2]
        b = d.textbbox((10, 8), t, font=font)
        d.rectangle((b[0] - 6, b[1] - 5, b[2] + 6, b[3] + 5), fill=(0, 0, 0)); d.text((10, 8), t, fill=(255, 255, 255), font=font)
        sheet.paste(im, (i * w, 0))
    sheet.save(os.path.join(a.out, s + '.jpg'), quality=90)
