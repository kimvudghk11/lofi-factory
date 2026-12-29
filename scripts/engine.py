"""ACE-Step API 서버를 VRAM 6GB, RAM 16GB에 맞춰 켠다. 엔진 원본은 고치지 않는다.

- 생성 모델을 INT8로 줄여 세 모델을 모두 그래픽카드에 둔다(약 4.4GB).
- 모델을 RAM으로 옮겼다 되돌리는 방식(offload)은 옮길 때 메모리가 겹쳐 죽으므로 쓰지 않는다.
- 윈도우의 가상 메모리가 바닥나기 전에 스스로 꺼져 다른 프로그램을 지킨다.
"""
import ctypes, faulthandler, json, os, runpy, shutil, struct, sys, threading, time

faulthandler.enable()  # 엔진이 갑자기 죽으면 어디서 죽었는지 로그에 남긴다
sys.path.insert(0, os.getcwd())
LIMIT_GB = 1.5


class Memory(ctypes.Structure):
    _fields_ = [("size", ctypes.c_ulong), ("load", ctypes.c_ulong)] + [
        (n, ctypes.c_ulonglong) for n in ("total", "free", "total_commit", "free_commit", "total_virtual", "free_virtual", "extended")]


def guard():
    m = Memory(); m.size = ctypes.sizeof(m)
    while ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m)):
        if m.free_commit < LIMIT_GB * 1024**3:
            print(f"[메모리 보호] 가상 메모리가 {m.free_commit / 1024**3:.1f}GB만 남아 엔진을 끈다.", flush=True)
            os._exit(3)
        time.sleep(0.25)


def cap():
    """이 프로세스가 잡을 수 있는 메모리에 상한을 건다. 넘으면 윈도우가 아니라 엔진만 실패한다."""
    m = Memory(); m.size = ctypes.sizeof(m)
    k = ctypes.windll.kernel32; k.GlobalMemoryStatusEx(ctypes.byref(m))
    # 프로세스 집계는 그래픽카드 공유분까지 세어 실제보다 약 2GB 크다. 그래서 남은 양을 그대로 상한으로 써도 2GB쯤 남는다.
    limit = int(m.free_commit)
    if limit < 9 * 1024**3:
        sys.exit(f"[메모리 보호] 쓸 수 있는 가상 메모리가 {m.free_commit / 1024**3:.1f}GB뿐이다. 다른 프로그램을 닫고 다시 켠다.")
    k.CreateJobObjectW.restype = k.GetCurrentProcess.restype = ctypes.c_void_p
    info = (ctypes.c_byte * 144)()  # JOBOBJECT_EXTENDED_LIMIT_INFORMATION(64비트)
    ctypes.c_uint32.from_buffer(info, 16).value = 0x100  # JOB_OBJECT_LIMIT_PROCESS_MEMORY
    ctypes.c_uint64.from_buffer(info, 112).value = limit  # ProcessMemoryLimit
    job = ctypes.c_void_p(k.CreateJobObjectW(None, None))
    ok = k.SetInformationJobObject(job, 9, ctypes.byref(info), 144) and k.AssignProcessToJobObject(job, ctypes.c_void_p(k.GetCurrentProcess()))
    print(f"[메모리 보호] 엔진 상한 {limit / 1024**3:.1f}GB" if ok else "[메모리 보호] 상한을 걸지 못했다. 감시만 한다.", flush=True)


if os.name == "nt":
    cap()
    threading.Thread(target=guard, daemon=True).start()

from acestep.core.generation.handler.init_service_loader import InitServiceLoaderMixin as Loader

load = Loader._load_main_model_from_checkpoint


def squeeze(model, skip=()):
    """선형 층의 가중치를 INT8로 줄인다. 소리 조각 변환부(tokenizer)는 건드리지 않는다.

    torchao의 INT8은 배율을 곱하기 전에 정수로 먼저 곱해서 float16의 한계(65504)를 넘고 NaN이 된다.
    그래서 가중치를 원래 크기로 되돌린 다음 곱한다.
    """
    import torch

    class Int8Linear(torch.nn.Module):
        def __init__(self, old):
            super().__init__()
            self.in_features, self.out_features, self.kind = old.in_features, old.out_features, old.weight.dtype
            full = old.weight.detach().float()
            step = full.abs().amax(1, keepdim=True).clamp(min=1e-12) / 127
            self.register_buffer("small", (full / step).round().to(torch.int8), persistent=False)
            self.register_buffer("step", step, persistent=False)
            self.bias = old.bias

        @property
        def weight(self):
            return (self.small * self.step).to(self.kind)

        def forward(self, x):
            return torch.nn.functional.linear(x, self.weight, self.bias)

    for name, parent in list(model.named_modules()):
        if set(name.split(".")) & set(skip):
            continue
        for key, child in list(parent.named_children()):
            if type(child) is torch.nn.Linear and key not in skip:
                setattr(parent, key, Int8Linear(child))
    torch.cuda.empty_cache()
    print(f"[엔진] VRAM 사용 {torch.cuda.memory_allocated() / 1024**3:.2f}GB", flush=True)


def small_gpu():
    import torch
    return torch.cuda.is_available() and torch.cuda.get_device_properties(0).total_memory < 8 * 1024**3


def trace_nan(model):
    """진단용. 값이 처음 깨지는 층과 그 입력의 크기를 적는다."""
    import torch
    seen = []

    def top(x):
        t = [y for y in (x if isinstance(x, (tuple, list)) else [x]) if torch.is_tensor(y) and y.is_floating_point() and y.numel()]
        return [(str(y.dtype)[6:], tuple(y.shape), bool(y.isfinite().all()), round(y.float().abs().nan_to_num(0, 0, 0).max().item(), 2)) for y in t]

    def hook(name):
        def f(m, args, kwargs, out):
            if len(seen) < 6 and any(not ok for _, _, ok, _ in top(out)):
                seen.append(name)
                print(f"[NaN 추적] {name} {type(m).__name__} 입력 {top(args)} {({k: top(v) for k, v in kwargs.items() if torch.is_tensor(v)})} 출력 {top(out)}", flush=True)
        return f
    for n, m in model.named_modules():
        m.register_forward_hook(hook(n), with_kwargs=True)


def shards(source):
    """모델 파일을 0.5GB씩 나눈 사본을 만든다. 윈도우는 파일을 열 때 그 크기만큼 메모리를 예약하기 때문이다."""
    big = os.path.join(source, "model.safetensors")
    target = os.path.join(os.path.dirname(os.getcwd()), "cache", "shards", os.path.basename(source))
    done = os.path.join(target, "model.safetensors.index.json")
    if not os.path.isfile(big) or os.path.isfile(done):
        return target if os.path.isfile(done) else source
    os.makedirs(target, exist_ok=True)
    for name in os.listdir(source):
        if name != "model.safetensors" and os.path.isfile(os.path.join(source, name)):
            shutil.copy2(os.path.join(source, name), target)
    with open(big, "rb") as f:
        size = struct.unpack("<Q", f.read(8))[0]
        head = json.loads(f.read(size)); head.pop("__metadata__", None)
        groups, room = [], 0
        for key, v in sorted(head.items(), key=lambda x: x[1]["data_offsets"][0]):
            n = v["data_offsets"][1] - v["data_offsets"][0]
            if not groups or room + n > 512 * 1024**2:
                groups.append([]); room = 0
            groups[-1].append((key, v, n)); room += n
        where = {}
        for i, group in enumerate(groups, 1):
            name, at, out = f"model-{i:05d}-of-{len(groups):05d}.safetensors", 0, {"__metadata__": {"format": "pt"}}
            for key, v, n in group:
                out[key] = {**v, "data_offsets": [at, at + n]}; at += n; where[key] = name
            h = json.dumps(out).encode(); h += b" " * (-len(h) % 8)
            with open(os.path.join(target, name), "wb") as g:
                g.write(struct.pack("<Q", len(h))); g.write(h)
                for key, v, n in group:
                    f.seek(8 + size + v["data_offsets"][0]); g.write(f.read(n))
    with open(done, "w", encoding="utf8") as g:  # 마지막에 써서 만들다 만 사본을 쓰지 않는다
        json.dump({"metadata": {"total_size": sum(n for x in groups for _, _, n in x)}, "weight_map": where}, g)
    return target


class streamed:
    """이 안에서 읽는 모델은 RAM에 다 펼치지 않고, 나눈 파일에서 16비트로 바로 그래픽카드에 올린다."""

    def __enter__(self):
        import torch
        from transformers import AutoModel
        self.owner, self.whole = AutoModel, AutoModel.from_pretrained
        extra = {"dtype": torch.float16, "device_map": {"": 0}} if small_gpu() else {}
        AutoModel.from_pretrained = lambda path, **k: self.whole(shards(path) if os.name == "nt" else path, **{**k, **extra})

    def __exit__(self, *_):
        self.owner.from_pretrained = self.whole


load_text = Loader._load_text_encoder_and_tokenizer


def load_model_small(self, **kw):
    with streamed():
        out = load(self, **kw)
    if small_gpu():
        squeeze(self.model, ("tokenizer", "detokenizer"))
    if os.environ.get("LOFI_TRACE_NAN"):
        trace_nan(self.model)
    return out


def load_text_small(self, **kw):
    with streamed():
        out = load_text(self, **kw)
    if small_gpu():
        squeeze(self.text_encoder)
    return out


Loader._load_main_model_from_checkpoint = load_model_small
Loader._load_text_encoder_and_tokenizer = load_text_small
from acestep.audio_utils import AudioSaver

save_mp3 = AudioSaver._save_mp3


def save_mp3_high(self, *a, **k):
    """영상으로 만들 때 한 번 더 압축되므로 원본은 320k로 남긴다."""
    k["mp3_bitrate"] = "320k"
    return save_mp3(self, *a, **k)


AudioSaver._save_mp3 = save_mp3_high

from acestep.core.generation.handler import vae_decode

Decoder = next(c for c in vars(vae_decode).values() if isinstance(c, type) and "tiled_decode" in vars(c))
decode = Decoder.tiled_decode
wide = False  # 한 번 넘친 뒤로는 처음부터 32비트로 변환한다


def decode_safe(self, latents, *a, **k):
    """16비트로 변환하다 값이 넘치면 곡 전체가 깨진다. 그때는 32비트로 다시 변환한다."""
    import torch
    global wide
    kind = next(self.vae.parameters()).dtype
    if not wide:
        out = decode(self, latents, *a, **k)
        broken = (~out.isfinite()).sum().item()
        if not broken:
            return out
        print(f"[엔진] 소리 변환에서 깨진 값 {broken}/{out.numel()}개. 입력 최대 {latents.abs().max().item():.2f}, 표준편차 {latents.float().std().item():.2f}. 32비트로 다시 한다.", flush=True)
        wide = True
        del out
        torch.cuda.empty_cache()
    self.vae.float()
    try:
        out = decode(self, latents.float(), *a, **k)
    finally:
        self.vae.to(kind)
        torch.cuda.empty_cache()
    if not out.isfinite().all():
        raise RuntimeError("소리 변환 결과가 32비트에서도 깨졌다")
    print(f"[엔진] 32비트 변환 최대 크기 {out.abs().max().item():.2f}", flush=True)
    return out


Decoder.tiled_decode = decode_safe
runpy.run_module("acestep.api_server", run_name="__main__", alter_sys=True)
