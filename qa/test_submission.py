"""Offline integration tests. All writes go to disposable copies."""
from pathlib import Path
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'scripts'))
import process_submission as ps
from sitegen.datalayer import album_key
from audit_catalog import check_delta, scan
import submission_store as store
from submission_plan import parse_tsv, plan, read, days


class SubmissionTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.data = self.root/'data'
        self.data.mkdir()
        for p in (ROOT/'data').glob('*.json'):
            shutil.copyfile(p, self.data/p.name)
        (self.root/'docs').mkdir()
        (self.root/'docs/index.html').write_text('old', 'utf8')
        (self.root/'scripts').mkdir()
        for f in ('PROJECT_ROOT','CLIPS_DIR'):
            mock = patch.object(ps, f, str(self.root if f=='PROJECT_ROOT' else self.data/'clips'))
            mock.start()
            self.addCleanup(mock.stop)
        self.rows = parse_tsv('2026年12月10日\t测试歌\t甲\n\t另一首\n2026/12/1\t测试歌')
        self.source = '测试场'

    def snapshot(self):
        return {n:store.digest(self.root/n) for n in store.FILES}

    def submit(self, rows=None, **options):
        ps.run(rows or self.rows, do_rebuild=False, fetch_recent=False,
               source=self.source, **options)

    def test_preview_replay_and_correction(self):
        old = self.snapshot()
        self.submit(dry_run=True)
        self.assertEqual(old,self.snapshot())
        self.assertFalse((self.root/'.submission').exists())
        self.submit()
        after = self.snapshot()
        self.submit()
        self.assertEqual(after,self.snapshot())
        with self.assertRaisesRegex(ValueError, '第 2 行'):
            self.submit([self.rows[0],('2026-12-10','修订','乙'),self.rows[2]])
        self.assertEqual(after,self.snapshot())
        song = read(self.data/'song_data.json')['songs'][-2]
        self.assertEqual((song['first'],song['last'],song['count']),('2026-12-01','2026-12-10',2))
        self.assertEqual(days(read(self.data/'sui_song_list_complete.json')[-2]),{'2026-12-01','2026-12-10'})
        rs = read(self.data/'request_stats.json')
        self.assertEqual(rs['raw_data'][-1]['audience'],'甲')
        self.assertIn('2026-12-01',rs['live_dates'])

    def test_repeat_is_explicit(self):
        rows = self.rows[:1]*2
        old = self.snapshot()
        with self.assertRaisesRegex(ValueError,'重唱'):
            self.submit(rows)
        self.assertEqual(self.snapshot(),old)
        self.submit(rows,repeats={2:'录像 01:30:00'})
        self.submit(rows,repeats={2:'录像 01:30:00'})
        self.assertEqual(read(self.data/'song_data.json')['songs'][-1]['count'],2)
        self.assertEqual(len(days(read(self.data/'sui_song_list_complete.json')[-1])),1)
        self.assertEqual(len([r for r in read(self.data/'request_stats.json')['raw_data'] if r['song']=='测试歌']),1)
        self.source = '其他批'
        with self.assertRaisesRegex(ValueError,'凭据'):
            self.submit(rows[:1],repeats={1:'录像 01:30:00'})

    def test_bad_input(self):
        for bad in ('2026-02-29\t歌', '无日期\t歌', '2026/1/1\t歌\n2026/13/1\t歌',
                    '2026/1/1\t歌\n2026.12.29\t歌名', '2026/1/1\t歌\n2026-12/1\t歌名',
                    '2026/1/1\t\t甲', '2026/1/1\t歌\t甲\t多余'):
            with self.assertRaises(ValueError):
                parse_tsv(bad)
        self.assertEqual(parse_tsv('2024-02-29\t歌\n另一首\t甲')[-1],('2024-02-29','另一首','甲'))
        with self.assertRaises(ValueError):
            self.submit([self.rows[0],('2026-04-31','丙',None)])
        self.assertFalse((self.data/'submission_log.json').exists())

    def test_normalization_and_legacy(self):
        rows = [('2026-12-30','真夜中のドア~Stay With Me','甲')]
        change = plan(self.root,rows)
        self.assertEqual(change['request_stats.json']['raw_data'][-1]['song'],'真夜中のドア〜Stay With Me')
        requests = read(self.data/'request_stats.json')['raw_data']
        who = next((r['audience'] for r in requests
                    if r['song']=='虚拟' and r['date']=='2024-12-25'), None)
        self.assertFalse(plan(self.root,[('2024-12-25','虚拟',who)]))

    def test_timeout_and_build_failure(self):
        old = self.snapshot()
        def fail(cmd, **kwargs):
            if '--save-clips' in cmd:
                (kwargs['cwd']/'data/song_bilibili_map.json').write_text('{}')
                Path(cmd[cmd.index('--save-clips')+1]).write_text('partial')
                raise subprocess.TimeoutExpired(cmd,180)
            raise subprocess.CalledProcessError(1,cmd)
        with patch.object(ps, '_python_with_playwright', return_value=[sys.executable]), \
                patch.object(ps.subprocess, 'run', side_effect=fail):
            with self.assertRaises(subprocess.CalledProcessError):
                ps.run(self.rows)
            self.assertEqual(self.snapshot(),old)
            ps.run(self.rows,do_rebuild=False)
        self.assertEqual(old['data/song_bilibili_map.json'],self.snapshot()['data/song_bilibili_map.json'])
        self.assertFalse((self.data/'clips').exists())

    def test_discrepancy_gate(self):
        before = list(scan(self.data))
        patch_data = plan(self.root,self.rows,self.source)
        check_delta(before,scan(self.data,patch_data))
        patch_data['song_data.json']['songs'][-1]['count'] += 1
        with self.assertRaisesRegex(ValueError,'新增差异'):
            check_delta(before,scan(self.data,patch_data))

    def test_album_identity(self):
        record = dict(status='confirmed',album='同名',source='itunes',collection_id=951)
        self.assertEqual(album_key(record),'itunes:951')
        self.assertNotEqual(album_key(record),album_key(dict(record,source='qq',album_mid='951')))
        for changed in [dict(collection_id=None),dict(status='review'),dict(source='netease',pic_id=951)]:
            self.assertFalse(album_key(dict(record,**changed)))

    def test_frozen_clip_owners(self):
        dest = self.root/'scripts/match_clips.py'
        shutil.copyfile(ROOT/'scripts/match_clips.py',dest)
        path = self.data/'song_bilibili_map.json'
        before = read(path)['matches']
        collisions = {r[1] for r in scan(self.data) if r[0]=='multi-title'}
        self.assertTrue(collisions)
        fixture = self.root/'batch.json'
        fixture.write_text(json.dumps([dict(bvid=b,title='新标题',duration='3:33')
                                       for b in collisions]),'utf8')
        subprocess.run([sys.executable,'-X','utf8',str(dest),'--clips-file',str(fixture)],
                       cwd=self.root,capture_output=True,check=True)
        def frozen(mapping):
            return {(n,v['bvid']):v for n,lst in mapping.items() for v in lst
                    if v['bvid'] in collisions}
        self.assertEqual(frozen(before),frozen(read(path)['matches']))

    def test_interrupted_publish(self):
        old = self.snapshot()
        real = store.replace_file
        def fault(dst,content):
            if dst == self.data/'request_stats.json':
                raise OSError('模拟中断')
            real(dst,content)
        with patch.object(store,'replace_file',side_effect=fault):
            with self.assertRaisesRegex(OSError,'模拟中断'):
                self.submit()
        self.assertEqual(old,self.snapshot())
        # An abrupt exit cannot execute the exception handler. Reopen the journal.
        with patch.object(store,'replace_file',side_effect=fault),patch.object(store,'recover',return_value=False):
            with self.assertRaises(OSError):
                self.submit()
        self.assertNotEqual(old,self.snapshot())
        ps.run([],recover_only=True)
        self.assertEqual(old,self.snapshot())
        self.submit()
        self.assertEqual(len(read(self.data/'submission_log.json')),1)

    def test_cli_real_build(self):
        shutil.copytree(ROOT/'scripts',self.root/'scripts',dirs_exist_ok=True,ignore=shutil.ignore_patterns('__pycache__'))
        cmd = [sys.executable,'-X','utf8','scripts/process_submission.py','--no-clip-fetch',
               '--date','2026-12-29','--songs','测试歌,虚拟','--source','回归']
        for i in range(2):
            r = subprocess.run(cmd,cwd=self.root,capture_output=True,encoding='utf8')
            self.assertEqual(r.returncode,0,r.stderr)
            if not i:
                after = self.snapshot()
            else:
                self.assertEqual(after,self.snapshot())
        self.assertIn('测试歌',(self.root/'docs/index.html').read_text('utf8'))
        subprocess.run([sys.executable,'-X','utf8','scripts/add_songs.py','--no-rebuild',
                        '--name','测试歌','--date','2026-12-29'],cwd=self.root,check=True)
        self.assertEqual(after,self.snapshot())


if __name__=='__main__':
    unittest.main(verbosity=2,buffer=True)
