"""Dựng workflow ComfyUI (định dạng API) cho H3.

Theo template chính thức video_minimax_h3_t2v / _i2v, bỏ các nhánh không dùng.
"""
from pathlib import PurePosixPath

from . import settings
from .jobs import FPS, frame_count


def build(job, images=None):
    """images: {"first_frame": tên file đã upload, "last_frame": ...}"""
    files = {k: PurePosixPath(v).name for k, v in settings.profile().items()}
    g = {}

    def node(key, kind, **inputs):
        g[key] = {"class_type": kind, "inputs": inputs}
        return [key, 0]

    model = node("unet", "UNETLoader", unet_name=files["diffusion"], weight_dtype="default")
    if job["turbo"]:
        model = node("turbo", "LoraLoaderModelOnly", model=model, lora_name=files["turbo_lora"], strength_model=1.0)
    if job["context_windows"]:
        model = node(
            "windows", "MiniMaxH3ContextWindows", model=model, context_length=124, context_overlap=39,
            fuse_method="pyramid", freenoise=True, split_conds_to_windows=False, sequential_steps=0, carry_frames=5,
        )
    clip = node("clip", "CLIPLoader", clip_name=files["text_encoder"], type="minimax", device="default")
    video_vae = node("video_vae", "VAELoader", vae_name=files["video_vae"])
    audio_vae = node("audio_vae", "VAELoader", vae_name=files["audio_vae"])

    frames = {k: node(k, "LoadImage", image=v) for k, v in (images or {}).items()}
    cond = node(
        "cond", "MiniMaxH3ImageToVideo", clip=clip, vae=video_vae, prompt=job["prompt"],
        width=job["width"], height=job["height"], length=frame_count(job["duration"]), **frames,
    )
    samples = node(
        "sample", "SamplerCustomAdvanced",
        noise=node("noise", "RandomNoise", noise_seed=job["seed"]),
        guider=node("guider", "BasicGuider", model=model, conditioning=cond),
        sampler=node("sampler", "KSamplerSelect", sampler_name="res_multistep"),
        sigmas=node("sigmas", "BasicScheduler", model=model, scheduler="simple", steps=job["steps"], denoise=1.0),
        latent_image=["cond", 1],
    )
    video = node(
        "video", "CreateVideo", fps=float(FPS),
        images=node("decode_video", "VAEDecode", samples=samples, vae=video_vae),
        audio=node("decode_audio", "VAEDecodeAudio", samples=samples, vae=audio_vae),
    )
    node("save", "SaveVideo", video=video, filename_prefix=f"tmp/{job['id']}",
         **{"format": "mp4", "format.codec": "h264"})
    return g
