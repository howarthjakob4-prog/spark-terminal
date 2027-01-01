#!/usr/bin/env python3
"""Convert Ferrum Apex Mini PEFT LoRA adapter (Qwen3) to llama.cpp GGUF LoRA.
One-time build tool: pip install safetensors gguf numpy
Usage: convert_adapter.py <adapter_dir> <out.gguf>
"""
import json, re, sys
import numpy as np
from safetensors import safe_open
import gguf

MAP = {
    "self_attn.q_proj": "attn_q", "self_attn.k_proj": "attn_k",
    "self_attn.v_proj": "attn_v", "self_attn.o_proj": "attn_output",
    "mlp.gate_proj": "ffn_gate", "mlp.up_proj": "ffn_up", "mlp.down_proj": "ffn_down",
}
adapter_dir, out = sys.argv[1], sys.argv[2]
cfg = json.load(open(f"{adapter_dir}/adapter_config.json"))
assert "Qwen3" in cfg["base_model_name_or_path"], cfg["base_model_name_or_path"]
w = gguf.GGUFWriter(out, "qwen3")
w.add_type(gguf.GGUFType.ADAPTER)
w.add_string(gguf.Keys.Adapter.TYPE, "lora")
w.add_float32(gguf.Keys.Adapter.LORA_ALPHA, float(cfg["lora_alpha"]))
n = 0
with safe_open(f"{adapter_dir}/adapter_model.safetensors", framework="numpy") as f:
    for name in f.keys():
        m = re.search(r"layers\.(\d+)\.(.+?)\.lora_([AB])\.weight$", name)
        if not m or m.group(2) not in MAP:
            raise SystemExit(f"unexpected tensor {name}")
        t = f.get_tensor(name)
        if t.dtype == np.float16:
            pass
        elif str(t.dtype) == "bfloat16" or t.dtype == np.uint16:
            t = (t.astype(np.uint32) << 16).view(np.float32).astype(np.float16)
        else:
            t = t.astype(np.float16)
        w.add_tensor(f"blk.{m.group(1)}.{MAP[m.group(2)]}.weight.lora_{m.group(3).lower()}",
                     np.ascontiguousarray(t))
        n += 1
w.write_header_to_file(); w.write_kv_data_to_file(); w.write_tensors_to_file(); w.close()
print(f"wrote {out}: {n} tensors, alpha={cfg['lora_alpha']}, base={cfg['base_model_name_or_path']}")
