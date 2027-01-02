# The inscription on Yang Dong's tombstone, as a height mask for the ant's climb.
# Covers x -20..20, y 0..64 of the face in js/modes/crawl.js. White is cut stone.
# python3 tests/the-dark-forest/art/carving.py <cjk font> <out.webp>
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
font, out = sys.argv[1], sys.argv[2]
W, H = 800, 1280; k = W / 40
X = lambda x: (x + 20) * k; Y = lambda y: (64 - y) * k
im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im)
f = ImageFont.truetype(font, int(12.5 * k))
d.text((X(-6.2), Y(45)), '杨', font=f, fill=255, anchor='mm')
d.text((X(7.2), Y(45)), '冬', font=f, fill=255, anchor='mm')
g = ImageFont.truetype(font, int(3.6 * k))
d.text((X(0), Y(28)), '1979 — 2007', font=g, fill=255, anchor='mm')
for y in (25.2, 30.8): d.rectangle([X(-10), Y(y + 0.2), X(10), Y(y - 0.2)], fill=255)
for x in (-18, 18): d.rectangle([X(x - 0.3), Y(60), X(x + 0.3), Y(6)], fill=255)
d.rectangle([X(-18.3), Y(60.3), X(18.3), Y(59.7)], fill=255)
im = im.filter(ImageFilter.GaussianBlur(2.2))
im.save(out, quality=90)
