"""Renders queued voice lines with VoxCPM2 through audio.cpp, checks each take
with speech recognition and retakes the ones that come out wrong.

  python render.py QUEUE WORKER WORKERS

QUEUE/jobs/*.json hold lists of {id, text, say, ref, seed, steps, cfg, check}.
Optional: prompt (transcript of ref, for continuation cloning), opts (extra
request options), takes (keep that many takes as <id>_t<k>), alt (other
wordings of the direction for later tries).
Takes land in QUEUE/out/<id>.flac with a <id>.json record beside them.
"""
import difflib, glob, hashlib, io, json, os, re, subprocess, sys, time, urllib.request, zlib

import numpy as np, soundfile as sf
from scipy.signal import resample_poly

Q, ME, N = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
HOME = os.environ.get('VOX_HOME', '/tmp/vox')
PORT = 8123
IDLE = float(os.environ.get('VOX_IDLE', 2400))
THREADS = os.cpu_count() or 4


def alive():
    try: urllib.request.urlopen(f'http://127.0.0.1:{PORT}/health', timeout=2); return True
    except Exception: return False


def halt():
    try:
        pid = int(open(f'{HOME}/server.pid').read())
        if 'audiocpp' in open(f'/proc/{pid}/cmdline').read():
            os.kill(pid, 9)
            for _ in range(20):
                if not alive(): break
                time.sleep(.5)
            time.sleep(1)
    except Exception: pass
    try: os.waitpid(-1, os.WNOHANG)
    except Exception: pass


def start(kind='vox'):
    try: now = open(f'{HOME}/server.kind').read()
    except Exception: now = 'vox'
    if alive():
        if now == kind: return None
        halt()
    if kind == 'qwen':
        g = f'{HOME}/qwend.gguf'
        if not os.path.exists(g):
            subprocess.run(['curl', '-fsSL', '--retry', '5', '-o', g + '.part', 'https://huggingface.co/audio-cpp/audio.cpp-gguf/resolve/main/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf'], check=True)
            os.rename(g + '.part', g)
        cmd = [f'{HOME}/acpp/audiocpp_server', '--model', g, '--family', 'qwen3_tts', '--model-id', 'vox', '--task', 'vdes',
               '--backend', 'cpu', '--threads', str(THREADS), '--port', str(PORT), '--no-ui']
    else:
        cmd = [f'{HOME}/acpp/audiocpp_server', '--model', f'{HOME}/voxcpm2-q8_0.gguf', '--family', 'voxcpm2', '--model-id', 'vox', '--task', 'tts',
               '--backend', 'cpu', '--threads', str(THREADS), '--port', str(PORT), '--no-ui',
               '--session-option', 'voxcpm2.mem_saver=false', '--session-option', 'voxcpm2.prompt_cache_slots=16']
    if 'avx512' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    p = subprocess.Popen(cmd, stdout=open(f'{HOME}/server.log', 'a'), stderr=subprocess.STDOUT)
    open(f'{HOME}/server.pid', 'w').write(str(p.pid)); open(f'{HOME}/server.kind', 'w').write(kind)
    for _ in range(120):
        if alive(): return p
        time.sleep(1)
    raise SystemExit('server did not start')


def local(ref):
    loc = f'{HOME}/refs/{ref}.wav'
    if not os.path.exists(loc):
        os.makedirs(f'{HOME}/refs', exist_ok=True)
        open(loc, 'wb').write(open(f'{Q}/refs/{ref}.wav', 'rb').read())
    return loc


def synth(j, seed, text):
    if j.get('design'):
        start('qwen')
        body = {'model': 'vox', 'response_format': 'wav', 'input': j['say'], 'instruct': j['design'], 'language': 'English', 'seed': seed, 'max_tokens': 400}
        r = urllib.request.Request(f'http://127.0.0.1:{PORT}/v1/audio/speech', json.dumps(body).encode(), {'Content-Type': 'application/json'})
        a, sr = sf.read(io.BytesIO(urllib.request.urlopen(r, timeout=900).read()), dtype='float32')
        return a, sr
    start()
    opts = {'num_inference_steps': str(j.get('steps', 8)), 'guidance_scale': str(j.get('cfg', 2.0)), 'seed': str(seed),
            'max_tokens': str(int(25 + len(j['say']) * 0.16 * 6.25))}
    body = {'model': 'vox', 'input': text, 'seed': seed, 'options': opts}
    if j.get('ref'): body['voice_ref'] = local(j['ref'])
    if j.get('prompt'):
        body['reference_text'] = j['prompt']; opts['ultimate_clone'] = 'true'
    opts.update({k: str(v) for k, v in j.get('opts', {}).items()})
    r = urllib.request.Request(f'http://127.0.0.1:{PORT}/v1/audio/speech', json.dumps(body).encode(), {'Content-Type': 'application/json'})
    a, sr = sf.read(io.BytesIO(urllib.request.urlopen(r, timeout=900).read()), dtype='float32')
    return a, sr


def frames(a, sr):
    h = sr // 100; n = len(a) // h
    return np.sqrt((a[:n * h].reshape(n, h) ** 2).mean(1))


def trim(a, sr):
    h = sr // 100; e = frames(a, sr)
    if not len(e) or e.max() < 1e-3: return a
    on = np.where(e > max(0.003, e.max() * 0.025))[0]
    s, t = max(0, on[0] - 6) * h, min(len(a), (on[-1] + 18) * h)
    return a[s:t]


def longest_gap(a, sr):
    e = frames(a, sr); quiet = e < max(0.003, e.max() * 0.03); best = run = 0
    for q in quiet:
        run = run + 1 if q else 0; best = max(best, run)
    return best / 100


_asr = None
def hear(a, sr):
    global _asr
    if _asr is None:
        from faster_whisper import WhisperModel
        _asr = WhisperModel(os.environ.get('VOX_ASR', 'small.en'), device='cpu', compute_type='int8', cpu_threads=THREADS)
    x = resample_poly(a, 1, sr // 16000) if sr % 16000 == 0 else resample_poly(a, 160, sr // 100)
    z = np.zeros(6000, np.float32)
    x = np.concatenate([z, (x / (np.abs(x).max() + 1e-6) * 0.7).astype(np.float32), z])
    seg, _ = _asr.transcribe(x, beam_size=2, language='en', condition_on_previous_text=False, temperature=0, without_timestamps=True)
    return ' '.join(s.text.strip() for s in seg)


NUM = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TEN = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()
def words(n):
    if n < 20: return NUM[n]
    if n < 100: return TEN[n // 10] + ('' if n % 10 == 0 else ' ' + NUM[n % 10])
    if n < 1000: return NUM[n // 100] + ' hundred' + ('' if n % 100 == 0 else ' ' + words(n % 100))
    if n < 10 ** 6: return words(n // 1000) + ' thousand' + ('' if n % 1000 == 0 else ' ' + words(n % 1000))
    return str(n)


SAME = [(r'\bokay\b', 'ok'), (r'\bgonna\b', 'going to'), (r'\bwanna\b', 'want to'), (r'\bgotta\b', 'got to'), (r'\b(um+|uh+|hm+|oh|ah|ha|haha)\b', ' '),
        (r'\bhonour', 'honor'), (r'\bcentre', 'center'), (r'\bneighbour', 'neighbor'), (r'\bgrey', 'gray'), (r'\barmour', 'armor'), (r'is(e|ed|ing|ation)\b', r'iz\1')]


def norm(s):
    s = s.lower().replace('%', ' percent').replace('&', ' and ')
    s = re.sub(r'\[[^\]]*\]', ' ', s)
    s = re.sub(r'\$(\d+)', r'\1 dollars', s)
    s = re.sub(r'(\d),(\d)', r'\1\2', s)
    s = re.sub(r'\b([a-z])\.(?=[a-z]\.)', r'\1', s)
    s = re.sub(r'\d+', lambda m: ' ' + words(int(m.group())) + ' ', s)
    s = re.sub(r"[^a-z' ]", ' ', s)
    for a, b in SAME: s = re.sub(a, b, s)
    return re.sub(r'[^a-z]', '', s)


def score(j, a, sr, heard):
    got = norm(heard)
    sm = max((difflib.SequenceMatcher(None, norm(w), got, autojunk=False) for w in [j['say']] + j.get('also', [])), key=lambda m: m.ratio())
    sim = sm.ratio()
    # a dropped or invented phrase costs more than a misspelt name
    worst = max([max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in sm.get_opcodes() if op != 'equal'] or [0])
    dur = len(a) / sr; n = len(j['say']); rate = n / max(0.1, dur)
    pen = 0.1 if worst > 14 else 0
    if n >= 25 and not (7 < rate < 25): pen += 0.3
    if n < 25 and dur > 1.6 + n * 0.14: pen += 0.4
    if longest_gap(a, sr) > 1.8: pen += 0.15
    return sim - pen


def need(j): return j.get('need', 0.88 if len(j['say']) > 30 else 0.8 if len(j['say']) > 14 else 0.55)


def pitch(a, sr):
    import parselmouth
    try:
        p = parselmouth.Sound(a.astype(np.float64), sr).to_pitch(pitch_floor=60, pitch_ceiling=600).selected_array['frequency']; p = p[p > 0]
        vf = round(len(p) / max(1, len(a) / sr * 80), 2)
        if len(p) < 6: return {'f0': 0, 'rng': 0, 'vf': vf}
        return {'f0': round(float(np.median(p))), 'rng': round(float(12 * np.log2(np.percentile(p, 90) / np.percentile(p, 10))), 1), 'vf': vf}
    except Exception: return {'f0': 0, 'rng': 0, 'vf': 0}


def save(i, rec, a, sr):
    rec = dict(rec, **pitch(a, sr), lvl=round(float(20 * np.log10(np.sqrt((a ** 2).mean()) + 1e-9)), 1))
    buf = io.BytesIO()
    sf.write(buf, resample_poly(a, 1, 2) if sr == 48000 else a, sr // 2 if sr == 48000 else sr, format='FLAC', subtype='PCM_16')
    open(f'{Q}/out/{i}.flac', 'wb').write(buf.getvalue())
    open(f'{Q}/out/{i}.json', 'w').write(json.dumps(dict(rec, id=i, dur=round(len(a) / sr, 2))))


def one(j, k):
    seed = j.get('seed', 1) + k * 101
    alt = [j['text']] + j.get('alt', [])
    text = alt[min(k, len(alt) - 1)] if j.get('alt') else j['text']
    a, sr = synth(j, seed, text); a = trim(a, sr)
    if j.get('check', True): heard = hear(a, sr); sc = score(j, a, sr, heard)
    else:
        heard, dur, n = '', len(a) / sr, len(j['say'])
        sc = 1.0 if n / 30 < dur < 2 + n / 6 else 0.5
    return sc, a, sr, heard, seed


def take(j):
    if j.get('takes'):
        for k in range(j['takes']):
            i = f"{j['id']}_t{k}"
            if os.path.exists(f'{Q}/out/{i}.json'): continue
            best = one(j, k if j.get('once') else k * 3)
            if best[0] < need(j) and not j.get('once'): best = max(best, one(j, k * 3 + 1), key=lambda b: b[0])
            sc, a, sr, heard, seed = best
            save(i, {'score': round(sc, 3), 'heard': heard, 'seed': seed, 'tries': 1}, a, sr)
        open(f"{Q}/out/{j['id']}.json", 'w').write(json.dumps({'id': j['id'], 'takes': j['takes']}))
        return
    best, tries, least = None, j.get('tries', 3), j.get('best', 1)
    lo, hi = j.get('f0', [0, 9999])
    def rank(t):
        if least == 1 and 'f0' not in j: return t[0]
        p = pitch(t[1], t[2]); off = 0 if (lo <= p['f0'] <= hi or ('f0' not in j and not p['f0'])) and p['vf'] >= .2 else 1
        return (t[0] >= need(j)) * 2 - off + min(t[0], .97) + min(p['rng'], 12) * .01
    for k in range(max(tries, least)):
        t = one(j, k); r = rank(t)
        if best is None or r > best[0]: best = (r, t)
        if k + 1 >= least and (best[0] >= 2 if least > 1 or 'f0' in j else best[0] >= need(j)): break
    sc, a, sr, heard, seed = best[1]
    save(j['id'], {'score': round(sc, 3), 'heard': heard, 'seed': seed, 'tries': k + 1}, a, sr)


def pending():
    done = {f[:-5] for f in os.listdir(f'{Q}/out') if f.endswith('.json')}
    mine, rest = [], []
    for f in sorted(glob.glob(f'{Q}/jobs/*.json')):
        try: jobs = json.load(open(f))
        except Exception: continue
        for j in jobs:
            if j['id'] in done: continue
            (mine if zlib.crc32(j.get('group', j['id']).encode()) % N == ME else rest).append(j)
    return mine, rest


def version():
    try: return hashlib.sha1(open(f'{Q}/render.py', 'rb').read()).hexdigest()
    except Exception: return ''


def main():
    me = hashlib.sha1(open(os.path.abspath(__file__), 'rb').read()).hexdigest()
    idle = time.time(); n = 0
    open(f'{Q}/status/{ME}', 'w').write(f'0 {time.time():.0f}')
    while not os.path.exists(f'{Q}/STOP'):
        v = version()
        if v and v != me and os.environ.get('VOX_RELOAD'):
            src = open(f'{Q}/render.py').read(); compile(src, 'render.py', 'exec')
            open(f'{HOME}/render.py', 'w').write(src)
            os.execv(sys.executable, [sys.executable, '-u', f'{HOME}/render.py', *sys.argv[1:]])
        mine, rest = pending()
        if not mine and len(rest) > 3:
            # help out from the far end of someone else's share
            rest = rest[::-1]; off = (ME * 5) % len(rest); mine = rest[off:off + 2]
        if not mine:
            if time.time() - idle > IDLE: break
            time.sleep(10); continue
        for j in mine[:2]:
            if os.path.exists(f"{Q}/out/{j['id']}.json"): continue
            try: take(j)
            except Exception as e:
                print('fail', j['id'], e, getattr(e, 'read', lambda: b'')()[:300], flush=True)
                time.sleep(2)
                try: take(dict(j, seed=j.get('seed', 1) + 7, tries=1))
                except Exception as e2: open(f"{Q}/out/{j['id']}.json", 'w').write(json.dumps({'id': j['id'], 'score': 0, 'error': str(e2)}))
            n += 1
            if n % 4 == 0: open(f'{Q}/status/{ME}', 'w').write(f'{n} {time.time():.0f}')
        idle = time.time()
    halt()


main()
