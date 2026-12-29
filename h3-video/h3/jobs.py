"""Đọc file job YAML, kiểm tra tham số và đặt ID ổn định cho từng job."""
import hashlib
import json
import re
from pathlib import Path

import yaml

FPS = 24
MAX_PIXELS = 768 * 1344
DEFAULTS = {
    "prompt": None,
    "duration": 5,
    "width": 1344,
    "height": 768,
    "seed": 1,
    "turbo": False,
    "steps": None,
    "context_windows": False,
    "first_frame": None,
    "last_frame": None,
}


def frame_count(seconds):
    """H3 chỉ nhận số khung dạng 17k + 5; làm tròn lên."""
    n = max(5, round(seconds * FPS))
    return n + (5 - n) % 17


def load(path):
    path = Path(path)
    doc = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    shared = doc.get("defaults") or {}
    jobs = [_parse(raw, shared, path.parent) for raw in doc.get("jobs") or []]
    if not jobs:
        raise SystemExit(f"{path}: không có job nào.")
    ids = [j["id"] for j in jobs]
    dup = {i for i in ids if ids.count(i) > 1}
    if dup:
        raise SystemExit(f"{path}: job trùng hoàn toàn: {', '.join(sorted(dup))}")
    return jobs


def _parse(raw, shared, base):
    name = str(raw.get("name") or "")
    if not re.fullmatch(r"[A-Za-z0-9_-]+", name):
        raise SystemExit(f"Tên job {name!r} chỉ được gồm chữ không dấu, số, '-' và '_'.")
    given = {**shared, **{k: v for k, v in raw.items() if k != "name"}}
    unknown = set(given) - set(DEFAULTS)
    if unknown:
        raise SystemExit(f"Job {name}: không hiểu tham số {', '.join(sorted(unknown))}")
    job = {**DEFAULTS, **given}

    if not str(job["prompt"] or "").strip():
        raise SystemExit(f"Job {name}: thiếu prompt.")
    if not 4 <= job["duration"] <= 15:
        raise SystemExit(f"Job {name}: duration phải từ 4 đến 15 giây.")
    w, h = job["width"], job["height"]
    if w % 32 or h % 32 or w <= 0 or h <= 0 or w * h > MAX_PIXELS:
        raise SystemExit(f"Job {name}: {w}x{h} không hợp lệ (bội số của 32, tối đa bằng diện tích 1344x768).")
    if job["steps"] is None:
        job["steps"] = 8 if job["turbo"] else 20

    # ID phụ thuộc mọi thứ ảnh hưởng đến video, kể cả nội dung ảnh. Đổi prompt => ID mới.
    fingerprint = dict(job)
    for key in ("first_frame", "last_frame"):
        if job[key]:
            image = (base / job[key]).resolve()
            if not image.is_file():
                raise SystemExit(f"Job {name}: không thấy ảnh {image}")
            job[key] = str(image)
            fingerprint[key] = hashlib.sha256(image.read_bytes()).hexdigest()
    digest = hashlib.sha256(json.dumps(fingerprint, sort_keys=True).encode()).hexdigest()[:8]
    return {"id": f"{name}-{digest}", "name": name, **job}
