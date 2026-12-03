#!/usr/bin/env python3
"""hf_check.py — does a Hugging Face token exist here, and does it work?"""
import json, os, sys, urllib.error, urllib.request

# every name someone might reasonably have used
CANDIDATES = ["HF_TOKEN", "HUGGINGFACE_TOKEN", "HUGGING_FACE_TOKEN", "HF_API_TOKEN",
              "HUGGINGFACE_API_TOKEN", "HUGGINGFACEHUB_API_TOKEN", "HF_API_KEY",
              "HUGGINGFACE_API_KEY", "HUGGING_FACE_API_KEY", "HF_KEY", "HUGGINGFACE_KEY",
              "HF", "HUGGINGFACE", "HUGGING_FACE", "HUB_TOKEN", "HF_ACCESS_TOKEN"]

found = []
for name in CANDIDATES:
    v = os.environ.get(name, "")
    if v:
        found.append((name, v))
        print(f"  {name}: set (length {len(v)}, starts {v[:4]}…)")
    else:
        print(f"  {name}: not set")

if not found:
    print("\nNo Hugging Face token under any of these names.")
    print("Add it at: github.com/devrajai/filmiset/settings/secrets/actions")
    print("Name it exactly HF_TOKEN — that is what the workflows look for.")
    sys.exit(1)

name, tok = found[0]
print(f"\nusing {name}")


def call(url, body=None, timeout=60):
    req = urllib.request.Request(url, data=(json.dumps(body).encode() if body else None),
                                 headers={"Authorization": f"Bearer {tok}",
                                          "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as e:
        return e.code, {"error": e.read().decode("utf-8", "ignore")[:300]}
    except Exception as e:
        return 0, {"error": str(e)[:200]}


code, d = call("https://huggingface.co/api/whoami-v2")
print(f"whoami -> HTTP {code}")
if code == 200:
    print(f"  user: {d.get('name')}  type: {d.get('type')}  plan: {d.get('plan', 'unknown')}")
else:
    print(f"  {d.get('error')}")

code, d = call("https://router.huggingface.co/v1/chat/completions", {
    "model": "meta-llama/Llama-3.2-3B-Instruct",
    "messages": [{"role": "user", "content": "Reply with the single word OK"}],
    "max_tokens": 8,
})
print(f"chat completion -> HTTP {code}")
if code == 200:
    try:
        print("  reply:", d["choices"][0]["message"]["content"].strip()[:60])
        print("\nThe token works. Build-time enrichment is possible.")
    except Exception:
        print("  shape:", json.dumps(d)[:200])
else:
    print(f"  {d.get('error')}")
