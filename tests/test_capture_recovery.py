import io
import hashlib
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import asr_models
from replay_errors import Failure, ReplayError
from slide_states import save_png


class CaptureRecovery(unittest.TestCase):
    def setUp(self):
        td = tempfile.TemporaryDirectory(prefix='课堂笔记 测试-')
        self.addCleanup(td.cleanup)
        self.root = Path(td.name)
        self.phases = []
        self.hf = Mock(side_effect=TimeoutError('private url'))
        self.files = {f: f.encode() for f in ('model.bin', 'config.json', 'tokenizer.json')}
        sizes = {k: (len(v), hashlib.sha256(v).hexdigest()) for k, v in self.files.items()}
        for p in (patch.object(Path, 'home', return_value=self.root),
                  patch.dict(os.environ, SIYUAN_MODEL_SOURCE='auto', HF_HUB_OFFLINE='0'),
                  patch.dict(asr_models.MIRRORS, small=('demo/fixture', sizes))):
            p.start()
            self.addCleanup(p.stop)

    def resolve(self, name='small'):
        return Path(asr_models.resolve_model(name, self.hf, self.phases.append))

    def test_chinese_path_and_lossless_png(self):
        path = self.root/'课件 01.png'
        frame = np.arange(120*360*3, dtype=np.uint8).reshape((120,360,3))
        save_png(path, frame)
        data = np.frombuffer(path.read_bytes(), dtype=np.uint8)
        np.testing.assert_array_equal(cv2.imdecode(data, cv2.IMREAD_COLOR), frame)
        with patch.object(cv2, 'imencode', return_value=(False, None)):
            with self.assertRaises(ReplayError) as err:
                save_png(path, frame)
        self.assertEqual(err.exception.code, Failure.PNG)
        self.assertEqual(path.read_bytes(), data.tobytes())
        with patch.object(Path, 'write_bytes', side_effect=PermissionError()):
            with self.assertRaises(ReplayError) as err:
                save_png(path, frame)
        self.assertEqual(err.exception.code, Failure.PERMISSION)

    def test_cached_model_never_calls_network(self):
        for name, content in self.files.items():
            (self.root/name).write_bytes(content)
        self.assertEqual(self.resolve(str(self.root)), self.root.resolve())
        self.hf.assert_not_called()
        self.hf.side_effect = None
        self.hf.return_value = str(self.root)
        self.assertEqual(self.resolve(), self.root)
        self.hf.assert_called_once_with('small', local_files_only=True)
        self.assertEqual(self.phases, [])

    def test_timeout_fallback_is_verified_and_reused(self):
        def read(url, **kwargs):
            return io.BytesIO(self.files[url.split('/')[-1]])
        with patch.object(asr_models, 'urlopen', side_effect=read) as opened:
            folder = self.resolve()
            self.assertEqual(self.phases, ['huggingface', 'modelscope'])
            self.assertEqual((folder/'model.bin').read_bytes(), b'model.bin')
            self.phases.clear()
            self.assertEqual(self.resolve(), folder)
            self.assertEqual(opened.call_count, 3)
            self.assertEqual(self.phases, [])

    def test_bad_mirror_data_is_never_published(self):
        os.environ['SIYUAN_MODEL_SOURCE'] = 'modelscope'
        with patch.object(asr_models, 'urlopen', return_value=io.BytesIO(b'wrong.bin')):
            with self.assertRaises(ReplayError) as err:
                self.resolve()
        self.assertEqual(err.exception.code, Failure.MODEL_CHECK)
        self.assertEqual(self.phases, ['modelscope'])
        self.assertFalse(any(p.is_file() for p in self.root.rglob('*')))

    def test_no_download_for_offline_or_incomplete_explicit_path(self):
        with patch.object(asr_models, 'urlopen') as opened:
            with self.assertRaises(ReplayError) as err:
                self.resolve(str(self.root))
            self.assertEqual(err.exception.code, Failure.MODEL_FILES)
            self.hf.assert_not_called()
            os.environ['HF_HUB_OFFLINE'] = '1'
            with self.assertRaises(ReplayError) as err:
                self.resolve()
            self.assertEqual(err.exception.code, Failure.MODEL_OFFLINE)
            self.hf.assert_called_once_with('small', local_files_only=True)
            opened.assert_not_called()

    def test_no_mirror_for_custom_models_or_hf_only(self):
        with patch.object(asr_models, 'urlopen') as opened:
            for name, source in [('custom/repo', 'auto'), ('small', 'hf')]:
                os.environ['SIYUAN_MODEL_SOURCE'] = source
                with self.assertRaises(ReplayError) as err:
                    self.resolve(name)
                self.assertEqual(err.exception.code, Failure.MODEL_DOWNLOAD)
                self.assertNotIn('private', str(err.exception))
            opened.assert_not_called()


if __name__ == '__main__':
    unittest.main()
