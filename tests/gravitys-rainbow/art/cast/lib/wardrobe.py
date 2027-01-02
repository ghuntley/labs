"""Every outfit, pair of shoes and hat in the cast's wardrobe. js/cast/roster.js says who wears what."""
from period import *
import hats

ITEMS = {}
M, S, H, W = 'm_avg', 'm_slight', 'm_heavy', 'f_avg'


def add(name, body, fn, **kw):
    opt = kw.pop('opt', {})
    ITEMS[name] = ('wear', body, lambda F, n: fn(F, n, **kw), {'hide': False, **opt})


def shoes(name, src, body=M, **kw):
    ITEMS[name] = ('wear', body, lambda F, n: shoe(F, n, src, **{'tris': 1800, 'n': 256, 'contrast': 0.6, **kw}), {'hide': False})


def hat(name, fn, **opt):
    ITEMS[name] = ('head', None, fn, {'nomap': True, 'hat': 1, **opt})


# uniforms
add('uk_dress', M, service_dress, kind='uk', seed=21)
add('uk_dress_h', H, service_dress, kind='uk', seed=31, ease=0.022)
add('us_dress', S, service_dress, kind='us', seed=33, folds=1.3, n_=768, ease=0.024, ribbons=False)
add('us_dress_h', H, service_dress, kind='us', seed=34, n_=768, ease=0.022)
add('navy', M, service_dress, kind='navy', seed=35, n_=768, belt_=False, folds=0.8)
add('ats', W, service_dress, kind='ats', seed=36, hem=0.82, ease=0.018)
add('arp', M, battledress, seed=22, n_=768, armband=True)
add('sentry', M, battledress, seed=37, n_=768, webbing=True)
add('greatcoat', M, long_coat, style='great', hem=0.36, seed=23, n_=768, flare=0.10, boots=True)

# civilian
add('gown', S, shirtsleeves, outer='gown', seed=27)
add('labcoat', S, long_coat, style='lab', hem=0.48, seed=24, ease=0.030, flare=0.06)
add('suit', S, suit, seed=26, n_=1024)
add('suit_bow', S, suit, seed=38, bow=True, waistcoat=True, n_=768, folds=0.8, lap=0.07, shoulder=0.008)
add('suit_db', M, suit, seed=39, double=True, n_=768, folds=0.5, lap=0.095, shoulder=0.018, hem=0.77)
add('tweed', M, suit, seed=40, waistcoat=True, n_=768, folds=1.2, lap=0.075, shoulder=0.006, ease=0.024)
add('loud', H, suit, seed=41, check=True, n_=1024, lap=0.11, shoulder=0.016, ease=0.022, hem=0.78)
add('overcoat', M, long_coat, style='over', hem=0.42, seed=42, n_=768, scarf_=True)
add('trench', M, long_coat, style='trench', hem=0.45, seed=43, n_=768, flare=0.07)
add('flight', H, flight_jacket, seed=28, n_=768)
add('cardigan', S, knitwear, seed=29, n_=768)

# worn over an outfit
add('satchel', H, lambda F, n: (satchel(F, 0.045), None), opt={'keep': True, 'nomap': True})
add('cape', S, cape, opt={'keep': True})

shoes('oxfords', 'mindfront_shoes_oxford_male', slots={2: 1, 3: 1})
shoes('brogues', 'shoes01', tris=1400, slots={2: 1, 3: 1})
shoes('boots', 'toigo_ankle_boots_male', tris=1600)
shoes('tallboots', 'punkduck_riding_boots', tris=2000)
shoes('f_shoes', 'mindfront_shoes_oxford_female', W, tris=1400, slots={2: 1, 3: 1}, contrast=0.5)

hat('fedora', hats.fedora)
hat('homburg', hats.homburg)
hat('peaked', hats.peaked_cap)
hat('crusher', lambda n: hats.peaked_cap(n, 1.28, 0.02, 0.042, 0.058, crush=0.8))
hat('sidecap', hats.side_cap)
hat('flatcap', hats.flat_cap)
hat('tinhat', hats.tin_hat, nomap=False, hug=[0.31, 0.28])
hat('helmet', hats.steel_helmet, hug=[0.30, 0.27])
hat('horned', hats.horned)
hat('specs', hats.spectacles, hat=0, hug=[0.4, 0.36])
hat('wire', lambda n: hats.spectacles(n, 0.019, 0.0011, 2.0), hat=0, hug=[0.4, 0.36])
hat('pipe', hats.pipe, hat=0, hug=[0.4, 0.36])
