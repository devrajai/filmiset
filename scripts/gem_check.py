#!/usr/bin/env python3
"""gem_check.py — what the Gemini key can actually do."""
import json, os, sys, urllib.error, urllib.request

CANDIDATES = ["GEMINI_API_KEY", "GOOGLE_API_KEY", "GEMINI_KEY", "GOOGLE_GEMINI_API_KEY"]
found = [(n, os.environ.get(n, "")) for n in CANDIDATES if os.environ.get(n)]
if not found:
    print("no Gemini key under any known name"); sys.exit(1)
name, key = found[0]
print(f"using {name} (length {len(key)}, starts {key[:6]}…)")


def get(url, timeout=45):
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "ignore")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "ignore")
    except Exception as e:
        return 0, str(e)[:200]


def post(url, body, timeout=60):
    req = urllib.request.Request(url, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "ignore")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "ignore")
    except Exception as e:
        return 0, str(e)[:200]


code, body = get(f"https://generativelanguage.googleapis.com/v1beta/models?key={key}")
print(f"\nlist models -> {code}")
usable = []
if code == 200:
    d = json.loads(body)
    models = d.get("models") or []
    print(f"  {len(models)} models")
    for m in models:
        n = (m.get("name") or "").replace("models/", "")
        methods = m.get("supportedGenerationMethods") or []
        if "generateContent" in methods and "flash" in n.lower():
            usable.append(n)
    print("  flash models that can generate:", ", ".join(usable[:6]) or "none")
else:
    print("  ", body[:300])

for model in (usable[:3] or ["gemini-2.0-flash", "gemini-1.5-flash"]):
    code, body = post(
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}",
        {"contents": [{"parts": [{"text": "Reply with the single word OK"}]}],
         "generationConfig": {"maxOutputTokens": 8}})
    print(f"\n{model} -> {code}")
    if code == 200:
        try:
            d = json.loads(body)
            txt = d["candidates"][0]["content"]["parts"][0]["text"].strip()
            print("  reply:", txt[:40])
            print("  THIS MODEL WORKS")
            break
        except Exception:
            print("  shape:", body[:200])
    else:
        print("  ", body[:240].replace("\n", " "))
