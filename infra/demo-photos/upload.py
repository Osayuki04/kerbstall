"""
Uploads the demo photos to Supabase Storage (public bucket "demo"), where the demo seed points.

Photos are from Unsplash (https://unsplash.com/license), downloaded at 1600px. Run from the repo root:
    python infra/demo-photos/upload.py
Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment or from .env.supabase. Never prints them.
Safe to run again: files are overwritten.
"""
import json
import os
import pathlib
import sys
import urllib.error
import urllib.request

# path in the bucket -> Unsplash photo id
PHOTOS = {
    "ivyhair/cover.jpg": "1519699047748-de8e457a634e",
    "ivyhair/1.jpg": "1560066984-138dadb4c035",
    "ivyhair/2.jpg": "1562322140-8baeececf3df",
    "ivyhair/3.jpg": "1595476108010-b4d1f102b1b1",
    "ivyhair/4.jpg": "1634449571010-02389ed0f9b0",
    "ivyhair/5.jpg": "1580618672591-eb180b1a973f",
    "sharplines/cover.jpg": "1585747860715-2ba37e788b70",
    "sharplines/1.jpg": "1599351431202-1e0f0137899a",
    "sharplines/2.jpg": "1605497788044-5a32c7078486",
    "sharplines/3.jpg": "1503951914875-452162b0f3f1",
    "sharplines/4.jpg": "1621605815971-fbc98d665033",
    "sharplines/5.jpg": "1621607512214-68297480165e",
    "mamats/cover.jpg": "1512058564366-18510be2db19",
    "mamats/1.jpg": "1604908176997-125f25cc6f3d",
    "mamats/2.jpg": "1504674900247-0877df9cc836",
    "mamats/3.jpg": "1556910103-1c02745aae4d",
    "mamats/jollof.jpg": "1512058564366-18510be2db19",
    "mamats/egusi.jpg": "1604908176997-125f25cc6f3d",
    "crumbandco/cover.jpg": "1509440159596-0249088772ff",
    "crumbandco/1.jpg": "1586444248902-2f64eddc13df",
    "crumbandco/2.jpg": "1549931319-a545dcf3bc73",
    "crumbandco/3.jpg": "1509365465985-25d11c17e812",
    "crumbandco/4.jpg": "1578985545062-69928b1d9587",
    "crumbandco/sourdough.jpg": "1586444248902-2f64eddc13df",
    "crumbandco/buns.jpg": "1509365465985-25d11c17e812",
    "crumbandco/cake.jpg": "1578985545062-69928b1d9587",
}
BUCKET = "demo"


def settings():
    env = dict(os.environ)
    f = pathlib.Path(".env.supabase")
    if f.exists():
        for line in f.read_text(encoding="utf-8").splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                k, v = line.split("=", 1)
                env.setdefault(k.strip(), v.strip().strip('"'))
    url, key = env.get("SUPABASE_URL"), env.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        sys.exit("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or add them to .env.supabase).")
    return url.rstrip("/"), key


def call(method, url, key, body=None, content_type="application/json", extra=None):
    headers = {"Authorization": f"Bearer {key}", "apikey": key, "Content-Type": content_type, **(extra or {})}
    data = json.dumps(body).encode() if isinstance(body, dict) else body
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code


def main():
    url, key = settings()
    status = call("POST", f"{url}/storage/v1/bucket", key, {"id": BUCKET, "name": BUCKET, "public": True})
    print("bucket", "created" if status == 200 else "exists" if status in (400, 409) else f"error {status}")
    cache = {}
    for path, pid in PHOTOS.items():
        if pid not in cache:
            src = f"https://images.unsplash.com/photo-{pid}?w=1600&q=80&fm=jpg&fit=max"
            with urllib.request.urlopen(urllib.request.Request(src, headers={"User-Agent": "plug-demo-seed"}), timeout=60) as r:
                cache[pid] = r.read()
        status = call("POST", f"{url}/storage/v1/object/{BUCKET}/{path}", key, cache[pid], "image/jpeg", {"x-upsert": "true", "Cache-Control": "max-age=31536000"})
        print(path, "ok" if status == 200 else f"error {status}")


if __name__ == "__main__":
    main()
