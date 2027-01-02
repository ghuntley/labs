#!/usr/bin/env python3
"""Fetches the freely licensed instrument samples the score is played on, into $SND (/tmp/snd).
VSCO 2 Community Edition and VCSL by Versilian Studios (CC0), FreePats banks (CC0) and MuldjordKit (CC BY 4.0)."""
import os, shutil, subprocess, tarfile, urllib.parse
from concurrent.futures import ThreadPoolExecutor

D = os.environ.get('SND', '/tmp/snd')
LIBS = {
    'vsco': ('VSCO-2-CE', 'SFZ', '6dd651d55dde97fd4028699be9d4481f26917891', ['Brass/F Horn', 'Brass/Tenor Trombone', 'Brass/Trumpet', 'Brass/Tuba', 'Brass/OldTrombone/Fall', 'Strings', 'Woodwinds', 'Percussion',
             'VSCO 1 Percussion/varMetal/Gong', 'VSCO 1 Percussion/drums/other/ethnic/giant', 'VSCO 1 Percussion/varWood']),
    'vcsl': ('VCSL', 'sfz', '1c8769679c4bda22cd7d8f493dc4c248623b1ceb', [
        *['Aerophones/Edge-blown Aerophones/' + x for x in ('Baroque Alto Recorder', 'Baroque Tenor Recorder', 'Baroque Soprano Recorder', 'Pipe Organ', 'Ocarina, Typical')],
        'Aerophones/Free Aerophones/Harmonica-Hohner-Super64', 'Aerophones/Reed Aerophones/Tenor Saxophone', 'Chordophones/Composite Chordophones',
        'Chordophones/Zithers/Dan Tranh', 'Chordophones/Zithers/Harpsichord, Flemish', 'Electrophones/TX81Z/FM Piano', 'Idiophones/Friction Idiophones',
        'Idiophones/Plucked Idiophones/Kalimba, Kenya', 'Idiophones/Struck Idiophones',
        *['Membranophones/Struck Membranophones/' + x for x in ('Bass Drum 2', 'Bongos', 'Conga', 'Frame Drum', 'Snare Drum, Modern 1', 'Snare Drum, Rope Tension', 'Timpani 1', 'Tom 1', 'Tom 2')]]),
}
G, F = 'https://github.com/freepats', 'https://freepats.zenvoid.org'
BANKS = {
    'bass': G + '/electric-bass-YR/releases/download/2019-09-30/FingerBassYR-SFZ+FLAC-20190930.7z',
    'egtr': G + '/electric-guitar-FSBS-clean/releases/download/2026-08-07/EGuitarFSBS-clean-bridge-small-SFZ+FLAC-20260807.7z',
    'dist': G + '/electric-guitar-FSBS-dist1/releases/download/2022-09-11/EGuitarFSBS-dist1-SFZ+FLAC-20220911.7z',
    'pipes': G + '/bagpipe/releases/download/2026-08-06/Bagpipe-small-SFZ+FLAC-20260806.7z',
    'jaw': F + '/Ethnic/JawHarp/JawHarp-SFZ-20200606.tar.bz2',
    'nylon': F + '/Guitar/SpanishClassicalGuitar/SpanishClassicalGuitar-SFZ+FLAC-20190618.7z',
    'uke': G + '/ukulele1/releases/download/2026-08-11/Ukulele-SFZ+FLAC-20260811.7z',
    'accordion': G + '/button-accordion-HN/releases/download/2024-03-29/ButtonAccordionHN-SFZ+FLAC-20240329.7z',
    'organ': F + '/Organ/DrawbarOrganEmulation/DrawbarOrganEmulation-SFZ-20190712.tar.xz',
    'kit': G + '/muldjordkit/releases/download/2020-10-18/MuldjordKit-SFZ+FLAC-20201018.7z',
    'world': G + '/world-percussion/releases/download/2020-09-05/WorldPercussion-SFZ+FLAC-20200905.7z',
    'piano': F + '/Piano/UprightPianoKW/UprightPianoKW-SFZ+FLAC-20220221.7z',
    'sax': F + '/Reed/TenorSaxophone/TenorSaxophone-SFZ+FLAC-20200717.tar.gz',
}


def curl(url, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(['curl', '-fsSL', '--retry', '5', '-o', path + '.part', url], check=True); os.replace(path + '.part', path)


def lib(name):
    repo, branch, rev, want = LIBS[name]; d = f'{D}/{name}'
    if not os.path.isdir(d + '/.git'): subprocess.run(['git', 'clone', '-q', '--filter=blob:none', '--no-checkout', '-b', branch, f'https://github.com/sgossner/{repo}', d], check=True)
    files = subprocess.run(['git', '-C', d, '-c', 'core.quotepath=off', 'ls-tree', '-r', '--name-only', rev], capture_output=True, text=True, check=True).stdout.splitlines()
    todo = [f for f in files if (f.endswith('.sfz') or f in ('LICENSE', 'README.md') or any(f.startswith(w + '/') for w in want)) and not os.path.exists(f'{d}/{f}')]
    with ThreadPoolExecutor(12) as ex: list(ex.map(lambda f: curl(f'https://raw.githubusercontent.com/sgossner/{repo}/{rev}/{urllib.parse.quote(f)}', f'{d}/{f}'), todo))
    print(name, len(todo), 'fetched', flush=True)


def unzip7(a, d):
    z = shutil.which('7zz') or shutil.which('7z') or shutil.which('7za')
    if not z:
        z = D + '/7zz'
        if not os.path.exists(z):
            curl('https://github.com/ip7z/7zip/releases/download/26.07/7z2607-linux-x64.tar.xz', D + '/7z.tar.xz')
            with tarfile.open(D + '/7z.tar.xz') as t: t.extract('7zz', D)
    subprocess.run([z, 'x', '-y', '-o' + d, a], check=True, stdout=subprocess.DEVNULL)


def bank(name):
    d = f'{D}/fp/{name}'
    if os.path.exists(d + '/.ok'): return
    os.makedirs(d, exist_ok=True); a = f'{d}.{BANKS[name].rsplit("/", 1)[1]}'; curl(BANKS[name], a)
    if a.endswith('.7z'): unzip7(a, d)
    else:
        with tarfile.open(a) as t: t.extractall(d)
    os.remove(a); open(d + '/.ok', 'w').close(); print(name, flush=True)


if __name__ == '__main__':
    for n in LIBS: lib(n)
    for n in BANKS: bank(n)
    print('samples ready in', D)
