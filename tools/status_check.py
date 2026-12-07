#!/usr/bin/env python3
"""Kollar alla JFA-tjänster och uppdaterar status/latest.json och status/history.json.
Körs av GitHub Actions (.github/workflows/status.yml). Ingen persondata sparas."""
import json, sys, time, datetime, urllib.request, urllib.error, os
cfg = json.load(open(sys.argv[1]))
out = sys.argv[2]
os.makedirs(out, exist_ok=True)
hp = os.path.join(out, 'history.json')
hist = json.load(open(hp)) if os.path.exists(hp) else {"days": {}, "incidents": []}
now = datetime.datetime.now(datetime.timezone.utc)
day = now.astimezone(datetime.timezone(datetime.timedelta(hours=1))).strftime('%Y-%m-%d')
latest = {"checked": now.isoformat(timespec='seconds'), "services": {}}
def check(url):
    t = time.time()
    req = urllib.request.Request(url, headers={"User-Agent": "JFA-status/1.0 (+https://jarfallafa.github.io/jfa-bokning/status.html)"})
    for attempt in range(2):
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                return r.status < 400, r.status, int((time.time() - t) * 1000)
        except urllib.error.HTTPError as e:
            code, ok = e.code, e.code < 400 or e.code in (401, 403)  # skyddad sida svarar = tjänsten är uppe
            if ok or attempt: return ok, code, int((time.time() - t) * 1000)
        except Exception as e:
            if attempt: return False, 0, int((time.time() - t) * 1000)
        time.sleep(5)
for g in cfg["groups"]:
    for s in g["services"]:
        ok, code, ms = check(s["url"])
        latest["services"][s["id"]] = {"ok": ok, "code": code, "ms": ms}
        d = hist["days"].setdefault(s["id"], {}).setdefault(day, [0, 0])
        d[0] += 1 if ok else 0; d[1] += 1
        if not ok:
            hist["incidents"].append({"id": s["id"], "at": latest["checked"], "code": code})
cut = (now - datetime.timedelta(days=95)).strftime('%Y-%m-%d')
for sid in hist["days"]:
    hist["days"][sid] = {k: v for k, v in hist["days"][sid].items() if k >= cut}
hist["incidents"] = hist["incidents"][-200:]
json.dump(latest, open(os.path.join(out, 'latest.json'), 'w'), ensure_ascii=False)
json.dump(hist, open(hp, 'w'), ensure_ascii=False, separators=(',', ':'))
print(json.dumps({k: v["ok"] for k, v in latest["services"].items()}))
