"""Fetches the public-domain pictures kept in gen/.  python fetchpics.py
cma: Cleveland Museum of Art open access (CC0).  wm: Wikimedia Commons (public domain / expired Crown copyright)."""
import os, io, json, time, urllib.request, urllib.parse, sys
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'gen')
UA = {'User-Agent': 'labs-gravitys-rainbow-art/1.0 (https://labs.ghuntley.com)'}

PICS = {
    'art0': ('cma:1984.59', 640), 'art1': ('cma:1967.19', 640), 'art2': ('cma:1967.21', 640), 'art3': ('cma:1983.97', 640),
    'art4': ('cma:2009.157', 512), 'art5': ('cma:1964.420', 640), 'art6': ('cma:1916.1044', 640), 'art7': ('cma:1944.93', 512),
    'art8': ('cma:1942.647', 640), 'art9': ('cma:1940.534', 640), 'art10': ('cma:1974.1', 512), 'art11': ('cma:1970.161', 640),
    'art12': ('cma:1955.310', 512), 'art13': ('cma:2020.164', 512), 'art14': ('cma:1959.294', 512), 'art15': ('cma:1942.644', 512),
    'photo0': ('cma:2019.51', 448), 'photo1': ('cma:1985.115', 448), 'photo2': ('cma:2022.78', 448), 'photo3': ('cma:2010.320', 448),
    'rug0': ('cma:2015.61', 768), 'morris': ('cma:1937.579', 768),
    'maplondon': ("wm:1920 Bacon Pocket Map of London, England and Environs - Geographicus - London-bacon-1920.jpg", 1920),
    'maplondon2': ("wm:1923 Geographica Pocket Map of London, England - Geographicus - London-geographica-1923.jpg", 1920),
    'mapeurope': ('wm:Europe in 1923.jpg', 1920),
    'mapgermany': ('wm:(Stielers Handatlas, 1925 - map 6) Germany 1919-1937, Deutschland. Germany.jpg', 1920),
    'mapberlin': ('wm:Griebens Stadtplan von Berlin 1925.jpg', 1920),
    'mapos': ('wm:Ordnance Survey One-Inch Tourist Map of Country Round London, Published 1921.jpg', 1920),
    'poster0': ('wm:INF3-96 Food Production Dig for Victory Artist Peter Fraser.jpg', 500),
    'poster1': ('wm:INF3-227 Anti-rumour and careless talk Pay no heed to rumour - official news will be issued freely.jpg', 500),
    'poster2': ('wm:INF3-275 Anti-rumour and careless talk Keep it under your - hat.jpg', 500),
    'poster3': ('wm:INF3-237 Anti-rumour and careless talk Be careful what you say over the telephone.jpg', 500),
    'poster4': ('wm:INF3-128 War Effort Stand Firm (Lion) Artist Tom Purvis.jpg', 500),
    'poster5': ('wm:INF3-272 Anti-rumour and careless talk The chatterbug will get you if you don\'t watch out.jpg', 500),
    'poster6': ('wm:INF3-226 Make do and mend (Running figure composed of needlework mending materials).jpg', 500),
    'poster7': ('wm:INF3-278 Anti-rumour and careless talk Careless talk costs lives Artist Reeves.jpg', 500),
    'poster8': ('wm:INF3-276 Anti-rumour and careless talk Put a sock in it!.jpg', 500),
}


def get(u):
    for i in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=120).read()
        except Exception as e:
            if i == 4: raise
            time.sleep(5 * (i + 1))


def main():
    os.makedirs(OUT, exist_ok=True); mf = f'{OUT}/sources.json'; man = json.load(open(mf)) if os.path.exists(mf) else {}
    for name, (src, size) in PICS.items():
        if name in man and os.path.exists(f'{OUT}/{name}.jpg'): continue
        kind, ref = src.split(':', 1)
        if kind == 'cma':
            d = json.loads(get(f'https://openaccess-api.clevelandart.org/api/artworks/{ref}'))['data']
            assert d['share_license_status'] == 'CC0', ref
            url = d['images']['web']['url']; who = (d.get('creators') or [{}])[0].get('description', '').split(' (')[0]
            note = f"{d['title'].strip()}{', ' + who if who else ''} (Cleveland Museum of Art {ref}, CC0)"
        else:
            q = urllib.parse.urlencode(dict(action='query', format='json', prop='imageinfo', iiprop='url|extmetadata', iiurlwidth=size, titles='File:' + ref))
            p = next(iter(json.loads(get('https://commons.wikimedia.org/w/api.php?' + q))['query']['pages'].values()))['imageinfo'][0]
            lic = p['extmetadata'].get('LicenseShortName', {}).get('value', '')
            assert 'ublic domain' in lic or 'CC0' in lic or 'No restrictions' in lic, (ref, lic)
            url = p['thumburl']; note = f'{ref.rsplit(".", 1)[0]} (Wikimedia Commons, {lic})'; time.sleep(2)
        im = Image.open(io.BytesIO(get(url))).convert('RGB'); im.thumbnail((size, size), Image.LANCZOS)
        im.save(f'{OUT}/{name}.jpg', quality=84); man[name] = dict(src=note, w=im.width, h=im.height)
        json.dump(man, open(mf, 'w'), indent=0); print(name, im.size, note, flush=True)


if __name__ == '__main__': main()
