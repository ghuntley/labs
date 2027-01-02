"""Fetches public-domain and CC0 images from Wikimedia Commons, refusing anything under another licence."""
import os, sys, json, re, time, hashlib, html
from urllib import request, parse
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../art'))
from fetch import SRC

UA = {'User-Agent': 'the-dark-forest-asset-build/1.0 (https://labs.ghuntley.com/games/the-dark-forest/)'}
DIR = f'{SRC}/commons'
FREE = re.compile(r'^(cc0|public domain|pd\b|no restrictions)', re.I)


def fetch(url):
    for i in range(8):
        try: return request.urlopen(request.Request(url, headers=UA), timeout=120).read()
        except Exception:
            if i == 7: raise
            time.sleep(3 + 5 * i)


def commons(title, width=1920):
    """Returns (path, credit line) for a file title, scaled to about `width` pixels."""
    os.makedirs(DIR, exist_ok=True)
    key = f'{DIR}/{hashlib.md5(f"{title}{width}".encode()).hexdigest()[:12]}'
    if not os.path.exists(key + '.json'):
        q = parse.urlencode(dict(action='query', format='json', titles='File:' + title, prop='imageinfo', iiprop='url|size|extmetadata', iiurlwidth=width))
        page = next(iter(json.loads(fetch('https://commons.wikimedia.org/w/api.php?' + q))['query']['pages'].values()))
        ii = page['imageinfo'][0]; md = {k: html.unescape(re.sub('<[^>]+>', '', str(v.get('value', '')))).strip() for k, v in ii['extmetadata'].items()}
        lic = md.get('LicenseShortName', '')
        if not FREE.match(lic): raise SystemExit(f'{title}: licence "{lic}" is not free enough')
        url = ii.get('thumburl') if ii['width'] > width else ii['url']
        open(key + '.img', 'wb').write(fetch(url.split('?')[0]))
        json.dump(dict(title=title, lic=lic, artist=re.sub(r'\s+', ' ', md.get('Artist', 'unknown'))[:80], page=ii['descriptionurl']), open(key + '.json', 'w'))
    m = json.load(open(key + '.json'))
    return key + '.img', f"{m['title']} by {m['artist']} ({m['lic']}), {m['page']}"
