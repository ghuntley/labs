"""Queue behaviour with a stand-in renderer: abandoned claims, late joiners, failures and the automatic stop.
python -m unittest test_queue   (needs numpy and soundfile)"""
import contextlib, io, json, os, sys, tempfile, time, unittest
import numpy as np, soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import worker as W, judge as J, drama as M, score as S


def job(i, voice='neo', **k):
    return {'id': f'j{i}', 'voice': voice, 'grp': voice, 'want': 'Hello there.', 'exp': 1, 'cap': 5, 'takes': [{'text': 'Hello there.', 'seed': 1}], 'min': 1, 'max': 1, **k}


class Queue(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.q = q = self.tmp.name
        for d in ('jobs', 'refs', 'status', 'out'): os.makedirs(f'{q}/{d}')
        json.dump({'neo': {'text': 'ref'}, 'tank': {'text': 'ref'}}, open(f'{q}/refs/refs.json', 'w'))
        for v in ('neo', 'tank'): sf.write(f'{q}/refs/{v}.wav', np.zeros(4410), 44100)
        self.calls = []; self.fail = 0
        self.saved = [(o, k, getattr(o, k)) for o, k in ((J, 'WORK'), (J, 'Judge'), (M, 'start'), (M, 'stop'), (M, 'gen'), (M, 'alive'), (W, 'measure'), (S, 'rate'), (W, 'log'), (W, 'nap'), (W.Worker, 'beat'))]
        J.WORK = f'{q}/local'; J.Judge = lambda: None
        M.start = M.stop = lambda *a: None; M.alive = lambda: True
        def gen(text, *a, **opt):
            self.calls.append((text, opt))
            if self.fail: self.fail -= 1; raise RuntimeError('boom')
            return (0.3 * np.sin(np.arange(44100) / 20)).astype(np.float32)
        M.gen = gen
        W.measure = lambda j, x, sr, want: ({'dur': 1.0}, np.zeros(960, np.float32))
        S.rate = lambda job, r, e, ref: r.update(score=1.0, ok=True, why='', fit=0.0)
        W.log = lambda *a: None
        W.nap = lambda s: None; W.Worker.beat = lambda self: None

    def tearDown(self):
        for o, k, v in self.saved: setattr(o, k, v)
        self.tmp.cleanup()

    def phase(self, name, jobs): json.dump(jobs, open(f'{self.q}/jobs/{name}.json', 'w'))
    def claim(self, who, age, **k): json.dump({'t': time.time() - age, **k}, open(f'{self.q}/status/{who}.json', 'w'))
    def final(self, *names): json.dump(list(names), open(f'{self.q}/FINAL', 'w'))

    def test_phases_run_in_order_and_live_claims_are_respected(self):
        self.phase('b01', [job(3)]); self.phase('b00', [job(1), job(2, 'tank')])
        w = W.Worker(self.q, 'me')
        self.assertEqual(w.choose(None)[1]['id'], 'j1')
        self.claim('other', 10, phase='b00', job='j1', grp='neo')
        self.assertEqual(w.choose(None)[1]['id'], 'j2')

    def test_abandoned_claim_is_taken_over(self):
        self.phase('b00', [job(1)])
        w = W.Worker(self.q, 'late')
        self.claim('gone', W.STALE - 30, phase='b00', job='j1', grp='neo')
        self.assertEqual(w.choose(None), (None, None)); self.assertEqual(w.left, 1)
        self.claim('gone', W.STALE + 30, phase='b00', job='j1', grp='neo')
        self.assertEqual(w.choose(None)[1]['id'], 'j1')
        self.claim('gone', 5, phase='stopped')
        self.assertEqual(w.choose(None)[1]['id'], 'j1')

    def test_finishing_the_last_phase_writes_stop(self):
        self.phase('b00', [job(1), job(2)]); self.phase('c00', [job(1, takes=[{'text': '[warmer versus previous] Hello there.', 'seed': 2, 'prev': ['b00', 0]}])])
        w = W.Worker(self.q, 'me')
        self.assertFalse(w.finished())
        self.final('b00', 'c00')
        self.assertEqual(w.run(), 0)
        self.assertTrue(os.path.exists(f'{self.q}/STOP'))
        self.assertIn('previous_takes', self.calls[-1][1])
        self.assertEqual(json.load(open(f'{self.q}/status/me.json'))['phase'], 'stopped')
        meta, takes, _ = W.read(f'{self.q}/out/b00/j1.zip'); self.assertEqual(len(takes), 1)

    def test_no_stop_while_a_listed_phase_is_missing(self):
        self.phase('b00', [job(1)]); self.final('b00', 'c00')
        w = W.Worker(self.q, 'me'); os.makedirs(f'{self.q}/out/b00'); W.save(f'{self.q}/out/b00/j1.zip', {'takes': []})
        w.choose(None); self.assertFalse(w.finished())

    def test_failed_job_is_retried_and_never_saved_empty(self):
        self.phase('b00', [job(1)]); self.final('b00'); self.fail = 1
        w = W.Worker(self.q, 'me')
        real = w.choose
        def choose(last):
            for k, (n, _) in list(w.failed.items()): w.failed[k] = (n, 0)
            return real(last)
        w.choose = choose
        with contextlib.redirect_stderr(io.StringIO()): w.run()
        self.assertEqual(len(W.read(f'{self.q}/out/b00/j1.zip')[1]), 1)


if __name__ == '__main__':
    unittest.main()
