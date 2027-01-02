"""Forced alignment of every voiced line to its text (wav2vec2 CTC through torchaudio).
Caches one JSON per line in $ACT_WORK/align; lips.py turns those into viseme tracks.

  python align.py [part parts]      needs torch, torchaudio, num2words, numpy and ffmpeg
"""
import json, os, re, subprocess, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/blindsight'))
WORK = os.environ.get('ACT_WORK', '/tmp/act/work')
LINES = os.path.join(HERE, '../voice/lines.jsonl')


def lines():
    return [json.loads(l) for l in open(LINES)]


def pcm(l, packs={}):
    f = l['file']
    if f not in packs: packs[f] = open(os.path.join(GAME, f), 'rb').read()
    b = packs[f][l['byteOffset']:l['byteOffset'] + l['byteLength']]
    r = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', 'pipe:0', '-f', 'f32le', '-ac', '1', '-ar', '16000', 'pipe:1'], input=b, capture_output=True)
    return np.frombuffer(r.stdout, np.float32).copy()


def words(text):
    """[(word, punctuation after it)]"""
    text = re.sub(r'\{.*?\}', ' ', text).replace('’', "'").replace('—', ', ').replace('–', ', ').replace('-', ' ')
    if re.search(r'\d', text):
        from num2words import num2words
        text = re.sub(r'\d+', lambda m: ' ' + num2words(int(m.group()[:6])).replace('-', ' ') + ' ', text)
    out = []
    for tok in text.lower().split():
        w = re.sub(r"[^a-z']", '', tok).strip("'")
        p = ''.join(c for c in tok if c in '.,?!;:')
        if w: out.append([w, p])
        elif out: out[-1][1] += p
    return out


class Aligner:
    def __init__(self, threads=2):
        import torch, torchaudio
        torch.set_num_threads(threads)
        b = torchaudio.pipelines.WAV2VEC2_ASR_BASE_960H
        self.t, self.F, self.model = torch, torchaudio.functional, b.get_model().eval()
        self.lab = {c: i for i, c in enumerate(b.get_labels())}

    def __call__(self, a, ws):
        toks, ref = [], []
        for wi, (w, _) in enumerate(ws):
            for ci, ch in enumerate(w.upper()):
                if ch in self.lab: toks.append(self.lab[ch]); ref.append((wi, ci))
            toks.append(self.lab['|']); ref.append(None)
        if not toks: return []
        x = a / (np.abs(a).max() + 1e-6)
        x = (x - x.mean()) / (x.std() + 1e-7)
        with self.t.inference_mode():
            em, _ = self.model(self.t.from_numpy(x.astype(np.float32))[None]); em = self.t.log_softmax(em, -1)
        if em.shape[1] < len(toks) * 1.1: return []
        al, sc = self.F.forced_align(em, self.t.tensor([toks], dtype=self.t.int32), blank=0)
        spans = self.F.merge_tokens(al[0], sc[0].exp()); r = len(a) / 16000 / em.shape[1]
        out = [[] for _ in ws]
        for i, sp in enumerate(spans):
            if ref[i]: out[ref[i][0]].append([round(sp.start * r, 3), round(sp.end * r, 3), ref[i][1], round(float(sp.score), 2)])
        return out


def main():
    part, parts = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (0, 1)
    d = f'{WORK}/align'; os.makedirs(d, exist_ok=True); al = None
    todo = sorted(lines(), key=lambda l: l['body'] == 'siri')
    for i, l in enumerate(todo):
        f = f'{d}/{l["chapter"]}-{l["id"]}.json'
        if i % parts != part or os.path.exists(f): continue
        al = al or Aligner(max(1, 4 // parts))
        ws = words(l['say'])
        try: sp = al(pcm(l), ws)
        except Exception as e: print('FAIL', l['id'], e, flush=True); sp = []
        json.dump({'w': ws, 's': sp}, open(f + '.tmp', 'w')); os.replace(f + '.tmp', f)
        if i % 25 == part: print(i, len(todo), flush=True)
    print('DONE', flush=True)


if __name__ == '__main__': main()
