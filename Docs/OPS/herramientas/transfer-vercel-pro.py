#!/usr/bin/env python3
"""
Transfiere un proyecto de Vercel del equipo personal (Hobby) al equipo Pro.

Por qué: el ToS de Vercel (sección 4) limita el plan Hobby a uso personal o no
comercial y permite apagar proyectos sin aviso. Rabbitty tiene inquilinos que
pagan, así que la app y la landing viven en el equipo Pro.

Cómo: el equipo destino es de otra cuenta, así que se usa el flujo de claim:
  1. POST /projects/{name}/transfer-request  (token del equipo origen) → code
  2. PUT  /projects/transfer-request/{code}?teamId=<destino> (token destino)
  3. Poll GET /v9/projects/{name} en el destino hasta transferCompletedAt

Qué NO viaja (docs): integraciones, logs de runtime/build, monitoring, Blob,
Global Config, contadores de uso. Los dominios sí viajan (los subdominios se
delegan; la URL no cambia).

Uso:
  python3 Docs/OPS/herramientas/transfer-vercel-pro.py telegram-miniapp
  python3 Docs/OPS/herramientas/transfer-vercel-pro.py telegram-miniapp --apply
"""

import json
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
ENV = ROOT / ".env"
BACKUPS = Path.home() / ".local/share/rabbitty-backups"
DEST_TEAM = "team_IiQTmledcnDAtLzODeZ4eOSU"  # deltoros-projects (Pro)
APPLY = "--apply" in sys.argv
PROJECT = next((a for a in sys.argv[1:] if not a.startswith("--")), "")
STAMP = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
LOG = BACKUPS / f"transfer-{STAMP}.log"


def log(msg: str) -> None:
    line = f"{datetime.now(timezone.utc).isoformat()} {msg}"
    print(line)
    with LOG.open("a") as fh:
        fh.write(line + "\n")


def env_token(name: str) -> str:
    m = re.search(rf"^\s*{name}\s*=\s*(.+)$", ENV.read_text(), re.M)
    return m.group(1).strip().strip("\"'") if m else ""


SRC = env_token("VERCEL_ACCESS_TOKEN")
DST = env_token("VERCEL_DELTOROS_ACCESS_TOKEN")


def api(path: str, token: str, method: str = "GET", body: dict | None = None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        "https://api.vercel.com" + path,
        data=data,
        method=method,
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            raw = res.read().decode()
            return res.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:400]


def find_project(name: str, token: str, team: str | None):
    q = f"?limit=100" + (f"&teamId={team}" if team else "")
    st, data = api(f"/v9/projects{q}", token)
    if st != 200:
        raise RuntimeError(f"no pude listar proyectos: {st} {data}")
    for p in data.get("projects", []):
        if p["name"] == name:
            return p
    return None


def main() -> None:
    if not PROJECT:
        raise SystemExit("falta el nombre del proyecto")
    if not SRC or not DST:
        raise SystemExit("faltan VERCEL_ACCESS_TOKEN / VERCEL_DELTOROS_ACCESS_TOKEN")

    log(f"inicio proyecto={PROJECT} apply={APPLY}")

    st, teams = api("/v2/teams", SRC)
    src_team = next((t["id"] for t in teams.get("teams", []) if t.get("slug") == "donaldmatute8-stacks-projects"), None)
    if not src_team:
        raise SystemExit("no encontré el equipo origen")
    log(f"origen={src_team} destino={DEST_TEAM}")

    p = find_project(PROJECT, SRC, src_team)
    if not p:
        raise SystemExit(f"{PROJECT} no está en el equipo origen (¿ya se transfirió?)")
    doms = api(f"/v9/projects/{p['id']}/domains?teamId={src_team}", SRC)[1].get("domains", [])
    envs = api(f"/v9/projects/{p['id']}/env?teamId={src_team}", SRC)[1].get("envs", [])
    log(f"origen: id={p['id']} dominios={[d['name'] for d in doms]} envs={sorted({e['key'] for e in envs})}")

    if find_project(PROJECT, DST, DEST_TEAM):
        raise SystemExit(f"el destino ya tiene un proyecto llamado {PROJECT}: elige otro nombre")
    if not APPLY:
        log("dry-run: no se transfiere nada. Usa --apply en la ventana.")
        return

    st, req = api(f"/projects/{p['id']}/transfer-request?teamId={src_team}", SRC, "POST", {})
    if st != 200 or not req.get("code"):
        raise RuntimeError(f"transfer-request falló: {st} {req}")
    code = req["code"]
    log(f"solicitud creada (válida 24 h)")

    st, acc = api(f"/projects/transfer-request/{code}?teamId={DEST_TEAM}", DST, "PUT", {})
    if st not in (200, 202):
        raise RuntimeError(f"aceptación falló: {st} {acc}")
    log(f"transferencia aceptada ({st}); esperando a que complete")

    for _ in range(60):
        st, d = api(f"/v9/projects/{PROJECT}?teamId={DEST_TEAM}", DST)
        if st == 200 and d.get("transferCompletedAt"):
            log(f"transferencia completa: {d.get('name')} id={d.get('id')} transferCompletedAt={d.get('transferCompletedAt')}")
            dom2 = api(f"/v9/projects/{d['id']}/domains?teamId={DEST_TEAM}", DST)[1].get("domains", [])
            env2 = api(f"/v9/projects/{d['id']}/env?teamId={DEST_TEAM}", DST)[1].get("envs", [])
            log(f"destino: dominios={[x['name'] for x in dom2]}")
            log(f"destino: envs={sorted({e['key'] for e in env2})}")
            return
        time.sleep(10)
    raise RuntimeError("la transferencia no confirmó en 10 min")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001
        log(f"ERROR: {exc}")
        sys.exit(1)
