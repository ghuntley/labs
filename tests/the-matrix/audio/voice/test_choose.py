"""Take selection: transcript comparison, majority hearings and the faults that lose to a clean retake.
python -m unittest test_choose   (needs the packages from setup.sh, no models)"""
import json, os, sys, tempfile, unittest
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import choose as C, director as D, hear as H, score as S, text as T, worker as W

REF = json.load(open(os.path.join(C.HERE, 'voices/cast.json')))['neo']


def make(text, heard, emo='calm', **k):
    job = D.job({'ch': 'test', 'id': 'a.1', 'who': 'neo', 'text': text, 'emo': emo, 'int': 0.6, 'dir': 'Plainly.'})
    wer, cer, lost = T.errors(job['want'], heard)
    t = {'dur': job['exp'], 'asr': heard, 'wer': wer, 'cer': cer, 'lost': lost, 'mos': 4.2, 'attr': dict(REF['attr']), 'f0': REF['f0'], 'f0sd': 2.0,
         'voiced': 0.7, 'pause': 0.2, 'tail': 0.2, 'i': 0, **k}
    e = np.concatenate([np.asarray(REF['spk'], np.float32), np.zeros(768, np.float32)])
    return job, t, e


def verdict(job, t, e):
    S.rate(job, t, e, REF); C.strict(job, t, REF)
    return t['why']


class Words(unittest.TestCase):
    def test_sound_alikes_match(self):
        for a, b in [('It is 1999.', "It's nineteen ninety-nine."), ('Mister Smith.', 'Mr. Smith'), ('Your other left!', "You're other left."),
                     ("Cypher's ahead.", "Cipher's ahead."), ("I've found him!", 'I found him.'), ('Yup.', 'Yep.'), ('Charge is live.', 'Charges live.')]:
            self.assertEqual(T.errors(a, b)[1], 0, (a, b))

    def test_meaning_changes(self):
        for a, b in [('Punctuality, or unemployment.', 'Punctuality or employment.'), ('I can not stay.', "I can stay."), ('Tank, get us out.', 'Hank, get us out.')]:
            self.assertTrue(C.flips(a, b), (a, b))
        self.assertFalse(C.flips('It disturbs your signal.', 'It disturbs your signals.'))


class Selection(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.saved = H.CACHE, H.whisper, H.alone, H.together, H.parakeet
        H.CACHE = os.path.join(self.tmp.name, 'cache.json')

    def tearDown(self):
        H.CACHE, H.whisper, H.alone, H.together, H.parakeet = self.saved
        self.tmp.cleanup()

    def row(self, job, t, e, x=None):
        f = os.path.join(self.tmp.name, 'x.zip')
        W.save(f, {'takes': [{}]}, [np.zeros(44100, np.float32) if x is None else x], [e])
        return ('b00', 0, t, e, job, f)

    def hear(self, job, t, e, second, third):
        H.whisper = lambda: True; H.together = lambda xs: [second] * len(xs); H.alone = lambda x: second; H.parakeet = lambda x: third
        H.hear([self.row(job, t, e)])

    def test_clean_take_passes(self):
        self.assertEqual(verdict(*make('Which door?', 'Which door?')), '')

    def test_majority_overrules_one_bad_hearing(self):
        job, t, e = make('Which door?', 'Which floor?')
        self.hear(job, t, e, 'Which door?', 'Which door?')
        self.assertEqual((t['asr'], t['cer'], t['doubt']), ('Which door?', 0, 0.33))
        self.assertEqual(verdict(job, t, e), '')
        clean = make('Which door?', 'Which door?', doubt=0.0); verdict(*clean)
        self.assertGreater(clean[1]['score'], t['score'])

    def test_majority_rejects_a_wrong_word(self):
        job, t, e = make('Which door?', 'Which door?')
        self.hear(job, t, e, 'Which floor?', 'Which floor?')
        self.assertIn('words', verdict(job, t, e))

    def test_clipped_last_word(self):
        line = 'The same cold food on this ship every single morning.'
        self.assertIn('words', verdict(*make(line, line.replace('morning.', 'mo'), doubt=0.67)))

    def test_abrupt_ending(self):
        job, t, e = make('Which door is it?', 'Which door is it?')
        x = (0.3 * np.sin(np.arange(44100) / 20)).astype(np.float32)
        H.endings([self.row(job, t, e, x)])
        self.assertIn('cutoff', verdict(job, t, e))

    def test_only_a_clear_improvement_replaces_a_shipped_take(self):
        job = make('Which door is it?', 'Which door is it?', 'sad')[0]
        old = {'ok': True, 'cer': 0, 'doubt': 0, 'score': 3.0, 'mos': 3.8, 'cent': 0.7, 'feel': -0.5, 'q': 0.0, 'attr': {}, 'asr': ''}
        win = lambda **k: C.better({**old, **k}, old, job)
        self.assertTrue(win(score=4.5, feel=0.8))
        self.assertFalse(win(score=3.5, feel=-0.2))             # too close to call
        self.assertFalse(win(score=4.5))                        # nothing audible improved
        self.assertFalse(win(score=5.0, mos=4.4, feel=-1.5))    # cleaner but flatter
        self.assertFalse(win(score=5.0, feel=1.0, mos=3.0))
        self.assertFalse(win(score=5.0, feel=1.0, doubt=0.33))
        self.assertFalse(win(score=5.0, feel=1.0, ok=False))


if __name__ == '__main__':
    unittest.main()
