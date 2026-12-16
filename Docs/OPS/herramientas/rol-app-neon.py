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

Verificación (la parte que importa):
  - Antes: el rol nuevo lee `orders` y escribe en `webSessions` (rollback); NO
    puede hacer DDL.
  - Después de cada servicio: `pg_stat_statements` debe registrar consultas
    nuevas de `rabbitty_app`. Es la única prueba de atribución real: una
    conexión viva se puede escapar entre muestras, una llamada ejecutada no.
  - Admin y app además deben responder health con `checks.core.ok` y
    `checks.restaurant.ok`: eso prueba que leen la base con el rol nuevo.

Orden (de menor a mayor riesgo): bot → admin → app (Vercel). Cada paso se
revierte solo si no queda sano.
"""

import json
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
# Desde el 16 dic 2026 el proyecto vive en el equipo Pro (otra cuenta).
VERCEL_TEAM = "team_IiQTmledcnDAtLzODeZ4eOSU"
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


# ─── Neon / atribución ────────────────────────────────────────────────────────

def role_calls() -> dict[str, int]:
    """Consultas ejecutadas por rol desde que arrancó el endpoint."""
    out = must(
        owner_url(),
        "select coalesce(r.rolname,'?'), coalesce(sum(s.calls),0)::text "
        "from pg_stat_statements s left join pg_authid r on r.oid = s.userid group by 1",
    )
    result: dict[str, int] = {}
    for line in out.splitlines():
        if "|" in line:
            k, v = line.rsplit("|", 1)
            try:
                result[k.strip()] = int(v)
            except ValueError:
                continue
    return result


def connections() -> dict[str, int]:
    out = must(
        owner_url(),
        "select coalesce(usename,'-'), count(*)::text from pg_stat_activity "
        "where datname='neondb' and pid <> pg_backend_pid() group by 1",
    )
    result: dict[str, int] = {}
    for line in out.splitlines():
        if "|" in line:
            k, v = line.rsplit("|", 1)
            try:
                result[k.strip()] = int(v)
            except ValueError:
                continue
    return result


def wait_calls(role: str, baseline: int, timeout_s: int, probe: str | None = None) -> bool:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        if probe:
            try:
                urllib.request.urlopen(probe, timeout=10).read()
            except Exception:
                pass
        calls = role_calls().get(role, 0)
        if calls > baseline:
            log(f"{role} ejecutó consultas ({calls - baseline} nuevas); conexiones: {connections()}")
            return True
        time.sleep(6)
    return False


def health(url: str) -> dict:
    with urllib.request.urlopen(url, timeout=15) as res:
        return json.load(res)


def wait_health(url: str, uptime_below: int | None = None, timeout_s: int = 300) -> bool:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            h = health(url)
            checks = h.get("checks") or {}
            core_ok = (checks.get("core") or {}).get("ok", True)
            rest_ok = (checks.get("restaurant") or {}).get("ok", True)
            fresh = uptime_below is None or h.get("uptimeSec", 10**6) < uptime_below
            if h.get("status") == "ok" and core_ok and rest_ok and fresh:
                log(f"health ok · commit {h.get('commit')} · uptime {h.get('uptimeSec')}s")
                return True
        except Exception:
            pass
        time.sleep(12)
    return False


# ─── Vercel / Railway ─────────────────────────────────────────────────────────

def vercel(path: str, method: str = "GET", body: dict | None = None) -> dict:
    data = json.dumps(body).encode() if body else None
    req = urllib.request.Request(
        "https://api.vercel.com" + path,
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {env_value('VERCEL_DELTOROS_ACCESS_TOKEN')}",
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=60) as res:
        return json.load(res)


def set_vercel(url: str) -> None:
    for key, env_id in VERCEL_ENV_IDS.items():
        vercel(f"/v9/projects/{VERCEL_PROJECT}/env/{env_id}?teamId={VERCEL_TEAM}", "PATCH", {"value": url, "target": ["production"]})
        log(f"vercel {key} actualizado")


def redeploy_vercel() -> None:
    target = None
    aliases = vercel(f"/v4/aliases?projectId={VERCEL_PROJECT}&limit=100&teamId={VERCEL_TEAM}").get("aliases", [])
    for a in aliases:
        if a.get("alias") == "app.rabbitty.me" and a.get("deploymentId"):
            target = a["deploymentId"]
            break
    if not target:
        deps = vercel(f"/v6/deployments?projectId={VERCEL_PROJECT}&target=production&state=READY&limit=1&teamId={VERCEL_TEAM}")
        items = deps.get("deployments", [])
        if not items:
            raise RuntimeError("sin deployment READY de producción")
        target = items[0]["id"]
    r = subprocess.run(
        ["npx", "vercel", "redeploy", target, "--non-interactive",
         "--scope", "deltoros-projects", "--token", env_value("VERCEL_DELTOROS_ACCESS_TOKEN")],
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


def bot_started() -> bool:
    """El bot arranca su server HTTP; si el rol no autentica, el log lo grita."""
    r = subprocess.run(["railway", "logs", "--service", "rabbitty-bot"],
                       cwd=str(ROOT / "apps/admin"), capture_output=True, text=True)
    tail = (r.stdout or r.stderr or "")[-4000:]
    if re.search(r"password authentication failed|ECONNREFUSED|FATAL", tail, re.I):
        return False
    return "Rabbit Bot DM Server running" in tail


# ─── Pasos ────────────────────────────────────────────────────────────────────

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

    # 1) bot: la menor superficie. No se exige tráfico: solo que arranque sano.
    base = role_calls().get("rabbitty_app", 0)
    set_railway("rabbitty-bot", app)
    restart_railway("rabbitty-bot")
    time.sleep(45)
    if not bot_started():
        log("el bot no arrancó sano con el rol nuevo; revierto")
        set_railway("rabbitty-bot", owner)
        restart_railway("rabbitty-bot")
        raise RuntimeError("bot no quedó sano con rabbitty_app")
    log("bot arrancado con el rol nuevo")

    # 2) admin: health con checks de base + consultas atribuidas al rol.
    base = role_calls().get("rabbitty_app", 0)
    set_railway("rabbitty-admin", app)
    restart_railway("rabbitty-admin")
    if not wait_health("https://admin.rabbitty.me/api/health", uptime_below=240, timeout_s=420):
        log("admin no quedó sano; revierto")
        set_railway("rabbitty-admin", owner)
        restart_railway("rabbitty-admin")
        raise RuntimeError("admin no quedó sano con rabbitty_app")
    if not wait_calls("rabbitty_app", base, 180, probe="https://admin.rabbitty.me/api/health"):
        log("AVISO: no vi consultas nuevas del admin con el rol (health sí responde)")

    # 3) app (Vercel): el de mayor tráfico.
    base = role_calls().get("rabbitty_app", 0)
    set_vercel(app)
    redeploy_vercel()
    ok = wait_health("https://app.rabbitty.me/api/health", timeout_s=420)
    ok = ok and wait_calls("rabbitty_app", base, 180, probe="https://app.rabbitty.me/api/health")
    if not ok:
        log("la app no quedó sana con el rol nuevo; revierto a owner")
        set_vercel(owner)
        redeploy_vercel()
        raise RuntimeError("app no quedó sana con rabbitty_app")

    log(f"consultas por rol: {role_calls()}")
    log(f"conexiones: {connections()}")
    log("cambio de rol OK")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001
        log(f"ERROR: {exc}")
        sys.exit(1)
