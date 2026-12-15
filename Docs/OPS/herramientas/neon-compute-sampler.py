#!/usr/bin/env python3
"""Mide el patrón real de cómputo del endpoint de Neon.

Neon Launch no expone `consumption_history` por API, así que se muestrea el
estado del endpoint (active/suspended) por el plano de control, que NO
despierta el cómputo. La fracción de tiempo activo, multiplicada por el CU
del endpoint, es la estimación honesta de CU-horas.

Uso: neon-compute-sampler.py [segundos] [intervalo]
"""
import json
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path("/Users/Marco/Documents/Company/Rabbitty/dApp")
LOG = Path("/tmp/neon-compute-samples.jsonl")
PID = "sparkling-shadow-12782691"
EP = "ep-bitter-voice-avx52le2"
DURATION = int(sys.argv[1]) if len(sys.argv) > 1 else 2400
INTERVAL = int(sys.argv[2]) if len(sys.argv) > 2 else 30


def key() -> str:
    raw = (ROOT / ".env").read_text()
    return re.search(r"^\s*NEON_API_KEY\s*=\s*(.+)$", raw, re.M).group(1).strip().strip("\"'")


TOKEN = key()
end = time.time() + DURATION
LOG.write_text("")
with LOG.open("a") as fh:
    while time.time() < end:
        row = {"t": datetime.now(timezone.utc).isoformat(timespec="seconds")}
        try:
            req = urllib.request.Request(
                f"https://console.neon.tech/api/v2/projects/{PID}/endpoints/{EP}",
                headers={"Authorization": "Bearer " + TOKEN},
            )
            with urllib.request.urlopen(req, timeout=20) as res:
                ep = json.load(res)["endpoint"]
            row.update(
                state=ep.get("current_state"),
                last_active=ep.get("last_active"),
                max_cu=ep.get("autoscaling_limit_max_cu"),
                min_cu=ep.get("autoscaling_limit_min_cu"),
            )
        except Exception as e:  # noqa: BLE001
            row["error"] = str(e)[:120]
        fh.write(json.dumps(row) + "\n")
        fh.flush()
        time.sleep(INTERVAL)
print("sampler terminado")
