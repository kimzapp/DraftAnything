# Tùy chọn: chứa sẵn môi trường (không chứa trọng số) để khỏi cài lại trên mỗi máy.
FROM python:3.13-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates \
 && rm -rf /var/lib/apt/lists/* && pip install --no-cache-dir uv
ENV COMFY_DIR=/opt/ComfyUI VENV=/opt/venv DATA_DIR=/workspace/h3-data UV_NO_CACHE=1
WORKDIR /app
COPY run.sh requirements.lock ./
COPY config config
RUN bash run.sh setup
COPY . .
ENTRYPOINT ["bash", "/app/run.sh"]
CMD ["ui"]
