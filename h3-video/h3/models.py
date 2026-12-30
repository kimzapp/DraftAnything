"""Tải trọng số đúng phiên bản đã ghim. Chạy lại thì bỏ qua file đã đủ."""
import os
import shutil

from . import settings


def missing():
    return [f for f in settings.profile().values() if not (settings.MODELS_DIR / f).exists()]


def download():
    todo = missing()
    if not todo:
        print("Trọng số: đã đủ.")
        return
    from huggingface_hub import hf_hub_download

    settings.MODELS_DIR.mkdir(parents=True, exist_ok=True)
    weights = settings.CONFIG["weights"]
    if len(todo) == len(settings.profile()):
        free = shutil.disk_usage(settings.MODELS_DIR).free / 1e9
        need = settings.disk_gb() + 5
        if free < need:
            raise SystemExit(f"Ổ đĩa còn {free:.0f} GB, cần khoảng {need} GB tại {settings.MODELS_DIR}")
    for i, name in enumerate(todo, 1):
        print(f"[{i}/{len(todo)}] {name}", flush=True)
        # File chỉ xuất hiện ở đích sau khi tải xong, nên bị ngắt giữa chừng vẫn an toàn.
        hf_hub_download(
            weights["repo"], name, revision=weights["revision"],
            local_dir=settings.MODELS_DIR, token=os.environ.get("HF_TOKEN") or None,
        )


def clean():
    """Xóa trọng số của cấu hình đang chọn. File khác trong thư mục models được giữ nguyên."""
    freed = 0
    for name in settings.profile().values():
        path = settings.MODELS_DIR / name
        if path.exists():
            freed += path.stat().st_size
            path.unlink()
    print(f"Đã xóa trọng số, trả lại {freed / 1e9:.0f} GB.")
