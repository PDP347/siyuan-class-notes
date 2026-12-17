"""Persistent, sequential material queue. Authentication URLs stay in MEDIA only."""
import time, json, re, subprocess, sys, threading
from pathlib import Path

SOURCE = re.compile(r'https://lms\.xjtu\.edu\.cn/course/(\d+)/learning-activity#/([0-9]+)\Z')

class BatchQueue:
    def __init__(self, root, media, model=None, deps=None, runner=None):
        self.root, self.media = Path(root), media
        self.model, self.deps = model, deps
        self.lock = threading.RLock()
        self.file = self.root / 'batch-queue.json'
        self.rows = json.loads(self.file.read_text(encoding='utf8')) if self.file.exists() else []
        for row in self.rows:
            if row['state'] in ('connecting', 'ready', 'processing'):
                row['state'] = 'queued'
        self.runner = runner or self.run_stage
        self.active = None
        self.save()

    def save(self):
        self.root.mkdir(parents=True, exist_ok=True)
        temp = self.file.with_suffix('.tmp')
        temp.write_text(json.dumps(self.rows, ensure_ascii=False, indent=2), encoding='utf8')
        temp.replace(self.file)

    def snapshot(self):
        with self.lock:
            jobs = json.loads(json.dumps(self.rows))
            for job in jobs:
                if job['state'] == 'processing' and job['message'] == '语音转文字':
                    try:
                        status = json.loads((self.root/job['id']/'transcript-status.json').read_text(encoding='utf8'))
                        if status.get('device') in ('cpu','cuda'):
                            job['message'] += ' · ' + ('GPU' if status['device']=='cuda' else 'CPU')
                        if status.get('duration'):
                            job['message'] += ' · 已识别至 %d%%' % min(100,100*status.get('processed_seconds',0)/status['duration'])
                    except (OSError, ValueError):
                        pass
            return {'jobs': jobs, 'model_configured': bool(self.model), 'parallel_sync': 3}

    def add(self, sources, titles=None):
        if not isinstance(sources, list) or not 0 < len(sources) <= 100:
            raise ValueError('每批请提交 1–100 条旧版回放链接')
        parsed = []
        for source in sources:
            match = SOURCE.fullmatch(source) if isinstance(source, str) else None
            if not match:
                raise ValueError('仅支持旧版思源学堂的完整回放链接')
            parsed.append((source, match[2]))
        with self.lock:
            by_id = {row['id']: row for row in self.rows}
            for source, ident in parsed:
                existing = by_id.get(ident)
                if existing is not None:
                    # A later catalog scan can supply a name for a manually added URL.
                    title = (titles or {}).get(source)
                    if (existing.get('source') == source and isinstance(title, str) and title.strip()
                            and existing.get('title') in (None, '', '课堂回放', '回放 ' + ident, '课堂回放 ' + ident)):
                        existing['title'] = title.strip()[:200]
                    continue
                folder = self.root / ident
                folder.mkdir(exist_ok=True)
                if not (folder / 'lesson.json').exists():
                    (folder / 'lesson.json').write_text(json.dumps({'title': '课堂回放 ' + ident,
                        'date': '', 'source': source, 'offset': 0, 'offset_verified': False,
                        'has_computer': None, 'media_prefix': '/media/' + ident,
                        'slides': [], 'events': []}, ensure_ascii=False), encoding='utf8')
                self.rows.append({'id': ident, 'source': source, 'title': str((titles or {}).get(source, '回放 ' + ident))[:200], 'state': 'queued', 'message': '等待连接', 'computer': 'unknown'})
                by_id[ident] = self.rows[-1]
            self.save()
        return self.snapshot()

    def action(self, action, ident, computer=None):
        with self.lock:
            row = next((x for x in self.rows if x['id'] == ident), None)
            if row is None:
                raise ValueError('任务不存在')
            if action == 'claim':
                if row['state'] != 'queued' or sum(x['state'] == 'connecting' for x in self.rows) >= 3:
                    raise ValueError('同时最多连接三节回放')
                self.media.pop(ident, None)
                row.update(state='connecting', message='正在连接学校回放')
            elif action == 'retry':
                if row['state'] not in ('failed', 'review', 'connecting'):
                    raise ValueError('只能重试失败或待核查任务')
                row.update(state='queued', message='等待重新连接')
            elif action == 'failed':
                if row['state'] != 'connecting':
                    raise ValueError('任务并未连接中')
                row.update(state='failed', message='未取得老师路。请检查登录、播放器或扩展后重试')
            elif action == 'ready':
                if row['state'] != 'connecting' or not self.media.get(ident, {}).get('teacher'):
                    raise ValueError('尚未取得老师路')
                row.update(state='ready', message='已同步，等待后台处理', computer='present' if self.media[ident].get('computer') else 'unknown')
                path = self.root / ident / 'lesson.json'
                lesson = json.loads(path.read_text(encoding='utf8'))
                if row['computer'] == 'present':
                    lesson['has_computer'] = True
                    path.write_text(json.dumps(lesson, ensure_ascii=False, indent=2), encoding='utf8')
            else:
                raise ValueError('无效操作')
            self.save()
        return self.snapshot()

    def run_stage(self, mode, folder):
        command = [sys.executable, str(Path(__file__).with_name('process_replay.py')), mode, '--out', str(folder)]
        if self.deps:
            command += ['--deps', self.deps]
        if mode == 'transcribe':
            command += ['--model', self.model, '--resume']
        import os
        env = dict(os.environ)
        # Children use loopback proxy: signed addresses never appear in argv or logs.
        for route in ('teacher', 'computer'):
            env['SIYUAN_' + route.upper()] = 'http://127.0.0.1:18768/media/' + folder.name + '/' + route
        result = subprocess.run(command, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if result.returncode:
            raise RuntimeError(mode)

    def step(self):
        with self.lock:
            if self.active:
                return
            row = next((x for x in self.rows if x['state'] == 'ready'), None)
            if not row:
                return
            self.active = row['id']
            row['state'] = 'processing'
            self.save()
        folder = self.root / row['id']
        def complete(name):
            try:
                return json.loads((folder / name).read_text(encoding='utf8')).get('complete') is True
            except (OSError, ValueError):
                return False
        try:
            stages = []
            if not complete('audio-status.json'):
                stages.append('audio')
            if self.media.get(row['id'], {}).get('computer') and not complete('frames-status.json'):
                stages.append('frames')
            if self.model and not complete('transcript-status.json'):
                stages.append('transcribe')
            for mode in stages:
                with self.lock:
                    row['message'] = {'audio':'提取音频', 'frames':'提取课件候选图', 'transcribe':'语音转文字'}[mode]
                    self.save()
                started = time.monotonic()
                self.runner(mode, folder)
                with self.lock:
                    row.setdefault('elapsed', {})[mode] = round(time.monotonic()-started, 1)
                    if mode == 'transcribe':
                        try:
                            device = json.loads((folder/'transcript-status.json').read_text(encoding='utf8')).get('device')
                            if device in ('cpu','cuda'):
                                row['device'] = device
                                row['model'] = json.loads((folder/'transcript-status.json').read_text(encoding='utf8')).get('model','')
                        except (OSError, ValueError):
                            pass
                    self.save()
            with self.lock:
                row.update(state='review', message='素材就绪，等待当前 AI 核查课件与生成纪要' if self.model else '素材已提取；未配置转录模型，等待 AI 继续')
                row['computer'] = 'present' if self.media.get(row['id'], {}).get('computer') else 'unknown'
                self.save()
        except Exception:
            with self.lock:
                if mode in ('audio', 'frames') and row.get('refresh_attempts', 0) < 1:
                    row.update(state='queued', message='媒体处理失败，等待自动刷新视频源', refresh_attempts=row.get('refresh_attempts', 0)+1)
                else:
                    row.update(state='failed', message='处理失败，已保留完成的素材；检查连接、依赖和磁盘后重试')
                self.save()
        finally:
            with self.lock:
                self.active = None

    def start(self):
        def work():
            import time
            while True:
                self.step()
                time.sleep(1)
        threading.Thread(target=work, daemon=True).start()
