import json, sys, tempfile, unittest, subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from lesson_quality import choose_model, corrected_rows, formula_notes


class Quality(unittest.TestCase):
    def test_models(self):
        self.assertEqual(choose_model(None,'cuda'),'large-v3-turbo')
        self.assertEqual(choose_model('auto','cpu'),'small')
        self.assertEqual(choose_model('custom','cuda'),'custom')

    def test_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            example=(ROOT/'references/quality.md').read_text(encoding='utf8').split('~~~json')[1].split('~~~')[0]
            data=json.loads(example)
            data.update(title='sample',date='test',source='https://lms.xjtu.edu.cn/',slides=[dict(id='s9',image='a.png',title='test',t=1)],events=[],offset=0,has_computer=True)
            (root/'lesson.json').write_text(json.dumps(data),encoding='utf8')
            (root/'notes.html').write_text('{{formula:hold}}{{formula:shift}}<div id="spoken-notes"></div><div id="slide-index"></div>',encoding='utf8')
            (root/'a.png').write_bytes(b'fixture')
            (root/'audio.ogg').write_bytes(b'fixture')
            (root/'audio-tablet.mp3').write_bytes(b'fixture')
            rows=[dict(start=t,end=t+1,text='雲阶保持器') for t in (2601,2610)]
            (root/'transcript.json').write_text(json.dumps(rows),encoding='utf8')
            fixed=corrected_rows(root,data)
            self.assertEqual(fixed[0]['text'],'零阶保持器')
            self.assertEqual(fixed[1],rows[1])
            for script in ['build_lesson.py','export_tablet.py']:
                subprocess.run([sys.executable,'-X','utf8',str(ROOT/'scripts'/script),'--out',tmp],check=True)
            for name in ['index','tablet','highlights']:
                page=(root/(name+'.html')).read_text(encoding='utf8')
                self.assertIn('id="offline-katex"',page)
                self.assertIn(r'G_h(s)=\frac',page)
                self.assertEqual('<details class="math-proof">' in page,name!='highlights')
                self.assertNotIn('<details class="math-proof" open',page)
                self.assertEqual(page.count('id="classroom-zoom"'), 1 if name=='index' else 0)
                if name=='tablet':
                    self.assertIn('零阶保持器',page.split(',transcript=')[-1])
            data['caption_terms'][0]['slide']='absent'
            with self.assertRaises(ValueError):corrected_rows(root,data)

