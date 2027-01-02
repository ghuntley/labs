"""Fetch the recordings and sample libraries the builders use into $MXA_WORK.
python sources.py            download whatever is missing
Recordings are pinned in sources.json, all CC0: 'b<id>' from an effects bank, 'f<id>' from FSD50K (Freesound),
'o:<pack>/<file>' from OpenGameArt. A slot entry may name a stretch in seconds: 'f218895@1.2-1.8'."""
import concurrent.futures as cf, functools, hashlib, json, os, subprocess, urllib.request, zipfile
import dsp

HERE = os.path.dirname(os.path.abspath(__file__))
W = dsp.WORK
BANK = 'https://huggingface.co/datasets/Jacob121294/bank-sfx/resolve/{rev}/bank-sfx-v1.zip'
FSD = 'https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/ccf1acaff12f3f4a4c10052dddafbb6d22152c9b/clips/{split}/{id}.wav'
VSCO = ('https://github.com/sgossner/VSCO-2-CE', '52ceb8232052f43e60090dbdccc6eff7d0252ac2')
OGA = 'https://opengameart.org/sites/default/files/'
SF2 = 'https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/MuseScore_General.sf2'


@functools.lru_cache(None)
def manifest(): return json.load(open(os.path.join(HERE, 'sources.json')))


def path(k):
    if k[0] == 'b': return f'{W}/sfxbank/{int(k[1:]):05d}.flac'
    if k[0] == 'f': return f'{W}/fsd/c/{k[1:]}.wav'
    if k[0] == 'o': return f'{W}/oga/{k[2:]}'
    raise KeyError(k)


USED = set()


@functools.lru_cache(maxsize=400)
def _get(k, ch): return dsp.load(path(k), ch)


def get(k, ch=1):
    k, _, span = k.partition('@'); USED.add(k); x = _get(k, ch)
    if not span: return x
    a, b = map(float, span.split('-')); return dsp.cut(x, a, b)


def fetch(url, dst):
    if os.path.exists(dst): return
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    urllib.request.urlretrieve(url, dst + '.part'); os.replace(dst + '.part', dst)


def main():
    m = manifest(); S = m['clips']
    if any(k[0] == 'b' and not os.path.exists(path(k)) for k in S):
        z = f'{W}/sfxbank.zip'; fetch(BANK.format(rev=m['bank_rev']), z); zipfile.ZipFile(z).extractall(f'{W}/sfxbank'); os.remove(z)
    with cf.ThreadPoolExecutor(8) as ex:
        list(ex.map(lambda k: fetch(FSD.format(split=S[k]['split'], id=k[1:]), path(k)), [k for k in S if k[0] == 'f']))
    for name, p in m.get('packs', {}).items():
        d = f'{W}/oga/{name}'
        if os.path.isdir(d): continue
        os.makedirs(f'{W}/oga', exist_ok=True); tmp = d + '.part'; fetch(OGA + p['file'], tmp)
        if hashlib.sha256(open(tmp, 'rb').read()).hexdigest() != p['sha256']: os.remove(tmp); raise SystemExit(f'{name}: download changed')
        if p['file'].endswith('.zip'): zipfile.ZipFile(tmp).extractall(d); os.remove(tmp)
        else: os.makedirs(d); os.replace(tmp, f"{d}/{p['file']}")
    v = f'{W}/vsco'
    if not os.path.isdir(f'{v}/Strings'):
        run = lambda *a: subprocess.run(['git', '-C', v, *a], check=True)
        os.makedirs(v, exist_ok=True); run('init', '-q'); run('remote', 'add', 'origin', VSCO[0])
        run('sparse-checkout', 'set', '--no-cone', '/Brass/', '/Strings/', '/Percussion/', '/VSCO 1 Percussion/', '/Woodwinds/', '/Keys/Upright Piano/', '/Miscellania Raw/', '/LICENSE')
        run('fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', VSCO[1]); run('checkout', '-q', 'FETCH_HEAD')
    fetch(SF2, f'{W}/sf2/msg.sf2')
    print('sources ready')


if __name__ == '__main__':
    main()
