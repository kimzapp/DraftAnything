import argparse
import os
import shutil
import sys
import time

from . import jobs, models, runner, settings, storage


def doctor():
    import torch

    ok = True
    if torch.cuda.is_available():
        gpu = torch.cuda.get_device_properties(0)
        print(f"GPU:   {gpu.name}, {gpu.total_memory / 2**30:.0f} GB VRAM")
    elif os.environ.get("ALLOW_CPU") == "1":
        print("GPU:   không có (ALLOW_CPU=1)")
    else:
        print("GPU:   PyTorch không dùng được GPU. Chạy nvidia-smi: driver phải từ 580 trở lên.")
        ok = False
    ram = os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 2**30
    print(f"RAM:   {ram:.0f} GB" + ("  (nên có từ 64 GB)" if ram < 60 else ""))
    settings.DATA_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Đĩa:   trống {shutil.disk_usage(settings.DATA_DIR).free / 1e9:.0f} GB tại {settings.DATA_DIR}")
    missing = models.missing()
    print(f"Model: cấu hình {settings.PROFILE_NAME}, " + (f"còn thiếu {len(missing)} file (tổng ~{settings.disk_gb()} GB)" if missing else "đã đủ"))
    if storage.BUCKET:
        try:
            storage.check()
            print(f"Lưu:   bucket {storage.BUCKET}/{storage.PREFIX}")
        except Exception as e:
            print(f"Lưu:   KHÔNG vào được bucket {storage.BUCKET}: {e}")
            ok = False
    else:
        print("Lưu:   CHƯA cấu hình S3_BUCKET, video sẽ mất khi trả máy")
    return ok


def main():
    p = argparse.ArgumentParser(prog="h3")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("doctor")
    sub.add_parser("models")
    sub.add_parser("clean")
    for name in ("check", "batch"):
        sub.add_parser(name).add_argument("file")
    s = sub.add_parser("sync")
    s.add_argument("--loop", type=int, default=0, metavar="GIÂY")
    a = p.parse_args()

    if a.cmd == "doctor":
        return 0 if doctor() else 1
    if a.cmd == "models":
        models.download()
    elif a.cmd == "clean":
        models.clean()
    elif a.cmd == "check":
        for j in jobs.load(a.file):
            print(f"{j['id']}: {j['width']}x{j['height']}, {jobs.frame_count(j['duration'])} khung, {j['steps']} bước")
    elif a.cmd == "batch":
        todo = jobs.load(a.file)
        runner.wait_ready()
        return runner.run(todo)
    elif a.cmd == "sync":
        while True:
            try:
                n = storage.sync(min_age=30 if a.loop else 0)
                if not a.loop:
                    print(f"Đã đẩy {n} file." if storage.BUCKET else "Chưa cấu hình S3_BUCKET.")
                    return 0
            except Exception as e:
                if not a.loop:
                    raise
                print(f"Đồng bộ lỗi, sẽ thử lại: {e}", file=sys.stderr, flush=True)
            time.sleep(a.loop)
    return 0


if __name__ == "__main__":
    sys.exit(main())
