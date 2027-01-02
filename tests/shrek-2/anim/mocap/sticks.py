# Draws stick figures dumped by view.mjs: python3 sticks.py in.json out.jpg
import json, sys, math
from PIL import Image, ImageDraw

d = json.load(open(sys.argv[1]))
S, cols, rows = d.get('size', 150), d['cols'], d['rows']
im = Image.new('RGB', (S * cols, S * len(rows)), (40, 42, 48))
g = ImageDraw.Draw(im)
for r, row in enumerate(rows):
    for c, cell in enumerate(row['cells']):
        ox, oy = c * S, r * S
        yaw = math.radians(cell.get('yaw', 30)); ca, sa = math.cos(yaw), math.sin(yaw)
        H = cell['h']; k = S * 0.72 / H
        cx, cz = cell.get('c', [0, 0])
        def pr(p):
            x, y, z = p[0] - cx, p[1], p[2] - cz
            return (ox + S / 2 + (x * ca - z * sa) * k, oy + S * 0.92 - y * k - (x * sa + z * ca) * k * 0.15)
        g.line([ox, oy + S * 0.92, ox + S, oy + S * 0.92], fill=(80, 80, 90))
        for a, b, side in cell['bones']:
            col = {0: (230, 230, 230), 1: (90, 200, 255), 2: (255, 140, 80), 3: (120, 255, 120)}[side]
            g.line([pr(a), pr(b)], fill=col, width=3)
        if 'head' in cell:
            x, y = pr(cell['head']); rr = max(4, cell.get('hr', H * 0.07) * k)
            g.ellipse([x - rr, y - rr, x + rr, y + rr], outline=(240, 240, 240), width=2)
        g.text((ox + 3, oy + 2), cell.get('label', ''), fill=(255, 255, 160))
        g.rectangle([ox, oy, ox + S - 1, oy + S - 1], outline=(60, 60, 70))
im.save(sys.argv[2], quality=80)
