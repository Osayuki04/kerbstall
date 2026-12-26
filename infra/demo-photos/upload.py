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
    # Student businesses (apps/api/.../seed/DemoNetwork.java)
    "glosstheory/cover.jpg": "1632345031435-8727f6897d53",
    "glosstheory/1.jpg": "1519014816548-bf5fe059798b",
    "lashedbyzara/cover.jpg": "1487412947147-5cebf100ffc2",
    "lashedbyzara/1.jpg": "1512496015851-a90fb38ba796",
    "lashedbyzara/2.jpg": "1596462502278-27bfdc403348",
    "lashedbyzara/3.jpg": "1522337360788-8b13dee7a37e",
    "topmarkstutoring/cover.jpg": "1522202176988-66273c2fd55f",
    "topmarkstutoring/1.jpg": "1434030216411-0b793f4b4173",
    "topmarkstutoring/2.jpg": "1456513080510-7bf3a84b82f8",
    "topmarkstutoring/3.jpg": "1523240795612-9a054b0db644",
    "framebytobi/cover.jpg": "1554048612-b6a482bc67e5",
    "framebytobi/1.jpg": "1516035069371-29a1b244cc32",
    "framebytobi/2.jpg": "1542038784456-1ea8e935640e",
    "framebytobi/3.jpg": "1452587925148-ce544e77e70d",
    "framebytobi/4.jpg": "1502920917128-1aa500764cbd",
    "liftlab/cover.jpg": "1517836357463-d25dfeac3438",
    "liftlab/1.jpg": "1534438327276-14e5300c3a48",
    "liftlab/2.jpg": "1571019613454-1cb2f99b2d8b",
    "liftlab/3.jpg": "1581009146145-b5ef050c2e1e",
    "liftlab/4.jpg": "1549060279-7e168fcee0c2",
    "northstitch/cover.jpg": "1489987707025-afc232f7ea0f",
    "northstitch/1.jpg": "1523381210434-271e8be1f52b",
    "northstitch/2.jpg": "1576566588028-4147f3842f27",
    "northstitch/3.jpg": "1556905055-8f358a7a47b2",
    "northstitch/4.jpg": "1503342217505-b0a15ec3261c",
    "kikigems/cover.jpg": "1611591437281-460bfbe1220a",
    "kikigems/1.jpg": "1515562141207-7a88fb7ce338",
    "kikigems/2.jpg": "1535632066927-ab7c9ab60908",
    "kikigems/3.jpg": "1599643478518-a784e5dc4c8f",
    "wickandwhim/cover.jpg": "1602874801007-bd458bb1b8b6",
    "wickandwhim/1.jpg": "1603006905003-be475563bc59",
    "wickandwhim/2.jpg": "1608571423902-eed4a5ad8108",
    "prepbydami/cover.jpg": "1546069901-ba9599a7e63c",
    "prepbydami/1.jpg": "1512621776951-a57141f2eefd",
    "prepbydami/2.jpg": "1490645935967-10de6ba17061",
    "prepbydami/3.jpg": "1547592180-85f173990554",
    "prepbydami/4.jpg": "1540189549336-e6e99c3679fe",
    "sugarrushbakes/cover.jpg": "1563729784474-d77dbb933a9e",
    "sugarrushbakes/1.jpg": "1488477181946-6428a0291777",
    "sugarrushbakes/2.jpg": "1576618148400-f54bed99fcfd",
    "sugarrushbakes/3.jpg": "1464349095431-e9a21285b5f3",
    "fixitcampus/cover.jpg": "1511707171634-5f897ff02aa9",
    "fixitcampus/1.jpg": "1588508065123-287b28e013da",
    "fixitcampus/2.jpg": "1597740985671-2a8a3b80502e",
    "fixitcampus/3.jpg": "1496181133206-80ce9b88a853",
    "theglowroom/cover.jpg": "1570172619644-dfd03ed5d881",
    "theglowroom/1.jpg": "1616394584738-fc6e612e71b9",
    "theglowroom/2.jpg": "1556228578-8c89e6adf883",
    "curlhouse/cover.jpg": "1560869713-7d0a29430803",
    "curlhouse/1.jpg": "1522337094846-8a818192de1f",
    "curlhouse/2.jpg": "1595476108010-b4d1f102b1b1",
    "fadefactory/cover.jpg": "1622286342621-4bd786c2447c",
    "fadefactory/1.jpg": "1503951914875-452162b0f3f1",
    "fadefactory/2.jpg": "1599351431202-1e0f0137899a",
    "spiceroute/cover.jpg": "1604908176997-125f25cc6f3d",
    "spiceroute/1.jpg": "1504674900247-0877df9cc836",
    "spiceroute/2.jpg": "1567620905732-2d1ec7ab7445",
    "loopandlily/cover.jpg": "1584992236310-6edddc08acff",
    "loopandlily/1.jpg": "1597484661643-2f5fef640dd1",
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
