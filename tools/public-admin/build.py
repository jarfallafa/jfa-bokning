"""Bygger admin.html – JFA:s öppna föreningssida på boka.jarfallafa.se.

Användning: python3 tools/public-admin/build.py
Data: tools/public-admin/data.json (möten av typen Sport, öppna dokument, ansvarskarta, styrelse),
hämtad ur JFA Admin i Claude. Känsliga uppgifter (spelare, avtal, samtycken, ekonomi, sponsorer,
styrelsens ärenden och beslut, ledarnas kontaktuppgifter) tas aldrig med – de finns bara i JFA Admin
i Claude och ses bara av klubbchef och akademichef.
"""
import datetime, html, json, pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))
from posthog_snippet import inject

D = json.loads((ROOT / "tools/public-admin/data.json").read_text(encoding="utf-8"))
ALLOWED = {"meetings", "docs", "roles", "board"}
assert set(D) <= ALLOWED, set(D) - ALLOWED
blob = json.dumps(D, ensure_ascii=False)
PHONE = re.compile(r'(?<!\d)(?:\+46[- ]?7|07)\d[- ]?\d{3}[- ]?\d{2}[- ]?\d{2}(?!\d)')
PNR = re.compile(r'(?<!\d)(?:19|20)?\d{6}[-+]\d{4}(?!\d)')
assert not PHONE.search(blob) and not PNR.search(blob), "telefonnummer eller personnummer i publik data"

API = "https://script.google.com/macros/s/AKfycby8wsJisIY8w7SuqWD7TBawVv-7dyZBe_dQMijtJ0Ueg1fZrVBcS5CQ6tVoPxflitAV/exec"
now = datetime.datetime.now()
stamp = f"{now.day}/{now.month} {now.year}"
tpl = (ROOT / "tools/public-admin/admin.template.html").read_text(encoding="utf-8")
page = (tpl.replace("__DATA__", blob.replace("<", "\\u003c"))
           .replace("__API__", API)
           .replace("__STAMP__", html.escape(stamp)))
(ROOT / "admin.html").write_text(inject(page), encoding="utf-8")
print("skrev admin.html", {k: len(v) for k, v in D.items()})
