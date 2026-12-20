"""Resolve a faster-whisper model locally before contacting a model host."""
import hashlib
import os
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.request import urlopen

from replay_errors import Failure, ReplayError, classify

# Only these two public CTranslate2 models have a verified second source.
# Sizes and SHA-256 checked against the HF snapshots below. Fetch weights last.
MIRRORS = {
    # 0a363e9161cbc7ed1431c9597a8ceaf0c4f78fcf
    "large-v3-turbo": ("mobiuslabsgmbh/faster-whisper-large-v3-turbo", {
        "config.json": (2263, "b0253ea6c0d3bea6b1e19e91a02acfd3b53f4467362efcb5a3e6b16c9b3a9b7e"),
        "preprocessor_config.json": (340, "7ccc62c6f2765af1f3b46c00c9b5894426835a05021c8b9c01eecb6dfb542711"),
        "tokenizer.json": (2710337, "297b13372ac43916285644fb9687add3cc62ee2a1adb60da3dc25cc94c1871fd"),
        "vocabulary.json": (1068114, "c69260f2ab26d659b7c398f9a2b2b48ed0df16c3b47d7326782fd9cba71690c1"),
        "model.bin": (1617884929, "e76620f83d5f5b69efd3d87e3dc180c1bd21df9fbebacfd4335e5e1efcc018da"),
    }),
    # 536b0662742c02347bc0e980a01041f333bce120
    "small": ("Systran/faster-whisper-small", {
        "config.json": (2370, "b55496ac7940a7ae47d2c01eab40edfd8701feec1229d9cce3b40014383fb828"),
        "tokenizer.json": (2203239, "fb7b63191e9bb045082c79fd742a3106a12c99513ab30df4a0d47fa6cb6fd0ab"),
        "vocabulary.txt": (459861, "34ce3fe1c5041027b3f8d42912270993f986dbc4bb34cf27f951e34a1e453913"),
        "model.bin": (483546902, "3e305921506d8872816023e4c273e75d2419fb89b24da97b4fe7bce14170d671"),
    }),
}


def complete(folder, name=None):
    # A missing tokenizer would otherwise trigger an implicit network request.
    required = MIRRORS[name][1] if name in MIRRORS else ("model.bin", "config.json", "tokenizer.json")
    return all((folder / f).is_file() and (folder / f).stat().st_size > 0 for f in required)


def fetch_verified(url, target, size, digest):
    temp = NamedTemporaryFile(dir=target.parent, delete=False)
    path = Path(temp.name)
    try:
        sha = hashlib.sha256()
        with temp, urlopen(url, timeout=30) as response:
            while chunk := response.read(1024 * 1024):
                if temp.tell() + len(chunk) > size:
                    raise ReplayError(Failure.MODEL_CHECK)
                temp.write(chunk)
                sha.update(chunk)
            if temp.tell() != size or sha.hexdigest() != digest:
                raise ReplayError(Failure.MODEL_CHECK)
        path.replace(target)
    finally:
        path.unlink(missing_ok=True)


def resolve_model(selected, download_model, report):
    path = Path(selected).expanduser()
    if path.exists() or path.is_absolute() or selected.startswith((".", "~")) or "\\" in selected:
        if not complete(path):
            raise ReplayError(Failure.MODEL_FILES)
        return str(path.resolve())

    name = "large-v3-turbo" if selected == "turbo" else selected
    source = os.environ.get("SIYUAN_MODEL_SOURCE", "auto").strip().lower()
    offline = any(os.environ.get(key, "").strip().lower() in ("1", "true", "yes", "on")
                  for key in ("HF_HUB_OFFLINE", "TRANSFORMERS_OFFLINE"))
    if source not in ("auto", "hf", "modelscope", "offline"):
        raise ReplayError(Failure.MODEL_FILES)
    try:
        cached = Path(download_model(selected, local_files_only=True))
        if complete(cached, name):
            return str(cached)
    except Exception as exc:
        if classify(exc):
            raise
    mirror = MIRRORS.get(name)
    if mirror:
        repo, files = mirror
        folder = Path.home() / ".cache" / "siyuan-class-notes" / name
        missing = [f for f, (size, _) in files.items()
                   if not (folder / f).is_file() or (folder / f).stat().st_size != size]
        if not missing:
            return str(folder)
    if offline or source == "offline":
        raise ReplayError(Failure.MODEL_OFFLINE)
    if source != "modelscope":
        report("huggingface")
        try:
            cached = Path(download_model(selected))
            if complete(cached, name):
                return str(cached)
        except Exception as exc:
            if classify(exc):
                raise
            if not mirror or source == "hf":
                raise ReplayError(Failure.MODEL_DOWNLOAD) from exc
        if not mirror or source == "hf":
            raise ReplayError(Failure.MODEL_FILES)
    if not mirror:
        raise ReplayError(Failure.MODEL_FILES)
    report("modelscope")
    folder.mkdir(parents=True, exist_ok=True)
    try:
        for f in missing:
            url = f"https://www.modelscope.cn/models/{repo}/resolve/master/{f}"
            fetch_verified(url, folder / f, *files[f])
    except Exception as exc:
        if classify(exc):
            raise
        raise ReplayError(Failure.MODEL_DOWNLOAD) from exc
    return str(folder)
