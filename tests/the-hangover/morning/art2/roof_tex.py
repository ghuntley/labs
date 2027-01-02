"""Surfaces and lettering for the roof.  /tmp/hgpy/bin/python roof_tex.py"""
from img import *

O = 'friday/tex/'
N = 1024; x, y = grid(N)

# granulated cap sheet in one-metre courses (tile = 4 m)
g = scan('granular_concrete'); gh = scan('granular_concrete', 'disp')
b = np.ascontiguousarray(np.rot90(scan('bitumen'))); bh = np.ascontiguousarray(np.rot90(scan('bitumen', 'disp')))
dirt = norm(lum(scan('concrete_floor_02')))
course = np.floor(x * 4); u = (x * 4) % 1; v = (y + course * .37) % 1
lap = ss(0, .012, u) * (1 - ss(.05, .065, u))          # overlapping edge of each roll
edge = 1 - ss(0, .008, np.minimum(u, 1 - u))
end = 1 - ss(0, .004, np.minimum(v, 1 - v))
tone = np.array([1.0, .98, 1.02, .99], np.float32)[course.astype(int)]
wr = noise(N, 8, 3, 4, fy=3)
col = recolor(g, '#a3a19b', 1.1) * tone[..., None]
col *= (1 + (norm(lum(b)) - .5) * .18)[..., None]
col *= (1 - .06 * lap - .2 * edge - .15 * end)[..., None]
stain = ss(.45, .9, norm(noise(N, 3, 7, 5))) * (.5 + dirt)
col = mix(col, col * rgb('#c8bcae') * .95, np.clip(stain * .35, 0, 1))
h = np.clip(.35 + norm(gh) * .25 + lap * .25 - edge * .3 - end * .2 + (wr - .5) * .5 + norm(bh) * .1, 0, 1)
surface(O + 'membrane', col, h=h, rough=np.clip(.8 + (dirt - .5) * .4 - lap * .15, 0, 1), ao=1 - edge * .4, k=9, nsize=1024, q=76)

# weathered stucco
s = scan('white_stucco_02'); sh = scan('white_stucco_02', 'disp')
streak = norm(noise(N, 6, 4, 5, fy=3))
col = recolor(s, '#c4b8a6', 0.7) * (1 - .07 * ss(.5, 1, streak))[..., None] * (.96 + .07 * dirt)[..., None]
hh = .6 + (norm(sh) - .5) * .5
surface(O + 'stucco', col, h=hh, rough=.85 + (dirt - .5) * .2, ao=np.clip(1 - (blur(hh, 6) - hh) * 1.2, .8, 1), k=2.5, q=76)

# ---------------------------------------------------------------- lettering
S = Sheet(2048, 2048, mode='RGBA')
def neon(name, t, f, c, w=1000, h=240, px=170, wght=None, track=0):
    im, d = canvas(w, h, c, 'RGBA')
    glow = Image.new('RGBA', (w, h), (0, 0, 0, 0)); gd = ImageDraw.Draw(glow); text(gd, (w / 2, h / 2), t, f, px, c8(c, 1), fit=w * .86, wght=wght, track=track, stroke=6, sfill=c8(c, 1))
    glow = glow.filter(ImageFilter.GaussianBlur(10))
    core = tuple(int(v * .35 + 255 * .65) for v in c8(c)) + (255,)
    im = Image.alpha_composite(im, glow); im = Image.alpha_composite(im, glow); d = ImageDraw.Draw(im)
    text(d, (w / 2, h / 2), t, f, px, core, fit=w * .86, wght=wght, track=track, stroke=3, sfill=c8(c, 1))
    S.add(name, im)
neon('n0', 'Coralina', 'vibes', '#ff4a90', px=210)
neon('n1', 'RIVAGE', 'cinzel', '#ffd890', px=150, wght=700, track=24)
neon('n2', 'Mirageon', 'lobster', '#ffb040')
neon('n3', 'AURELIA', 'cinzel', '#a8d8ff', px=140, wght=600, track=20)
neon('n4', 'SOLENNE', 'playfair', '#fff0d8', px=150, wght=800, track=16)
neon('n5', 'Vespera', 'vibes', '#70e0ff', px=210)

def plate(name, lines, bg, fg, w=256, h=160, border=True):
    im, d = canvas(w, h, bg); im = im.convert('RGBA'); d = ImageDraw.Draw(im)
    if border: d.rectangle([6, 6, w - 7, h - 7], outline=c8(fg), width=4)
    n = len(lines)
    for i, (t, f, px) in enumerate(lines): text(d, (w / 2, h * (i + .5) / n), t, f, px, fg, fit=w * .84)
    a = arr(im); a[..., :3] *= (.82 + .2 * noise(w, 5, len(name), 4, m=h))[..., None]; S.add(name, a)
plate('access', [('ROOF ACCESS', 'oswald', 44), ('AUTHORIZED PERSONNEL ONLY', 'bold', 16), ('KEEP DOOR CLOSED', 'bold', 16)], '#e8e6dc', '#a01c1c', 320, 200)
plate('caution', [('CAUTION', 'archivo', 40), ('ROTATING EQUIPMENT', 'bold', 18), ('DISCONNECT POWER BEFORE SERVICE', 'bold', 14)], '#e8b820', '#181818')
plate('danger', [('DANGER', 'archivo', 44), ('HIGH VOLTAGE', 'bold', 24), ('480 V', 'bold', 24)], '#e8e6dc', '#b01818')
plate('rtu1', [('RTU-4', 'oswald', 80)], '#d8d8d0', '#202020', 256, 110, False)
plate('rtu2', [('AHU-12', 'oswald', 80)], '#d8d8d0', '#202020', 256, 110, False)
plate('rtu3', [('EF-7', 'oswald', 80)], '#d8d8d0', '#202020', 256, 110, False)
plate('gas', [('NATURAL GAS  >>', 'bold', 30)], '#e8c020', '#181818', 320, 56, False)
im, d = canvas(200, 260, '#b8bcc0'); im = im.convert('RGBA'); d = ImageDraw.Draw(im)
text(d, (100, 24), 'FROSTVANE', 'archivo', 20, '#203048'); text(d, (100, 46), 'MODEL KS-480-25T', 'mono', 12, '#202020')
for i in range(14): d.line([(16, 66 + i * 12), (16 + 60 + (i * 37) % 110, 66 + i * 12)], fill=(50, 50, 55), width=3)
S.add('data', im)
write_js('morning/arch/cells-roof.js', 'ROOF', S.save('friday/art/roof.webp', 85), 'Cells of assets/friday/art/roof.webp.')
record('roof_tex')
