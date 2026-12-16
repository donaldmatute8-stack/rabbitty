#!/usr/bin/env python3
"""
Corte de Rabbitty del Neon viejo al proyecto nuevo (standalone).

Uso:
  python3 Docs/OPS/herramientas/cutover-neon.py            # preflight, no cambia nada
  python3 Docs/OPS/herramientas/cutover-neon.py --apply    # ejecuta el corte

Requisitos:
  - Dump validado en ~/.local/share/rabbitty-backups/
  - neon-new-uri.txt (línea 1 pooler, línea 2 directa)
  - railway-old-uri.txt (rollback)
  - VERCEL_DELTOROS_ACCESS_TOKEN y RABBITTYOPS_TELEGRAM_BOT_TOKEN en .env
  - railway CLI autenticado (apps/admin enlazado)

Qué hace:
  1. Preflight: nueva base con datos, vieja alcanzable.
  2. Dump final de la vieja y restore en la nueva (drop schema).
  3. Verifica conteos.
  4. Actualiza CORE/RESTAURANT en Vercel (producción) y redeploy.
  5. Actualiza Railway admin y bot.
  6. Verifica health; si falla, rollback a las URLs viejas y avisa.
"""

import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
ENV = ROOT / ".env"
BACKUPS = Path.home() / ".local/share/rabbitty-backups"
PSQL = "/opt/homebrew/opt/postgresql@18/bin/psql"
PG_RESTORE = "/opt/homebrew/opt/postgresql@18/bin/pg_restore"
PG_DUMP = "/opt/homebrew/opt/postgresql@18/bin/pg_dump"
VERCEL_PROJECT = "prj_g5I3L9SVpEFi9EghWg6ez9c9dZib"
# Desde el 16 dic 2026 el proyecto vive en el equipo Pro (otra cuenta).
VERCEL_TEAM = "team_IiQTmledcnDAtLzODeZ4eOSU"
VERCEL_ENV_IDS = {
    "RESTAURANT_DATABASE_URL": "NlvCdgxDzDv7LTpL",
    "CORE_DATABASE_URL": "5t1HxyhUfcHIDO5j",
    "VERCEL_DATABASE_URL": "3yXhu689C4Ji5YkV",
}
CHAT_ID = "798431743"
APPLY = "--apply" in sys.argv
STAMP = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
LOG = BACKUPS / f"cutover-{STAMP}.log"


def log(msg: str) -> None:
    line = f"{datetime.now(timezone.utc).isoformat()} {msg}"
    print(line)
    LOG.parent.mkdir(parents=True, exist_ok=True)
    with LOG.open("a") as fh:
        fh.write(line + "\n")


def env_value(name: str) -> str:
    raw = ENV.read_text()
    m = re.search(rf"^\s*{name}\s*=\s*(.+)$", raw, re.M)
    return m.group(1).strip().strip("\"'") if m else ""


def notify(text: str) -> None:
    token = env_value("RABBITTYOPS_TELEGRAM_BOT_TOKEN")
    if not token:
        return
    try:
        req = urllib.request.Request(
            f"https://api.telegram.org/bot{token}/sendMessage",
            data=json.dumps({"chat_id": CHAT_ID, "text": text, "disable_web_page_preview": True}).encode(),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        urllib.request.urlopen(req, timeout=10).read()
    except Exception:
        pass


def psql(url: str, query: str) -> str:
    r = subprocess.run([PSQL, url, "-Atc", query], capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"psql: {r.stderr.strip()[:300]}")
    return r.stdout.strip()


def count_orders(url: str) -> int:
    return int(psql(url, "select count(*) from orders") or 0)


def vercel(path: str, method: str = "GET", body: dict | None = None) -> dict:
    token = env_value("VERCEL_DELTOROS_ACCESS_TOKEN")
    data = json.dumps(body).encode() if body else None
    req = urllib.request.Request(
        "https://api.vercel.com" + path,
        data=data,
        method=method,
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=60) as res:
        return json.load(res)


def set_vercel_env(value: str) -> None:
    for key, env_id in VERCEL_ENV_IDS.items():
        vercel(
            f"/v9/projects/{VERCEL_PROJECT}/env/{env_id}?teamId={VERCEL_TEAM}",
            "PATCH",
            {"value": value, "target": ["production"]},
        )
        log(f"vercel env {key} actualizado")


def redeploy_vercel() -> None:
    # Preferir el deployment que sirve app.rabbitty.me (el alias real).
    target = None
    try:
        aliases = vercel(f"/v4/aliases?projectId={VERCEL_PROJECT}&limit=100&teamId={VERCEL_TEAM}")
        for a in aliases.get("aliases", []):
            if a.get("alias") == "app.rabbitty.me" and a.get("deploymentId"):
                target = a["deploymentId"]
                break
    except Exception:
        target = None
    if not target:
        deps = vercel(f"/v6/deployments?projectId={VERCEL_PROJECT}&target=production&state=READY&limit=1&teamId={VERCEL_TEAM}")
        items = deps.get("deployments", [])
        if not items:
            raise RuntimeError("sin deployment READY de producción")
        target = items[0]["id"]
    url = target
    token = env_value("VERCEL_DELTOROS_ACCESS_TOKEN")
    log(f"redeploy {url}")
    r = subprocess.run(
        ["npx", "vercel", "redeploy", url, "--non-interactive",
         "--scope", "deltoros-projects", "--token", token],
        cwd=str(ROOT / "telegram-miniapp"),
        capture_output=True,
        text=True,
    )
    if r.returncode != 0:
        raise RuntimeError(f"vercel redeploy: {(r.stderr or r.stdout).strip()[:300]}")
    log("redeploy lanzado")


def set_railway(url: str) -> None:
    settings = {
        "rabbitty-admin": [
            "CORE_DATABASE_URL", "RESTAURANT_DATABASE_URL",
            "MIGRATE_CORE_DATABASE_URL", "MIGRATE_RESTAURANT_DATABASE_URL",
        ],
        "rabbitty-bot": ["CORE_DATABASE_URL", "RESTAURANT_DATABASE_URL", "DATABASE_URL"],
    }
    for service, keys in settings.items():
        args = ["railway", "variables", "--service", service]
        for key in keys:
            args += ["--set", f"{key}={url}"]
        r = subprocess.run(args, cwd=str(ROOT / "apps/admin"), capture_output=True, text=True)
        if r.returncode != 0:
            raise RuntimeError(f"railway {service}: {(r.stderr or r.stdout).strip()[:300]}")
        log(f"railway {service} actualizado ({len(keys)} vars)")


def health_ok(retries: int = 15) -> bool:
    for _ in range(retries):
        try:
            app = json.load(urllib.request.urlopen("https://app.rabbitty.me/api/health", timeout=10))
            adm = json.load(urllib.request.urlopen("https://admin.rabbitty.me/api/health", timeout=10))
            if app.get("status") == "ok" and adm.get("status") == "ok":
                return True
        except Exception:
            pass
        time.sleep(20)
    return False


def main() -> None:
    log(f"inicio (apply={APPLY})")
    new_uris = [u for u in (BACKUPS / "neon-new-uri.txt").read_text().splitlines() if u.strip()]
    new_url = new_uris[1] if len(new_uris) > 1 else new_uris[0]
    old_uris = [u for u in (BACKUPS / "railway-old-uri.txt").read_text().splitlines() if u.strip()]
    old_url = old_uris[1] if len(old_uris) > 1 else old_uris[0]

    new_orders = count_orders(new_url)
    old_orders = count_orders(old_url)
    log(f"preflight: vieja={old_orders} órdenes · nueva={new_orders} órdenes")
    if new_orders <= 0:
        raise RuntimeError("la base nueva está vacía")

    if not APPLY:
        log("dry-run: no se cambia nada. Usa --apply en la ventana.")
        return

    notify("🔄 Corte Rabbitty: iniciando migración de base")
    dump = BACKUPS / f"cutover-{STAMP}.dump"
    log("dump final")
    r = subprocess.run(
        [PG_DUMP, "--format=custom", "--no-owner", "--no-privileges",
         "--exclude-schema=neon_auth", "--exclude-schema=drizzle",
         f"--file={dump}", old_url],
        capture_output=True, text=True,
    )
    if r.returncode != 0:
        raise RuntimeError(f"pg_dump: {r.stderr[:300]}")

    log("restore en la nueva")
    psql(new_url, "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;")
    psql(new_url, "CREATE EXTENSION IF NOT EXISTS vector;")
    r = subprocess.run([PG_RESTORE, "--no-owner", "--no-privileges", "--dbname", new_url, str(dump)],
                       capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"pg_restore: {r.stderr[-400:]}")

    restored = count_orders(new_url)
    # Releer la vieja: si entró una venta durante la copia, se aborta sin cambiar nada.
    old_now = count_orders(old_url)
    if restored != old_now:
        raise RuntimeError(f"escritura durante el corte: vieja={old_now} nueva={restored}")
    log(f"restore verificado: {restored} órdenes (sin escrituras durante la copia)")

    set_vercel_env(new_url)
    redeploy_vercel()
    set_railway(new_url)

    if not health_ok():
        raise RuntimeError("health no volvió ok")

    log("corte OK")
    notify("✅ Corte Rabbitty completado. Base nueva en uso.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001
        log(f"ERROR: {exc}")
        if APPLY:
            try:
                old_uris = [u for u in (BACKUPS / "railway-old-uri.txt").read_text().splitlines() if u.strip()]
                old_url = old_uris[1] if len(old_uris) > 1 else old_uris[0]
                set_vercel_env(old_url)
                redeploy_vercel()
                set_railway(old_url)
                log("rollback aplicado")
                notify(f"❌ Corte falló y se revirtió: {exc}")
            except Exception as rb:  # noqa: BLE001
                log(f"ROLLBACK FALLÓ: {rb}")
                notify(f"🚨 Corte falló y el rollback también: {exc} / {rb}")
        sys.exit(1)
