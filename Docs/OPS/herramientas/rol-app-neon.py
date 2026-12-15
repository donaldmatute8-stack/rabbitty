#!/usr/bin/env python3
"""
Cambia la app, el admin y el bot al rol endurecido `rabbitty_app` de Neon.

Contexto:
  - La app usa `neondb_owner` desde el corte del 15 dic 2026.
  - `rabbitty_app` tiene DML (SELECT/INSERT/UPDATE/DELETE) y USAGE en secuencias,
    sin DDL ni TRUNCATE. Verificado el 15 dic 2026.
  - `neondb_owner` se queda para migraciones (`MIGRATE_*` en Railway).

Uso:
  python3 Docs/OPS/herramientas/rol-app-neon.py            # preflight, no cambia nada
  python3 Docs/OPS/herramientas/rol-app-neon.py --apply    # aplica con rollback

Qué verifica antes de tocar producción:
  1. El rol nuevo puede leer `orders` y escribir en `webSessions` (rollback).
  2. El rol nuevo NO puede hacer DDL (create table, drop, truncate).
  3. El owner sigue funcionando (para rollback y migraciones).

Orden de aplicación (de menor a mayor riesgo): bot → admin → app (Vercel).
Cada paso se verifica contra `pg_stat_activity`: la conexión debe aparecer como
`rabbitty_app`. Si no aparece en el plazo, se revierte ese paso al owner.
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
OWNER_URI = BACKUPS / "neon-new-uri.txt"
APP_URI = BACKUPS / "neon-app-uri.txt"
PSQL = "/opt/homebrew/opt/postgresql@18/bin/psql"
VERCEL_PROJECT = "prj_g5I3L9SVpEFi9EghWg6ez9c9dZib"
VERCEL_ENV_IDS = {
    "RESTAURANT_DATABASE_URL": "NlvCdgxDzDv7LTpL",
    "CORE_DATABASE_URL": "5t1HxyhUfcHIDO5j",
}
# `MIGRATE_*` se queda con el owner: son las que corren DDL.
RAILWAY_KEYS = {
    "rabbitty-bot": ["CORE_DATABASE_URL", "RESTAURANT_DATABASE_URL", "DATABASE_URL"],
    "rabbitty-admin": ["CORE_DATABASE_URL", "RESTAURANT_DATABASE_URL"],
}
APPLY = "--apply" in sys.argv
STAMP = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
LOG = BACKUPS / f"rol-app-{STAMP}.log"


def log(msg: str) -> None:
    line = f"{datetime.now(timezone.utc).isoformat()} {msg}"
    print(line)
    with LOG.open("a") as fh:
        fh.write(line + "\n")


def env_value(name: str) -> str:
    m = re.search(rf"^\s*{name}\s*=\s*(.+)$", ENV.read_text(), re.M)
    return m.group(1).strip().strip("\"'") if m else ""


def owner_url() -> str:
    uris = [u for u in OWNER_URI.read_text().splitlines() if u.strip()]
    return uris[1] if len(uris) > 1 else uris[0]


def psql(url: str, query: str) -> subprocess.CompletedProcess:
    return subprocess.run([PSQL, url, "-Atc", query], capture_output=True, text=True)


def must(url: str, query: str) -> str:
    r = psql(url, query)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip()[:300])
    return r.stdout.strip()


def vercel(path: str, method: str = "GET", body: dict | None = None) -> dict:
    data = json.dumps(body).encode() if body else None
    req = urllib.request.Request(
        "https://api.vercel.com" + path,
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {env_value('VERCEL_ACCESS_TOKEN')}",
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=60) as res:
        return json.load(res)


def set_vercel(url: str) -> None:
    for key, env_id in VERCEL_ENV_IDS.items():
        vercel(f"/v9/projects/{VERCEL_PROJECT}/env/{env_id}", "PATCH", {"value": url, "target": ["production"]})
        log(f"vercel {key} actualizado")


def redeploy_vercel() -> None:
    target = None
    aliases = vercel(f"/v4/aliases?projectId={VERCEL_PROJECT}&limit=100").get("aliases", [])
    for a in aliases:
        if a.get("alias") == "app.rabbitty.me" and a.get("deploymentId"):
            target = a["deploymentId"]
            break
    if not target:
        deps = vercel(f"/v6/deployments?projectId={VERCEL_PROJECT}&target=production&state=READY&limit=1")
        items = deps.get("deployments", [])
        if not items:
            raise RuntimeError("sin deployment READY de producción")
        target = items[0]["id"]
    r = subprocess.run(
        ["npx", "vercel", "redeploy", target, "--non-interactive",
         "--scope", "donaldmatute8-stacks-projects", "--token", env_value("VERCEL_ACCESS_TOKEN")],
        cwd=str(ROOT / "telegram-miniapp"), capture_output=True, text=True,
    )
    if r.returncode != 0:
        raise RuntimeError(f"vercel redeploy: {(r.stderr or r.stdout).strip()[:300]}")
    log("redeploy de app.rabbitty.me lanzado")


def set_railway(service: str, url: str) -> None:
    args = ["railway", "variables", "--service", service]
    for key in RAILWAY_KEYS[service]:
        args += ["--set", f"{key}={url}"]
    r = subprocess.run(args, cwd=str(ROOT / "apps/admin"), capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"railway {service}: {(r.stderr or r.stdout).strip()[:300]}")
    log(f"railway {service} actualizado ({len(RAILWAY_KEYS[service])} vars)")


def restart_railway(service: str) -> None:
    r = subprocess.run(["railway", "redeploy", "--service", service, "--yes", "--from-source"],
                       cwd=str(ROOT / "apps/admin"), capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"railway redeploy {service}: {(r.stderr or r.stdout).strip()[:300]}")
    log(f"railway {service} redesplegado")


def app_connections() -> dict[str, int]:
    """Conexiones activas por rol a la base. Se lee con el owner."""
    out = must(owner_url(),
               "select coalesce(usename,'-') || '=' || count(*)::text from pg_stat_activity "
               "where datname='neondb' and pid <> pg_backend_pid() group by 1")
    result: dict[str, int] = {}
    for part in out.splitlines():
        if "=" in part:
            k, v = part.rsplit("=", 1)
            result[k] = int(v)
    return result


def wait_for_role(role: str, expect_at_least: int, timeout_s: int = 240) -> bool:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        counts = app_connections()
        if counts.get(role, 0) >= expect_at_least:
            log(f"{role} conectado ({counts[role]} conexiones)")
            return True
        time.sleep(15)
    log(f"AVISO: no vi {expect_at_least} conexión(es) de {role} en {timeout_s}s")
    return False


def check_app_health() -> bool:
    for _ in range(10):
        try:
            app = json.load(urllib.request.urlopen("https://app.rabbitty.me/api/health", timeout=10))
            if app.get("status") == "ok":
                return True
        except Exception:
            pass
        time.sleep(15)
    return False


def preflight(app: str, owner: str) -> None:
    log("preflight: rol nuevo")
    log(f"  orders: {must(app, 'select count(*) from orders')}")
    log(f"  sesiones: {must(app, 'select count(*) from \"webSessions\"')}")
    r = psql(app, "begin; insert into \"webSessions\" (id,\"jwtToken\",\"expiresAt\") "
                  "values ('role-check-'||gen_random_uuid(),'x','2099-01-01'); rollback;")
    if r.returncode != 0:
        raise RuntimeError(f"rol nuevo sin escritura: {r.stderr.strip()[:200]}")
    log("  escritura con rollback: ok")

    ddl = psql(app, "create table rol_check_should_fail(id int)")
    if ddl.returncode == 0:
        raise RuntimeError("el rol nuevo puede crear tablas: no está endurecido")
    log("  DDL bloqueado: ok")

    log("preflight: owner")
    log(f"  orders: {must(owner, 'select count(*) from orders')}")
    log(f"  migraciones: {must(owner, 'select count(*) from _sql_migrations')}")


def main() -> None:
    app = APP_URI.read_text().strip()
    owner = owner_url()
    log(f"inicio (apply={APPLY})")
    if not app.startswith("postgresql://rabbitty_app:"):
        raise RuntimeError("neon-app-uri.txt no corresponde a rabbitty_app")

    preflight(app, owner)
    if not APPLY:
        log("dry-run: no se cambia nada. Usa --apply en la ventana.")
        return

    # 1) bot: el de menor superficie.
    set_railway("rabbitty-bot", app)
    restart_railway("rabbitty-bot")
    if not wait_for_role("rabbitty_app", 1, 300):
        log("bot no tomó el rol nuevo; revierto el bot")
        set_railway("rabbitty-bot", owner)
        restart_railway("rabbitty-bot")
        raise RuntimeError("bot no autenticó con rabbitty_app")

    # 2) admin.
    set_railway("rabbitty-admin", app)
    restart_railway("rabbitty-admin")
    if not wait_for_role("rabbitty_app", 2, 300):
        log("admin no tomó el rol nuevo; revierto el admin")
        set_railway("rabbitty-admin", owner)
        restart_railway("rabbitty-admin")
        raise RuntimeError("admin no autenticó con rabbitty_app")

    # 3) app (Vercel), el de mayor tráfico.
    set_vercel(app)
    redeploy_vercel()
    ok = wait_for_role("rabbitty_app", 3, 420) and check_app_health()
    if not ok:
        log("app no quedó sana con el rol nuevo; revierto a owner")
        set_vercel(owner)
        redeploy_vercel()
        raise RuntimeError("app no quedó sana con rabbitty_app")

    counts = app_connections()
    log(f"conexiones finales: {counts}")
    log("cambio de rol OK")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001
        log(f"ERROR: {exc}")
        sys.exit(1)
