"""Contract checks. Artificial ratings are only written inside TemporaryDirectory."""
import csv
import json
import tempfile
import unittest
from pathlib import Path

from discovery_eval import MODES, build_song_payload, Library, evaluate, run, sample, stratum, usable
from discovery_score import score


class Audit(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        data = build_song_payload()
        cls.lib = Library(data['songs'],data['dates'])
        cls.rows = evaluate(cls.lib,data['dates'])

    def test_slots(self):
        for base,trial in zip(self.rows['混合'],self.rows['约束重排']):
            self.assertEqual(set(base['候选12']),set(trial['候选12']))
            self.assertEqual(base['相似4'][:3],trial['相似4'][:3])
            self.assertGreaterEqual(len(trial['可听']),len(base['可听']))
            if trial['相似4']!=base['相似4']:
                song = self.lib.songs[trial['相似4'][-1]]
                self.assertEqual(song['count'],1)
                self.assertTrue(usable(song))
        self.assertFalse(usable({'bili':[{'bv':'test','check':{'state':'gone'}}]}))

    def test_batch(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            run(root)
            batch=json.loads((root/'freeze.json').read_text('utf8'))
            self.assertEqual(len(batch['seeds']),24)
            groups=[r['group'] for r in batch['seeds']]
            self.assertEqual(len(set(groups)),4)
            self.assertTrue(all(groups.count(g)==6 for g in groups))
            a,b=root/'blind-A.csv',root/'blind-B.csv'
            with self.assertRaises(ValueError):
                score(root,a,b)
            def save(path,rows):
                with path.open('w', encoding='utf-8-sig',newline='') as f:
                    csv.writer(f).writerows(rows)
            for idx,path in enumerate((a,b)):
                with path.open(encoding='utf-8-sig') as f:
                    rows=list(csv.reader(f))
                for row in rows[1:]:
                    row[-3:]=[str(idx*2),'测试','是']
                save(path,rows)
            with self.assertRaises(ValueError):
                score(root,a,a)
            score(root,a,b)
            with (root/'disagreements.csv').open(encoding='utf-8-sig') as f:
                self.assertEqual(len(list(csv.reader(f))),len(rows))
            with (root/'scores.csv').open(encoding='utf-8-sig') as f:
                results=list(csv.DictReader(f))
                self.assertEqual(len(results),2*2*5*len(MODES)*5)
                self.assertTrue(all(int(r['愿继续种子'])==0 for r in results if r['评者']=='A'))
                self.assertTrue(any(int(r['愿继续种子'])>0 for r in results if r['评者']=='B'))
            for bad in (rows[:-1],rows+[rows[1]]):
                save(b,bad)
                with self.assertRaises(ValueError):
                    score(root,a,b)
            (root/'freeze.json').write_text('{}',encoding='utf8')
            with self.assertRaises(ValueError):
                run(root)


if __name__=='__main__':
    unittest.main()
