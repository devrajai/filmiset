#!/usr/bin/env python3
"""deploy_vercel.py — deploy a folder to Vercel through the REST API.

The CLI is not used here on purpose. The token in this repository is valid — GET /v2/user returns 200
and names the account — but `vercel deploy --token` answers "not valid" for it, because the CLI does
not yet accept the newer vck_ token format. The API does. Deploying through the API also means the
files go up exactly as they are on disk, with no build step and no framework detection to get wrong.

    python3 deploy_vercel.py --dir dist --project filmiset
"""
import argparse, base64, json, os, sys, time, urllib.error, urllib.request

API = "https://api.vercel.com"


def call(method, path, token, body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(API + path, data=data, method=method, headers={
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "User-Agent": "filmiset-deploy",
    })
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            return json.loads(r.read().decode("utf-8") or "{}"), None
    except urllib.error.HTTPError as e:
        return None, f"HTTP {e.code}: {e.read().decode('utf-8', 'ignore')[:300]}"
    except Exception as e:
        return None, str(e)[:200]


def collect(root):
    """Every file, text inline and binary as base64. A poster or an icon cannot be sent as text."""
    out = []
    for dirpath, _, names in os.walk(root):
        for n in sorted(names):
            p = os.path.join(dirpath, n)
            rel = os.path.relpath(p, root).replace(os.sep, "/")
            raw = open(p, "rb").read()
            try:
                out.append({"file": rel, "data": raw.decode("utf-8")})
            except UnicodeDecodeError:
                out.append({"file": rel, "data": base64.b64encode(raw).decode("ascii"),
                            "encoding": "base64"})
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default="dist")
    ap.add_argument("--project", default="filmiset")
    ap.add_argument("--team", default="")
    ap.add_argument("--timeout", type=int, default=300)
    a = ap.parse_args()

    token = os.environ.get("VERCEL_TOKEN", "").strip()
    if not token:
        print("VERCEL_TOKEN is not set"); sys.exit(1)
    if not os.path.isdir(a.dir):
        print(f"{a.dir} does not exist"); sys.exit(1)

    q = f"?teamId={a.team}" if a.team else ""
    who, err = call("GET", "/v2/user" + q, token)
    if err:
        print(f"the token is not accepted by the API — {err}")
        sys.exit(1)
    user = (who or {}).get("user") or {}
    print(f"account: {user.get('username')} <{user.get('email')}>")

    files = collect(a.dir)
    total = sum(len(f["data"]) for f in files)
    print(f"uploading {len(files)} files, {total/1024/1024:.1f} MB")

    # One request per file, then a manifest of sha references. Sending the files inline in the
    # deployment body hit Vercel's 10 MB request limit — the folder is 16 MB — so each file goes to
    # /v2/files first and the deployment only carries its sha.
    uploaded, failed = [], []
    for f in files:
        raw = f["data"].encode("ascii") if f.get("encoding") == "base64" else f["data"].encode("utf-8")
        req = urllib.request.Request(
            API + "/v2/files" + q, data=raw, method="POST",
            headers={"Authorization": f"Bearer {token}",
                     "Content-Type": "application/octet-stream",
                     "x-vercel-digest": __import__("hashlib").sha1(raw).hexdigest(),
                     "User-Agent": "filmiset-deploy"})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                json.loads(r.read().decode("utf-8") or "{}")
            uploaded.append({"file": f["file"],
                             "sha": __import__("hashlib").sha1(raw).hexdigest(),
                             "size": len(raw)})
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "ignore")[:160]
            # 409 means this exact content is already on Vercel, which is fine
            if e.code == 409:
                uploaded.append({"file": f["file"],
                                 "sha": __import__("hashlib").sha1(raw).hexdigest(),
                                 "size": len(raw)})
            else:
                failed.append(f"{f['file']}: HTTP {e.code} {body}")
        except Exception as e:
            failed.append(f"{f['file']}: {str(e)[:80]}")
    print(f"  uploaded {len(uploaded)}/{len(files)}" + (f", {len(failed)} failed" if failed else ""))
    for x in failed[:5]:
        print(f"    {x}")
    if not uploaded:
        print("nothing uploaded"); sys.exit(1)

    body = {
        "name": a.project,
        "files": uploaded,
        "target": "production",
        "projectSettings": {
            "framework": None, "buildCommand": None, "installCommand": None,
            "outputDirectory": None, "rootDirectory": None,
        },
    }
    dep, err = call("POST", "/v13/deployments" + q, token, body)
    if err:
        print(f"deployment rejected — {err}")
        sys.exit(1)

    url = dep.get("url") or ""
    dep_id = dep.get("id") or ""
    print(f"created: {dep_id}  https://{url}")

    deadline = time.time() + a.timeout
    state = dep.get("readyState") or dep.get("status") or "QUEUED"
    while time.time() < deadline:
        if state in ("READY", "ERROR", "CANCELED"):
            break
        time.sleep(6)
        info, err = call("GET", f"/v13/deployments/{dep_id}" + q, token)
        if err:
            print(f"  poll failed — {err}"); continue
        state = info.get("readyState") or info.get("status") or state
        print(f"  {state}")

    if state == "READY":
        print(f"\ndeployed to production: https://{url}")
        return
    print(f"\ndeployment ended in state {state}")
    sys.exit(1)


if __name__ == "__main__":
    main()
