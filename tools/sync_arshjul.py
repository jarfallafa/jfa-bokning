"""Bygger arshjul.html (visningsversion för GitHub Pages) från claude.ai-artefakten JFA Årshjul.

Användning: python3 tools/sync_arshjul.py <artefaktens-index.html> <logo.png> <events.json> <artefaktens-version>
Källa (master, redigerbar): https://claude.ai/artifact/8kfGYFwAEwESSXTn6aF6Dj (slug 3ec88942-5d6c-4741-a928-b00a5342ec36)
events.json = dokumenten i artefaktens databas, samling "events" (lista med id + fält).
"""
import base64, datetime, json, pathlib, re, sys
src, logo, events, version = sys.argv[1], sys.argv[2], sys.argv[3], (sys.argv[4] if len(sys.argv) > 4 else "")
h = open(src, encoding="utf-8").read()
assert "JFA Årshjul" in h and "claude.use('db')" in h, "Fel fil – hittar inte årshjulet"
ev = json.load(open(events, encoding="utf-8"))
uri = "data:image/png;base64," + base64.b64encode(open(logo, "rb").read()).decode()
h = h.replace('src="logo.png"', f'src="{uri}"').replace('href="logo.png"', f'href="{uri}"')
badge = pathlib.Path(logo).with_name('jfa-badge.png')
if badge.exists():
    h = h.replace('src="jfa-badge.png"', 'src="data:image/png;base64,' + base64.b64encode(badge.read_bytes()).decode() + '"')
now = datetime.datetime.now()
stamp = f"{now.day}/{now.month} {now.year} kl. {now:%H:%M}"
data = json.dumps(ev, ensure_ascii=False).replace("<", "\\u003c")
shim = ("<script>{const EV=" + data + ";window.claude={use:async n=>n==='db'?{collection:()=>({onSnapshot:f=>{"
        "setTimeout(()=>f({metadata:{fromCache:false},docs:EV.map(e=>({id:e.id,data:()=>e}))}),0);return()=>{}}})}"
        ":n==='user'?{can:async()=>false}:null}}</script>")
banner = ('<div style="background:#fbf3dc;color:#5a4a12;padding:8px 14px;font:600 13px Barlow,Arial,sans-serif;'
          'text-align:center;border-bottom:2px solid #C9A227">'
          f'Visningsversion · synkad {stamp} · För att lägga till eller ändra aktiviteter: öppna '
          '<a href="https://claude.ai/artifact/8kfGYFwAEwESSXTn6aF6Dj" style="color:#004D17">originalet på claude.ai</a></div>')
meta = f'<meta name="jfa-artifact-version" content="{version}">'
h = h.replace("</head>", meta + shim + "</head>", 1)
m = re.search(r"<body[^>]*>", h)
h = h[:m.end()] + banner + h[m.end():]
out = pathlib.Path(__file__).resolve().parent.parent / "arshjul.html"
import sys as _s, pathlib as _p; _s.path.insert(0, str(_p.Path(__file__).parent)); from posthog_snippet import inject
out.write_text(inject(h), encoding="utf-8")
print("skrev", out, "med", len(ev), "aktiviteter från version", version)
