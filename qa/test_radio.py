"""Offline checks only. Fake vectors exercise the client contract, never evaluation."""
import json
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import radio_refresh as client
from sitegen.radio import Library


class Fake:
    count = 0
    def request(self, route):
        assert route == 'models'
        return {'data':[{'id':client.MODEL}]}, 1

    def embed(self, texts):
        self.count += 1
        if self.count == 2:
            raise RuntimeError('429')
        vec = [1.] + [0.] * (client.DIM - 1)
        data = [dict(index=i, embedding=vec) for i in reversed(range(len(texts)))]
        return dict(data=data, model=client.MODEL, usage=dict(prompt_tokens=len(texts))), 1


class Radio(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        data = client.datalayer.build_song_payload()
        cls.lib = Library(data['songs'], data['dates'])

    def test_groups(self):
        for g in self.lib.groups:
            self.assertTrue(set(g['songs']) <= self.lib.ids.keys())
            self.assertEqual(len(g['songs']), len(set(g['songs'])))
        self.assertEqual(len(self.lib.songs), len(self.lib.ids))
        self.assertEqual([s['i'] for s in self.lib.songs], list(range(len(self.lib.songs))))

    def test_static(self):
        with TemporaryDirectory() as d:
            file = Path(d)/'neighbors.json'
            client.save(file, {'key':'old'})
            result = self.lib.export(file)
            self.assertEqual(result['mode'], 'metadata')
            for i, row in enumerate(result['neighbors']):
                self.assertGreaterEqual(len(row),4)
                self.assertNotIn(i,row)
                self.assertEqual(len(row),len(set(row)))
            client.save(file, dict(key=self.lib.key, neighbors=result['neighbors']))
            self.assertEqual(self.lib.export(file)['mode'],'model')
            client.save(file, dict(key=self.lib.key, neighbors=[[0]]))
            with self.assertRaises(ValueError):
                self.lib.export(file)

    def test_snapshot_matches_live_catalog(self):
        path = client.DATA / 'radio_neighbors.json'
        if not path.exists():
            self.skipTest('Metadata fallback only')
        snapshot = json.loads(path.read_text('utf8'))
        if snapshot['key'] != self.lib.key:
            self.skipTest('Stale snapshot, using metadata')
        result = self.lib.export()
        self.assertEqual(result['mode'], 'model')
        report = json.loads((client.REPORT/'amd-full.json').read_text('utf8'))
        self.assertEqual(self.lib.key, report['key'])
        for r in report['rows']:
            ids = result['neighbors'][self.lib.ids[r['seed']]]
            self.assertEqual([self.lib.songs[i]['name'] for i in ids[:4]], r['top4']['hybrid'])

    def test_resume(self):
        with TemporaryDirectory() as d:
            cache = Path(d)
            texts = self.lib.texts[:client.CHUNK+1]
            with self.assertRaisesRegex(RuntimeError, '429'):
                client.load_vectors(texts,cache,Fake)
            _, usage = client.load_vectors(texts,cache,Fake)
            self.assertEqual(usage['new_items'],1)
            _, usage = client.load_vectors(texts,cache,lambda: self.fail('unexpected traffic'))
            self.assertEqual(usage['new_items'],0)
            _, usage = client.load_vectors(texts[:-1]+['new'],cache,Fake)
            self.assertEqual(usage['new_items'],1)

    def test_guard(self):
        with patch.dict(client.os.environ, {'AMD_API_KEY':''}):
            with self.assertRaises(RuntimeError):
                client.Factory()
        stub = client.Factory.__new__(client.Factory)
        free = dict(tf_credits_tier='base', tf_credits_plan_pro=False,
                    tf_credits_paid_today=False,rpm_limit=30,
                    daily_cost_remaining_usd=1,daily_cost_limit_usd=1)
        stub.request = lambda path: (quota,0)
        quota = free.copy()
        stub.check(['a'])
        for change in [dict(daily_cost_remaining_usd=0),dict(tf_credits_tier='pro'),
                       dict(tf_credits_plan_pro=True),dict(tf_credits_paid_today=True),
                       dict(tf_credits_tier=None)]:
            quota = {**free,**change}
            with self.assertRaises(RuntimeError):
                stub.check(['a'])
        self.assertFalse(client.validate([float('nan')]*client.DIM))

    def test_pilot(self):
        pairs = json.loads((client.REPORT/'pairs.json').read_text('utf8'))
        pool = [self.lib.ids[x] for a,b,_ in pairs for x in (a,b)]
        self.assertEqual(len(set(pool)),30)
        self.assertEqual(len({self.lib.songs[i]['lang'] for i in pool}),4)
        self.assertEqual(client.evaluate(self.lib,pairs,sorted(pool))['queries'],30)


if __name__ == '__main__':
    unittest.main()
