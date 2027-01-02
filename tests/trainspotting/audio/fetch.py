"""Gathers candidate CC0 recordings from Freesound for the effects and ambience.

  python fetch.py search WORK [name ...]   look up candidates for each wanted sound
  python fetch.py get WORK                 fetch the recordings pinned in sources.json

Only sounds released under Creative Commons 0 are taken. sources.json records the
author, title and id of every recording used.
"""
import html, json, os, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) labs-audio-build'}

# name: (query, shortest, longest seconds)
WANT = {
    'step': ('footsteps wood floor', 2, 40), 'stepcarpet': ('footsteps carpet', 2, 40), 'stephard': ('footsteps concrete indoor', 2, 40),
    'stepout': ('footsteps pavement', 2, 40), 'steprun': ('running footsteps concrete', 2, 40), 'stepgrass': ('footsteps grass', 2, 40),
    'stepsneak': ('footsteps tiptoe', 1, 40), 'stepwet': ('footsteps puddle water', 1, 40), 'land': ('body fall', 0.3, 6), 'jump': ('effort grunt male', 0.2, 4),
    'vault': ('jump landing foley', 0.3, 5), 'skid': ('shoe scuff', 0.2, 8), 'bump': ('body hit wall', 0.2, 5), 'whoosh': ('whoosh swish', 0.2, 3),
    'punch': ('punch impact', 0.2, 5), 'slap': ('slap face', 0.1, 4), 'thud': ('heavy thud', 0.2, 5), 'fall': ('body fall floor', 0.4, 6),
    'grab': ('cloth grab', 0.2, 5), 'shove': ('body impact', 0.2, 5), 'whistle': ('referee whistle', 0.3, 10), 'kick': ('soccer ball kick', 0.1, 6),
    'bounce': ('ball bounce', 0.1, 8), 'net': ('goal net', 0.3, 10), 'post': ('metal pole hit', 0.3, 8), 'cheer': ('small crowd cheer', 1.5, 15),
    'groan': ('crowd disappointed', 1, 15), 'cue': ('pool cue', 0.1, 10), 'clack': ('billiard ball', 0.1, 10), 'pot': ('pool pocket', 0.3, 12),
    'rip': ('cloth rip tear', 0.3, 6), 'glass': ('glass break bottle', 0.5, 8), 'smash': ('window smash glass', 0.8, 10), 'clink': ('glass clink toast', 0.2, 8),
    'pour': ('pouring beer glass', 1, 12), 'gulp': ('gulp swallow drink', 0.3, 6), 'splash': ('water splash', 0.5, 8), 'bubbles': ('underwater bubbles', 1, 15),
    'flush': ('toilet flush', 3, 20), 'chain': ('chain rattle', 0.3, 8), 'drip': ('water drip', 0.1, 20), 'door': ('door open close', 0.6, 8),
    'slam': ('door slam', 0.4, 6), 'knock': ('door knock', 0.5, 8), 'lock': ('key lock door', 0.3, 8), 'bolt': ('door bolt', 0.3, 8),
    'buzzer': ('intercom buzzer', 0.4, 10), 'creak': ('floorboard creak', 0.3, 8), 'zip': ('zipper bag', 0.3, 6), 'keys': ('keys jingle', 0.3, 8),
    'drawer': ('drawer open', 0.3, 6), 'paper': ('paper rustle', 0.3, 8), 'page': ('page turn', 0.2, 6), 'switch': ('light switch', 0.1, 4),
    'phone': ('old telephone ring bell', 1.5, 20), 'ring': ('office phone ringing 90s', 1, 20), 'dial': ('rotary phone dial', 1, 15), 'hangup': ('phone hang up', 0.2, 8),
    'shutter': ('camera shutter', 0.1, 4), 'breath': ('heavy breathing man', 1, 12), 'gasp': ('gasp male', 0.3, 5), 'snore': ('snoring', 2, 20),
    'cough': ('cough male', 0.4, 8), 'laugh': ('group laughter', 1, 12), 'applause': ('applause small audience', 2, 20), 'murmur': ('crowd murmur', 1.5, 30),
    'horn': ('car horn', 0.3, 6), 'brakes': ('car brakes screech', 0.8, 8), 'engine': ('car engine start', 1.5, 15), 'siren': ('police siren', 3, 30),
    'alarm': ('burglar alarm', 2, 30), 'trainpass': ('train passing', 5, 40), 'traindoor': ('train door', 0.5, 12), 'bus': ('bus passing', 3, 25),
    'click': ('mechanical click', 0.05, 3), 'pellet': ('air rifle shot', 0.2, 5), 'bark': ('dog bark', 0.3, 8), 'meow': ('kitten meow', 0.3, 6),
    'weights': ('dumbbell', 0.3, 10), 'vcr': ('vhs tape insert vcr', 0.8, 12), 'static': ('tv static', 1, 15), 'chips': ('chip bag', 0.5, 12),
    'crunch': ('crunch bite', 0.2, 6), 'squelch': ('squelch mud', 0.3, 8), 'rattle': ('door handle rattle', 0.4, 8), 'cards': ('card deal', 0.1, 8),
    'shuffle': ('card shuffle', 0.6, 10), 'till': ('cash register', 0.6, 8), 'stamp': ('stamp', 0.1, 5), 'coin': ('coin drop', 0.2, 5),
    'cash': ('counting money', 0.4, 10), 'pickup': ('pick up object foley', 0.1, 4),
    # ambience
    'a_room': ('room tone quiet apartment', 20, 400), 'a_flat': ('apartment ambience interior city', 20, 400), 'a_pub': ('pub ambience crowd', 20, 400),
    'a_crowd': ('crowd walla outdoor', 20, 400), 'a_club': ('nightclub ambience', 15, 600), 'a_street': ('city street ambience edinburgh', 20, 400),
    'a_street2': ('pedestrian street ambience', 20, 600), 'a_traffic': ('heavy traffic london', 20, 400), 'a_night': ('night city ambience distant', 20, 400),
    'a_park': ('park ambience birds', 20, 400), 'a_moor': ('moorland', 20, 600), 'a_curlew': ('curlew', 2, 120), 'a_gull': ('seagulls', 3, 60),
    'a_wind': ('wind blowing', 20, 400), 'a_rain': ('rain city', 20, 600), 'a_train': ('inside train ambience', 20, 400), 'a_coach': ('inside bus ambience', 20, 400),
    'a_hospital': ('hospital ambience', 20, 400), 'a_office': ('office ambience phones', 20, 400), 'a_underwater': ('underwater ambience', 15, 400),
    'a_clock': ('clock ticking', 5, 120), 'a_walla': ('walla indoor crowd', 20, 400), 'a_high': ('wind highlands', 20, 600), 'a_lark': ('skylark', 5, 200),
    'a_rain2': ('rain ambience', 20, 600), 'a_club2': ('bar crowd ambience', 20, 600), 'a_city': ('city ambience', 20, 600), 'a_beep': ('hospital monitor beep', 2, 60),
    'a_drip': ('dripping tap', 5, 120), 'a_fridge': ('fridge hum', 10, 300), 'a_traffic2': ('traffic ambience', 20, 600), 'a_typing': ('keyboard typing', 5, 120),
    'groan2': ('crowd aww', 1, 15), 'clank': ('metal clank', 0.3, 8), 'bag': ('crisp packet', 0.4, 12), 'money': ('paper money', 0.3, 10), 'bill': ('snooker', 0.2, 15),
    'scrape': ('foot scrape', 0.2, 8), 'cloth': ('clothing rustle', 0.3, 8), 'net2': ('net swish', 0.2, 8), 'alarm2': ('alarm bell', 2, 30), 'siren2': ('siren', 3, 30),
    'buzz2': ('buzzer', 0.3, 8), 'card2': ('playing cards', 0.2, 10), 'ooh': ('crowd ooh', 1, 15), 'metal': ('metal impact', 0.3, 8),
}


def get(url, tries=4):
    for i in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()
        except Exception as e:
            if i == tries - 1: raise
            time.sleep(3 * (i + 1))


def search(q, lo, hi):
    f = f'license:"Creative Commons 0" duration:[{lo} TO {hi}]'
    page = get('https://freesound.org/search/?' + urllib.parse.urlencode({'q': q, 'f': f, 's': 'Automatic by relevance'})).decode('utf8', 'replace')
    out = []
    for blk in page.split('data-sound-id="')[1:]:
        g = lambda k: (re.search(f'data-{k}="([^"]*)"', blk) or [None, ''])[1]
        r = re.search(r'Average rating of ([\d.]+)', blk); n = re.search(r'overall rating \((\d+)\)|\((\d+) ratings?\)', blk)
        src = re.search(r'previews/(\d+/\d+_\d+)-', g('mp3') or g('ogg'))
        if not src: continue
        out.append(dict(id=int(blk.split('"')[0]), by=html.unescape(g('username')), title=html.unescape(g('title')), sec=round(float(g('duration') or 0), 2),
                        dl=int(g('num-downloads') or 0), stars=float(r[1]) if r else 0, src=src[1]))
    return out


def fetch(work, c):
    p = f"{work}/src/{c['id']}.mp3"
    if not os.path.exists(p):
        os.makedirs(f'{work}/src', exist_ok=True)
        open(p + '.part', 'wb').write(get(f"https://cdn.freesound.org/previews/{c['src']}-hq.mp3")); os.replace(p + '.part', p)
    return p


def cc0(c):
    """Confirms the licence on the sound's own page."""
    page = get(f"https://freesound.org/s/{c['id']}/").decode('utf8', 'replace')
    return 'publicdomain/zero' in page


if __name__ == '__main__':
    cmd, work, only = sys.argv[1], sys.argv[2], sys.argv[3:]
    os.makedirs(work, exist_ok=True)
    if cmd == 'search':
        path = f'{work}/cands.json'; C = json.load(open(path)) if os.path.exists(path) else {}
        for name, (q, lo, hi) in WANT.items():
            if (only and name not in only) or (not only and name in C): continue
            try: found = search(q, lo, hi)
            except Exception as e: print(name, 'failed', e); continue
            found = [c for c in found if c['stars'] >= 3.8 or not c['stars']]
            found.sort(key=lambda c: -(c['dl'] + 1) * (c['stars'] or 3.5) ** 3)
            C[name] = found[:3 if name.startswith('a_') else 5]
            json.dump(C, open(path, 'w'), indent=0); print(name, len(found), flush=True)
            time.sleep(0.7)
        todo = {c['id']: c for n, L in C.items() for c in L}
        def safe(c):
            try: fetch(work, c)
            except Exception as e: print('failed', c['id'], e)
        with ThreadPoolExecutor(6) as ex: list(ex.map(safe, todo.values()))
        print(len(todo), 'recordings')
    elif cmd == 'get':
        S = json.load(open(f'{HERE}/sources.json'))
        todo = {c['id']: c for L in S.values() for c in L}
        with ThreadPoolExecutor(6) as ex: list(ex.map(lambda c: fetch(work, c), todo.values()))
        print(len(todo), 'recordings')
