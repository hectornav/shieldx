#!/usr/bin/env python3
"""
ShieldX — generador de la base de amenazas.

Produce dos ficheros que la app usa en el dispositivo:
  threat_db.json      paquetes, certificados y hashes de APK maliciosos + dominios C2
  blocklist.txt.gz    dominios de phishing/malware para el filtro DNS (VPN local)

Y un manifest.json con versión y SHA-256 de cada fichero, para que la app
descargue actualizaciones desde GitHub Pages (docs/threatdb/).

Fuentes:
  - Echap stalkerware-indicators (CC BY 4.0)  https://github.com/AssoEchap/stalkerware-indicators
  - Phishing Army blocklist (CC BY-NC 4.0)     https://phishing.army
  - MalwareBazaar (opcional, requiere Auth-Key gratuita de https://auth.abuse.ch/
    en la variable de entorno ABUSE_CH_AUTH_KEY): hashes SHA-256 de APKs maliciosos.

Uso:
  ABUSE_CH_AUTH_KEY=... python3 tools/threatdb/build_threat_db.py
"""
import gzip
import hashlib
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "android/app/src/main/assets/threatdb"
PAGES = ROOT / "docs/threatdb"
MODEL = ROOT / "android/app/src/main/assets/models/malware_model.json"

STALKERWARE_IOC = "https://raw.githubusercontent.com/AssoEchap/stalkerware-indicators/master/ioc.yaml"
PHISHING_ARMY = "https://phishing.army/download/phishing_army_blocklist.txt"
MB_API = "https://mb-api.abuse.ch/api/v1/"
DOMAIN_RE = re.compile(r"^(?=.{4,253}$)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$")
UA = {"User-Agent": "shieldx-threatdb-builder/1.0"}


def fetch(url, data=None, headers=None):
    req = urllib.request.Request(url, data=data, headers={**UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def stalkerware(db, c2):
    entries = yaml.safe_load(fetch(STALKERWARE_IOC))
    for e in entries:
        family = e["name"]
        for p in e.get("packages", []) or []:
            db["packages"][p] = {"family": family, "type": e.get("type", "stalkerware")}
        for c in e.get("certificates", []) or []:
            c = c.replace(":", "").upper()
            key = "cert_sha256" if len(c) == 64 else "cert_sha1"
            db[key][c] = family
        for d in (e.get("c2") or {}).get("domains", []) or []:
            d = d.strip().lower()
            if DOMAIN_RE.match(d):
                c2[d] = family
    print(f"stalkerware: {len(entries)} familias, {len(db['packages'])} paquetes, "
          f"{len(db['cert_sha1']) + len(db['cert_sha256'])} certificados, {len(c2)} dominios C2")


def malwarebazaar(db):
    key = os.environ.get("ABUSE_CH_AUTH_KEY")
    if not key:
        print("MalwareBazaar: omitido (define ABUSE_CH_AUTH_KEY para incluir hashes de APK)")
        return
    data = urllib.parse.urlencode({"query": "get_file_type", "file_type": "apk", "limit": "1000"}).encode()
    resp = json.loads(fetch(MB_API, data=data, headers={"Auth-Key": key}))
    if resp.get("query_status") != "ok":
        print(f"MalwareBazaar: error {resp.get('query_status')}")
        return
    for s in resp["data"]:
        db["apk_sha256"][s["sha256_hash"].lower()] = s.get("signature") or "Android malware"
    print(f"MalwareBazaar: {len(resp['data'])} hashes de APK")


def phishing_domains():
    text = fetch(PHISHING_ARMY).decode("utf-8", "replace")
    out = set()
    for line in text.splitlines():
        line = line.strip().lower()
        if line and not line.startswith("#") and DOMAIN_RE.match(line):
            out.add(line)
    print(f"Phishing Army: {len(out)} dominios")
    return out


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    version = datetime.now(timezone.utc).strftime("%Y.%m.%d.%H%M")
    db = {"format": 1, "version": version, "packages": {}, "cert_sha1": {},
          "cert_sha256": {}, "apk_sha256": {}, "c2_domains": {}}
    c2 = {}
    stalkerware(db, c2)
    malwarebazaar(db)
    db["c2_domains"] = c2
    blocklist = sorted(phishing_domains() | set(c2))

    ASSETS.mkdir(parents=True, exist_ok=True)
    PAGES.mkdir(parents=True, exist_ok=True)
    db_path = ASSETS / "threat_db.json"
    bl_path = ASSETS / "blocklist.txt.gz"
    db_path.write_text(json.dumps(db, separators=(",", ":"), sort_keys=True))
    with gzip.GzipFile(bl_path, "wb", mtime=0) as f:
        f.write(("\n".join(blocklist) + "\n").encode())

    manifest = {
        "version": version,
        "files": {
            "threat_db.json": {"sha256": sha256(db_path)},
            "blocklist.txt.gz": {"sha256": sha256(bl_path), "count": len(blocklist)},
        },
    }
    for src in (db_path, bl_path):
        (PAGES / src.name).write_bytes(src.read_bytes())
    if MODEL.exists():
        (PAGES / MODEL.name).write_bytes(MODEL.read_bytes())
        model = json.loads(MODEL.read_text())
        manifest["files"][MODEL.name] = {"sha256": sha256(MODEL), "version": model.get("version")}
    (PAGES / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print(f"versión {version}: {len(blocklist)} dominios bloqueados, "
          f"{db_path.stat().st_size // 1024} KB db, {bl_path.stat().st_size // 1024} KB blocklist")


if __name__ == "__main__":
    sys.exit(main())
