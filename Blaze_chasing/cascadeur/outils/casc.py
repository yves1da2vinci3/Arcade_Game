"""casc.py fichier.py [timeout] : exécute un script dans MON instance de Cascadeur (port 8766)"""
import json, sys, urllib.request
code = open(sys.argv[1]).read() if sys.argv[1] != "-" else sys.stdin.read()
t = float(sys.argv[2]) if len(sys.argv) > 2 else 60
req = urllib.request.Request("http://127.0.0.1:8766/run", json.dumps({"code": code, "timeout": t}).encode(), {"Content-Type": "application/json"})
r = json.loads(urllib.request.urlopen(req, timeout=t + 20).read())
for k in ("output", "result", "error", "errors", "hint", "job", "state", "status"):
    if r.get(k): print(f"[{k}]", r[k] if isinstance(r[k], str) else json.dumps(r[k], ensure_ascii=False)[:9000])
if not r.get("ok"): print("OK=", r.get("ok"))
