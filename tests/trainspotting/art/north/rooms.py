"""Surfaces for the rooms of `leith` and `mates`.
python3 north/rooms.py [den ...]"""
from nk import *
import atlas as AT


def tileable(name, S=1024, band=.1):
    """A painted picture made to repeat."""
    return arr(im8(seamless(arr(gen(name, (S, S))), band)), (S, S))


def flatten(a, k=.6, r=8):
    """Takes broad light and shade out of a picture."""
    L = lum(a); b = blur(L, a.shape[0] / r); return np.clip(a * ((L.mean() / np.maximum(b, .03)) ** k)[..., None], 0, 1)


def relief(a, k=1.):
    L = lum(a); S = a.shape[0]; return span(blur(L, 1.2) - blur(L, S / 24) * .7 + (blur(L, S / 60) - blur(L, S / 10)) * .5 * k)


def scanned(name, asset, tile, kind, gain=1., sat=1., tint=(1, 1, 1), rep=1, kb=110, size=1024, rough=None, **o):
    s = ph(asset, 1024, rep); col = grade(s.col * (.6 + .4 * s.ao[..., None]), gain, sat, tint)
    preview(col, name)
    emit(name, col, tile, kind, s.h, s.rough if rough is None else rough(s.rough), nor=s.nor, ao=s.ao, kb=kb, size=size, **o)


def emitter(name, col, h=None, rough=.3, metal=None, kb=40, **o):
    """A textured surface that glows with the room's daylight (pane=1) or its lamps (lamp=1)."""
    emit(name, col, 0, 'glass', h=h, rough=rough, metal=np.zeros(col.shape[:2]) if metal is None else metal, kb=kb, size=max(col.shape[:2]), nsize=256, hsize=256, k=1.)
    T = more.table('north'); T[name] = dict(tex=name, tile=0, emit=1, **o); more._write('north', T)


def fit(a, k, A=None): return arr(im8(a), (A or AT.DEN).sizes[k])


def den():
    S = 1024
    st = scan('stucco', S, 2); rn = scan('render', S, 2)
    # wallpaper coming away from damp plaster
    a = grade(flatten(tileable('wall_decay'), .7), .95, .7)
    h = span(relief(a) * .7 + st.h * .3)
    emit('n_paper', a, 2.6, 'paper', h, .72 + .2 * h, nor=addn(normal_from(blur(relief(a), 2), 2), st.nor, .25), kb=100, nsize=384, hsize=256, depth=.006, sharp=1); preview(a, 'n_paper')
    # stripped distemper
    a = grade(flatten(tileable('wall_old'), .6), .95, .8)
    h = span(relief(a) * .6 + rn.h * .4)
    emit('n_distemper', a, 3.0, 'plaster', h, .85, nor=addn(normal_from(blur(relief(a), 2), 2.5), rn.nor, .4), kb=90, nsize=384, hsize=256, depth=.01, sharp=1); preview(a, 'n_distemper')
    # ceiling paint lifting in sheets
    a = flatten(tileable('ceil_peel'), .6); L = lum(a)[..., None]
    a = grade(np.clip(L.mean() + (a - L.mean()) * .42, 0, 1), .8, .7, (1.04, 1, .92))
    h = span(blur(lum(a), 2) * .8 + relief(a, 1.5) * .4)
    emit('n_flakes', a, 4.2, 'plaster', blur(h, 1.5), .85, k=1.6, kb=90, nsize=384, hsize=256, depth=.02, sharp=1); preview(a, 'n_flakes')
    # bedding
    scanned('n_check', 'curly_teddy_checkered', .7, 'cloth', .85, .7, kb=30, size=512, nsize=256, depth=.004, sheen=.5)
    a = grade(tileable('duvet', 512, .08), .8, .65); ln = scan('linen', 512, 2)
    a = a * (.75 + .25 * ss(.2, .7, noise(512, 3, 4)))[..., None] * np.array([1, .96, .88])
    emit('n_duvet', a, .8, 'cloth', ln.h, .9, nor=ln.nor, ao=ln.ao, kb=40, size=512, nsize=256, depth=.003, sheen=.4); preview(a, 'n_duvet')

    # worn twist pile
    a = grade(flatten(tileable('n_redpile', 768, .08), .5), .95, .8, (1, .97, .92)); mu = a.mean((0, 1)); a = mu + (a - mu) * .7
    L = lum(a); h = span(blur(L, 1.5) - blur(L, 12) * .8)
    emit('n_carpet', a, 1.0, 'cloth', h, .92, k=1.2, kb=70, size=768, nsize=256, hsize=256, depth=.004, sheen=.5, sharp=1); preview(a, 'n_carpet')

    # glazing
    G = Sheet(AT.GLAZE, .5); w, hh = AT.GLAZE.sizes['red']
    g = arr(gen('n_redpaint', (w, hh))); L = lum(g); L = (L - np.percentile(L, 2)) / (np.percentile(L, 98) - np.percentile(L, 2))
    L = np.clip(.68 + .36 * L, 0, 1.05)
    G.put('red', np.clip(np.dstack([L, L ** 4 * .12, L ** 4 * .08]), 0, 1), .5, .7)
    w2, h2 = AT.GLAZE.sizes['across']
    v = arr(gen('n_across', (w2, h2))); v = ndimage.gaussian_filter(v, (1.6, 1.6, 0))
    v = grade(.42 + .62 * v, 1., .5, (1, .99, .95))  # washed out by the exposure of the room
    G.put('across', v, .5, .9)
    w3, h3 = AT.GLAZE.sizes['day']; dirt = nz((h3, w3), 8, 3, 4); d = .85 + .12 * dirt
    G.put('day', np.dstack([d, d * .99, d * .95]), .5, .9)
    preview(G.col, 'n_glaze'); emitter('n_glaze', G.col, G.h, G.rough, pane=1, kb=50)

    D = Sheet(AT.DEN, .2)
    c = arr(gen('n_chalk3'), AT.DEN.sizes['chalk']); L = lum(c); yy = np.linspace(0, 1, c.shape[0])[:, None]; band = ss(.38, .42, yy) * ss(.62, .58, yy)
    ch = ss(.08, .2, L - blur(L, 10)) * band; ch = np.maximum(ch, ndimage.grey_dilation(ch, size=3) * .7)
    c = mix(c * 1.25, '#d0d8d0', ch * .7)
    D.put('chalk', grade(c, 1., 1.15), relief(c) * .4 + .3, .8 - .0 * ch)
    m = arr(gen('mattress'), AT.DEN.sizes['mattress']); m = grade(m, .8, .8, (1.04, 1, .9)) * (.7 + .3 * ss(.2, .8, nz(m.shape, 4, 11)))[..., None]; D.put('mattress', m, relief(m), .9)
    D.put('tick', np.rot90(m[100:180, 20:400]) * .8, .5, .9)
    t2 = grade(m[300:574][::-1, ::-1], .95, .5, (1.08, .98, .86)); D.put('tick2', t2, relief(t2), .9)
    im, dr = canvas(298, 136, '#c85a10'); dr.rectangle((0, 40, 596, 232), fill='#1e3a7a'); say(dr, (298, 126), 'FIZZO', 'shrikhand', 104, '#f0a020', w=520); say(dr, (298, 208), 'SPARKLING  2 LITRES', 'oswald', 28, 'white')
    D.put('fizz', age(arr(im, (298, 136)), 2, .4), .5, .3)
    im, dr = canvas(298, 136, '#d8d0b8'); say(dr, (298, 88), 'NO TICK', 'marker', 104, '#1a1a1a'); say(dr, (298, 204), 'cash up front!!', 'hand', 84, '#8a1a1a')
    D.put('scrawl', age(arr(im, (298, 136)), 5, .6), .5, .9)
    preview(D.col, 'den'); D.emit('scan', kb=110, k=1., nsize=512, hsize=256)


# The tally chalked up in `relapse/takings`. Its rows and their places must agree with `ledger` in js/acts/mates/spree.js.
TALLY = [('Televisions', '£40'), ('Video recorders', '£25'), ('Wedding rings', '£15'), ('Gas meters', '£8'), ('Collection tins', '£6'), ('School raffle', '£30'), ('Guide dog fund', '£22')]


def tally():
    W, H, K = 1024, 943, 2; R = random.Random(9)
    im = Image.new('L', (W * K, H * K), 0)

    def write(t, x, y, px, most, right=False, tilt=0):
        f = F('caveat', px * K, 650); w = f.getlength(t)
        if w > most * K: f = F('caveat', px * K * most * K / w, 650); w = f.getlength(t)
        L = Image.new('L', (int(w) + 80, int(px * K * 2)), 0); d = ImageDraw.Draw(L); cx = 40
        for ch in t:  # each letter a little off the line
            d.text((cx, L.height / 2 + R.uniform(-3, 3)), ch, font=f, fill=R.randint(200, 255), anchor='lm', stroke_width=2, stroke_fill=230); cx += f.getlength(ch)
        L = L.rotate(tilt, Image.BICUBIC)
        im.paste(255, (int(x * K - (w if right else 0)) - 40, int(y * K - L.height / 2)), L)

    write('Takings', W * .1, H * .12, H * .125, W * .6, tilt=1.2)
    d = ImageDraw.Draw(im)
    d.line([((W * (.1 + .42 * i / 20)) * K, (H * (.2 - .006 * i / 20) + 2.5 * math.sin(i * .5)) * K) for i in range(21)], fill=235, width=11, joint='curve')
    step = .64 / len(TALLY)
    for i, (a, b) in enumerate(TALLY):
        y = H * (.286 + i * step) + R.uniform(-1.5, 1.5); t = R.uniform(-.5, .5)
        write(a, W * .11 + R.uniform(0, 12), y, H * .08, W * .56, tilt=t); write(b, W * .89 + R.uniform(-8, 6), y + R.uniform(-1.5, 1.5), H * .08, W * .18, True, R.uniform(-1.5, 1.5))
    m = arr(im, (W, H))
    # chalk catches on the tooth of the plaster and leaves a little dust round each stroke
    st = scan('stucco', 1024, 4).h[:H]; g = grain(1024, 5, .7)[:H]; press = nz((H, W), 14, 8, 3)
    body = ndimage.gaussian_filter(m, .8)
    a = np.clip(body * (.55 + .9 * press) * np.clip(.75 + .3 * g + .6 * (st - .5), .15, 1.3), 0, 1)
    a = np.clip(a * 1.25 + ndimage.gaussian_filter(m, 5) * .12, 0, 1)
    # nothing may cross from one row's band into the next
    v = (np.arange(H) + .5) / H - (.29 - step / 2); e = np.abs(v / step - np.round(v / step)) * step * H
    a *= np.where(v > -.01, ss(1, 5, e), 1)[:, None]
    preview(a, 'n_tally'); im8(a).save(f'{TEX}/n_tally.webp', 'WEBP', quality=60, method=5); report('n_tally')


if __name__ == '__main__': run(dict(den=den, tally=tally))
