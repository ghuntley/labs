"""Draws traced channels over time.  python tools/face/plot.py trace.json out.jpg [--dump dump.json]"""
import sys, json, os
from PIL import Image, ImageDraw, ImageFont
tr = json.load(open(sys.argv[1])); words = {}
if '--dump' in sys.argv: words = {d['id']: d['words'] for d in json.load(open(sys.argv[sys.argv.index('--dump') + 1]))}
F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 11) if os.path.exists('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf') else ImageFont.load_default()
PX, H = 260, 300; W = int(max(r['dur'] for r in tr) * PX) + 20
S = Image.new('RGB', (W, H * len(tr)), (250, 250, 248)); D = ImageDraw.Draw(S)
COL = [('jawOpen', (200, 30, 30), 3), ('mouthFunnel', (30, 80, 220), 2), ('mouthPucker', (120, 60, 200), 1), ('mouthStretchL', (20, 140, 60), 2), ('mouthUpperUpL', (230, 140, 0), 1), ('mouthClose', (0, 0, 0), 2), ('mouthRollLower', (140, 90, 40), 1)]
for n, r in enumerate(tr):
    y0 = n * H; X = lambda t: 10 + t * PX; Y = lambda v: y0 + 190 - v * 200
    D.text((10, y0 + 4), f"{r['id']} {r['expr']} {r['k']:.2f}", fill=(0, 0, 0), font=F)
    for i, (c, col, _) in enumerate(COL): D.text((260 + i * 110, y0 + 4), c, fill=col, font=F)
    for i, (w, a, b) in enumerate(words.get(r['id'], [])): D.text((X(a), y0 + 20 + (i % 2) * 11), w, fill=(60, 60, 60), font=F)
    for i, (c, a, b, amp, st) in enumerate(r['segs']):
        v = c[0] in 'AEIOU' and len(c) == 2
        D.rectangle((X(a), y0 + 46, X(b), y0 + 60), fill=(255, 225, 190) if v else (215, 225, 235), outline=(160, 160, 160)); D.text((X(a) + 1, y0 + 47 + (0 if (b - a) * PX > 14 else 0)), c if (b - a) * PX > 12 else c[0], fill=(0, 0, 0), font=F)
        D.rectangle((X(a), y0 + 74 - amp * 12, X(b), y0 + 74), fill=(200, 60, 60) if st > 1 else (150, 150, 150))
    for e in r['events']:
        if e['kind'] == 'beat': D.line((X(e['t']), y0 + 76, X(e['t']), y0 + 190), fill=(255, 180, 180))
    for g in (0, 0.2, 0.4): D.line((0, Y(g), W, Y(g)), fill=(225, 225, 225))
    for c, col, wd in COL: D.line([(X(i / r['hz']), Y(v)) for i, v in enumerate(r['ch'][c])], fill=col, width=wd)
    for c, col, k in (('browOuterUpL', (30, 120, 200), 60), ('browDownL', (200, 60, 30), 60), ('eyeBlinkL', (120, 120, 120), 40)):
        D.line([(X(i / r['hz']), y0 + 240 - v * k) for i, v in enumerate(r['ch'][c])], fill=col, width=1)
    for c, col, k in (('pitch', (0, 0, 0), 300), ('yaw', (0, 150, 0), 150), ('gx', (200, 0, 200), 60)):
        D.line([(X(i / r['hz']), y0 + 270 + (v if c == 'pitch' else v) * -k) for i, v in enumerate(r['ch'][c])], fill=col, width=1)
    D.line((0, y0 + H - 1, W, y0 + H - 1), fill=(0, 0, 0))
S.save(sys.argv[2], quality=90)
