"""Surfaces for the sheriff court and the social club."""
from tk import *
from build import job


def bookmatch(a, leaves=8, seed=1):
    """Cuts leaves from a scan and lays them in mirrored pairs."""
    S = a.shape[0]; lw = S // leaves; r = np.random.default_rng(seed); out = np.empty_like(a); tone = np.ones(S, np.float32)
    for i in range(0, leaves, 2):
        x0, y0 = int(r.integers(0, S - lw)), int(r.integers(S)); L = np.roll(a[:, x0:x0 + lw], y0, 0)
        out[:, i * lw:(i + 1) * lw] = L; out[:, (i + 1) * lw:(i + 2) * lw] = L[:, ::-1]; tone[i * lw:(i + 2) * lw] = r.uniform(.95, 1.05)
    return out, tone


@job
def veneer_court():
    S = 1024; x, y = uv(S); sc = scan('oak_veneer_01', S)
    col, tone = bookmatch(sc.tint('#a88c66', 1.15, .4)); r, _ = bookmatch(sc.rough); h, _ = bookmatch(sc.h)
    col = col * tone[None, :, None]
    e = np.abs(((x * 2 + .5) % 1) - .5) / 2; j = 1 - ss(.0008, .002, e)
    col = col * (1 - j[..., None] * .6); h = .5 + (h - .5) * .3 - j * .4
    surf('s_veneer', col, 1.6, 'wood', np.clip(.45 + (r - r.mean()) * 1.2 + j * .3, 0, 1), h, bump=1., depth=.002, nsize=512)
    sc = scan('oak_veneer_01', 512)
    surf('s_ash', sc.tint('#a88c66', 1.0, .4), 1.0, 'polish', np.clip(.38 + (sc.rough - sc.rough.mean()), 0, 1), sc.h, sc.nor, sc.ao, size=512, nsize=256)


@job
def club():
    S = 1024; x, y = uv(S)
    # embossed vinyl wallpaper, yellowed by smoke
    a, asp = periodic(flatten(gen('vinylpaper')), S)
    L = lum(a); g = L / L.mean(); m = span(blur(L, 2.5)); n = noise(S, 3, 5)
    col = C('#84705f') * (1 + (g - 1) * .9)[..., None]
    col = col * (1 - ss(.5, .95, n)[..., None] * np.array([.03, .06, .12]))
    surf('s_vinylpaper', col, .9, 'paper', .7 - m * .2, .3 + m * .5, bump=1.2, depth=.003, size=1024, nsize=512, sharp=1, q=74)

    # varnished matchboard
    D, I, U, Vv, nb = courses(S, 8, 4, fixed=1, bond=0)
    D, I, U, Vv = D.T, I.T, Vv.T, U.T
    sc = scan('red_oak_veneer', S, 1, 1); rr = np.random.default_rng(2).uniform(-1, 1, nb + 1)[I]
    g = np.zeros((S, S), np.float32); L = sc.L / sc.L.mean()
    for i in range(nb): g = np.where(I == i, np.roll(L, i * 137, 0), g)
    bead = ss(0, .012, D)
    col = C('#b08a48') * ((1 + (g - 1) * 1.6) * (1 + rr * .08) * (.55 + .45 * bead))[..., None]
    surf('s_matchboard', np.clip(col, 0, 1), .8, 'polish', .35 + (1 - bead) * .3 + (g - 1) * .5, bead * .8 + (g - 1) * .5, bump=2., depth=.008, size=512, nsize=256, clip=1)

    # worn club carpet
    sc = scan('Carpet015', 512, 2); wear = noise(512, 3, 11); dirt = scan('dirty_carpet', 512).det(6)
    col = sc.tint('#54443a', .8) * (1 + dirt[..., None] * .1) * (1 - ss(.4, 1, wear)[..., None] * .2)
    surf('s_clubcarpet', col, 1.5, 'cloth', .92, sc.h, sc.nor, sc.ao, depth=.004, sheen=.3, size=512, nsize=256)


@job
def upholstery():
    S = 512; sc = scan('leather_white', S)
    col = sc.tint('#8a8a8a', .8)
    surf('s_hide', col, .4, 'leather', np.clip(.42 + (sc.rough - sc.rough.mean()) * 1.2, .25, .8), .5 + (sc.h - .5) * .5, sc.nor, sc.ao, depth=.001, size=512, nsize=256)
    sc = scan('wood_table_001', S)
    surf('s_darkwood', np.clip(sc.tint('#5e3a24', .9, .5), 0, 1), 1.0, 'polish', np.clip(.34 + (sc.rough - sc.rough.mean()) * 1.2, .15, .7), sc.h, sc.nor, sc.ao, depth=.001, size=512, nsize=256)
