"""Textures and artwork for the villa.  /tmp/hgpy/bin/python villa_tex.py"""
from img import *

O = 'morning/tex/'
R = random.Random(7)

# ---------------------------------------------------------------- surfaces
# backlit onyx
a = scan('Onyx010', size=1024); l = norm(lum(a), 2, 98)
onyx = ramp(l, [(0, '#4a1606'), (.3, '#8a3a12'), (.55, '#c8702c'), (.8, '#eaa860'), (1, '#fbe0b0')])
save(onyx, 'morning/art/onyx.webp', 72)

# dark straight-grain veneer in tall panels
w = scan('Wood051'); h = scan('Wood051', 'disp'); r = scan('Wood051', 'rough')
w, h, r = [np.ascontiguousarray(np.rot90(v)) for v in (w, h, r)]
col = recolor(w, '#4a3024', 1.5)
x, y = grid(1024); cell = np.floor(x * 2); fx = (x * 2) % 1
col = np.where((cell == 1)[..., None], np.roll(col, 400, 0)[:, ::-1] * .92, col)
gap = ss(0, .006, np.minimum(fx, 1 - fx)); col *= (.35 + .65 * gap)[..., None]
surface(O + 'veneer', col, h=norm(h) * .3 + gap * .7, rough=np.clip(.35 + (r - r.mean()) * .8 + (1 - gap) * .4, 0, 1), ao=.5 + .5 * gap, k=4)

# honed stone slabs for the bathroom
m = scan('Marble020'); mh = scan('Marble020', 'disp')
x, y = grid(1024); row = np.floor(y * 2); u = (x * 1 + row * .5) % 1; v = (y * 2) % 1
m2 = np.where((row == 1)[..., None], np.roll(m, (300, 500), (0, 1))[:, ::-1], m)
col = recolor(m2, '#948c82', 1.1)
j = ss(0, .004, np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v) * .5))
surface(O + 'slab', col * (.5 + .5 * j)[..., None], h=norm(mh) * .2 + j * .8, rough=.4 + (1 - j) * .4 + (norm(lum(m)) - .5) * .2, ao=.6 + .4 * j, k=3)

# large-format floor slabs
f = scan('Travertine009'); fh = scan('Travertine009', 'disp')
x, y = grid(1024); cx, cy = np.floor(x * 2), np.floor(y * 2); fx, fy = (x * 2) % 1, (y * 2) % 1
f2 = f.copy()
for i in range(2):
    for k in range(2):
        t = np.roll(f, (i * 377 + k * 151, k * 411 + i * 90), (0, 1))[:512, :512]
        f2[i * 512:(i + 1) * 512, k * 512:(k + 1) * 512] = np.rot90(t, i * 2 + k) * (0.97 + 0.02 * ((i + k * 2) % 3))
j = ss(0, .005, np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)))
col = recolor(f2, '#a89c8c', 1.8) * (.55 + .45 * j)[..., None]
surface(O + 'floor', col, q=75, h=j * .9 + norm(fh) * .1, rough=.3 + (noise(1024, 6, 3) - .5) * .5 + (1 - j) * .5, ao=.6 + .4 * j, k=3)

# ---------------------------------------------------------------- artwork
S = Sheet(2048, 2048)
g = gen('paintings')
if g:
    P = Image.open(g).convert('RGB'); W = P.width // 2
    for i in range(4): S.add(f'art{i}', P.crop((i % 2 * W + 6, i // 2 * W + 6, i % 2 * W + W - 6, i // 2 * W + W - 6)), 440, 440)
else:
    for i in range(4): S.add(f'art{i}', ramp(norm(noise(440, 3, i, 6)), [(0, '#2a2420'), (.5, ['#b85a28', '#6a7a90', '#2a6a6a', '#a03a20'][i]), (1, '#e8dcc8')]))

# rug
n = 640; fib = resize(lum(scan('Carpet016', size=512)), n); fib = fib / fib.mean()
rug = recolor(load(gen('rug1'), n), '#8e8272', 1.3) * (0.6 + 0.4 * fib)[..., None]
S.add('rug', rug)
pics = load(gen('pics1'))
for v in ('day', 'night'): save(load(gen('view_' + v)), f'morning/art/view_{v}.webp', 80)

# bottle labels
names = [('RÉSERVE', '#e8dcc0', '#3a1010'), ('VESPERO', '#141414', '#d8b060'), ('OLD MESA', '#d8c8a0', '#5a2a10'), ('LUNARO', '#f0f0f0', '#204080'),
         ('CASA ORO', '#e0b040', '#301808'), ('NORD', '#c8dce8', '#102838'), ('BRUT', '#f4ecd8', '#806020'), ('MESAROJA', '#7a1818', '#f0d8a0')]
for i, (t, bg, fg) in enumerate(names):
    im, d = canvas(256, 128, bg)
    d.rectangle([70, 8, 186, 120], outline=c8(fg), width=2); d.rectangle([75, 13, 181, 115], outline=c8(fg), width=1)
    text(d, (128, 52), t, 'cinzel', 22, fg, fit=96, wght=700); text(d, (128, 80), ['EST. 1921', 'SMALL BATCH', 'AGED 12 YRS', 'TRIPLE DISTILLED'][i % 4], 'serif', 10, fg)
    d.ellipse([120, 92, 136, 108], outline=c8(fg), width=2)
    S.add(f'lab{i}', im)
# cans
for i, (t, bg, fg) in enumerate([('FIZZ', '#c01820', '#ffffff'), ('BLUE', '#1848b0', '#e8f0ff'), ('GOLD', '#d8a020', '#402000'), ('LIME', '#3a9a30', '#ffffff'), ('COLA', '#202020', '#e83030'), ('ZESTO', '#e86a10', '#fff4d0')]):
    im, d = canvas(192, 112, bg)
    d.polygon([(0, 80), (192, 40), (192, 62), (0, 102)], fill=c8(fg))
    for cx in (48, 144): text(d, (cx, 40), t, 'anton', 34, fg, fit=70)
    d.rectangle([0, 0, 192, 5], fill=(190, 190, 195)); d.rectangle([0, 107, 192, 112], fill=(190, 190, 195))
    S.add(f'can{i}', im)
# pizza box
im, d = canvas(256, 256, '#d8c8a8'); d.ellipse([40, 40, 216, 216], outline=c8('#b02020'), width=8)
text(d, (128, 112), 'NONNA', 'abril', 44, '#b02020'); text(d, (128, 156), 'PIZZA', 'bebas', 40, '#207040')
S.add('pizzabox', arr(im) * (.85 + .2 * noise(256, 6, 2))[..., None])
S.add('pizza', quad(pics, 0, 2, 0.035), 256, 256)
# playing cards and chips
for i in range(4):
    im, d = canvas(64, 90, '#f6f4ee'); c = '#c01818' if i % 2 else '#181818'
    text(d, (12, 14), 'AKQ7'[i], 'bold', 18, c); d.ellipse([20, 33, 44, 57], fill=c8(c)) if i % 2 else d.polygon([(32, 30), (44, 45), (32, 60), (20, 45)], fill=c8(c))
    S.add(f'card{i}', im)
im, d = canvas(64, 90, '#a01820'); d.rectangle([4, 4, 60, 86], outline=(240, 230, 220), width=2)
for i in range(0, 90, 8): d.line([(6, i), (58, i + 20)], fill=(220, 120, 120))
S.add('cardback', im)
for i, c in enumerate(['#b01820', '#1840a0', '#187040', '#181818', '#e0e0e0']):
    im, d = canvas(64, 64, c)
    for k in range(8): d.pieslice([0, 0, 64, 64], k * 45, k * 45 + 18, fill=(245, 245, 240) if i < 4 else (40, 60, 160))
    d.ellipse([12, 12, 52, 52], fill=c8(c), outline=(240, 240, 240), width=2); S.add(f'chip{i}', im)
# cash, magazines, book covers, papers
im, d = canvas(192, 82, '#b8c0a8'); d.rectangle([5, 5, 187, 77], outline=c8('#4a6048'), width=3); d.ellipse([74, 14, 118, 68], fill=c8('#8a9880'), outline=c8('#3a5038'), width=2)
text(d, (30, 22), '100', 'serifb', 18, '#3a5038'); text(d, (160, 60), '100', 'serifb', 18, '#3a5038'); S.add('cash', im)
for i, (t, c1, c2) in enumerate([('HAVENLY', '#e8e4dc', '#c06030'), ('NEONIA', '#181820', '#e0b040'), ('FORMO', '#2a4a6a', '#f0f0f0'), ('MESA', '#c8a060', '#302018')]):
    im, d = canvas(160, 208, c1); im.paste(pil(quad(pics, [2, 1, 3, 1][i])).resize((128, 128)), (16, 68)); text(d, (80, 38), t, 'abril' if i % 2 else 'bebas', 40, c2, fit=130); S.add(f'mag{i}', im)
im, d = canvas(160, 208, '#f2f0ea'); text(d, (80, 22), 'ROOM SERVICE', 'cinzel', 13, '#6a5030', wght=700)
for i in range(14): d.line([(20, 50 + i * 10), (20 + R.randint(60, 120), 50 + i * 10)], fill=(120, 120, 120), width=2)
S.add('paper', im)
# television
tv = resize(load(gen('view_night'))[100:640, 160:1120], 384, 216)
im = pil(tv); d = ImageDraw.Draw(im); d.rectangle([0, 172, 384, 198], fill=(150, 20, 28)); d.rectangle([0, 172, 60, 198], fill=(230, 230, 230)); text(d, (30, 185), 'LIVE', 'bebas', 22, '#96141c'); text(d, (70, 185), 'DESERT MORNING REPORT', 'bebas', 22, '#ffffff', anchor='lm'); S.add('tv', im)
# framed photos
for i in range(3):
    q = quad(pics, [1, 3, 2][i], 2, 0.02); S.add(f'photo{i}', q[60:444], 192, 144)
cells = S.save('morning/art/villa.webp', 84)
write_js('morning/arch/cells-villa.js', 'VILLA', cells, 'Cells of assets/morning/art/villa.webp.')

# ---------------------------------------------------------------- decal sheet with alpha: feathers, litter, spills
D = Sheet(1024, 1024, mode='RGBA'); _add = D.add; D.add = lambda n, im: _add(n, im, 240, 240) if n != 'feather' else _add(n, im)
def plume(d, cx, cy, a_, L, W, v, al=230, n=40):
    ca, sa = math.cos(a_), math.sin(a_)
    for t in range(n):
        q = t / (n - 1); bend = math.sin(q * 2.5) * L * .06
        px, py = cx + ca * L * (q - .5) - sa * bend, cy + sa * L * (q - .5) + ca * bend; wd = math.sin(min(1, q * 1.05) * 3.14) ** .7 * W
        for sgn in (-1, 1):
            j = random.uniform(.7, 1.1) if random.random() > .08 else .4
            d.line([(px, py), (px - sa * wd * sgn * j + ca * wd * .7, py + ca * wd * sgn * j + sa * wd * .7)], fill=(v, v, v - 5, al), width=1)
random.seed(5)
for i in range(4):
    im, d = canvas(512, 512, '#ffffff', 'RGBA'); rr_ = random.Random(i)
    for _ in range(22 + i * 6):
        cx, cy = rr_.gauss(256, 85), rr_.gauss(256, 85); L = rr_.uniform(18, 44)
        plume(d, min(470, max(40, cx)), min(470, max(40, cy)), rr_.random() * 6.28, L, L * .28, rr_.randint(215, 250), 200, 50)
    for _ in range(30):  # down
        cx, cy = rr_.gauss(256, 90), rr_.gauss(256, 90)
        for _ in range(14):
            a_ = rr_.random() * 6.28; L = rr_.uniform(4, 12); d.line([(cx, cy), (cx + math.cos(a_) * L, cy + math.sin(a_) * L)], fill=(240, 240, 236, 120), width=1)
    D.add(f'feather{i}', im)
for i in range(2):
    im, d = canvas(256, 256, '#ffffff', 'RGBA'); rr_ = random.Random(10 + i)
    for _ in range(90):
        cx, cy = rr_.gauss(128, 50), rr_.gauss(128, 50); c = rr_.choice(['#d8b040', '#c02838', '#e8e8e8', '#3060c0', '#e08030', '#c0c0c8']); s_ = rr_.uniform(2, 5); a_ = rr_.random() * 6
        d.polygon([(cx + math.cos(a_ + k * 1.57) * s_, cy + math.sin(a_ + k * 1.57) * s_ * .7) for k in range(4)], fill=c8(c, 1))
    D.add(f'confetti{i}', im)
for i in range(2):
    im, d = canvas(256, 256, '#ffffff', 'RGBA'); rr_ = random.Random(20 + i)
    for _ in range(70):
        cx, cy = rr_.gauss(128, 48), rr_.gauss(128, 48); s_ = rr_.uniform(1.5, 5); c = rr_.choice(['#c89040', '#a06a30', '#e0c080', '#6a4020'])
        d.ellipse([cx - s_, cy - s_ * .7, cx + s_, cy + s_ * .7], fill=c8(c, 1))
    D.add(f'crumbs{i}', im)
for i, c in enumerate(['#4a0c14', '#6a4a20']):
    x, y = grid(256); m_ = norm(noise(256, 4, 30 + i, 5)) - np.hypot(x - .5, y - .5) * 1.8
    al = ss(.05, .3, m_) * .5; edge = ss(.05, .12, m_) * (1 - ss(.12, .3, m_)) * .6
    D.add(f'spill{i}', np.dstack([np.broadcast_to(rgb(c), (256, 256, 3)) * (1 - .4 * edge)[..., None], np.clip(al * .7 + edge * .3, 0, 1)]))
# a single feather card
im, d = canvas(128, 256, '#ffffff', 'RGBA'); plume(d, 64, 128, -math.pi / 2, 230, 40, 245, 255, 160); plume(d, 66, 128, -math.pi / 2, 230, 38, 235, 255, 120); D.add('feather', im)
write_js('morning/arch/cells-mess.js', 'MESS', D.save('morning/art/mess.webp', 85), 'Cells of assets/morning/art/mess.webp.')
record('villa_tex')
