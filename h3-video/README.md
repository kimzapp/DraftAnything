# h3-video

Tạo video bằng MiniMax H3 trên GPU thuê, chuyển máy lúc nào cũng được. Server không giữ gì quan trọng:

| Thứ | Nằm ở đâu |
|---|---|
| Code, danh sách video cần tạo (`jobs/`) | Git |
| Phiên bản ComfyUI và trọng số | Ghim trong `config/models.json` |
| Phiên bản thư viện Python | Ghim trong `requirements.lock` |
| Trọng số (~42 GB) | Tự tải từ Hugging Face |
| Video đã tạo | Bucket S3 hoặc Cloudflare R2 |

## Chuẩn bị (một lần, trên máy của bạn)

1. Đẩy repo này lên một repo GitHub riêng tư (`git init` ngay trong thư mục `h3-video`, tách khỏi repo cha).
2. Tạo bucket R2 hoặc S3 và khóa truy cập chỉ dành cho bucket đó.
3. Sao chép `.env.example` thành `.env` rồi điền. Giữ file này trên máy, không commit.

## Mỗi lần thuê máy mới

Chọn máy **Linux x86_64, driver NVIDIA từ 580** (CUDA 13), **VRAM từ 24 GB**, RAM từ 64 GB, ổ trống từ 70 GB, mạng càng nhanh càng tốt.

```bash
# Trên server
git clone <địa-chỉ-repo> h3-video

# Trên máy của bạn
scp -P <cổng> .env root@<ip>:h3-video/

# Trên server
cd h3-video
nohup bash run.sh batch jobs/example.yaml > batch.log 2>&1 &
tail -f batch.log
```

Lệnh `batch` tự cài môi trường, kiểm tra GPU và bucket, tải trọng số, tạo từng video rồi đẩy lên bucket. Xong hết thì xóa trọng số để trả lại ổ đĩa. `nohup` giúp nó chạy tiếp khi mất kết nối SSH.

**Giữ lại trọng số:** thêm `--keep-models` nếu còn chạy tiếp trên máy này, để lần sau khỏi tải lại: `bash run.sh batch jobs/example.yaml --keep-models`. Nếu có job lỗi hoặc bị ngắt giữa chừng, trọng số luôn được giữ. Lệnh `ui` không tự xóa; dùng `bash run.sh clean` khi cần.

**Chuyển máy giữa chừng:** trả máy cũ, làm lại ba bước trên ở máy mới. Video nào đã có trên bucket thì được bỏ qua.

**Trước khi trả máy:** chạy `bash run.sh sync`. Script không tự tắt máy thuê, nên bạn nhớ tự trả máy khi xong.

## Các lệnh

| Lệnh | Việc |
|---|---|
| `bash run.sh setup` | Tạo `.env` từ mẫu nếu chưa có, cài môi trường |
| `bash run.sh batch jobs/x.yaml` | Tạo mọi video trong file, xong thì xóa trọng số (thêm `--keep-models` để giữ) |
| `bash run.sh check jobs/x.yaml` | Kiểm tra file job, không tạo video |
| `bash run.sh ui` | Mở ComfyUI, đẩy video lên bucket mỗi phút |
| `bash run.sh doctor` | Kiểm tra GPU, RAM, ổ đĩa, bucket |
| `bash run.sh sync` | Đẩy nốt video lên bucket |
| `bash run.sh clean` | Xóa trọng số của cấu hình đang chọn |

Cách viết job: xem `jobs/example.yaml`. Mẫu video dọc, chuyển động nhanh, chất lượng cao, video dài và ảnh → video: xem `jobs/samples.yaml`.

**Giao diện ComfyUI** mặc định chỉ mở cho localhost vì không có mật khẩu. Nếu dùng port viewer (ví dụ Lightning AI), đặt `LISTEN=0.0.0.0` trong `.env`, và chỉ khi link đó yêu cầu đăng nhập. Truy cập qua SSH tunnel: `ssh -p <cổng> -L 8188:localhost:8188 root@<ip>`, rồi mở http://localhost:8188 và chọn Template Library > Video > MiniMax H3. Template này cần thêm một file upscaler không có trong bộ tải sẵn; ComfyUI sẽ nhắc bạn tải. Workflow tự sửa trong giao diện nằm ở `data/user/`, hãy xuất ra JSON và commit nếu muốn giữ.

## Docker (tùy chọn)

Image chứa sẵn môi trường, không chứa trọng số. Build và đẩy từ máy có Docker:

```bash
docker build -t ghcr.io/<tài-khoản>/h3-video .
docker push ghcr.io/<tài-khoản>/h3-video
```

Trên máy ảo có Docker: `docker compose run --rm h3 batch jobs/example.yaml`.

## Khi có lỗi

| Hiện tượng | Cách xử lý |
|---|---|
| "PyTorch không dùng được GPU" | Driver cũ hơn 580: đổi máy khác |
| Lỗi hết bộ nhớ GPU | Đặt `context_windows: true`, giảm `duration` hoặc độ phân giải |
| "ComfyUI đã tắt" | Thường do hết RAM: chọn máy nhiều RAM hơn |
| Lỗi khác | Xem `data/comfyui.log` |

**Nâng phiên bản:** sửa `tag`, `commit` hoặc `revision` trong `config/models.json`, rồi tạo lại lock:

```bash
uv pip compile --python-version 3.13 --python-platform x86_64-manylinux_2_28 --no-annotate --no-header \
  .runtime/ComfyUI/requirements.txt requirements.in -o requirements.lock
```

## Giấy phép mô hình

Trọng số theo [MiniMax H3 Community License](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE). Khi dùng cần nhớ:

- Phạm vi cho phép không gồm EU, Anh, Hàn Quốc và Mỹ. Nên thuê server ngoài các nơi này; video tạo ra cũng không được dùng ở đó.
- Sản phẩm thương mại phải ghi rõ "MiniMax H3" trên giao diện.
- Đăng video công khai phải nói rõ là do máy tạo.
- Không dùng video tạo ra để cải thiện mô hình AI khác.
