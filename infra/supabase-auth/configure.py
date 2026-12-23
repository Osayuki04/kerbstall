"""Turns on Google and Microsoft sign-in in Supabase Auth and sets the redirect allow list.

Reads SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF from .env.supabase and the client IDs and secrets from
.env.oauth (both git-ignored). Prints which settings it changed, never their values.
Run from the repo root: python infra/supabase-auth/configure.py
"""
import json
import pathlib
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
SITE_URL = "https://kerbstall.com"
REDIRECTS = [
    "http://localhost:*/auth/callback",  # next dev moves to the next free port when 3000 is busy
    "https://kerbstall.com/auth/callback",
    "plug://auth-callback",
    "exp://**",  # Expo Go through a tunnel only: Supabase never redirects to a private IP
]


def read_env(name):
    path = ROOT / name
    if not path.exists():
        sys.exit(f"{name} is missing")
    values = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip().strip('"').strip("'")
    return values


supabase = read_env(".env.supabase")
oauth = read_env(".env.oauth")
token, ref = supabase.get("SUPABASE_ACCESS_TOKEN"), supabase.get("SUPABASE_PROJECT_REF")
if not token or not ref:
    sys.exit(".env.supabase needs SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF")

body = {"site_url": SITE_URL, "uri_allow_list": ",".join(REDIRECTS)}
if oauth.get("GOOGLE_CLIENT_ID") and oauth.get("GOOGLE_CLIENT_SECRET"):
    body |= {
        "external_google_enabled": True,
        "external_google_client_id": oauth["GOOGLE_CLIENT_ID"],
        "external_google_secret": oauth["GOOGLE_CLIENT_SECRET"],
    }
if oauth.get("AZURE_CLIENT_ID") and oauth.get("AZURE_CLIENT_SECRET"):
    body |= {
        "external_azure_enabled": True,
        "external_azure_client_id": oauth["AZURE_CLIENT_ID"],
        "external_azure_secret": oauth["AZURE_CLIENT_SECRET"],
        "external_azure_url": "https://login.microsoftonline.com/common",
    }

request = urllib.request.Request(
    f"https://api.supabase.com/v1/projects/{ref}/config/auth",
    data=json.dumps(body).encode(),
    method="PATCH",
    headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json", "User-Agent": "kerbstall-setup"},
)
try:
    with urllib.request.urlopen(request, timeout=30) as response:
        saved = json.load(response)
except urllib.error.HTTPError as e:
    sys.exit(f"Supabase said {e.code}: {e.read().decode()[:300]}")

print("site_url and redirect allow list set")
print("google:", "on" if saved.get("external_google_enabled") else "off (no client ID and secret in .env.oauth)")
print("microsoft:", "on" if saved.get("external_azure_enabled") else "off (no client ID and secret in .env.oauth)")
