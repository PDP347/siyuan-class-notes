import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from export_tablet_collection import export


class TabletCollection(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name)
        self.target = self.root / '合集.html'

    def lesson(self, name):
        d = self.root / name
        d.mkdir()
        info = dict(course='线性代数', title=name + '</script>', date='2026-11-01 10:10',
                    source='PRIVATE_REPLAY', slides=[dict(image='irrelevant')])
        (d / 'lesson.json').write_text(json.dumps(info), encoding='utf8')
        (d / 'index.html').write_text('PRIVATE_DESKTOP', encoding='utf8')
        (d / 'tablet.html').write_text(
            '<html><audio id="offline-audio" src="data:audio/mpeg;base64,QQ=="></audio>'
            '<img src="data:image/png;base64,Yg=="></html>', encoding='utf8')
        return d

    def test_order_media_and_metadata(self):
        a, b = self.lesson('甲'), self.lesson('乙')
        self.lesson('未选中')
        export([b, a], self.target)
        doc = self.target.read_text(encoding='utf8')
        self.assertNotIn('PRIVATE_', doc)
        self.assertNotIn('未选中', doc)
        self.assertNotIn('乙</script>', doc)
        self.assertEqual(doc.count('type="application/octet-stream"'), 4)
        rows = json.loads(re.search(r'id="catalog" type="application/json">(.*?)</script>', doc, re.S)[1])
        self.assertEqual([r['title'] for r in rows], ['乙</script>', '甲</script>'])
        for i, row in enumerate(rows):
            self.assertIn(f'@@SCN_MEDIA_m{i}-0@@', row['shell'])
            self.assertIn(f'@@SCN_MEDIA_m{i}-1@@', row['shell'])
        with self.assertRaises(ValueError):
            export([a], self.target)
        self.assertEqual(doc, self.target.read_text(encoding='utf8'))

    def test_incomplete_export_rejected(self):
        a = self.lesson('甲')
        for bad in ['<video></video>', '<audio id="offline-audio"></audio>',
                    '<audio id="offline-audio" src="data:audio/mpeg;base64,QQ=="></audio>']:
            (a / 'tablet.html').write_text(bad, encoding='utf8')
            with self.assertRaises(ValueError):
                export([a], self.target)
            self.assertFalse(self.target.exists())
