"""Checks of the offline builder that need no acoustic model.  /tmp/kit/face/venv/bin/python tools/face/selftest.py"""
import os, sys, tempfile, unittest
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../py'))
from face import build as B, text as T, align as A, emotion as E, langs as L, track as K


def posteriors(units, step=5, pad=10):
    """Synthetic posteriors with one spike per unit."""
    P = np.full((2 * pad + step * len(units), len(A.UNITS) + 1), 1e-4, np.float32); P[:, 0] = 0.98
    for i, u in enumerate(units):
        f = pad + i * step; P[f, 0] = 0.02; P[f, A.U[u]] = 0.95
    return P


units = lambda words: [u for w in words for u, _, _ in A.word_units(w.prons[0])]


class Moods(unittest.TestCase):
    R = E.Reader({'shock': ['shocked', 0.85], 'whisper': {'expr': 'tense', 'k': 0.5, 'delivery': ['whisper']}, 'ask': {'expr': 'curious', 'k': 0.6, 'loose': True}})
    r = lambda self, d: self.R.read(d)['expr']

    def test_lead(self):
        self.assertEqual(self.r('shock: startled and astonished'), 'shocked')
        self.assertEqual(self.r('whisper: furious'), 'rage')
        self.assertEqual(self.r(['ask', 'skeptical']), 'skeptical')
        self.assertEqual(self.r(['ask', 'quick and polite']), 'curious')

    def test_notes(self):
        for d, e in [('spirited, sad and quiet', 'sad'), ('earnest and pleading', 'pleading'), ('gentle but firm', 'determined'), ('reassuring, hiding his fear', 'warm'),
                     ('focused on the lock', 'focus'), ('flat and dull', 'deadpan'), ('with a smirk', 'smug')]:
            self.assertEqual(self.r(d), e, d)
        self.assertNotIn('cry', self.R.read('overjoyed cry')['delivery']); self.assertIn('cry', self.R.read('sobbing')['delivery'])

    def test_turns(self):
        x = self.R.read('calm, then@Now angry'); self.assertEqual((x['shift'][0], x['turn']), ('angry', 'Now'))
        self.assertEqual(self.R.read('tender: tender, thenangry')['shift'][0], 'angry')
        self.assertEqual(self.R.read('angry, then calm')['shift'], ('neutral', 0.0))
        self.assertIsNone(self.R.read('without turning, wary')['shift'])

    def test_excluded(self):
        self.assertEqual(self.r('shock: seductive'), 'neutral'); self.assertEqual(self.r(['ask', 'flirty']), 'neutral')
        self.assertEqual(self.r('romantic'), 'warm'); self.assertEqual(self.r('loving'), 'warm')
        self.assertEqual(self.r('passionate, angry protest'), 'angry'); self.assertLessEqual(self.R.read('a loving, joyful welcome')['k'], 0.55)


class Text(unittest.TestCase):
    def test_languages(self):
        self.assertEqual(L.pronounce('bonjour', 'fr'), ['B', 'AO0', 'ZH', 'UW1', 'R'])
        self.assertEqual(L.pronounce('gente', 'es')[0], 'HH'); self.assertEqual(L.pronounce('chiesa', 'it')[0], 'K'); self.assertEqual(L.pronounce('zeit', 'de')[:2], ['T', 'S'])
        for lang, w in [('fr', 'anticonstitutionnellement'), ('it', 'gli'), ('de', 'Tschüss'), ('pt', 'coração'), ('la', 'quae')]:
            self.assertTrue(all(p.rstrip('012') in A.ARPA for p in L.pronounce(w, lang)))

    @unittest.skipUnless(T.cmudict(), 'needs the dictionary')
    def test_detect(self):
        w = T.parse('My dear! Le coeur a ses raisons. That is French.')[0]
        self.assertEqual([x.lang for x in w], ['en', 'en'] + ['fr'] * 5 + ['en'] * 3)
        self.assertTrue(all(x.lang == 'en' for x in T.parse('No, no, no! Come on, son. In flagrante delicto.', detect=False)[0]))
        self.assertTrue(all(x.lang == 'en' for x in T.parse('No war, no codebreakers. Come to me, son.')[0]))

    def test_parts(self):
        w = B.words_of({'parts': [{'text': 'Hello there.'}, {'text': 'a mi casa', 'lang': 'es'}, {'text': 'ba ma', 'align': 'free'}]}, T.Lexicon(), {})[0]
        self.assertEqual([x.lang for x in w][2:5], ['es'] * 3); self.assertEqual(w[2].prons[0], ['AA1'])
        self.assertEqual([x.free for x in w], [False] * 5 + [True] * 2)
        self.assertFalse(B.free_mode({'parts': [{'text': 'a'}, {'text': 'b', 'align': 'free'}]}, {}))
        self.assertTrue(B.free_mode({'parts': [{'text': 'b', 'align': 'free'}]}, {})); self.assertTrue(B.free_mode({'align': 'free'}, {}))

    def test_lexicon(self):
        w = T.parse('Ask "Jee-woon," now.', T.Lexicon({'Jee-woon': '/JH IY1 W UH1 N/'}))[0]
        self.assertEqual(w[1].prons[0], ['JH', 'IY1', 'W', 'UH1', 'N']); self.assertEqual(w[1].brk, 1)


class Align(unittest.TestCase):
    lex = {'go': '/G OW1/', 'home': '/HH OW1 M/', 'now': '/N AW1/'}

    def test_free_part(self):
        for order in ((0, 1), (1, 0), (0, 1, 0)):
            parts = [{'text': 'xx yy', 'align': 'free'} if o else {'text': 'go home now'} for o in order]
            w = B.words_of({'parts': parts}, T.Lexicon(self.lex), {})[0]
            chant = ['B', 'AA', 'K', 'UW', 'Z', 'IY', 'M', 'AA']
            seq = sum((chant if o else units([x for x in w if x.tag == n]) for n, o in enumerate(order)), [])
            P = posteriors(seq); r = A.align_phones(P, w)
            self.assertEqual(len(r['spans']), 1); self.assertGreater(r['conf'], 0.8)
            toks = B.Builder.fill_free(None, r['toks'], r['spans'], w, A.free_phones(P))
            self.assertEqual([t[1] for t in toks], seq)
            self.assertEqual([t[1] for t in toks if w[t[0]].free], chant)


class Build(unittest.TestCase):
    def test_text_only(self):
        b = B.Builder({'speakers': {'ghost': {'silent': True}}}, 'energy')
        lines = [dict(id='a', text='We waited. It rained. Now we leave.', direction='sad, then@Now determined'), dict(id='b', text='Fine.', speaker='ghost'),
                 dict(id='c', text='Fine.', blink=0, mouth=0.5), dict(id='d', text='Fine.', mouth=0), dict(id='e', parts=[{'text': 'Hello.'}, {'text': 'ba ma zu', 'align': 'free', 'mood': 'trance'}])]
        tr, rep = b.assemble(lines, b.run(lines, ['.'], lambda s: None))
        turn = next(e for e in tr[0]['events'] if e[1] == 'mood'); self.assertEqual(turn[2], 'determined'); self.assertGreater(turn[0], tr[0]['dur'] * 0.4)
        self.assertEqual([t['silent'] for t in tr], [False, True, False, True, False]); self.assertEqual(tr[2]['opts'], {'blink': 0, 'mouth': 0.5})
        self.assertEqual(rep[4]['then'], ['trance'])
        with tempfile.TemporaryDirectory() as d: self.assertGreater(K.encode(tr, os.path.join(d, 'x.bin')), 0)


if __name__ == '__main__': unittest.main()
