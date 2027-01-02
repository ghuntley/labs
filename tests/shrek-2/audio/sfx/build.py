"""Builds every sound effect and ambience.

  python build.py [--only sfx|amb] [--wav DIR]

Recordings come from sources.json (fetch.py downloads them), designed sounds from design.py, and
combat efforts from the cast's own takes (../voice/efforts.py) kept in $SFX/efforts.
Writes assets/audio/sfx/<pack>.ogg, assets/audio/amb/<id>.ogg and shipped.json.
"""
import concurrent.futures as cf, glob, json, os, re, sys, zlib
import numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.dirname(HERE)]
import codec, cut, design, dsp, fetch, pick
from dsp import SR, N, mix, fade, rate, semis, lp, hp, bp, shelf, verb, thump, whoosh, decay, swell, adsr, noise, pink, brown, osc, glide, level, norm, loop, loopmix, verb_loop, chime, hz, lfo, drift
from wants import WANTS

GAME = os.path.normpath(os.path.join(HERE, '../../../../games/shrek-2/assets/audio'))
SRC = json.load(open(f'{HERE}/sources.json'))
USED = {}
_c = {}


def rec(name, use=None):
    """The chosen clips of a recording, each levelled alike."""
    if name not in _c:
        out = []
        for s in SRC.get(name, []):
            x = dsp.load(fetch.fetch(s), most=120)
            cl, _ = pick.clips(x, name, s['cut'], s.get('at')); out += cl
        _c[name] = [level(c, -18) for c in out[:WANTS[name]['n']]]
    USED.setdefault(use or CUR[0], set()).add(name)
    return _c[name]


CUR = ['']
def r1(name, i=0):
    c = rec(name); return c[i % len(c)] if c else np.zeros(N(.1), np.float32)
def has(name): return bool(SRC.get(name))


# ------------------------------------------------------------------ loudness of each family, in dB of the busiest 300 ms
LOUD = [(-27, r'^step_(soft|sand|grass|snow)'), (-25, r'^step_|^armor'), (-23, r'^(cloth|jump|hoof|tick|ui_move|sniff|s_)'), (-21, r'^(ui_|roll|land|page_turn|purr|breath|click|coins|gulp|munch|kiss|pour|whoosh$|bubble_pop)'),
        (-20, r'^(coin|pickup|prompt_|grunt|sword_swing|sizzle|bubbling|coo|wings|fuse)'), (-19, r'^(hurt|ko|crowd|applause|bark|meow|caw|oink|whistle|slide_whistle|alarm|squeak|dizzy|rewind|intercom|baby_cry|hiss)'),
        (-13, r'^(explosion|thunder|boom_low|giant_step|wall_break|crash|roar_giant|dragon_roar)'), (-14.5, r'^(roar|punch_heavy|kick_heavy|land_hard|sting_drama|door_kick|catapult|fire_breath|splash_big)'),
        (-15.5, r'^(punch|kick|sword_clash|impact_|glass_break|wood_break|ceramic_break|thud|body_fall|sting|fanfare|success|horn|bell|clock_chime)')]
def target(n): return next((v for v, p in LOUD if re.search(p, n)), -17.0)


# ------------------------------------------------------------------ recipes
RECIPES = {}
def recipe(*names):
    def w(fn):
        for n in names or (fn.__name__,): RECIPES[n] = fn
        return fn
    return w


def lay(*parts):
    P = [(p if isinstance(p, tuple) else (p,)) for p in parts]
    return mix(*[(p[0] * dsp.db(-18 - dsp.loud(p[0])), *p[1:]) for p in P])


def each(name, fn): return [fn(c, i) for i, c in enumerate(rec(name))]
def sub(c, f0=110, f1=45, s=.3, g=-6): return lay(c, (thump(f0, f1, s), 0, g))


@recipe('jump')
def _(): return [lay((fade(c[:N(.35)], .01, .15), 0, 0), (whoosh(.3, 300, 1200, .4), 0, -10)) for c in rec('cloth')[:3]]
@recipe('land')
def _(): return each('land', lambda c, i: sub(c, 100, 50, .2, -10))
@recipe('land_hard')
def _(): return [lay(rate(c, .85), (r1('thud', i), 0, -4), (thump(100, 40, .35), 0, -6)) for i, c in enumerate(rec('land')[:2])]
@recipe('roll')
def _(): return [lay((r1('cloth', i), 0, 0), (r1('cloth', i + 1), .25, -3), (r1('body_fall', i), .05, -10), (r1('body_fall', i + 1), .4, -14)) for i in range(2)]
@recipe('step')
def _(): return rec('step_stone')
@recipe('step_run')
def _(): return [rate(c, 1.06) for c in rec('step_stone')]
@recipe('giant_step')
def _(): return [verb(lay((thump(70, 26, 1.2, 4), 0, 0), (rate(r1('thud', i), .5), 0, -2), (rate(r1('body_fall', i), .55), 0, -4), (fade(r1('debris', i)[:N(1.2)], .05, .6), .08, -12),
                          (dsp.drive(thump(130, 50, .4), 3), 0, -10)), 1.2, .2, 1500) for i in range(3)]
@recipe('punch')
def _(): return each('punch', lambda c, i: sub(c, 130, 60, .15, -9))
@recipe('punch_heavy')
def _(): return each('punch_heavy', lambda c, i: sub(lay(c, (rate(r1('punch', i), .8), 0, -5)), 120, 40, .35, -4))
@recipe('kick_heavy')
def _(): return [sub(lay(rate(c, .85), (r1('thud', i), 0, -5)), 110, 38, .4, -4) for i, c in enumerate(rec('kick')[:3])]
@recipe('parry')
def _(): return [lay(c, (chime(hz(98 + i * 2), .7, 1.2), 0, -12), (whoosh(.15, 2000, 6000, .3), 0, -14)) for i, c in enumerate(rec('sword_clash')[:3])]
@recipe('bonk')
def _(): return [lay((osc(glide(f, f * .7, .35)) * decay(.35, 7), 0, 0), (design.wood(f * 1.5, .15), 0, -4), (r1('bonk', i), 0, -6), (thump(150, 70, .15), 0, -8)) for i, f in enumerate((420, 520, 360))]
@recipe('whoosh_heavy')
def _(): return each('whoosh_heavy', lambda c, i: lay(c, (whoosh(.6, 150, 700, .5), 0, -8)))
@recipe('claw')
def _(): return [lay(mix(*[(bp(noise(.16), 1800 + 300 * k, 7000) * swell(.16, .2, 1.5) * (0.6 + .4 * lfo(.16, 90 + 20 * i)), k * .025, -k * 2) for k in range(3)]), (fade(r1('claw', i)[:N(.5)], .002, .1), 0, -6)) for i in range(3)]
@recipe('catapult')
def _(): return [lay(r1('catapult'), (r1('impact_wood'), .25, -3), (whoosh(1.2, 200, 900, .3), .2, -8), (r1('s_creak'), 0, -8), (thump(90, 40, .5), .25, -6))]
@recipe('wall_break')
def _(): return [lay(r1('wall_break'), (r1('crash'), 0, -4), (r1('debris'), .3, -6), (thump(80, 30, 1.2), 0, -4))]
@recipe('explosion', 'explosion_big')
def _():
    big = CUR[0].endswith('big')
    return each(CUR[0], lambda c, i: lay(c, (thump(90, 25, 2.0 if big else 1.2, 4), 0, -4), (lp(brown(2.5 if big else 1.5), 400) * decay(2.5 if big else 1.5, 5, .01), 0, -10)))
@recipe('door_kick')
def _(): return [lay(r1('door_kick'), (r1('impact_wood'), 0, -3), (r1('wood_break'), .03, -8), (thump(110, 45, .3), 0, -6))]
@recipe('drawbridge')
def _(): return [lay(r1('drawbridge'), (r1('chain'), .2, -6), (r1('chain', 1), 1.4, -6), (rate(r1('door_creak'), .6), .5, -8), (rate(r1('thud'), .7), 3.0, -2))]
@recipe('roar_giant')
def _(): return [verb(lay(rate(r1('roar'), .68), (rate(r1('dragon_roar'), .8), 0, -6), (lp(brown(2.5), 150) * swell(2.5, .3), 0, -10)), 1.8, .25, 2000)]
@recipe('carriage_stop')
def _(): return [lay((fade(r1('carriage_roll')[:N(1.4)], .05, 1.2), 0, -3), (r1('s_creak'), .3, -6), (r1('carriage_stop'), .7, -2))]
@recipe('crowd_aww')
def _():
    c = rec('crowd_aww'); base = c[0]
    return [verb(lay(base, *[(semis(r1('crowd_aww', i), s), .03 * (i + 1), -5) for i, s in enumerate((-3, 2, -5, 4, -1.5))]), 1.2, .3)]
@recipe('record_scratch')
def _(): return rec('record_scratch') or [design.D['record_scratch']()]
@recipe('crowd_gasp')
def _():
    g = bp(noise(.5), 500, 2500) * swell(.5, .7, 1.5)
    return [verb(lay(r1('crowd_gasp'), *[(semis(r1('crowd_gasp'), s), .02 + .025 * i, -4) for i, s in enumerate((-4, -2, 2, 3.5, -6, 5))], (g, 0, -8)), 1.2, .3)]
@recipe('fire_breath')
def _(): return [lay(r1('fire_breath'), (lp(brown(3), 900) * adsr(3, .2, .8), 0, -8), (r1('fire_whoosh'), 0, -4))]
@recipe('coin')
def _(): return [lay(design.D['coin'](), (fade(r1('coins')[:N(.25)], .001, .1), 0, -14))]


# Combat efforts performed by the cast.
def efforts(name):
    out = []
    for f in sorted(glob.glob(f'{fetch.SFX}/efforts/{name}.*.wav')):
        x, sr = sf.read(f, dtype='float32'); x = dsp.trim(hp(x, 90), -35)
        most = {'grunt': .5, 'hurt': .8, 'ko': 1.6}[name.split('_')[0]]
        x = fade(x[:N(most)], .004, .08 if most < 1 else .4)
        k = name[-1]
        if k == 'h': x = shelf(semis(x, -1.5), 200, 3)
        if k == 's': x = semis(x, 2.5)
        out.append(x)
    return out
for k in ('grunt', 'hurt', 'ko'):
    for v in 'mfhs': RECIPES[f'{k}_{v}'] = lambda: efforts(CUR[0])
    RECIPES[k] = lambda: efforts(CUR[0] + '_m')


# ------------------------------------------------------------------ loops for emitters and vehicles
def bed(name, sec=8, xf=1.0):
    """A loop of `sec` from a recorded bed, whatever length it was cut to."""
    c = r1(name); L = len(c)
    if abs(L - N(sec)) < 10: return c
    y = np.tile(c, int(np.ceil((N(sec) + N(xf)) / L)) + 1)
    return loop(y, sec, xf)


def air(sec, f0, f1, amt=.5, sp=.25):
    x = bp(pink(sec + 2), f0, f1); return loop(x * (1 + amt * drift(sec + 2, sp)), sec, 2)


def hum(sec, notes, amp=1.0):
    """A pad whose partials complete whole cycles in the loop."""
    t = dsp.T(sec); out = np.zeros(len(t))
    for i, m in enumerate(notes):
        for d in (-.3, .3):
            f = round((hz(m) + d) * sec) / sec; w = max(1, round(sec * (.1 + .03 * i))) / sec
            out += np.sin(2 * np.pi * f * t + i) * (.55 + .45 * np.sin(2 * np.pi * w * t + i * 2))
    return (out / len(notes) * amp).astype(np.float32)


def glints(sec, n, lo=84):
    return loopmix(N(sec), [(chime(hz(lo + design.PENTA[dsp.rng.integers(8)]), 1.2, .4), dsp.rng.uniform(0, sec), dsp.rng.uniform(-12, 0)) for _ in range(n)])


LOOPS = {
    'carriage_loop': lambda: bed('carriage_loop'),
    'amb_fly': lambda: verb_loop(air(8, 300, 2500, .4) * .5 + hum(8, [72, 79, 86], .5) + glints(8, 14) * .15, 1.5, .4),
    'amb_fire': lambda: bed('amb_fire'), 'amb_waterfall': lambda: bed('amb_waterfall'), 'amb_bubbles': lambda: bed('amb_bubbles'), 'amb_lava': lambda: bed('amb_lava'),
    'amb_flow': lambda: bed('amb_flow', 6), 'amb_steam': lambda: bed('amb_steam', 6), 'amb_drip': lambda: bed('amb_drip'), 'amb_flies': lambda: bed('amb_flies', 6),
    'amb_magic': lambda: verb_loop(hum(8, [64, 71, 78, 80], .6) + glints(8, 10, 88) * .12, 2, .5),
    'amb_surf': lambda: bed('A_beach'), 'amb_rain': lambda: bed('A_rain'), 'amb_wind': lambda: bed('A_wind'),
}

# ------------------------------------------------------------------ ambience
B = 24  # seconds in an ambience loop


def A(name, g=0, f=None):
    c = r1(name if name in WANTS else 'A_' + name)
    if len(c) != N(B): c = np.tile(c, int(np.ceil(N(B) / len(c))))[:N(B)]  # emitter loops divide evenly into B
    if f: c = f(np.concatenate([c, c]))[len(c):]
    return c * dsp.db(-24 - dsp.mean_loud(c) + g)


L = A
def lv(x, g=0): return (x * dsp.db(-24 - dsp.mean_loud(x) + g)).astype(np.float32)
def scatter(name, n, g=-10, f=None, jit=.08):
    P = []
    for i in range(n):
        c = rate(r1(name, i), 1 + dsp.rng.uniform(-jit, jit)); c = f(c) if f else c
        P.append((c, (i + dsp.rng.uniform(0, .8)) * B / n, g + dsp.rng.uniform(-5, 0)))
    return loopmix(N(B), P)


room = lambda g=0: lv(loop(lp(hp(pink(B + 2), 60), 400), B, 2), -8 + g)
far = lambda f=2500: (lambda x: lp(x, f))
hallv = lambda x, s=2.0, w=.5: verb_loop(x, s, w)


def siren():
    t = dsp.T(B); f = 700 + 180 * np.sin(2 * np.pi * t / 3)
    return lp(osc(f, kind='tri'), 1800)


# id: (builder, level dB, spots [(sound, min gap, max gap, gain)])
AMB = {
    'room': (lambda: room() + A('room', -6, far(3000)), -34, [('s_creak', 14, 30, .5), ('s_tick', 20, 40, .3)]),
    'cottage': (lambda: room(-2) + L('amb_fire', -4, far(5000)) + A('cottage', -6), -30, [('s_creak', 10, 24, .6), ('s_owl', 25, 50, .25)]),
    'palace': (lambda: room() + hallv(A('palace', -6, far(2500))) + hallv(A('crowd', -16, far(1200))), -32, [('s_cough', 20, 40, .3), ('door_close', 25, 50, .2)]),
    'palace_night': (lambda: room(-2) + hallv(air(B, 150, 700, .5) * .2) + lv(air(B, 2000, 5000, .3), -24), -35, [('s_creak', 15, 30, .5), ('s_owl', 20, 40, .3), ('s_tick', 18, 36, .4)]),
    'swamp': (lambda: A('swamp') + L('amb_flies', -20), -27, [('ribbit', 4, 10, .5), ('s_plop', 5, 12, .7), ('s_bird', 8, 16, .5)]),
    'swamp_night': (lambda: A('swamp_night'), -27, [('ribbit', 3, 9, .5), ('s_owl', 14, 28, .6), ('s_plop', 6, 14, .6)]),
    'forest': (lambda: A('forest') + A('wind', -14), -28, [('s_bird', 3, 8, .8), ('s_woodpecker', 15, 30, .6), ('s_branch', 14, 30, .5)]),
    'forest_dark': (lambda: A('forest_dark') + lv(air(B, 100, 500, .6, .15), -8), -28, [('s_owl', 10, 22, .7), ('s_creak', 6, 14, .8), ('caw', 14, 30, .35), ('s_branch', 8, 18, .7)]),
    'meadow': (lambda: A('meadow') + A('wind', -12), -29, [('s_bird', 3, 8, .8), ('s_gust', 12, 25, .5)]),
    'beach': (lambda: A('beach'), -26, [('s_gull', 6, 14, .7)]),
    'wind': (lambda: A('wind'), -27, [('s_gust', 6, 14, .9)]),
    'blizzard': (lambda: A('blizzard') + lv(air(B, 400, 3000, .5, .4), -6), -24, [('s_gust', 4, 9, 1)]),
    'desert': (lambda: A('desert') + lv(air(B, 3000, 8000, .6, .3), -14), -29, [('s_gust', 8, 18, .7)]),
    'lava': (lambda: A('lava') + L('amb_lava', -4) + lv(loop(lp(brown(B + 2), 120), B, 2), -4), -25, [('s_plop', 3, 8, .8), ('rumble', 15, 30, .4), ('s_steam', 10, 20, .5)]),
    'keep': (lambda: A('keep') + lv(hum(B, [38, 45], 1), -12) + hallv(scatter('s_drip', 6, -14)), -29, [('s_creak', 10, 20, .6), ('chain', 18, 35, .3), ('s_gust', 10, 20, .6)]),
    'rain': (lambda: A('rain'), -26, [('s_gust', 12, 25, .5)]),
    'storm': (lambda: A('storm') + A('rain', -4) + A('wind', -8), -23, [('thunder', 7, 16, .6), ('s_gust', 5, 10, .8)]),
    'barn': (lambda: A('barn', -2) + room(-4), -30, [('s_cow', 14, 30, .6), ('s_chicken', 8, 18, .5), ('s_creak', 8, 16, .7)]),
    'city': (lambda: A('city') + A('crowd', -8, far(3000)) + A('carriage', -14, far(1500)), -26, [('s_bird', 8, 16, .5), ('coo', 10, 20, .4), ('bell', 30, 60, .25), ('s_laugh', 12, 25, .4), ('whinny', 25, 45, .25)]),
    'city_night': (lambda: A('city_night') + lv(air(B, 150, 800, .4), -12), -31, [('s_dog', 15, 30, .5), ('s_owl', 18, 35, .4), ('meow', 25, 50, .25)]),
    'crowd': (lambda: A('crowd') + A('party', -6), -25, [('s_laugh', 6, 14, .5), ('s_cheer', 12, 25, .5), ('s_cough', 12, 25, .4)]),
    'crowd_cheer': (lambda: A('crowd_cheer') + scatter('applause', 4, -8), -23, [('s_cheer', 2, 6, .8), ('crowd_cheer', 8, 16, .4)]),
    'redcarpet': (lambda: A('crowd') + A('crowd_cheer', -10, far(3000)) + scatter('s_camera', 30, -14), -25, [('s_camera', 1, 3, .8), ('s_cheer', 4, 9, .7)]),
    'dining': (lambda: hallv(A('dining', -4, far(3000)), 1.2, .3) + room(-4) + scatter('s_clink', 8, -16), -30, [('s_clink', 3, 8, .7), ('glass_clink', 8, 16, .3)]),
    'carriage': (lambda: A('carriage', 0, far(2500)) + lv(loop(lp(brown(B + 2), 160), B, 2), -6) + scatter('s_creak', 5, -14), -26, [('s_creak', 4, 9, .7), ('hoof', 3, 7, .4)]),
    'tavern': (lambda: A('tavern') + scatter('s_mug', 6, -14) + scatter('s_laugh', 3, -16, far(2500)), -25, [('s_mug', 3, 8, .8), ('s_laugh', 5, 12, .7), ('glass_clink', 6, 14, .35)]),
    'factory': (lambda: A('factory') + L('amb_bubbles', -10) + scatter('s_clang', 6, -14), -26, [('s_steam', 5, 12, .7), ('s_clang', 4, 10, .6), ('bubble_pop', 3, 8, .4)]),
    'factory_alarm': (lambda: A('factory', -2) + hallv(lv(siren(), -9), 1.5, .5), -24, [('s_steam', 4, 9, .7), ('s_clang', 4, 9, .6)]),
    'magic': (lambda: hallv(lv(hum(B, [57, 64, 71, 73, 76]), -2) + lv(glints(B, 30), -10) + lv(air(B, 2000, 7000, .6, .2), -16), 3, .6), -29, [('sparkle', 5, 12, .3)]),
    'dungeon': (lambda: A('dungeon') + room() + lv(air(B, 100, 400, .5, .15), -10), -30, [('s_drip', 2, 6, .9), ('chain', 14, 30, .35), ('squeak', 18, 35, .2)]),
    'forge': (lambda: A('forge') + L('amb_fire', -4) + lv(loop(lp(brown(B + 2), 300) * (1 + .3 * drift(B + 2, .5)), B, 2), -6), -25, [('s_clang', 3, 8, .7), ('anvil', 8, 16, .3), ('s_steam', 8, 16, .6)]),
    'bakery': (lambda: A('bakery', -2) + L('amb_fire', -10) + room(-4), -29, [('s_clink', 4, 10, .6), ('s_mug', 6, 12, .6)]),
    'battle': (lambda: A('battle', 0, far(4000)) + scatter('sword_clash', 16, -14, far(3000)) + scatter('s_shout', 6, -14, far(2500)), -24, [('s_shout', 3, 7, .7), ('sword_clash', 2, 5, .3), ('explosion', 10, 20, .25)]),
    'ballroom': (lambda: hallv(A('ballroom'), 1.8, .35) + scatter('glass_clink', 4, -20), -28, [('glass_clink', 5, 12, .3), ('s_laugh', 8, 16, .4)]),
    'party': (lambda: A('party') + scatter('s_cheer', 4, -12) + scatter('s_laugh', 4, -14), -25, [('s_cheer', 3, 8, .8), ('s_laugh', 4, 10, .6)]),
}


# ------------------------------------------------------------------ packing
UI = re.compile(r'^(ui_|objective|checkpoint|success|fail|prompt_|coin$|pickup|secret|tick|page_turn)')
WORLD = re.compile(r'^(s_|amb_|carriage_loop)')
LONG = re.compile(r'^(success|fail|secret|fanfare|sting|transform|music_box|fanfare_fail)')
pack_of = lambda n: 'ui' if UI.match(n) else 'world' if WORLD.match(n) else 'core'


def sound_ids():
    import subprocess
    js = "import('./games/shrek-2/core/ids.js').then(m=>console.log(JSON.stringify([m.SOUNDS,m.AMBIENCE])))"
    return json.loads(subprocess.run(['node', '-e', js], capture_output=True, text=True, check=True, cwd=os.path.join(HERE, '../../../..')).stdout)


def make(n):
    CUR[0] = n; dsp.seed(zlib.crc32(n.encode()))
    if n in RECIPES: cl = RECIPES[n]()
    elif n in LOOPS: cl = [LOOPS[n]()]
    elif n in design.D: cl = [design.D[k]() for k in (n, n + '2', n + '3') if k in design.D]
    else: cl = rec(n)
    out = []
    for c in cl:
        c = np.nan_to_num(np.asarray(c, np.float32))
        if n in LOOPS: c = dsp.limit(c * dsp.db(-22 - dsp.mean_loud(c)))
        else:
            c = fade(dsp.trim(c, -55, .002, .05), .001, .02); c = level(c, target(n))
        out.append(c.astype(np.float32))
    return out


def stereo(x):
    """Width for a mono bed: the two sides hear slightly different, complementary colourings."""
    r = np.random.default_rng(3); n = N(.03)
    d = r.standard_normal(n) * np.exp(-np.arange(n) / (n / 4)); d /= np.sqrt((d ** 2).sum())
    s = np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(d, len(x)), len(x)).astype(np.float32)
    s = hp(np.concatenate([s, s]), 300)[len(s):]
    return np.stack([x + .45 * s, x - .45 * s], 1) * .9


def ambience(n):
    CUR[0] = 'amb:' + n; dsp.seed(zlib.crc32(n.encode()))
    fn, db, spots = AMB[n]; x = np.nan_to_num(fn()).astype(np.float32)
    x = hp(np.concatenate([x, x]), 35)[len(x):]
    # tame stray peaks so the loop sits evenly
    e = dsp.uniform_filter1d(np.abs(x), N(.05), mode='wrap'); cap = np.percentile(e, 90) * 2.5
    x = x * dsp.uniform_filter1d(np.minimum(1, cap / (e + 1e-9)), N(.1), mode='wrap')
    x = dsp.limit(x * dsp.db(db - dsp.mean_loud(x)))
    return stereo(x)


if __name__ == '__main__':
    a = sys.argv[1:]; only = a[a.index('--only') + 1] if '--only' in a else None; wav = a[a.index('--wav') + 1] if '--wav' in a else None
    book_f = f'{HERE}/shipped.json'; book = json.load(open(book_f)) if os.path.exists(book_f) else {}
    SOUNDS, AMBIENCE = sound_ids()
    if wav: os.makedirs(wav, exist_ok=True)
    if only != 'amb':
        extra = [n for n in WANTS if n.startswith(('step_', 's_'))] + ['armor', 'sniff'] + [n for n in RECIPES if re.match(r'(grunt|hurt|ko)_', n)] + list(LOOPS)
        names = SOUNDS + [n for n in extra if n not in SOUNDS]
        packs, missing = {}, []
        for n in names:
            cl = make(n)
            if not cl: missing.append(n); continue
            packs.setdefault(pack_of(n), []).append((n, cl))
            if wav: sf.write(f'{wav}/{n}.wav', cl[0], SR)
        if missing: print('MISSING', ' '.join(missing)); sys.exit(1)
        S = {}
        def enc(p): return p, codec.pack([c for _, cl in packs[p] for c in cl], SR, 40 if p != 'world' else 32)
        with cf.ThreadPoolExecutor(3) as ex:
            for p, (data, table) in ex.map(enc, packs):
                codec.write(f'{GAME}/sfx/{p}.ogg', data); it = iter(table)
                for n, cl in packs[p]:
                    e = {'p': p, 'c': [list(next(it)) for _ in cl]}
                    if p == 'ui' or n.startswith('step_'): e['warm'] = 1
                    if LONG.match(n): e['long'] = 1; e['max'] = 1
                    if n in ('coin', 'tick', 'giant_step') or n.startswith('step_'): e['max'] = 6
                    if re.match(r'(crowd|applause|thunder|explosion|roar|dragon_roar|howl|alarm|bray|whinny)', n): e['max'] = 2
                    S[n] = e
        book['sfx'] = {n: S[n] for n in names}
        print(f"{len(S)} sounds, {sum(len(c) for p in packs.values() for _, cl in p for c in cl) / SR / 60:.1f} min, {sum(os.path.getsize(f) for f in glob.glob(f'{GAME}/sfx/*')) / 2 ** 20:.2f} MiB")
    if only != 'sfx':
        M = {}
        def one(n):
            x = ambience(n); return n, x
        built = [one(n) for n in AMBIENCE if n != 'none']
        def enc(b):
            n, x = b
            if wav: sf.write(f'{wav}/A_{n}.wav', x, SR)
            codec.write(f'{GAME}/amb/{n}.ogg', codec.encode(x, SR, 40)); return n
        with cf.ThreadPoolExecutor(4) as ex: list(ex.map(enc, built))
        for n, x in built: M[n] = {'f': f'{n}.ogg', 'len': B, 'spots': [list(s) for s in AMB[n][2]]}
        book['amb'] = M
        print(f"{len(M)} ambiences, {sum(os.path.getsize(f) for f in glob.glob(f'{GAME}/amb/*')) / 2 ** 20:.2f} MiB")
    book['used'] = {**book.get('used', {}), **{k: sorted(v) for k, v in USED.items()}}
    json.dump(book, open(book_f, 'w'), separators=(',', ':'))
