"""Đường dẫn và cấu hình, đọc từ biến môi trường (run.sh nạp .env trước)."""
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("DATA_DIR") or ROOT / "data").resolve()
MODELS_DIR = DATA_DIR / "models"
OUTPUT_DIR = DATA_DIR / "output"
PORT = int(os.environ.get("PORT") or 8188)
COMFY_URL = f"http://127.0.0.1:{PORT}"

CONFIG = json.loads((ROOT / "config" / "models.json").read_text(encoding="utf-8"))
PROFILE_NAME = os.environ.get("MODEL_PROFILE") or "24gb"


def profile():
    """Các file trọng số của cấu hình đang chọn: {vai trò: đường dẫn trong repo HF}."""
    if PROFILE_NAME not in CONFIG["profiles"]:
        raise SystemExit(f"MODEL_PROFILE={PROFILE_NAME!r} không có. Chọn: {', '.join(CONFIG['profiles'])}")
    p = {**CONFIG["common"], **CONFIG["profiles"][PROFILE_NAME]}
    p.pop("disk_gb")
    return p


def disk_gb():
    return CONFIG["profiles"][PROFILE_NAME]["disk_gb"]
