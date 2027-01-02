"""Re-encodes shipped textures smaller. Driven by fetch.mjs with a JSON job on stdin."""
import sys, os, io, json
from PIL import Image

j = json.load(sys.stdin)


def enc(f, m):
    src = os.path.join(j['src'], f); im = Image.open(src)
    if max(im.size) <= m: return open(src, 'rb').read()
    k = m / max(im.size); b = io.BytesIO()
    im.resize((max(4, int(im.width * k)), max(4, int(im.height * k))), Image.LANCZOS).save(b, 'WEBP', quality=82, method=4); return b.getvalue()


size = {f: min(j['max'], max(Image.open(os.path.join(j['src'], f)).size)) for f in j['files']}
data = {f: enc(f, size[f]) for f in size}
while j['budget'] and sum(map(len, data.values())) > j['budget']:
    f = max(data, key=lambda f: len(data[f]))
    if size[f] <= 64: break
    size[f] //= 2; data[f] = enc(f, size[f])
for f, b in data.items(): open(os.path.join(j['dest'], f), 'wb').write(b)
