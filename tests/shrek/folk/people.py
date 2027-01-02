"""The human supporting cast."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *

GREEN, MOSS, OLIVE, BROWN = '#5d7a34', '#6f7a5c', '#7a7a3a', '#5a4030'


def quiver(f, c='#5a3a22'):
    k = f.k; p, n = f.on(0.6, math.pi + 0.3, 0.09)
    d = unit([0.35, 1, -0.05]); a, b = p - d * 0.28 * k, p + d * 0.25 * k
    parts = [paint(sweep(np.array([a, mix(a, b, 0.5), b]), np.array([0.04, 0.05, 0.058]) * k, 10, caps=(True, False)), c, 'leather'),
             paint(sweep(np.array([b - d * 0.03 * k, b]), 0.063 * k, 10, caps=False), '#3a2616', 'leather')]
    R = frame(d)
    for i in range(5):
        o = R @ A([math.cos(i * 1.3) * 0.03, 0, math.sin(i * 1.3) * 0.03]) * k
        tip = b + o + d * (0.16 + 0.02 * (i % 2)) * k
        parts.append(paint(sweep(np.array([b + o - d * 0.05 * k, tip]), 0.005 * k, 4), '#a08058', 'wood'))
        parts.append(paint(sweep(np.array([tip - d * 0.1 * k, tip - d * 0.06 * k, tip - d * 0.01 * k]), np.array([0.004, 0.018, 0.014]) * k, 3), '#d8d0c0' if i % 2 else '#8a3020', 'feather'))
    f.add(join(parts), bone='chest2')
    f.baldric(c, off=0.04)


def accordion(f):
    k = f.k; p, _ = f.on(0.55, 0, 0.16)
    parts = []
    for s in (-1, 1):
        parts.append(paint(rbox(p + A([s * 0.15, 0, 0]) * k, A([0.035, 0.13, 0.08]) * k, 0.012 * k), '#8a2a20', 'gloss'))
        for i in range(5): parts.append(paint(ball(p + A([s * 0.15, -0.08 + i * 0.04, 0.082]) * k, 0.01 * k, 6), '#eee8d8', 'gloss'))
    xs = np.linspace(-0.115, 0.115, 15)
    r = np.where(np.arange(15) % 2, 0.07, 0.058) * k
    sec = np.array([(1, 1), (-1, 1), (-1, -1), (1, -1)], float)
    bel = sweep(np.stack([p[0] + xs * k, np.full(15, p[1]), np.full(15, p[2])], 1), r, up=(0, 1, 0), prof=sec, ry=r * 1.65).flat(30)
    parts.append(paint(bel, '#d8ccb0', 'cloth'))
    f.add(join(parts), bone='chest')
    for s in (1, -1): f.strap([(0.75, 0.5 * s), (1.0, 0.9 * s)], 0.04, '#3a2616', off=0.03)


# ------------------------------------------------------------------ villagers
def villager(name, build, face, hair='short', beard=None, **kw):
    f = Fig(name, 1.75, build, **kw)
    f.face(face)
    f.tunic(C1, 'linen', hem_y=0.7, sleeve=1.5 if build != 'stout' else 1.9, v=0.07)
    f.cuff(C1, 1.4, 1.55, 'linen', off=0.02) if build != 'stout' else None
    f.pants(C2, bottom=f.B.knee * 0.4, top_u=0.35)
    f.boots('#4a3424', 0.55, cuff=0.008)
    f.belt('#4a3220', 0.3, off=0.036)
    with f.opt('hair', True): f.hairstyle(hair)
    with f.opt('hair2'): f.hairstyle('shaggy' if hair != 'shaggy' else 'bowl')
    with f.opt('vest', True): f.vest(C3, 'leather', hem_u=0.3, off=0.026)
    with f.opt('cowl'): f.mantle(C4, drop=0.2, off=0.03)
    with f.opt('hood'): f.hood(C4, drop=0.24); f.mantle(C4, drop=0.2, off=0.03)
    with f.opt('straw'): f.hairstyle('crop'); f.hat('straw', '#c8a860', C4)
    with f.opt('cap'): f.hairstyle('crop'); f.hat('chaperon', C4, C3)
    with f.opt('pouch'): f.pouch()
    with f.opt('beard', bool(beard)): f.beard(beard or 'full', fixed=False)
    with f.opt('tache'): f.beard('walrus', fixed=False)
    return f


@builder
def villager_a(): return villager('villager_a', 'm', 'plain', 'short', 'short').done(pal={C1: '#8c7a5a', C2: '#5a4a36', C3: '#5a3c26'})


@builder
def villager_b(): return villager('villager_b', 'stout', 'round', 'bowl', 'full').done(pal={C1: '#7a4a3a', C2: '#4a4436', C3: '#3e3024', HAIR_S: '#3a2a1c'})


@builder
def villager_c(): return villager('villager_c', 'lean', 'long', 'shaggy').done(pal={C1: '#6a6a48', C2: '#4e4030', C3: '#6a4a2a', HAIR_S: '#8a6a3a'})



@builder
def villager_old():
    f = Fig('villager_old', 1.72, 'lean', hunch=0.04)
    f.face('old', brow='#a8a49c')
    f.hairstyle('bald', '#b0aca4'); f.beard('long', '#b8b4ac')
    f.tunic(C1, 'cloth', hem_y=0.55, v=0.04)
    f.pants(C2, bottom=f.B.knee * 0.3, top_u=0.35); f.boots('#3e2c20', 0.4)
    f.belt('#8a7450', 0.3, h=0.025, buckle=None, mat='rope')
    f.mantle(C4, 'knit', drop=0.25)
    return f.done(pal={C1: '#6e6450', C2: '#4a4034', C4: '#5a4a40'})


@builder
def townsman():
    f = Fig('townsman', 1.75, 'm')
    f.face('plain', mod=dict(chin=1.35, nosep=1.1, smile=0.004))
    f.tunic(C1, 'cloth', hem_y=0.78, v=0.0, fold=0.008, worn=0.04)
    f.band(f.sk, C5, 'cloth', 0.04)
    f.puff(C3, 0.05, 0.6, 0.02); f.cuff(C5, 1.75, 1.95, 'cloth')
    f.collar(C5, 'linen', 0.035, 0.02)
    f.buttons('#c8a040', 0.9, 0.45, 4, off=0.016)
    f.belt('#3a2a20', 0.32, off=0.03, buckle='#c8a040')
    f.pants(C2, wr=0.001, top_u=0.35, worn=0.03); f.boots('#3a2a20', 0.25)
    with f.opt('hair', True): f.hairstyle('bowl')
    with f.opt('beret'): f.hairstyle('crop'); f.hat('beret', C3, C5)
    with f.opt('chaperon'): f.hairstyle('crop'); f.hat('chaperon', C3, C5)
    with f.opt('tache'): f.beard('handlebar', fixed=False)
    return f.done(pal={C1: '#3a5a8a', C2: '#c8b890', C3: '#a83a30', C5: '#e0d8c0'})


def woman(name, build, face, hair='bun'):
    f = Fig(name, 1.65, build)
    f.face(face, ears=False)
    f.dress(C5, 'linen', sleeve=1.3, c2=C1, mat2='cloth', hem_y=0.07, flare=0.17)
    f.cuff(C5, 1.2, 1.35, 'linen', off=0.018)
    f.vest(C3, 'cloth', hem_u=0.36, off=0.016, gap=0.0, v=0.16, arm=0.8)
    f.laces('#d8c8a0', 0.72, 0.48, 4, 0.1, 0.022)
    f.boots('#4a3424', 0.3, grow=0.006, tris=400)
    with f.opt('hair', True): f.hairstyle(hair)
    with f.opt('hair2'): f.hairstyle('long' if hair != 'long' else 'shoulder')
    with f.opt('coif'): f.hairstyle('crop'); f.hood('#e2d8c0', mat='linen', drop=0.12, peak=0.0, th=0.014, flare=0.03)
    with f.opt('apron', True): f.overskirt('#d8ccb0', width=0.85, length=0.8, off=0.025)
    with f.opt('shawl'): f.mantle(C4, 'knit', drop=0.24, off=0.03)
    return f


@builder
def woman_a(): return woman('woman_a', 'f', 'woman', 'bun').done(pal={C1: '#6a5a40', C3: '#4e3a2a', C5: '#cfc4a8', C4: '#6a3a30'})


@builder
def woman_b(): return woman('woman_b', 'fstout', 'woman2', 'shoulder').done(pal={C1: '#4e5a40', C3: '#6a3a2a', C5: '#c8bca0', HAIR_S: '#7a4a24'})


def townswoman(name, build, face):
    f = Fig(name, 1.65, build)
    f.face(face, ears=False, mod=dict(smile=0.004))
    f.dress(C1, 'cloth', sleeve=1.9, c2=C1, hem_y=0.04, flare=0.22, fold=0.016, neck=f.B.neckr * 1.9)
    f.band(f.sk, C5, 'cloth', 0.06)
    f.puff(C3, 0.05, 0.55, 0.022); f.cuff(C5, 1.75, 1.95, 'linen')
    f.belt(C3, 0.42, h=0.05, off=0.016, buckle=None, mat='cloth')
    f.strap([(0.95, 0), (0.45, 0)], 0.05, C3, 'cloth', off=0.012)
    f.boots('#3a2a20', 0.25, grow=0.005, tris=400)
    with f.opt('hair', True): f.hairstyle('updo')
    with f.opt('hair2'): f.hairstyle('curls')
    with f.opt('coif'): f.hairstyle('crop'); f.hood('#ece4d0', mat='linen', drop=0.16, peak=0.02, th=0.016, flare=0.05)
    return f


@builder
def townswoman_a(): return townswoman('townswoman_a', 'f', 'woman').done(pal={C1: '#3a6a8a', C3: '#c89a30', C5: '#e8e0cc', HAIR_S: '#6a4020'})


@builder
def townswoman_b(): return townswoman('townswoman_b', 'fstout', 'woman2').done(pal={C1: '#9a3a3a', C3: '#3a4a7a', C5: '#e8e0cc', HAIR_S: '#3a2618'})


# ------------------------------------------------------------------ the Merry Men
def soft_cap(f, c=GREEN, c2='#c02a20', plume=True):
    """Rounded bycocket with a turned-up brim."""
    n = int(32 * f.res) + 8
    crown = paint(rev([(0.0, -0.005), (0.09, -0.005), (0.094, 0.03), (0.078, 0.065), (0.045, 0.085), (0, 0.09)], n), c, 'cloth')
    crown.v[:, 2] *= 1.25
    brim = paint(rev([(0.09, -0.01), (0.104, -0.006), (0.108, 0.018), (0.102, 0.028), (0.094, 0.012)], n), c, 'cloth').shade(0.85)
    brim.v[:, 2] *= np.where(brim.v[:, 2] > 0, 1.45, 1.28); brim.v[:, 1] += np.maximum(brim.v[:, 2] - 0.06, 0) * 0.3
    parts = [crown, brim]
    if plume: parts.append(feather((0.09, 0.03, 0.03), (0.3, 0.9, -0.7), 0.2, c2))
    m = join(parts).tf((-8, 0, -6), (0, 0.055, -0.012), f.F.P['w'] * 1.03)
    f.hair.append(m); return m


@builder
def hood():
    f = Fig('hood', 1.85, 'hero', res=0.8, tris=7000)
    hair = '#2e2018'
    F = f.face('handsome', lite=False, brow=hair, mod=dict(face=1.08, jaw=1.15, chin=1.45, chinl=1.25, chinf=0.008, nosep=1.35, nosel=1.08, hook=0.4, smile=0.004, browt=0.0055, arch=0.004, eyetop=0.38))
    f.hair.append(mark(bob(F.S, lambda a: -0.11, hair, open_=1.05, fringe=0.5, thick=0.014, flare=0.02, curl=0.012, n=56, rows=24, ridge=0.0015, nr=20, wave=0.004, soft=0.4), hair))
    f.beard('pencil', hair); f.beard('goatee', hair)
    soft_cap(f, '#6a7a3a')
    f.tunic('#6f7c3c', 'cloth', hem_y=0.74, v=0.08, fold=0.01)
    f.band(f.sk, '#4e5a2a', 'cloth', 0.035)
    f.mantle('#5e4a34', 'leather', drop=0.12, off=0.02, fold=0.005)
    f.baldric('#4a3020', off=0.04)
    f.belt('#4a3020', 0.3, h=0.05, off=0.035, buckle='#c8a040'); f.pouch(ang=-1.2)
    f.cuff('#5e4a34', 1.45, 1.95, 'leather', off=0.018)
    f.pants('#7a6a48', wr=0.002, top_u=0.35, bottom=f.B.knee * 0.7)
    f.boots('#5a3c26', 0.9, cuff=0.015, point=0.03)
    return f.done(eye=dict(iris='#4a3020', iris2='#7a5a38', pupil=0.4))


def merry(name, build, face, hair, beard, acc=True, bow=True):
    f = Fig(name, 1.75, build)
    f.face(face)
    f.hairstyle(hair)
    if beard: f.beard(beard)
    soft_cap(f, C4, plume=False)
    f.tunic(C1, 'cloth', hem_y=0.72, v=0.07, jag=0.03)
    f.top = recolor_s(f.G, f.top, lambda V: np.abs(V[:, 0]) - f.B.sw * 0.95, C3, 'cloth', 0.006)
    f.mantle(C3, 'cloth', drop=0.12, off=0.02, fold=0.006)
    f.pants(C2, wr=0.002, top_u=0.35, bottom=f.B.knee * 0.5)
    f.boots('#4e3624', 0.7, cuff=0.012, point=0.02)
    f.belt('#4a3020', 0.3, off=0.034)
    f.cuff('#5a4030', 1.6, 1.95, 'leather')
    if bow:
        with f.opt('quiver'): quiver(f)
    if acc:
        with f.opt('accordion'): accordion(f)
    with f.opt('pouch', True): f.pouch()
    return f.done(pal={C1: '#6c7a5e', C2: '#6a5a44', C3: '#5c5040', C4: '#5e7040', HAIR_S: '#4a3020'})


@builder
def merry_a(): return merry('merry_a', 'm', 'plain', 'short', None)


@builder
def merry_b(): return merry('merry_b', 'lean', 'gaunt', 'shaggy', 'short', acc=False)


@builder
def merry_stout(): return merry('merry_stout', 'stout', 'round', 'short', 'full', bow=False)


if __name__ == '__main__':
    main()
