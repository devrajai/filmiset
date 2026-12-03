#!/usr/bin/env python3
"""hf_check.py — what the Hugging Face token can actually do.

whoami answering 200 only proves the token exists. A 403 on the chat router means something specific,
and the message says which: a gated model whose licence has not been accepted, a token without the
Inference permission, or an account with no Inference Providers credit. So this prints the body and
tries a few models, including small ones that are not gated, to separate "the token is wrong" from
"this model needs a licence click".
"""
import json, os, sys, urllib.error, urllib.request

CANDIDATES = ["HF_TOKEN", "HUGGINGFACE_TOKEN", "HUGGING_FACE_TOKEN", "HF_API_TOKEN",
              "HUGGINGFACE_API_TOKEN", "HUGGINGFACEHUB_API_TOKEN", "HF_API_KEY",
              "HUGGINGFACE_API_KEY", "HF_KEY", "HUB_TOKEN", "HF_ACCESS_TOKEN"]
found = [(n, os.environ.get(n, "")) for n in CANDIDATES if os.environ.get(n)]
if not found:
    print("no token under any known name"); sys.exit(1)
name, tok = found[0]
print(f"using {name} (length {len(tok)}, starts {tok[:4]}…)")


def call(url, body=None, timeout=60):
    req = urllib.request.Request(url, data=(json.dumps(body).encode() if body else None),
                                 headers={"Authorization": f"Bearer {tok}",
                                          "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "ignore")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "ignore")
    except Exception as e:
        return 0, str(e)[:200]


code, body = call("https://huggingface.co/api/whoami-v2")
print(f"\nwhoami -> {code}")
if code == 200:
    d = json.loads(body)
    print(f"  user: {d.get('name')}  type: {d.get('type')}")
    auth = (d.get("auth") or {})
    at = auth.get("accessToken") or {}
    print(f"  token role: {at.get('role')}  fineGrained: {bool(at.get('fineGrained'))}")
    perms = at.get("permissions") or []
    if perms:
        print(f"  permissions: {', '.join(sorted({p.get('type', '') for p in perms}))[:200]}")

# a gated model first, then small ones that are not gated
MODELS = [
    "meta-llama/Llama-3.2-3B-Instruct",
    "HuggingFaceTB/SmolLM3-3B",
    "Qwen/Qwen2.5-1.5B-Instruct",
    "mistralai/Mistral-7B-Instruct-v0.3",
]
for m in MODELS:
    code, body = call("https://router.huggingface.co/v1/chat/completions", {
        "model": m,
        "messages": [{"role": "user", "content": "Reply with the single word OK"}],
        "max_tokens": 8,
    })
    print(f"\n{m}")
    print(f"  HTTP {code}")
    if code == 200:
        try:
            d = json.loads(body)
            print("  reply:", d["choices"][0]["message"]["content"].strip()[:40])
            print("  THIS MODEL WORKS")
        except Exception:
            print("  shape:", body[:160])
    else:
        print("  ", body[:260].replace("\n", " "))
