"""Đẩy kết quả lên S3/R2. Không cấu hình S3_BUCKET thì chỉ lưu trên máy."""
import os
import time

from . import settings

BUCKET = os.environ.get("S3_BUCKET") or ""
PREFIX = (os.environ.get("S3_PREFIX") or "h3-video").strip("/")
_client = None


def client():
    global _client
    if _client is None:
        import boto3
        from botocore.config import Config

        _client = boto3.client(
            "s3",
            endpoint_url=os.environ.get("S3_ENDPOINT_URL") or None,
            region_name=os.environ.get("AWS_REGION") or "auto",
            # R2 và một số dịch vụ tương thích S3 không hỗ trợ checksum mặc định mới của boto3.
            config=Config(request_checksum_calculation="when_required",
                          response_checksum_validation="when_required"),
        )
    return _client


def check():
    """Báo lỗi khóa/bucket ngay từ đầu, trước khi tốn tiền tải trọng số."""
    if BUCKET:
        client().list_objects_v2(Bucket=BUCKET, Prefix=PREFIX, MaxKeys=1)


def exists(rel):
    if not BUCKET:
        return False
    key = f"{PREFIX}/{rel}"
    found = client().list_objects_v2(Bucket=BUCKET, Prefix=key, MaxKeys=1).get("Contents", [])
    return any(o["Key"] == key for o in found)


def upload(rel):
    if BUCKET:
        client().upload_file(str(settings.OUTPUT_DIR / rel), BUCKET, f"{PREFIX}/{rel}")


def sync(min_age=30):
    """Đẩy mọi file trong output chưa có trên bucket (hoặc khác dung lượng)."""
    if not BUCKET:
        return 0
    remote = {}
    for page in client().get_paginator("list_objects_v2").paginate(Bucket=BUCKET, Prefix=f"{PREFIX}/"):
        for o in page.get("Contents", []):
            remote[o["Key"]] = o["Size"]
    count = 0
    for path in sorted(settings.OUTPUT_DIR.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(settings.OUTPUT_DIR).as_posix()
        stat = path.stat()
        if rel.startswith("tmp/") or time.time() - stat.st_mtime < min_age:
            continue
        if remote.get(f"{PREFIX}/{rel}") != stat.st_size:
            upload(rel)
            count += 1
            print(f"Đã đẩy {rel}", flush=True)
    return count
