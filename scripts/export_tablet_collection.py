"""Bundle selected offline tablet lessons without including any desktop replay sources."""
import argparse
import json
import os
import re
from pathlib import Path
from tempfile import NamedTemporaryFile

ASSET = Path(__file__).resolve().parents[1] / "assets" / "tablet-collection.html"
MEDIA = re.compile(rb"data:(audio/mpeg|image/(?:png|jpeg));base64,([a-zA-Z0-9+/=]+)")


def encode_lesson(folder, index, output):
    info = json.loads((folder / "lesson.json").read_text(encoding="utf-8-sig"))
    page = (folder / "tablet.html").read_bytes()
    if (b'id="offline-audio"' not in page or b'id="desktop-controls"' in page
            or b'id="video-refresh-script"' in page or b'previewToken' in page
            or b'@@SCN_MEDIA_' in page):
        raise ValueError(f"{folder.name} 需要先重新导出单节平板网页")
    count = {"audio": 0, "image": 0}

    def media(match):
        mime = match[1]
        key = f'm{index}-{sum(count.values())}'.encode()
        count[mime.partition(b'/')[0].decode()] += 1
        output.write(b'<script type="application/octet-stream" id="' + key + b'" data-mime="' + mime + b'">')
        output.write(match[2])
        output.write(b'</script>\n')
        return b'@@SCN_MEDIA_' + key + b'@@'

    shell = MEDIA.sub(media, page).decode("utf-8-sig")
    if count["audio"] != 1 or count["image"] < len(info.get("slides", [])):
        raise ValueError(f"{folder.name} 缺少内嵌音频或课件图")
    return dict(date=info["date"], title=info["title"], course=info.get("course", ""), shell=shell)


def export(folders, target):
    if not folders or target.suffix.lower() != ".html" or target.exists():
        raise ValueError("请提供课次目录和新的 .html 输出路径")
    head, tail = ASSET.read_text(encoding="utf-8-sig").split("<!-- LESSONS -->")
    target.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=target.parent, delete=False) as tmp:
        path = Path(tmp.name)
    try:
        with path.open("wb") as output:
            output.write(head.encode())
            rows = [encode_lesson(d, i, output) for i, d in enumerate(folders)]
            # Keep all user text out of executable script blocks.
            content = json.dumps(rows, ensure_ascii=False).replace("<", r"\u003c")
            output.write(b'<script id="catalog" type="application/json">')
            output.write(content.encode())
            output.write(b'</script>\n')
            output.write(tail.encode())
        os.replace(path, target)
    finally:
        path.unlink(missing_ok=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description="按传入顺序合并已导出的单节平板网页")
    p.add_argument("folders", type=Path, nargs="+")
    p.add_argument("--out", required=True, type=Path)
    args = p.parse_args()
    export(args.folders, args.out)
    print(args.out, round(args.out.stat().st_size / 1024 / 1024, 1), "MiB")
