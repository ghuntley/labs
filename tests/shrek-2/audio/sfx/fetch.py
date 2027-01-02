"""Finds and fetches CC0 recordings from Freesound.

  python fetch.py search [name ...]   look for candidates for each entry of wants.py -> $SFX/cands.json
  python fetch.py                     fetch the recordings listed in sources.json

Only the public high-quality previews are used. sources.json pins every recording that was chosen,
with its author, so a rebuild needs no searching.
"""
import html, json, os, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))
SFX = os.environ.get('SFX', '/tmp/sfx')
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) game-audio-build'}


def get(url, tries=4):
    for i in range(tries):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()
        except Exception as e:
            if i == tries - 1 or getattr(e, 'code', 0) == 404: raise
            time.sleep(4 * (i + 1) * (4 if getattr(e, 'code', 0) == 429 else 1))


def path(i): return f'{SFX}/raw/{i}.ogg'


def fetch(src):
    p = path(src['id'])
    if not os.path.exists(p):
        os.makedirs(os.path.dirname(p), exist_ok=True)
        d = get(src['url']); open(p + '.tmp', 'wb').write(d); os.replace(p + '.tmp', p)
    return p


def search(q, lo, hi, sort='Automatic by relevance'):
    f = f'license:"Creative Commons 0" duration:[{lo} TO {hi}]'
    h = get('https://freesound.org/search/?' + urllib.parse.urlencode({'q': q, 'f': f, 's': sort})).decode('utf8', 'replace')
    out = []
    for blk in h.split('class="bw-search__result"')[1:]:
        a = dict(re.findall(r'data-([a-z-]+)="([^"]*)"', blk[:4000]))
        if 'sound-id' not in a: continue
        r = re.search(r'Average rating of ([\d.]+)', blk); n = re.search(r'bw-rating__count[^>]*>\(?(\d+)', blk)
        d = re.search(r'max-h-60px-md-50px[^>]*title="([^"]*)"', blk)
        out.append(dict(id=int(a['sound-id']), user=html.unescape(a['username']), title=html.unescape(a['title']), dur=float(a['duration']),
                        url=a['ogg'].replace('-lq.ogg', '-hq.ogg'), dl=int(a.get('num-downloads', 0)), stars=float(r.group(1)) if r else 0, votes=int(n.group(1)) if n else 0,
                        desc=html.unescape(re.sub(r'<[^>]+>|\s+', ' ', d.group(1))).strip()[:300] if d else ''))
    return out


def licence(src):
    """Confirms on the sound's own page that it is CC0."""
    h = get(f"https://freesound.org/people/{urllib.parse.quote(src['user'])}/sounds/{src['id']}/").decode('utf8', 'replace')
    return 'creativecommons.org/publicdomain/zero' in h


BAD = re.compile(r'8.?bit|chiptune|retro|synth|glitch|sci.?fi|laser|ringtone|remix|dubstep|edm|minecraft|mario|zelda|pokemon|meme|fart ?reverb|asmr|binaural', re.I)


UNFIT = re.compile(r'sex|orgasm|porn|erotic|moan|gemido|torture|rape|nsfw|hentai|fetish|kink|bdsm|gore|gory|horror shriek|gunshot|shotgun|machine ?gun|gun ?fire|rifle|pistol|fuck|shit|nazi|protest|riot|hooligan|suicid|murder|vomit', re.I)


def find(item):
    name, w = item
    seen, out = set(), []
    for q in w['q'].split('|'):
        for sort in ('Automatic by relevance', 'Downloads (most first)'):
            try: R = search(q.strip(), w['lo'], w['hi'], sort)
            except Exception as e: print('search failed', q, e); R = []
            for r in R[:8]:
                if r['id'] in seen or UNFIT.search(r['title'] + ' ' + r['desc']) or (not w.get('any') and BAD.search(r['title'])) or (w.get('no') and re.search(w['no'], r['title'] + ' ' + r['desc'], re.I)): continue
                seen.add(r['id']); out.append(r)
            time.sleep(0.5)
    out.sort(key=lambda r: -(r['dl'] ** 0.5) * (0.5 + r['stars'] / 5))
    return name, out[:w.get('k', 7)]


if __name__ == '__main__':
    os.makedirs(SFX, exist_ok=True)
    if sys.argv[1:2] == ['search']:
        sys.path.insert(0, HERE); from wants import WANTS
        f = f'{SFX}/cands.json'; C = json.load(open(f)) if os.path.exists(f) else {}
        todo = [(n, w) for n, w in WANTS.items() if (n in sys.argv[2:] if sys.argv[2:] else n not in C)]
        with ThreadPoolExecutor(3) as ex:
            for n, c in ex.map(find, todo):
                C[n] = c; print(n, len(c), ' / '.join(x['title'][:28] for x in c[:4]), flush=True); json.dump(C, open(f, 'w'))
        with ThreadPoolExecutor(8) as ex:
            def safe(s):
                try: fetch(s)
                except Exception as e: print('fetch failed', s['id'], e)
            list(ex.map(safe, {s['id']: s for c in C.values() for s in c}.values()))
    else:
        S = json.load(open(f'{HERE}/sources.json'))
        with ThreadPoolExecutor(8) as ex: list(ex.map(fetch, {s['id']: s for v in S.values() for s in v}.values()))
        print('fetched', len(S))
