#!/usr/bin/env bash
# Điểm vào duy nhất. Xem: bash run.sh help
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CALLER_PWD="$PWD"
cd "$ROOT"

if [ -f .env ]; then
  set -a
  # tr: phòng khi .env được soạn trên Windows (xuống dòng CRLF)
  . <(tr -d '\r' < .env)
  set +a
fi
export DATA_DIR="${DATA_DIR:-$ROOT/data}"
export PORT="${PORT:-8188}"
COMFY_DIR="${COMFY_DIR:-$ROOT/.runtime/ComfyUI}"
VENV="${VENV:-$ROOT/.runtime/venv}"
PY="$VENV/bin/python"
PIDS=()

cleanup() { for p in "${PIDS[@]:-}"; do [ -n "$p" ] && kill "$p" 2>/dev/null || true; done; }
trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

config() { sed -n "s/.*\"$1\": \"\(.*\)\".*/\1/p" config/models.json | head -1; }

setup() {
  # Kiểm tra trước khi đụng tới venv đang dùng được
  [ -f requirements.lock ] || { echo "Thiếu $ROOT/requirements.lock. Lấy lại: git checkout -- requirements.lock"; exit 1; }
  # Dấu vân tay của môi trường: đổi lock hoặc phiên bản ComfyUI thì cài lại
  local want
  # "copy": đổi cách cài thì máy cũ cũng cài lại
  want="$( (cat requirements.lock config/models.json; echo copy) | sha256sum | cut -c1-16)"
  [ "$(cat "$VENV/.h3-setup" 2>/dev/null || true)" = "$want" ] && return

  command -v git >/dev/null || { echo "Thiếu git: apt-get install -y git"; exit 1; }
  if ! command -v uv >/dev/null; then
    echo "== Cài uv"
    if command -v curl >/dev/null; then
      curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$ROOT/.runtime/bin" UV_NO_MODIFY_PATH=1 sh
      export PATH="$ROOT/.runtime/bin:$PATH"
    else
      echo "Thiếu curl: apt-get install -y curl"; exit 1
    fi
  fi

  echo "== ComfyUI $(config tag)"
  [ -d "$COMFY_DIR/.git" ] || git init -q "$COMFY_DIR"
  git -C "$COMFY_DIR" fetch -q --depth 1 "$(sed -n '/"comfyui"/,/}/s/.*"repo": "\(.*\)".*/\1/p' config/models.json)" "$(config commit)"
  git -C "$COMFY_DIR" -c advice.detachedHead=false checkout -q -f FETCH_HEAD

  echo "== Thư viện Python"
  # copy: ComfyUI (aiohttp) trả 404 cho file JS là symlink trỏ ra cache của uv
  uv venv -q --clear --python 3.13 "$VENV"
  uv pip sync -q --link-mode copy --python "$PY" requirements.lock
  echo "$want" > "$VENV/.h3-setup"
}

# Chỉ gọi từ lệnh setup: trong Docker, .env toàn giá trị trống sẽ đè biến môi trường của compose
create_env() {
  if [ -f .env ] || [ ! -f .env.example ]; then return; fi
  (umask 077 && cp .env.example .env)
  echo "Đã tạo .env từ .env.example. Mở ra điền S3_BUCKET và khóa truy cập trước khi tạo video."
}

# Chỉ dùng thư viện chuẩn nên không cần cài môi trường trước
clean_models() {
  local py="$PY"
  [ -x "$py" ] || py=python3
  "$py" -c "from h3 import models; models.clean()"
}

start_comfy() {
  mkdir -p "$DATA_DIR"/{models,output,input,user}
  local args=(--listen "${LISTEN:-127.0.0.1}" --port "$PORT" --disable-auto-launch
    --models-directory "$DATA_DIR/models" --output-directory "$DATA_DIR/output"
    --input-directory "$DATA_DIR/input" --user-directory "$DATA_DIR/user" --force-output-rerun)
  [ "${ALLOW_CPU:-}" = 1 ] && args+=(--cpu)
  # COMFY_ARGS: cờ thêm, ví dụ "--reserve-vram 1"
  # shellcheck disable=SC2206
  args+=(${COMFY_ARGS:-})
  "$PY" "$COMFY_DIR/main.py" "${args[@]}" > "$DATA_DIR/comfyui.log" 2>&1 &
  COMFY_PID=$!
  PIDS+=("$COMFY_PID")
}

cmd="${1:-help}"; shift || true
case "$cmd" in
  setup) create_env; setup; echo "Môi trường sẵn sàng." ;;
  clean) clean_models ;;
  doctor|models|sync) setup; "$PY" -m h3 "$cmd" "$@" ;;
  check|batch)
    keep=0; file=""
    for a in "$@"; do
      case "$a" in
        --keep-models) keep=1 ;;
        -*) echo "Không hiểu tùy chọn $a"; exit 1 ;;
        *) [ -z "$file" ] || { echo "Mỗi lần chỉ chạy một file job."; exit 1; }
           file="$a" ;;
      esac
    done
    [ -n "$file" ] || { echo "Dùng: bash run.sh $cmd jobs/ten-file.yaml"; exit 1; }
    file="$(cd "$CALLER_PWD" && realpath "$file")"
    setup
    "$PY" -m h3 check "$file"
    [ "$cmd" = check ] && exit 0
    "$PY" -m h3 doctor
    "$PY" -m h3 models
    start_comfy
    "$PY" -m h3 batch "$file" || { code=$?; echo "Chưa xong hết nên giữ lại trọng số để chạy lại."; exit "$code"; }
    if [ "$keep" = 0 ]; then
      # Tắt ComfyUI trước: file đang mở mà bị xóa thì ổ đĩa chưa được trả chỗ
      kill "$COMFY_PID" 2>/dev/null || true
      wait "$COMFY_PID" 2>/dev/null || true
      clean_models
    fi
    ;;
  ui)
    setup
    "$PY" -m h3 doctor
    "$PY" -m h3 models
    start_comfy
    "$PY" -m h3 sync --loop 60 &
    PIDS+=("$!")
    echo "ComfyUI: http://localhost:$PORT (log: $DATA_DIR/comfyui.log). Ctrl+C để dừng."
    wait "$COMFY_PID"
    ;;
  *)
    cat <<'H'
bash run.sh batch jobs/x.yaml   Tạo mọi video trong file (tự cài đặt, tự tải trọng số, xong thì xóa trọng số)
    --keep-models               Giữ lại trọng số sau khi chạy xong
bash run.sh ui                  Mở giao diện ComfyUI, tự đẩy video lên bucket mỗi phút
bash run.sh check jobs/x.yaml   Kiểm tra file job, không tạo video
bash run.sh doctor              Kiểm tra GPU, RAM, ổ đĩa, bucket
bash run.sh sync                Đẩy nốt video lên bucket trước khi trả máy
bash run.sh clean               Xóa trọng số của cấu hình đang chọn
bash run.sh setup | models      Chỉ cài môi trường | chỉ tải trọng số
H
    ;;
esac
