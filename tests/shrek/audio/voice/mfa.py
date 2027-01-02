"""Finer phoneme boundaries from the Montreal Forced Aligner (MIT; English US ARPA model, CC BY 4.0).

track.py places sounds with a recogniser that holds up in shouts and whispers. This second aligner is less
robust but draws sharper boundaries, so track.fuse() takes its boundaries only where the two agree.

  sh mfa.sh        installs it under /tmp/mfa (or $MFA_HOME). Without it, tracks use the recogniser alone.
"""
import json, os, shutil, subprocess, tempfile
import soundfile as sf, soxr

H = os.environ.get('MFA_HOME', '/tmp/mfa')
MODEL = H + '/english_us_arpa.zip'


def ready(): return os.path.exists(H + '/env/bin/mfa') and os.path.exists(MODEL)


def _name(i):
    s = 'q'
    while True:
        s += chr(97 + i % 26); i //= 26
        if not i: return s


def align(items, jobs=4):
    """items: {key: (speaker, audio at 24 kHz, [[phonemes], ...])} -> {key: [[t0, t1], ...]} for every phoneme in order."""
    if not items or not ready(): return {}
    d = tempfile.mkdtemp(prefix='mfa-', dir=H); words, keys = {}, {}
    try:
        for n, (k, (who, a, W)) in enumerate(items.items()):
            os.makedirs(f'{d}/in/{who}', exist_ok=True)
            toks = [words.setdefault(' '.join(P), _name(len(words))) for P in W]
            sf.write(f'{d}/in/{who}/u{n}.wav', soxr.resample(a, 24000, 16000), 16000, subtype='PCM_16')
            open(f'{d}/in/{who}/u{n}.lab', 'w').write(' '.join(toks)); keys[f'u{n}'] = (k, sum(map(len, W)))
        open(f'{d}/dict', 'w').write(''.join(f'{v}\t{p}\n' for p, v in words.items()))
        env = dict(os.environ, PATH=f'{H}/env/bin:' + os.environ['PATH'], MFA_ROOT_DIR=f'{H}/root-mfa')
        r = subprocess.run(['mfa', 'align', f'{d}/in', f'{d}/dict', MODEL, f'{d}/out', '--output_format', 'json', '-j', str(jobs), '-t', f'{d}/tmp',
                            '--clean', '--overwrite', '--no_tokenization', '--beam', '20', '--retry_beam', '80', '--quiet'], env=env, capture_output=True, text=True)
        out = {}
        for root, _, fs in os.walk(f'{d}/out'):
            for f in fs:
                if not f.endswith('.json') or f[:-5] not in keys: continue
                k, n = keys[f[:-5]]
                ph = [[s, e] for s, e, p in json.load(open(f'{root}/{f}'))['tiers']['phones']['entries'] if p not in ('', 'sil', 'sp', 'spn')]
                if len(ph) == n: out[k] = ph
        if not out: print('mfa gave nothing:', (r.stdout + r.stderr)[-600:])
        return out
    finally: shutil.rmtree(d, ignore_errors=True)
