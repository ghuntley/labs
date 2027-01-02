#!/usr/bin/env python3
"""Finds candidate CC0 recordings on Freesound for each line of scout.txt and ranks them by ear.
The chosen ones are pinned in recordings.json.   python3 scout.py [keys...]"""
import os, re, sys, json, time, html, math, urllib.parse, urllib.request, subprocess
import numpy as np
import ears
from fetch import get, WORK

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = f'{WORK}/scout.json'


def page(url):
    for i in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=40).read().decode('utf8', 'replace')
        except Exception as e:
            print('retry', url, e, flush=True); time.sleep(10 * (i + 1))
    return ''


def search(q, lo, hi, sort='Automatic by relevance'):
    f = f'license:"Creative Commons 0" duration:[{lo} TO {hi}]'
    if q.startswith('@'): u, q = q[1:].split(' ', 1); f += f' username:"{u}"'
    t = page('https://freesound.org/search/?' + urllib.parse.urlencode({'q': q, 'f': f, 's': sort}))
    res = []
    for b in t.split('class="bw-search__result"')[1:]:
        a = lambda k: (re.search(k + r'="([^"]*)"', b) or [None, ''])[1]
        m = re.search(r'previews/([\d]+/[\d]+_[\d]+)-lq', b)
        if not m or 'License: Creative Commons 0' not in b: continue
        r = re.search(r'Average rating of ([\d.]+)', b); n = re.search(r'bw-rating__count[^>]*>\((\d+)\)', b)
        d = re.search(r'overflow-hidden[^>]*>(.*?)</div>', b, re.S)
        res.append(dict(id=a('data-sound-id'), src=m[1], user=html.unescape(a('data-username')), title=html.unescape(a('data-title')),
                        dur=float(a('data-duration') or 0), dl=int(a('data-num-downloads') or 0), stars=float(r[1]) if r else 0, votes=int(n[1]) if n else 0,
                        desc=html.unescape(re.sub(r'<[^>]+>|\s+', ' ', d[1])).strip()[:160] if d else ''))
    time.sleep(1.0)
    return res


def words(t): return {w[:5] for w in re.findall(r'[a-z]{3,}', t.lower())}


def find(item):
    key, q, span, desc = item; lo, hi = span.split('-')
    res = search(q, lo, hi)
    if len(res) < 4 and ' ' in q and not q.startswith('@'):
        for alt in (q.split(' ')[-1] if len(q.split()) == 2 else ' '.join(q.split()[1:]), q.split(' ')[0]):
            res += [r for r in search(alt, lo, hi) if r['id'] not in {x['id'] for x in res}]
            if len(res) >= 6: break
    W = words(q.split(' ', 1)[1] if q.startswith('@') else q)
    def rank(ir):
        i, r = ir; hit = len(W & words(r['title'])) / max(1, len(W)); hit2 = len(W & words(r['desc'])) / max(1, len(W))
        return -(2.5 * hit + hit2 + .6 * math.log10(r['dl'] + 10) + (r['stars'] - 4) * min(1, r['votes'] / 8) - i * .04)
    return key, q, desc, [r for _, r in sorted(enumerate(res), key=rank)[:4]], len(res)


def main():
    import concurrent.futures as cf
    done = json.load(open(OUT)) if os.path.exists(OUT) else {}
    want = set(sys.argv[1:]); items = []
    for line in open(os.path.join(HERE, 'scout.txt')):
        if line.startswith('#') or '|' not in line: continue
        it = [s.strip() for s in line.split('|')]
        if (want and it[0] not in want) or (not want and it[0] in done): continue
        items.append(it)
    c = ears.clap()
    dl = cf.ThreadPoolExecutor(10)
    def stage(it):
        key, q, desc, picks, n = find(it)
        list(dl.map(lambda r: get((f"https://cdn.freesound.org/previews/{r['src']}-hq.mp3", f"{WORK}/rec/{r['id']}.mp3")), picks))
        return key, q, desc, picks, n
    finder = cf.ThreadPoolExecutor(4)
    for key, q, desc, picks, n in finder.map(stage, items):
        for r in picks:
            try:
                x = ears.load(f"{WORK}/rec/{r['id']}.mp3", 48000, 0, 10)
                if len(x) < 4800: x = np.pad(x, (0, 4800))
                r['clap'] = round(float(c.audio(x) @ c.text(desc)), 3); r['tags'] = ears.fmt(ears.tags(x, k=4))
            except Exception as e: r['clap'] = -1; r['tags'] = str(e)
        picks.sort(key=lambda r: -r['clap'])
        done[key] = dict(q=q, picks=picks)
        json.dump(done, open(OUT, 'w'), indent=0)
        print(f"## {key} ({n})", flush=True)
        for r in picks: print(f"  {r['id']} {r['clap']} {r['dur']:.1f}s dl{r['dl']} {r['stars']} | {r['title'][:50]} | {r['tags']} | {r['desc'][:90]}", flush=True)


if __name__ == '__main__': main()
