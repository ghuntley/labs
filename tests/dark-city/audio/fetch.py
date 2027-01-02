#!/usr/bin/env python3
"""Downloads the instrument samples and recordings the score and effects are built from.
Nothing downloaded here is committed.   python3 fetch.py [work dir, default /tmp/dc]
Libraries land in <work>/lib/<name>/, recordings in <work>/rec/<id>.mp3."""
import os, re, sys, json, subprocess, time, urllib.parse, urllib.request, concurrent.futures as cf

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.environ.get('DC_WORK', '/tmp/dc')

LIBS = {
    'vsco': ('sgossner/VSCO-2-CE', '52ceb8232052f43e60090dbdccc6eff7d0252ac2',
             r'^(Strings|Woodwinds/(Bassoon|Clarinet|Flute|Oboe)|Brass/(F Horn|Tenor|Trumpet|Tuba)|Brass/OldTrombone/(Fall|Buzz)|Percussion/(?!temp)|Miscellania Raw/Misc 1|VSCO 1 Percussion/(drums/(bass|tenor|other/ethnic/giant|snare/drum3)|varMetal/(Gong/gong_|Cymbals/susp)))'),
    'vcsl': ('sgossner/VCSL', '7f9e4b50cf48d03092cbcb8091c77bc67cd81409',
             r'(Tenor Saxophone|Steinway B/Sus/.*_(C|E|G#)[0-6]_vl[234]|Knight/Sustains/.*_(C#|F|A)[0-5]\.|Wine Glasses/Sustains|Tubular Bells 2|Vibraphone/(Bowed|Soft)|/Marimba/.*(med|soft)|Hand Chimes|Pipe Organ/(Quiet|Loud Pedal)|Glockenspiel/glock_(medium|soft)|Psaltery.*LongBow|Timpani 1|Xylophone/Medium|Anvil|Brake Drum|Ratchet|Claves/[^/]*$|Guiro/[^/]*$|Cabasa|Bongos|Conga|Woodblock|Bass Drum 2|Snare Drum, Modern 1|Suspended Cymbal 1|Clash Cymbals 1|Gong 1|Mark Trees|Siren|Ocean Drum|Flexatone|Tom [12]/Mallet|Hi-Hat|Cowbells|Finger Cymbals|Shaker, Small|Vibraslap)'),
    'bass': ('sfzinstruments/dsmolken.double-bass', 'c2985eb647109d2a8f30a70071e3e163339d7396', r'^pizz/pizz_.*_[pm][ab]\.'),
    'alto': ('sfzinstruments/karoryfer.weresax', 'a4d756b21d2a573aca0d840cce7e71ba5effd4c6', r'^Samples/alto/(c|d|e|gb|ab|bb)\d_.*_cnd'),
    'brush': ('sfzinstruments/karoryfer.swirly-drums', 'c40dafe0011cb2e54c0c220ff0fa308a11fc60f5',
              r'^Samples/(ride/ride_vl(3|6|10)_|snare_main/snare_hit_vl(3|6|10)_rr\d_top|snare_stir/stir_dl[24]_rr|snare_flutter/flutter_rr|hat_foot/hh_foot_vl(4|7)_|marching_kick/marching_kick_vl(6|12)_rr\d_beater)'),
    'acc': ('freepats/button-accordion-HN', 'd70d16456fd99305d1c24c612b205ab38846eb0f', r'^[^/]*\.(flac|sfz)$'),
}
SOUNDFONT = 'https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/MuseScore_General.sf2'


def get(job):
    url, path = job
    if os.path.exists(path): return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    err = None
    for i in range(5):
        try:
            h = {'User-Agent': 'Mozilla/5.0'}
            if 'freesound' in url: h['Range'] = 'bytes=0-1400000'  # the first minute is plenty
            data = urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=180).read()
            open(path + '.part', 'wb').write(data); os.replace(path + '.part', path); return
        except Exception as e:
            err = e; time.sleep(2 + 3 * i)
    print('FAILED', url, err, flush=True)


def listing(name, repo, rev):
    cache = f'{WORK}/lists/{name}.txt'
    if not os.path.exists(cache):
        os.makedirs(os.path.dirname(cache), exist_ok=True)
        d = f'{WORK}/lists/{name}.git'
        subprocess.run(['git', 'clone', '-q', '--bare', '--filter=blob:none', f'https://github.com/{repo}', d], check=True)
        out = subprocess.run(['git', '-C', d, '-c', 'core.quotepath=off', 'ls-tree', '-r', '--name-only', rev], check=True, capture_output=True, text=True).stdout
        open(cache, 'w').write(out)
    return open(cache).read().splitlines()


def main():
    jobs = [(SOUNDFONT, f'{WORK}/MuseScore_General.sf2')]
    rec = os.path.join(HERE, 'recordings.json')
    if os.path.exists(rec):
        for r in json.load(open(rec)).values():
            jobs.append((f"https://cdn.freesound.org/previews/{r['src']}-hq.mp3", f"{WORK}/rec/{r['src'].split('/')[1].split('_')[0]}.mp3"))
    for name, (repo, rev, pat) in LIBS.items():
        for f in listing(name, repo, rev):
            if re.search(r'\.(wav|flac|sfz)$', f) and re.search(pat, f):
                jobs.append((f'https://raw.githubusercontent.com/{repo}/{rev}/' + urllib.parse.quote(f), f'{WORK}/lib/{name}/{f}'))
    choir = [(f'https://github.com/thepok/epic-choir/releases/download/v1.0/epic-choir-v1.0-{p}.zip', f'{WORK}/choir-{p}.zip') for p in 'SATB']
    jobs += [j for j in choir if not os.path.exists(j[1] + '.ok')]
    print(len(jobs), 'files', flush=True)
    with cf.ThreadPoolExecutor(12) as ex: list(ex.map(get, jobs))
    for _, z in choir:
        if os.path.exists(z):
            import zipfile
            zipfile.ZipFile(z).extractall(f'{WORK}/lib/choir'); os.remove(z); open(z + '.ok', 'w').close()


if __name__ == '__main__':
    if len(sys.argv) > 1: WORK = sys.argv[1]
    main()
