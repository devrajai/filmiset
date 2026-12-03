#!/usr/bin/env python3
"""hf_check.py — does the Hugging Face token work, and what can it do?"""
import json, os, sys, urllib.error, urllib.request

tok = (os.environ.get("HF_TOKEN") or os.environ.get("HUGGINGFACE_TOKEN")
       or os.environ.get("HUGGING_FACE_TOKEN") or os.environ.get("HF_API_TOKEN") or "").strip()
if not tok:
    print("no Hugging Face secret under any of the four names"); sys.exit(1)
print(f"token length: {len(tok)}  starts: {tok[:4]}…")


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
print(f"\nwhoami -> HTTP {code}")
if code == 200:
    print(f"  user: {d.get('name')}  type: {d.get('type')}  plan: {d.get('plan', 'unknown')}")
else:
    print(f"  {d.get('error')}")

code, d = call("https://router.huggingface.co/v1/chat/completions", {
    "model": "meta-llama/Llama-3.2-3B-Instruct",
    "messages": [{"role": "user", "content": "Reply with the single word OK"}],
    "max_tokens": 8,
})
print(f"\nchat completion -> HTTP {code}")
if code == 200:
    try:
        print("  reply:", d["choices"][0]["message"]["content"].strip()[:60])
        print("\nThe token works for chat completions. Build-time enrichment is possible.")
    except Exception:
        print("  unexpected shape:", json.dumps(d)[:200])
else:
    print(f"  {d.get('error')}")
    print("\nThe token did not reach the chat router. It may lack the Inference permission,"
          " or the free tier may be exhausted for this model.")
