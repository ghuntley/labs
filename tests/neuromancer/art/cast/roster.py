# Who wears what. Each entry builds one figure.
from gear import *

R = {}
def who(name, body, head=None, tier=1, **k):
    """tier 2: leads, 1: supporting, 0: background."""
    def w(fn): R[name] = dict(body=body, head=head, tier=tier, fn=fn, **k); return fn
    return w
def sources(): return sorted({v for r in R.values() for v in (r['body'], r['head']) if v} | {'Male_Adult_12', 'Female_Adult_07'})

M = lambda n: f'Male_Adult_{n:02d}'; F = lambda n: f'Female_Adult_{n:02d}'; BM = lambda n: f'Business_Male_{n:02d}'
def sleeves_off(f, at=.12):
    f.expose(ss(at, at + .01, f.along) * (f.r_arm + f.r_hand > .5))
def trunks(f, col, lo=.1, shoes=None, top='#2a2a2e'):
    """Trousers or trunks and a sleeveless top over a bare body."""
    f.bare(torso=True, legs=True); body = (f.r_arm + f.r_hand < .3) * 1.
    f.expose(ss(f.hy + .1, f.hy + .12, f.y) * (1 - f.bskin) * (f.r_hand < .5))
    f.cover(ss(lo, lo + .01, f.y) * (1 - ss(f.hy + .1, f.hy + .11, f.y)) * body, col)
    if shoes: f.cover((1 - ss(lo, lo + .01, f.y)) * body, shoes)
    neck = f.nk - .03 - .07 * (1 - ss(.03, .09, f.ax)) * (f.z > 0)
    vest_ = ss(f.hy + .1, f.hy + .11, f.y) * (1 - ss(neck, neck + .01, f.y)) * (1 - ss(f.J[7, 0] - .06, f.J[7, 0] - .05, f.ax + np.maximum(f.y - (f.nk - .2), 0) * .3)) * body
    f.cover(vest_, top)
    f.cls_legs = 'cloth'; f.r_low = ((f.y < f.hy + .1) * body).astype(np.float32)
def zip_(f, col='#8a8c90', y0=1.0, y1=1.5):
    m = (1 - ss(.002, .004, f.ax)) * (f.z > 0) * ss(y0 * f.k, y0 * f.k + .01, f.y) * (1 - ss(y1 * f.k, y1 * f.k + .01, f.y)) * (1 - f.bskin)
    f.paint(m, col, 'gloss', k=.3); f.dyeable *= 1 - m

# ------------------------------------------------------------------ leads
def _case(f):
    f.build(chest=.95, waist=.92, depth=.94, arms=.95); f.sculpt(gaunt=.35, cheek=.2, jaw=-.2)
    f.tone('#d8b4a0', .3, .95); f.haircol('#241a14'); f.makeup(tired=.5, stubble=.3)
    cards(f, '#2a1e16', 120, .06, .028, .007, part=.02, messy=.5, back=.2)

@who('case', M(10), M(20), 2)
def case(f):
    _case(f); f.dress('#625e46', '#1e1e22', '#2e2c2a', tk='nylon', lk='denim', k=.8, flat=.3, wear=.6)

@who('case2', M(7), M(20), 2)
def case2(f):
    _case(f); f.dress('#1c1a1a', '#1c1c22', '#141414', tk='leather', lk='denim', k=1.1, flat=.3, wear=.25)
    with f.group('sling'): sling(f)

def _molly(f):
    f.build(chest=.95, waist=.93, hips=.95); f.tone('#e6cfc6', .4, .85); f.haircol('#17120f'); f.makeup(lips=('#7a2a34', .5))
    f.sculpt(cheek=.3, jaw=-.1); f.nails('#6a0a1e')
    cards(f, '#1c1613', 240, .16, .04, .014, part=-.02, messy=.6, vol=1.2, flick=.02)
    with f.group('mirrors'): mirrors(f)
    with f.group('patch'): patch(f)

@who('molly', F(7), None, 2)
def molly(f):
    f.bare(arms=False); _molly(f)
    f.dress('#17171a', '#141416', '#101012', tk='nylon', lk='leather', k=1.2, flat=.2)
    f.paint(f.top, None, rough=.72); f.cls_top = 'cloth'

@who('molly2', F(7), None, 1)
def molly2(f):
    f.bare(arms=False); _molly(f)
    f.dress('#e88aa8', '#e4e2dc', '#e8e8e8', tk='gloss', lk='cloth', k=.8, flat=.5); f.paint(f.top, None, rough=.3)
    with f.group('shades'): glasses(f, '#f0f0f0', '#201018', 'gloss', .027, .02, 2.6, .0025, fk='gloss')

@who('molly5', F(9), F(7), 1)
def molly5(f):
    _molly(f); f.dress('#18181a', '#18181a', '#101010', tk='silk', lk='silk', sk='cloth', k=1.1, flat=.4)
    with f.group('strawhat'): strawhat(f)

@who('finn', M(3), None, 2)
def finn(f):
    f.dress('#6a5a44', '#3a3630', '#2a2018', tk='knit', k=1.1, wear=.8); f.pattern(f.top, 'tweed', 1.0)
    f.sculpt(hook=.4, nose=.4, gaunt=.5, chin=.3); f.makeup(age=.6, stubble=.5, tired=.5, grime=.3); f.haircol('#8a847a', amt=.6)
    f.build(chest=.95, waist=.95)

@who('armitage', BM(3), None, 2)
def armitage(f):
    f.build(chest=1.1, waist=.98, depth=1.06, arms=1.1, shoulders=.015)
    f.suit('#2c2e33', '#c8ccd0', '#1a1c22'); f.tone('#c89878', .25); f.iris('#7a98b0'); f.smooth_face(.5); f.sculpt(jaw=.4, chin=.2)
    f.haircol('#5a4632', amt=.7); earring(f)

@who('corto', M(11), BM(3), 1)
def corto(f):
    f.bare(); f.dress('#6e6848', '#5e5a40', '#2a2018', k=.9, wear=.7); f.iris('#7a98b0'); f.makeup(tired=.8, stubble=.6, grime=.4); f.sculpt(gaunt=.5); f.haircol('#5a4632', amt=.7)

@who('maelcum', M(11), M(12), 2)
def maelcum(f):
    f.build(chest=1.1, waist=1.0, depth=1.08, arms=1.25, shoulders=.015); f.sculpt(jaw=.3)
    f.bare(); sleeves_off(f, .1)
    f.dress('#3a5a34', '#46505e', '#5a5448', tk='nylon', lk='denim', k=.8, flat=.6, wear=.6)
    dreads(f, '#1c1410', 64, .36, .0085, tip='#3a2a1c')

@who('maelcum2', 'Construction_Male_02', M(12), 1)
def maelcum2(f):
    f.build(chest=1.08, arms=1.15); f.sculpt(jaw=.3)
    f.dress('#34508a', '#34508a', '#2a2c34', tk='nylon', lk='nylon', k=.8, flat=.6, wear=.6); f.gloves('#3a3c44', 'nylon')
    collar(f, f.swatch('#8a8c90', 'metal'), .04, .01, 0, .02); netcap(f)

@who('ratz', BM(7), None, 2)
def ratz(f):
    f.build(chest=1.15, waist=1.3, hips=1.15, depth=1.25, belly=.09, arms=1.2, legs=1.1); f.sculpt(full=.8, jaw=.5, width=.4)
    f.dress('#b0aca0', '#2a2826', '#1a1a1a', k=.9, flat=.5, wear=.5); f.makeup(flush=.5, age=.4, stubble=.4, tired=.5); f.teeth()
    prosthesis(f)

def _jane(f):
    f.sculpt(hook=.35, nose=.3, cheek=.5, chin=.3, gaunt=.3, width=-.2); f.tone('#d8b49c', .3); f.haircol('#1a1310'); f.iris('#3a2414')
    f.makeup(liner=.3, lips=('#8a3a3a', .4))
@who('jane', F(14), F(8), 2)
def jane(f):
    _jane(f); f.dress('#b4a890', '#a89c84', '#3a2c24', tk='knit', k=.7, flat=.7)
    coat(f, '#b0a48c', 'knit', .3, .08, .08, .012, beltc='#7a6a50')

def _linda(f, col):
    f.strip()
    f.tone('#e0bcaa', .25, .95); f.haircol('#2a1e18'); f.iris('#8a9098'); f.makeup(liner=.55, shadow=('#6a5070', .5), tired=.2, lips=('#9a4a50', .35), blush=.2); f.sculpt(gaunt=.15, cheek=.15)
    f.bare(neck=False); f.neckline(col, -.15, .035); f.dress(col, col, '#e0e0dc', sk='matte', k=.8, flat=.7, wear=.4); zip_(f, '#808890', .95, 1.3)
    headband(f)
@who('linda', F(17), F(2), 2)
def linda(f): _linda(f, '#56708e')
@who('linda2', F(17), F(2), 1)
def linda2(f): _linda(f, '#24201e')

@who('deane', BM(3), BM(6), 2)
def deane(f):
    f.suit('#7a6c60', '#e8e0d8', '#d8c0c0', shoes='#3a2a20'); f.tone('#eab0a8', .5); f.smooth_face(.8); f.haircol('#6e665e'); f.iris('#6a90b8')
    glasses(f, '#d0a850', '#f0a0b8', 'glass', .022, .017, 4, .001, .45)

def _riviera(f):
    f.build(chest=.94, waist=.9, arms=.92); f.haircol('#c8b080', amt=.6); f.iris('#8aa0b0'); f.sculpt(cheek=.4, gaunt=.3); f.smooth_face(.4)
@who('riviera', M(11), M(16), 2)
def riviera(f):
    f.bare(); _riviera(f); f.dress('#d8d6d0', '#2a2a2e', '#151515', k=.6, flat=.4)
@who('riviera2', M(8), M(16), 1)
def riviera2(f):
    _riviera(f); f.dress('#a8b4c4', '#8a8e94', '#5a5048', k=.6, flat=.4); f.pattern(f.top, 'stripe')

@who('cath', F(15), None, 2)
def cath(f):
    f.strip(); f.bare(); f.tone('#b07a50', .5); f.haircol('#5a3c26'); f.makeup(freckles=.7)
    f.dress('#2a2426', '#2a2426', '#2a201a', k=.8, flat=.7, sk='cloth')

@who('ashpool', BM(4), None, 2)
def ashpool(f):
    f.build(chest=1.05, waist=1.0); f.tone('#d8c4c0', .4, .7); f.makeup(age=.8, tired=.5); f.sculpt(gaunt=.7, cheek=.4, hook=.3); f.haircol('#c8c8c8', crown=False)
    # a heavy velvet robe; he is only ever seen seated, so it keeps to the body
    f.dress('#4e1420', '#44121c', '#2a1014', tk='knit', lk='knit', sk='knit', k=1.0, flat=.8)
    f.pattern(f.top, 'knit', .5)
    collar(f, f.swatch('#3a0e18', 'knit'), .07, .03, .35, .015); belt(f, f.swatch('#6a5028', 'cloth'), 1.0, .04)

@who('terzi', BM(5), None, 2)
def terzi(f):
    f.suit('#74767a', '#e0e0dc', '#e0e0dc'); f.haircol('#2a1c14'); f.iris('#3a2414')
    glasses(f, '#d0a850', '#c8ccd4', 'mirror', .026, .02, 2.4, .0012)

@who('boy', 'Male_Child_02', None, 2)
def boy(f):
    f.bare(legs=True); f.dress('#8c8474', '#7a7468', '#6a5a4a', k=.3, flat=.9, sk='cloth', wear=.5); f.iris('#8aa0b0', .8)

# ------------------------------------------------------------------ supporting
@who('wage', BM(1), M(14), 1)
def wage(f):
    f.suit('#4a5058', '#1c1c20', '#1c1c20', 'silk'); f.iris('#40a890'); f.sculpt(gaunt=.3)
    limb(f, f.swatch('#d0d4d8', 'metal'), 'fa', 'hand', .9, .97, .006, rows=3)

@who('zone', M(14), M(2), 1)
def zone(f):
    f.build(chest=.9, waist=.88, depth=.9, arms=.9); f.dress('#4a4650', '#3e3c44', '#202020', tk='silk', lk='silk'); f.tone('#c0b0a8', .4, .7)
    f.sculpt(gaunt=.8, cheek=.5, chin=.4); f.expr(blink=.35); f.makeup(tired=.8)

@who('aerol', 'Sports_Male_03', None, 1)
def aerol(f):
    f.bare(legs=True); f.build(chest=.92, waist=.9, arms=.9); f.dress('#a87a2a', '#4a4030', '#3a3028', k=.4, flat=1, wear=.6)
    dreads(f, '#20160f', 44, .26, .008, tip='#5a3a20')

@who('founder', M(4), M(12), 1)
def founder(f):
    f.dress('#7a3a24', '#4c4a34', '#2a2018', tk='knit', k=.9, flat=.4, wear=.6); f.haircol('#8c8a86'); f.makeup(age=1.0); f.sculpt(gaunt=.5)
    dreads(f, '#6e6c66', 56, .4, .0095, wild=.25, spread=.8)

@who('founder2', M(2), M(12), 1)
def founder2(f):
    f.dress('#6a5a2a', '#3a3428', '#2a2018', tk='knit', k=.8, flat=.8, wear=.6); f.makeup(age=1.0, stubble=.6); f.sculpt(full=.6, nose=.3, width=.4, jaw=.4); f.tone('#5a4034', .3)
    dreads(f, '#4e4c48', 52, .3, .0095, wild=.25, spread=.8)

@who('bruce', M(9), M(6), 1)
def bruce(f):
    f.bare(); f.tone('#b07a50', .5); f.haircol('#5a3c26'); f.makeup(freckles=.7); f.dress('#d0ccc0', '#a89878', '#6a5a4a', k=.4, flat=.9)

@who('michele', F(17), F(3), 1)
def michele(f):
    f.bare(); f.tone('#b07a54', .45); f.haircol('#1e1612'); f.dress('#dcdad4', '#d4d2cc', '#d8d8d8', k=.6, flat=.5)
@who('roland', M(1), M(8), 1)
def roland(f):
    f.bare(legs=True); f.tone('#a8704a', .5); f.dress('#d8d6d0', '#c8c0a8', '#d8d8d8', k=.5, flat=.8)
@who('pierre', M(16), M(7), 1)
def pierre(f):
    f.bare(); f.tone('#a8704a', .5); f.dress('#c8ccd0', '#e0ded8', '#d8d8d8', k=.5, flat=.8)

@who('hideo', 'Sports_Male_01', M(10), 1)
def hideo(f):
    trunks(f, '#8a7a58', .1, '#1a1a1a', '#3a3832'); f.haircol('#141210'); f.smooth_face(.5)

@who('ninja', BM(2), None, 1)
def ninja(f): f.suit('#1e1e22', '#d8d8d8', '#1a1a1a', k=.8); f.smooth_face(.5)

@who('yonderboy', M(6), M(16), 1)
def yonderboy(f):
    f.build(chest=.92, waist=.9, arms=.9); f.dress('#505058', '#505058', '#303034', tk='nylon', lk='nylon', flat=.8)
    f.tone('#e0c8c0', .4); f.makeup(freckles=1.0, flush=.3); f.iris('#c8b040', slit=True); crest(f); ears(f); socket(f)

@who('larry', M(16), M(9), 1)
def larry(f):
    f.bare(); f.dress('#a82a2a', None, '#202020', lk='denim', k=.6, flat=.9); socket(f)
@who('angelo', M(6), M(11), 1)
def angelo(f):
    f.dress('#505058', '#505058', '#303034', tk='nylon', lk='nylon', flat=.8); f.tone('#a8a8b0', .6, .7); f.smooth_face(1.0); f.sculpt(nose=-.8, brow=.5, width=.3); f.iris('#101010'); socket(f)
@who('modern', F(1), F(4), 1)
def modern(f):
    f.dress('#505058', '#505058', '#303034', tk='nylon', lk='nylon', flat=.8); f.haircol('#40c0c0'); f.makeup(liner=.8); socket(f)

@who('shin', M(9), None, 1)
def shin(f): f.bare(); f.dress('#c8c8c0', '#303034', '#202020', k=.5, flat=.8, wear=.5)
@who('kurt', M(11), 'Sports_Male_04', 1)
def kurt(f): f.bare(); f.tone('#a87850', .4); f.dress('#30343a', '#2a2a2e', '#1a1a1a', k=.8, flat=.4)
@who('dixie', M(5), None, 1)
def dixie(f): f.dress('#8a8478', '#4a4a50', '#3a2a20', k=.8, flat=.3, wear=.5); f.makeup(age=.4)
@who('smith', BM(1), BM(7), 1)
def smith(f): f.suit('#4a4034', '#d8d0c0', '#6a2020', shoes='#1a1410'); socket(f, 4); f.sculpt(gaunt=.4, nose=.3); f.tone('#d8b0a0', .3); glasses(f, '#3a2a20', '#c8d0d8', 'glass', .02, .016, 2.2, .0015, .15, fk='gloss')
@who('jimmy', M(2), 'Sports_Male_01', 1)
def jimmy(f): f.dress('#3a3e44', '#24262a', '#1a1a1a', tk='leather'); f.sculpt(jaw=.4, nose=.3); f.makeup(stubble=.5)
@who('aide', BM(1), M(8), 1)
def aide(f): f.suit('#2c3240', '#c8d0e0', '#7a1a20')
@who('kid', 'Female_Child_01', None, 1)
def kid(f): f.dress('#5a4a7a', '#3a3e4a', '#303030', k=.5, flat=.8); f.haircol('#3a2a20')
@who('keeper', F(14), None, 1)
def keeper(f): f.dress('#5a4a50', '#34303a', '#201a18', k=.9); f.haircol('#77736e', amt=.7); f.makeup(age=.8)
@who('matron', 'Business_Female_02', None, 1)
def matron(f): f.dress('#e4e2dc', '#2a2a2e', '#1a1a1a', tk='leather', k=.6, flat=.4); f.haircol('#85827e', amt=.7); glasses(f, '#c0a060', '#181410', 'gloss', .028, .022, 2.3, .0015)

# ------------------------------------------------------------------ heavies and uniforms
@who('graftee', M(16), 'Sports_Male_02', 1)
def graftee(f):
    f.build(chest=1.22, waist=1.12, depth=1.2, arms=1.45, legs=1.15, shoulders=.04); f.bare()
    f.dress('#3a3c40', '#22242a', '#1a1a1a', k=.6, flat=.9, wear=.4); f.sculpt(jaw=.7, brow=.5, width=.4); f.makeup(stubble=.5)
@who('heavy', M(16), 'Police_Male_07', 0)
def heavy(f):
    f.bare(); f.build(chest=1.25, waist=1.15, depth=1.22, arms=1.5, legs=1.15, shoulders=.05); f.dress('#5a2020', None, '#1a1a1a', lk='denim', k=.6, flat=.9); f.sculpt(jaw=.8, brow=.6)
@who('mahmut', M(7), M(15), 0)
def mahmut(f): f.build(chest=1.2, waist=1.2, depth=1.2, arms=1.3, shoulders=.03); f.dress('#3a3028', '#2a2622', '#1a1a1a', tk='leather')
@who('knifer', M(20), M(11), 0)
def knifer(f): f.dress('#2a2a30', '#22242a', '#1a1a1a', lk='denim'); f.makeup(stubble=.5)
@who('fighter', 'Sports_Male_01', 'Sports_Male_04', 0)
def fighter(f):
    trunks(f, '#6a2020', .5, top='#1c1c1e')
@who('fighter2', 'Sports_Male_01', M(9), 0)
def fighter2(f):
    trunks(f, '#303848', .12, '#1a1a1a', '#6a6a70')

@who('guard', 'Security_Male_01', None, 0, face=1)
def guard(f): f.dress('#3c4450', '#262a32', None, k=.9, flat=.4)
@who('worker', 'Construction_Male_02', None, 0, face=1)
def worker(f): f.dress('#c0601c', '#b85a18', None, k=.7, flat=.3)
@who('sailor', M(11), M(1), 0)
def sailor(f): f.bare(); f.dress('#a89a78', '#8a7e62', '#2a2018', k=.7, flat=.4)
@who('officer', BM(3), M(12), 0)
def officer(f): f.dress('#e4e4e0', '#e0e0dc', '#e0e0e0', k=.5, flat=.7)
@who('tech', 'Medical_Male_01', None, 0, face=1)
def tech(f): pass
@who('aussie', M(14), 'Medical_Male_03', 0)
def aussie(f): f.build(belly=.06, waist=1.15); f.dress('#6a4a2a', '#3a4a5a', None, lk='denim', flat=.6); f.makeup(flush=.8)

# ------------------------------------------------------------------ crowds
def civ(i, body, head=None, top=None, legs=None, shoes=None, bare=False, **k):
    extra = {n: k.pop(n) for n in ('hair', 'tone', 'mask', 'hat', 'scarf', 'pack', 'specs', 'legs_bare') if n in k}
    def fn(f):
        if bare: f.bare(legs=extra.get('legs_bare', False))
        if 'tone' in extra: f.tone(extra['tone'], .4)
        if 'hair' in extra: f.haircol(extra['hair'])
        f.dress(top, legs, shoes, **k)
        if 'mask' in extra: mask(f, extra['mask'])
        if 'hat' in extra: beanie(f, extra['hat'])
        if 'scarf' in extra: scarf(f, extra['scarf'])
        if 'pack' in extra: backpack(f, extra['pack'])
        if 'specs' in extra: glasses(f, '#202020', '#101418', 'gloss', fk='gloss')
    who(f'civ{i}', body, head, 0, face=i == 14)(fn)

civ(0, BM(2)); civ(1, F(4)); civ(2, M(7), top='#3a4a5a', tk='leather'); civ(3, F(1), top='#7a2a3a')
civ(4, M(2), top='#5a3a2a', legs='#2a2c34'); civ(5, F(5), top='#3a4a6a'); civ(6, F(13), top='#6a5a3a', legs='#2a2a2e'); civ(7, F(11), top='#4a5a4a')
civ(8, M(10), top='#2e3440', legs='#24262c', mask='#d8d8d4', tk='nylon')                      # Ninsei
civ(9, F(12), F(5), top='#5a2a6a', hair='#7a3058', flat=.5)
civ(10, BM(1), M(9), top='#30343c', legs='#30343c', mask='#30343a')
civ(11, M(6), 'Sports_Male_04', top='#8a6a1a', legs='#26262a', tk='nylon', hair='#d0d0c8')
civ(12, F(3), top='#1e5a5a', legs='#1a1a1e', mask='#c8c8c8', bare=True)
civ(13, M(20), M(4), top='#3a4a3a', legs='#2a2a2a', hat='#5a2a20', wear=.5)                    # Sprawl
civ(14, 'Business_Female_01'); civ(15, M(5), top='#5a5048', legs='#3a3a40', scarf='#6a2a2a', flat=.5, wear=.5)
civ(16, BM(5), M(7), top='#1e2028', legs='#1e2028')
civ(17, M(15), top='#8a8478', legs='#6a645a', flat=.5)                                          # Istanbul
civ(18, F(6), top='#5a4a5a', legs='#4a4048', flat=.4)
civ(19, M(14), 'Police_Male_07', top='#4a4038', legs='#2e2c2a', tk='leather')
civ(20, M(1), top='#e0d8c8', legs='#b0a080', bare=True, legs_bare=True, flat=.8, tone='#b07a50')  # Freeside
civ(21, F(17), top='#d86a50', legs='#e8e4dc', bare=True, tone='#b07a50')
civ(22, 'Sports_Male_04', top='#3a8aa0', legs='#d8d0c0', bare=True, legs_bare=True, flat=.8, specs=1)
civ(23, 'Female_Party_02', top='#c8a040', legs='#c8a040', bare=True, legs_bare=True, flat=.8, tk='silk', lk='silk')
civ(24, 'Business_Female_04', top='#5a1a2a', legs='#1a1a1e', tk='silk')
civ(25, F(9), F(1), top='#1e3a4a', legs='#1e3a4a', tk='silk', lk='silk', flat=.5)
