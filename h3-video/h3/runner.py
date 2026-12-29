"""Gửi job vào ComfyUI, chờ xong, đẩy video lên bucket. Job đã có video thì bỏ qua."""
import hashlib
import json
import os
import time
from pathlib import Path

import requests

from . import settings, storage, workflow


class JobError(Exception):
    pass


def wait_ready(timeout=600):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            if requests.get(f"{settings.COMFY_URL}/api/system_stats", timeout=5).ok:
                return
        except requests.RequestException:
            pass
        time.sleep(2)
    raise SystemExit("ComfyUI không khởi động được, xem data/comfyui.log")


def _upload_image(path):
    path = Path(path)
    content = path.read_bytes()
    # Đặt tên theo nội dung để hai ảnh trùng tên ở hai thư mục không đè nhau.
    name = hashlib.sha256(content).hexdigest()[:16] + path.suffix.lower()
    r = requests.post(f"{settings.COMFY_URL}/api/upload/image", timeout=60,
                      files={"image": (name, content)}, data={"overwrite": "true"})
    r.raise_for_status()
    info = r.json()
    return f"{info['subfolder']}/{info['name']}" if info.get("subfolder") else info["name"]


def _generate(job):
    images = {k: _upload_image(job[k]) for k in ("first_frame", "last_frame") if job[k]}
    r = requests.post(f"{settings.COMFY_URL}/api/prompt", timeout=60, json={"prompt": workflow.build(job, images)})
    if r.status_code == 400:
        raise JobError(f"ComfyUI từ chối workflow: {r.text[:2000]}")
    r.raise_for_status()
    prompt_id = r.json()["prompt_id"]

    while True:
        r = requests.get(f"{settings.COMFY_URL}/api/history/{prompt_id}", timeout=60)
        r.raise_for_status()
        entry = r.json().get(prompt_id)
        if entry:
            break
        time.sleep(2)
    if entry["status"]["status_str"] != "success":
        for kind, data in entry["status"]["messages"]:
            if kind == "execution_error":
                raise JobError(f"{data['node_type']}: {data['exception_message'].strip()}")
        raise JobError("bị dừng giữa chừng")
    for out in entry["outputs"].values():
        for item in out.get("images", []) + out.get("video", []):
            if item["filename"].endswith(".mp4"):
                return settings.OUTPUT_DIR / item["subfolder"] / item["filename"]
    raise JobError("chạy xong nhưng không thấy file mp4")


def run(jobs):
    failed = []
    for i, job in enumerate(jobs, 1):
        label = f"[{i}/{len(jobs)}] {job['id']}"
        rel = f"jobs/{job['id']}.mp4"
        final = settings.OUTPUT_DIR / rel
        if storage.exists(rel):
            print(f"{label}: đã có trên bucket, bỏ qua", flush=True)
            continue
        if not final.exists():
            print(f"{label}: đang tạo...", flush=True)
            started = time.time()
            try:
                made = _generate(job)
            except JobError as e:
                print(f"{label}: LỖI: {e}", flush=True)
                failed.append(job["id"])
                continue
            except requests.ConnectionError:
                raise SystemExit(f"{label}: ComfyUI đã tắt (thường do hết RAM). Xem data/comfyui.log")
            seconds = round(time.time() - started)
            final.parent.mkdir(parents=True, exist_ok=True)
            meta = {**job, "seconds": seconds, "profile": settings.PROFILE_NAME,
                    "weights": settings.CONFIG["weights"], "comfyui": settings.CONFIG["comfyui"]["tag"]}
            final.with_suffix(".json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
            os.replace(made, final)
            print(f"{label}: xong sau {seconds} giây -> {final}", flush=True)
        else:
            print(f"{label}: đã có trên máy", flush=True)
        # Đẩy .json trước, .mp4 sau: có .mp4 trên bucket nghĩa là job đã hoàn tất.
        if final.with_suffix(".json").exists():
            storage.upload(rel[:-4] + ".json")
        storage.upload(rel)
    print(f"Hoàn tất {len(jobs) - len(failed)}/{len(jobs)} job." + (f" Lỗi: {', '.join(failed)}" if failed else ""))
    return 1 if failed else 0
