#!/usr/bin/env python3
"""Gathers candidate recordings from Freesound, keeping only those released under CC0.

  fetch.py [name ...]      search for candidates of each catalogued sound
  fetch.py --chosen        fetch just the recordings listed in sources.json
"""
import hashlib, html, json, math, os, re, subprocess, sys, threading, time, urllib.parse
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from catalog import SOUNDS, LOOPS, AMB

D = os.environ.get('SFX_HOME', '/tmp/sfx')
HERE = os.path.dirname(os.path.abspath(__file__))
ALL = {**SOUNDS, **LOOPS, **AMB}
# Nothing that may carry someone else's work, and nothing modern for a fairy tale.
BAN = r'shrek|disney|pixar|dreamworks|nintendo|mario|zelda|minecraft|roblox|fortnite|sonic|star wars|harry potter|game rip|ripped|from the (movie|film|game)|movie clip|film clip|youtube|tiktok|meme|copyright|8.?bit|chiptune|retro|sci.?fi|laser|robot|gunshot|car |traffic|airplane|helicopter|cloverfield|godzilla|cursing|swearing|coke snort|nova'


def curl(url, path=None, upto=0):
    tmp = f'{path}.{threading.get_ident()}.part'
    for i in range(5):
        r = subprocess.run(['curl', '-fsSL', '--max-time', '120', *(['-r', f'0-{upto}'] if upto else []), '-A', 'Mozilla/5.0 (X11; Linux x86_64) shrek-audio-build', *(['-o', tmp] if path else []), url], capture_output=True)
        if r.returncode == 0:
            if path: os.replace(tmp, path); return path
            return r.stdout.decode('utf8', 'replace')
        time.sleep(3 * (i + 1) ** 2)
    raise RuntimeError(f'could not fetch {url}')


def search(q, lo, hi, sort='Downloads (most first)'):
    f = f'license:"Creative Commons 0" duration:[{lo} TO {hi}]'
    url = 'https://freesound.org/search/?' + urllib.parse.urlencode({'q': q, 'f': f, 's': sort, 'g': 1})
    c = f"{D}/search/{hashlib.sha1(url.encode()).hexdigest()[:16]}.json"
    if os.path.exists(c): return json.load(open(c))
    page = curl(url); out = []
    for b in page.split('class="bw-search__result"')[1:]:
        g = lambda k, d='': (re.search(k + r'="([^"]*)"', b) or [None, d])[1]
        if 'License: Creative Commons 0' not in b or not g('data-mp3'): continue
        desc = re.search(r'max-h-60px[^>]*>(.*?)</div>', b, re.S)
        rate = re.search(r'Average rating of ([\d.]+)', b); cnt = re.search(r'bw-rating__count[^>]*>\((\d+)\)', b)
        out.append(dict(id=int(g('data-sound-id')), user=html.unescape(g('data-username')), title=html.unescape(g('data-title')), dur=float(g('data-duration', 0)),
                        dl=int(g('data-num-downloads', 0) or 0), mp3=g('data-mp3').replace('-lq.', '-hq.'), rate=float(rate[1]) if rate else 0, votes=int(cnt[1]) if cnt else 0,
                        desc=html.unescape(re.sub(r'<[^>]+>|\s+', ' ', desc[1])).strip()[:300] if desc else '', tags=re.findall(r'/browse/tags/([^/"]+)/', b)))
    os.makedirs(D + '/search', exist_ok=True); json.dump(out, open(c, 'w')); time.sleep(.3)
    return out


def candidates(name):
    S = ALL[name]; lo, hi = S.get('find', (min(.25, S['len'] * .3), max(4, S['len'] * 3)))
    seen, out = set(), []
    for q in S['q'].split('|'):
        res = search(q, lo, hi)
        if len(res) < 6: res += search(q, lo * .6, hi * 2, 'Automatic by relevance')
        for r in res:
            text = ' '.join([r['title'], r['desc'], *r['tags']]).lower()
            if r['id'] in seen or re.search(BAN, text) or (S.get('no') and re.search(S['no'], text)): continue
            seen.add(r['id']); out.append(r)
    words = {w for w in re.findall(r'[a-z]{3,}', S['q'].lower())}
    prior = lambda r: math.log10(r['dl'] + 10) + (r['rate'] - 4 if r['votes'] > 3 else 0) + sum(w in (r['title'] + ' ' + ' '.join(r['tags'])).lower() for w in words) * .6
    return sorted(out, key=prior, reverse=True)[:6 if name in AMB else 8]


def path(i): return f'{D}/raw/{i}.mp3'


def get(r):
    p = path(r['id'])
    if not os.path.exists(p):
        os.makedirs(D + '/raw', exist_ok=True)
        try: curl(r['mp3'], p, 2_400_000 if r.get('dur', 0) > 100 else 0)   # the first hundred seconds or so are plenty
        except RuntimeError as e: print(e, flush=True); return None
    return p


def one(name):
    try: return name, candidates(name)
    except RuntimeError as e: print(name, e, flush=True); return name, []


if __name__ == '__main__':
    if '--chosen' in sys.argv:
        src = json.load(open(os.path.join(HERE, 'sources.json')))
        with ThreadPoolExecutor(12) as ex: list(ex.map(get, {r['id']: r for v in src.values() for r in v}.values()))
        sys.exit()
    f = D + '/cands.json'; C = json.load(open(f)) if os.path.exists(f) else {}
    with ThreadPoolExecutor(3) as ex, ThreadPoolExecutor(16) as dl:
        jobs, F = [], {}
        for n, c in ex.map(one, sys.argv[1:] or list(ALL)): jobs.append((n, c, [F.get(r['id']) or F.setdefault(r['id'], dl.submit(get, r)) for r in c]))
        for n, c, fs in jobs:
            C[n] = [r for r, q in zip(c, fs) if q.result()]; print(f'{n}: {len(C[n])}', flush=True)
            json.dump(C, open(f + '.tmp', 'w')); os.replace(f + '.tmp', f)
    print('DONE')
