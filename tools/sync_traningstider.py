"""UTGÅNGEN 13/12 2026 – träningstiderna är inte längre publika. Se README."""
"""Bygger traningstider.html (visningsversion för GitHub Pages) från claude.ai-artefakten.

Användning: python3 tools/sync_traningstider.py <artefaktens-index.html> <artefaktens-version>
Källa: https://claude.ai/artifact/BWKhCpoguxAzD4rzBha2fU (slug 551379db-7b5e-425e-b98e-dd4abca6d583)
"""
import re, sys, datetime, pathlib
src, version = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else "")
h = open(src, encoding="utf-8").read()
assert '<script id="state"' in h, "Fel fil – hittar inte träningstidsdata"
sys.path.insert(0, str(pathlib.Path(__file__).parent)); from scrub_personal import scrub_state
h = scrub_state(h)  # publikt repo: inga telefonnummer, mejl eller personnummer
now = datetime.datetime.now()
stamp = f"{now.day}/{now.month} {now.year} kl. {now:%H:%M}"
banner = ('<div style="background:#fbf3dc;color:#5a4a12;padding:8px 14px;font:600 13px Inter,Arial,sans-serif;'
          'text-align:center;border-bottom:2px solid #B9983A">'
          f'Visningsversion · synkad {stamp} · För att ändra, fråga Claude, lämna önskemål eller bocka av material: öppna '
          '<a href="https://claude.ai/artifact/BWKhCpoguxAzD4rzBha2fU" style="color:#0B3D0B">originalsidan på claude.ai</a></div>')
css = '<style>[data-t="fraga"],[data-t="onskemal"]{display:none!important}</style>'
js = '<script>if(/^#(fraga|onskemal)$/.test(location.hash)||!location.hash)history.replaceState(null,"","#idag")</script>'
meta = f'<meta name="jfa-artifact-version" content="{version}">'
h = h.replace("</head>", meta + css + js + "</head>", 1)
m = re.search(r"<body[^>]*>", h)
h = h[:m.end()] + banner + h[m.end():]
out = pathlib.Path(__file__).resolve().parent.parent / "traningstider.html"
import sys as _s, pathlib as _p; _s.path.insert(0, str(_p.Path(__file__).parent)); from posthog_snippet import inject
out.write_text(inject(h), encoding="utf-8")
print("skrev", out, "från version", version)
