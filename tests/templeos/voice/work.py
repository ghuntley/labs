"""Renders queued singing and speech jobs through audio.cpp and checks each take.

  python work.py QUEUE WORKER WORKERS

QUEUE/jobs/*.json hold lists of jobs. Results land in QUEUE/out/<id>.flac with <id>.json.
  kind 'sing':  {id, ref, seg, text, steps, cfg, seed, control, tries, need}
  kind 'words': {id, ref, prompt, words, say, lead, tail, seed, steps}
  kind 'say':   {id, ref, text, say, seed, steps, prompt, tries, need, maxt}
"""
import difflib, glob, hashlib, io, json, os, re, shutil, subprocess, sys, time, urllib.request, zlib
import numpy as np, soundfile as sf, parselmouth
from scipy.signal import resample_poly

Q, ME, N = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
HOME = os.environ.get('VOX_HOME', '/tmp/vox')
PORT = 8123
IDLE = float(os.environ.get('VOX_IDLE', 900))
THREADS = os.cpu_count() or 4
SR = 24000
IMPL = ['--backend-impl', 'optimized_v1'] if 'avx512' in open('/proc/cpuinfo').read() else []
HF = 'https://huggingface.co/'
MODELS = {
    'vox': ('voxcpm2-q8_0.gguf', 'audio-cpp/audio.cpp-gguf/resolve/main/VoxCPM2-GGUF/voxcpm2-q8_0.gguf'),
    'qwen': ('qwend.gguf', 'audio-cpp/audio.cpp-gguf/resolve/main/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf'),
    'sing': ('soulx.gguf', 'audio-cpp/SoulX-Singer-GGUF/resolve/main/SoulX-Singer-GGUF/soulx-singer-q8_0.gguf'),
}
TMP = f'{HOME}/tmp'; os.makedirs(TMP, exist_ok=True); os.makedirs(f'{HOME}/refs2', exist_ok=True)


def model(k):
    f, u = MODELS[k]; p = f'{HOME}/{f}'
    if not os.path.exists(p):
        subprocess.run(['curl', '-fsSL', '--retry', '5', '-o', p + '.part', HF + u], check=True); os.rename(p + '.part', p)
    return p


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
    except Exception: now = ''
    if alive():
        if now == kind: return
        halt()
    cmd = [f'{HOME}/acpp/audiocpp_server', '--model', model(kind), '--model-id', 'vox', '--backend', 'cpu', '--threads', str(THREADS), '--port', str(PORT), '--no-ui'] + IMPL
    if kind == 'qwen': cmd += ['--family', 'qwen3_tts', '--task', 'vdes']
    else: cmd += ['--family', 'voxcpm2', '--task', 'tts', '--session-option', 'voxcpm2.mem_saver=false', '--session-option', 'voxcpm2.prompt_cache_slots=8']
    p = subprocess.Popen(cmd, stdout=open(f'{HOME}/server.log', 'a'), stderr=subprocess.STDOUT)
    open(f'{HOME}/server.pid', 'w').write(str(p.pid)); open(f'{HOME}/server.kind', 'w').write(kind)
    for _ in range(180):
        if alive(): return
        time.sleep(1)
    raise SystemExit('server did not start')


def local(ref, ext='wav'):
    loc = f'{HOME}/refs2/{ref}.{ext}'
    if not os.path.exists(loc): shutil.copyfile(f'{Q}/refs/{ref}.{ext}', loc)
    return loc


def speak(j, text, seed, maxt):
    if j.get('design'):
        start('qwen')
        body = {'model': 'vox', 'response_format': 'wav', 'input': text, 'instruct': j['design'], 'language': 'English', 'seed': seed, 'max_tokens': 400}
    else:
        start()
        o = {'num_inference_steps': str(j.get('steps', 8)), 'guidance_scale': str(j.get('cfg', 2.0)), 'seed': str(seed), 'max_tokens': str(maxt)}
        body = {'model': 'vox', 'input': text, 'seed': seed, 'options': o}
        if j.get('ref'): body['voice_ref'] = local(j['ref'])
        if j.get('prompt'): body['reference_text'] = j['prompt']; o['ultimate_clone'] = 'true'
    r = urllib.request.Request(f'http://127.0.0.1:{PORT}/v1/audio/speech', json.dumps(body).encode(), {'Content-Type': 'application/json'})
    a, sr = sf.read(io.BytesIO(urllib.request.urlopen(r, timeout=900).read()), dtype='float32')
    return resample_poly(a, 1, 2).astype(np.float32) if sr == 48000 else a


def cli(*args):
    r = subprocess.run([f'{HOME}/acpp/audiocpp_cli', '--backend', 'cpu', '--threads', str(THREADS), *IMPL, *args], capture_output=True, text=True, timeout=1800)
    if r.returncode: raise RuntimeError((r.stdout[-300:] + r.stderr[-600:]).strip())


_asr = None
def asr():
    global _asr
    if _asr is None:
        from faster_whisper import WhisperModel
        _asr = WhisperModel(os.environ.get('VOX_ASR', 'small.en'), device='cpu', compute_type='int8', cpu_threads=THREADS)
    return _asr


def prep(a):
    x = resample_poly(a, 2, 3); z = np.zeros(6000, np.float32)
    return np.concatenate([z, (x / (np.abs(x).max() + 1e-6) * .7).astype(np.float32), z])


def hear(a, most=None):
    kw = {'max_new_tokens': most} if most else {}
    seg, _ = asr().transcribe(prep(a), beam_size=2, language='en', condition_on_previous_text=False, temperature=0, without_timestamps=True, **kw)
    return ' '.join(s.text.strip() for s in seg)


NUM = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TEN = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()
def spell(n):
    if n < 20: return NUM[n]
    if n < 100: return TEN[n // 10] + ('' if n % 10 == 0 else NUM[n % 10])
    if n < 1000: return NUM[n // 100] + 'hundred' + ('' if n % 100 == 0 else spell(n % 100))
    return spell(n // 1000) + 'thousand' + ('' if n % 1000 == 0 else spell(n % 1000))


def norm(s):
    s = re.sub(r'\d+', lambda m: spell(min(99999, int(m.group()))), s.lower())
    s = re.sub(r'our\b', 'or', s); s = re.sub(r'our', 'or', s)
    return re.sub('[^a-z]', '', s)


def sim(a, b): return difflib.SequenceMatcher(None, norm(a), norm(b), autojunk=False).ratio()


def frames(a):
    h = SR // 100; n = len(a) // h
    return np.sqrt((a[:n * h].reshape(n, h) ** 2).mean(1)) if n else np.zeros(1)


def trim(a, pre=4, post=10):
    h = SR // 100; e = frames(a)
    on = np.where(e > max(.002, e.max() * .025))[0]
    if not len(on): return a
    return a[max(0, on[0] - pre) * h:min(len(a), (on[-1] + post) * h)]


hz = lambda m: 440 * 2 ** ((np.asarray(m, float) - 69) / 12)
midi = lambda f: 69 + 12 * np.log2(np.maximum(f, 1) / 440)


def f0(a, lo=65, hi=1100):
    p = parselmouth.Sound(a.astype(np.float64), SR).to_pitch_ac(time_step=.01, pitch_floor=lo, pitch_ceiling=hi, octave_jump_cost=.5)
    n = int(len(a) / SR * 50); xs = p.xs(); v = p.selected_array['frequency']
    return v[np.clip(np.searchsorted(xs, np.arange(n) / 50 + .01), 0, len(xs) - 1)]


def medf0(a):
    try:
        f = f0(a, 60, 400); f = f[f > 0]
        return round(float(np.median(f))) if len(f) > 3 else 0
    except Exception: return 0


def save(i, rec, a):
    buf = io.BytesIO(); sf.write(buf, np.clip(a, -1, 1), SR, format='FLAC', subtype='PCM_16')
    open(f'{Q}/out/{i}.flac', 'wb').write(buf.getvalue())
    open(f'{Q}/out/{i}.json', 'w').write(json.dumps(dict(rec, id=i, dur=round(len(a) / SR, 2))))


# ------------------------------------------------------------------ singing
def tune(a, seg):
    ds = [float(x) for x in seg['duration'].split()]; ps = [int(x) for x in seg['note_pitch'].split()]
    lo, hi = min(p for p in ps if p), max(p for p in ps if p)
    f = f0(a, max(60, float(hz(lo - 8))), min(1400, float(hz(hi + 8))))
    at = 0; hit = tot = vo = 0; errs = []
    for d, p in zip(ds, ps):
        if p:
            i = int((at + d * .25) * 50); j = max(i + 1, int((at + d * .85) * 50))
            s = f[i:j]; tot += len(s); v = s[s > 0]; vo += len(v)
            if len(v): e = np.abs(midi(v) - p); hit += int((e < 1).sum()); errs.append(float(np.median(e)))
        at += d
    return {'hit': round(hit / max(1, tot), 3), 'vo': round(vo / max(1, tot), 3), 'err': round(float(np.median(errs)) if errs else 9, 2)}


def rank(r, text):
    w = 1.0 if len(norm(text)) > 8 else .4
    return w * r['sim'] + .6 * r['hit'] + .3 * r['vo']


def sing(j):
    halt()
    tf, wf = f'{TMP}/t.json', f'{TMP}/o.wav'; json.dump([j['seg']], open(tf, 'w'))
    best = None; t0 = time.time()
    for k in range(j.get('tries', 1)):
        seed = j.get('seed', 1) + k * 101
        cli('--task', 'gen', '--family', 'soulx_singer', '--model', model('sing'), '--voice-ref', local(j['ref']),
            '--request-option', f"reference_metadata_file={local(j['ref'], 'json')}", '--request-option', f'target_metadata_file={tf}',
            '--request-option', f"control={j.get('control', 'score')}", '--request-option', f"num_steps={j.get('steps', 16)}",
            '--request-option', f"guidance_scale={j.get('cfg', 3)}", '--request-option', f'seed={seed}', '--out', wf)
        a, _ = sf.read(wf, dtype='float32')
        h = hear(a, 20 + len(j['text']) // 2)
        r = dict(tune(a, j['seg']), sim=round(sim(j['text'], h), 3), heard=h, seed=seed)
        r['q'] = round(rank(r, j['text']), 3)
        if best is None or r['q'] > best[0]['q']: best = (r, a)
        if k + 1 >= j.get('least', 1) and r['sim'] >= j.get('need', .8) and r['hit'] >= j.get('needhit', .55): break
    save(j['id'], dict(best[0], tries=k + 1, secs=round(time.time() - t0)), best[1])


# ------------------------------------------------------------------ speech
def say(j):
    best = None
    for k in range(j.get('tries', 1)):
        seed = j.get('seed', 1) + k * 101
        a = trim(speak(j, j['text'], seed, j.get('maxt', int(25 + len(j['say']) * 1.0))), 6, 18)
        h = hear(a, 20 + len(j['say']))
        r = {'sim': round(sim(j['say'], h), 3), 'heard': h, 'seed': seed, 'f0': medf0(a)}
        if best is None or r['sim'] > best[0]['sim']: best = (r, a)
        if r['sim'] >= j.get('need', .85): break
    save(j['id'], best[0], best[1])


def words(j):
    """A list of words read in one breath. words.py splits and checks them."""
    W = j['words']; S = j.get('say', W)
    lead, tail = j.get('lead', 'Listen'), j.get('tail', 'amen')
    text = j.get('dir', '') + lead + ': ' + ', '.join(S) + ', ' + tail + '.'
    seed = j.get('seed', 1)
    a = speak(j, text, seed, int(30 + len(text) * .9))
    save(j['id'], {'raw': [lead] + S + [tail], 'list': W, 'seed': seed}, a)


KIND = {'sing': sing, 'words': words, 'say': say}


def pending():
    done = {f[:-5] for f in os.listdir(f'{Q}/out') if f.endswith('.json')}
    mine, rest = [], []
    for f in sorted(glob.glob(f'{Q}/jobs/*.json')):
        try: jobs = json.load(open(f))
        except Exception: continue
        for j in jobs:
            if j['id'] in done: continue
            own = j.get('own', zlib.crc32(j.get('group', j['id']).encode()) % N)
            (mine if own == ME else rest).append(j)
    return mine, rest


def version():
    try: return hashlib.sha1(open(f'{Q}/work.py', 'rb').read()).hexdigest()
    except Exception: return ''


def main():
    me = hashlib.sha1(open(os.path.abspath(__file__), 'rb').read()).hexdigest()
    idle = time.time(); n = 0
    open(f'{Q}/status/{ME}', 'w').write(f'0 {time.time():.0f}')
    while not os.path.exists(f'{Q}/STOP') and not os.path.exists(f'{Q}/STOP{ME}'):
        v = version()
        if v and v != me and os.environ.get('VOX_RELOAD'):
            src = open(f'{Q}/work.py').read(); compile(src, 'work.py', 'exec')
            open(f'{HOME}/work.py', 'w').write(src)
            os.execv(sys.executable, [sys.executable, '-u', f'{HOME}/work.py', *sys.argv[1:]])
        mine, rest = pending()
        if not mine and len(rest) > 2:
            rest = [j for j in rest[::-1] if 'own' not in j]
            if rest: off = (ME * 3) % len(rest); mine = rest[off:off + 1]
        if not mine:
            if time.time() - idle > IDLE: break
            time.sleep(8); continue
        j = mine[0]
        try: KIND[j['kind']](j)
        except Exception as e:
            print('fail', j['id'], e, getattr(e, 'read', lambda: b'')()[:300], flush=True)
            time.sleep(2)
            try: KIND[j['kind']](dict(j, seed=j.get('seed', 1) + 7))
            except Exception as e2: open(f"{Q}/out/{j['id']}.json", 'w').write(json.dumps({'id': j['id'], 'error': str(e2)[:500]}))
        n += 1
        open(f'{Q}/status/{ME}', 'w').write(f'{n} {time.time():.0f}')
        idle = time.time()
    halt()


main()
