# Lays out film | before | after for a comparison set.
#   python3 compare.py out.jpg <set> <before dir> <after dir> [reference dir with frames-*.zip]
import glob, io, json, os, sys, zipfile
from PIL import Image, ImageDraw

out, name, before, after = sys.argv[1:5]
ref = sys.argv[5] if len(sys.argv) > 5 else None
meta = json.load(open(f'{after}/{name}.meta.json'))
B, A = Image.open(f'{before}/{name}.jpg'), Image.open(f'{after}/{name}.jpg')
cols = meta['cols']; S = A.width // cols; C = 150; FW = 300
rows = meta['rows']
W = FW + C * cols

def film(s):
    a = s // 600 * 600
    z = zipfile.ZipFile(glob.glob(f'{ref}/frames-{a:04d}-*.zip')[0]); n = sorted(x for x in z.namelist() if x.endswith('.jpg'))
    return Image.open(io.BytesIO(z.read(n[s - a]))).convert('RGB')

games = [g for g in meta['game'] if os.path.exists(f'{after}/{g["id"]}.jpg') and os.path.exists(f'{before}/{g["id"]}.jpg')]
GH = 270; GW = 480
H = len(rows) * (2 * C + 6) + len(games) * (GH + 6)
sheet = Image.new('RGB', (max(W, GW * 3), H), (18, 18, 20)); d = ImageDraw.Draw(sheet)

def tag(x, y, t, col=(255, 255, 255)):
    d.rectangle([x, y, x + 8 + 6 * len(t), y + 14], fill=(0, 0, 0)); d.text((x + 4, y + 2), t, fill=col)

y = 0
for g in games:
    ims = [film(g['ref']) if ref else None, Image.open(f'{before}/{g["id"]}.jpg'), Image.open(f'{after}/{g["id"]}.jpg')]
    for i, (im, t) in enumerate(zip(ims, ['film', 'before', 'after'])):
        if im: sheet.paste(im.resize((GW, GH)), (i * GW, y))
        tag(i * GW, y, f'{t}  {g["id"]}')
    y += GH + 6
for r, row in enumerate(rows):
    if ref and row.get('ref') is not None:
        im = film(row['ref']); im = im.resize((FW, int(FW * im.height / im.width)))
        sheet.paste(im, (0, y + (2 * C - im.height) // 2)); tag(0, y + (2 * C - im.height) // 2, f'film {row["ref"]}s')
    d.text((8, y + 20), row['name'], fill=(255, 220, 120))
    for k, (im, t, col) in enumerate([(B, 'before', (255, 150, 150)), (A, 'after', (150, 255, 150))]):
        strip = im.crop((0, r * S, S * cols, (r + 1) * S)).resize((C * cols, C), Image.LANCZOS)
        sheet.paste(strip, (FW, y + k * C)); tag(FW, y + k * C + C - 15, t, col)
    y += 2 * C + 6
q = 85
while True:
    sheet.save(out, quality=q)
    if os.path.getsize(out) < 1000000 or q < 50: break
    q -= 8
print(out, sheet.size, os.path.getsize(out))
