import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from h3 import jobs, models, runner, settings, storage, workflow


def write(tmp_path, text):
    p = tmp_path / "j.yaml"
    p.write_text(text, encoding="utf-8")
    return p


@pytest.mark.parametrize("seconds,frames", [(4, 107), (5, 124), (15, 362)])
def test_frame_count(seconds, frames):
    assert jobs.frame_count(seconds) == frames
    assert frames % 17 == 5


def test_id_changes_with_content(tmp_path):
    def job_id(prompt):
        return jobs.load(write(tmp_path, f"jobs: [{{name: a, prompt: {prompt}}}]"))[0]["id"]
    assert job_id("x") == job_id("x") != job_id("y")


def test_id_follows_image_content_not_path(tmp_path):
    (tmp_path / "a.png").write_bytes(b"1")
    p = write(tmp_path, "jobs: [{name: a, prompt: x, first_frame: a.png}]")
    before = jobs.load(p)[0]["id"]
    (tmp_path / "a.png").write_bytes(b"2")
    assert jobs.load(p)[0]["id"] != before


@pytest.mark.parametrize("body", [
    "{name: a}", "{name: a, prompt: x, duration: 20}", "{name: a, prompt: x, width: 1376}",
    "{name: a, prompt: x, typo: 1}", "{name: 'a/b', prompt: x}", "{name: a, prompt: x, first_frame: no.png}",
])
def test_rejects_bad_jobs(tmp_path, body):
    with pytest.raises(SystemExit):
        jobs.load(write(tmp_path, f"jobs: [{body}]"))


def test_workflow_links_resolve(tmp_path):
    job = jobs.load(write(tmp_path, "jobs: [{name: a, prompt: x, turbo: true, context_windows: true}]"))[0]
    g = workflow.build(job, {"first_frame": "a.png"})
    for n in g.values():
        for v in n["inputs"].values():
            if isinstance(v, list):
                assert v[0] in g
    assert g["sigmas"]["inputs"]["steps"] == 8


def test_clean_only_removes_current_profile(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "MODELS_DIR", tmp_path)
    other = tmp_path / "loras" / "cua-toi.safetensors"
    for f in [*(tmp_path / n for n in settings.profile().values()), other]:
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(b"x")
    models.clean()
    assert len(models.missing()) == len(settings.profile())
    assert other.exists()
    models.clean()                                    # chạy lại không lỗi


@pytest.fixture
def comfy(tmp_path, monkeypatch):
    """ComfyUI giả: prompt chứa 'bad' thì lỗi, còn lại tạo file mp4."""
    monkeypatch.setattr(settings, "OUTPUT_DIR", tmp_path / "out")
    seen = []

    class H(BaseHTTPRequestHandler):
        def log_message(self, *a): pass

        def reply(self, obj):
            self.send_response(200)
            self.end_headers()
            self.wfile.write(json.dumps(obj).encode())

        def do_POST(self):
            g = json.loads(self.rfile.read(int(self.headers["Content-Length"])))["prompt"]
            seen.append(g)
            self.reply({"prompt_id": str(len(seen) - 1)})

        def do_GET(self):
            pid = self.path.split("/")[-1]
            g = seen[int(pid)]
            if "bad" in g["cond"]["inputs"]["prompt"]:
                st = {"status_str": "error", "messages": [["execution_error", {"node_type": "X", "exception_message": "OOM"}]]}
                return self.reply({pid: {"status": st, "outputs": {}}})
            name = g["save"]["inputs"]["filename_prefix"].split("/")[1] + "_00001_.mp4"
            f = settings.OUTPUT_DIR / "tmp" / name
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_bytes(b"mp4")
            self.reply({pid: {"status": {"status_str": "success", "messages": []},
                              "outputs": {"save": {"images": [{"filename": name, "subfolder": "tmp", "type": "output"}]}}}})

    srv = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    monkeypatch.setattr(settings, "COMFY_URL", f"http://127.0.0.1:{srv.server_port}")
    yield seen
    srv.shutdown()


def test_resume_and_failure(tmp_path, comfy, monkeypatch):
    remote = set()
    monkeypatch.setattr(storage, "exists", lambda rel: rel in remote)
    monkeypatch.setattr(storage, "upload", remote.add)
    todo = jobs.load(write(tmp_path, "jobs: [{name: a, prompt: x}, {name: b, prompt: bad}, {name: c, prompt: y}]"))
    assert runner.run(todo) == 1                      # b lỗi nhưng c vẫn chạy
    assert len(comfy) == 3 and len(remote) == 4       # a, c: .mp4 + .json
    monkeypatch.setattr(settings, "OUTPUT_DIR", tmp_path / "may-moi")
    assert runner.run([todo[0], todo[2]]) == 0        # máy mới: không tạo lại
    assert len(comfy) == 3
