"""UTGÅNGEN – ersatt av tools/public-admin/build.py (13/12 2026). Källan DnsdTEX finns inte längre."""
"""Bygger admin.html (visningsversion för GitHub Pages) från claude.ai-artefakten JFA Admin.

Användning: python3 tools/sync_admin.py <artefaktens-index.html> <logo.png> <admin-public.json> <artefaktens-version>
Källa (master, redigerbar): https://claude.ai/artifact/DnsdTEXabzM5rH3NDLPGRz (slug 679555a0-c01e-4107-82bb-5415f59b4825)
admin-public.json = {"meetings": [...], "decisions": [...], "roles": [...], "docs": [...]} – dokumenten i
artefaktens databas med id + fält.

GitHub-repot är publikt. Visningsversionen innehåller därför BARA möten, beslut, ansvarskarta och dokumentlänkar.
Uppgifter (spelar- och familjenamn), lag, ledarregister (utdrag), ekonomi och avtal tas aldrig med – skriptet
vägrar om de finns i json-filen.
"""
import base64, datetime, json, pathlib, re, sys
src, logo, data_file, version = sys.argv[1], sys.argv[2], sys.argv[3], (sys.argv[4] if len(sys.argv) > 4 else "")
h = open(src, encoding="utf-8").read()
assert "<title>JFA Admin</title>" in h and "claude.use('db')" in h, "Fel fil – hittar inte JFA Admin"
D = json.load(open(data_file, encoding="utf-8"))
ALLOWED = {"meetings", "decisions", "roles", "docs"}
assert set(D) <= ALLOWED, f"Otillåtna samlingar för publik sida: {set(D) - ALLOWED}"
# sponsormaterial (affärsvillkor, pitchar) och material som bara får gå till ledare tas aldrig med
def _privat(e):
    i, t = str(e.get("id", "")), (str(e.get("title", "")) + " " + str(e.get("note", ""))).lower()
    return i.startswith(("d-sponsor", "d-miele")) or "endast ledare" in t or "inte föräldrar" in t
if "docs" in D:
    D["docs"] = [e for e in D["docs"] if not _privat(e)]

# logga inbäddad
uri = "data:image/png;base64," + base64.b64encode(open(logo, "rb").read()).decode()
# inbjudningskoder (t.ex. Övningsfabriken ?inbjudan=…) får inte ligga på den publika sidan
h = re.sub(r'(https://[^"\s]*?)\?inbjudan=[0-9a-f]+', r'\1', h)
h = h.replace('src="logo.png"', f'src="{uri}"')
badge = pathlib.Path(logo).with_name('jfa-badge.png')
if badge.exists():
    h = h.replace('src="jfa-badge.png"', 'src="data:image/png;base64,' + base64.b64encode(badge.read_bytes()).decode() + '"')
# publika länkar i stället för claude.ai-originalet där en visningsversion finns
h = h.replace('href="https://claude.ai/artifact/8kfGYFwAEwESSXTn6aF6Dj"', 'href="https://jarfallafa.github.io/jfa-bokning/arshjul.html"')

# bara de publika flikarna; Möten blir startsida
nav = re.search(r'<nav class="nav" id="nav">.*?</nav>', h, re.S)
assert nav, "hittar inte menyn"
nv = nav.group(0)
for tab in ["oversikt", "uppgifter", "lag", "ledare", "ekonomi", "avtal", "kompassen", "vagar", "spelare", "sponsring"]:
    nv, n = re.subn(r'<a href="#%s">[^<]*</a>' % tab, "", nv)
    assert n == 1, f"hittar inte fliken {tab}"
h = h[:nav.start()] + nv + h[nav.end():]
h, n = re.subn(r"const V=\{[^}]*\};", "const V={moten:vMoten,beslut:vBeslut,ansvar:vAnsvar,dokument:vDokument};", h)
assert n == 1
h = h.replace("route=V[h]?h:'oversikt'", "route=V[h]?h:'moten'")
assert "route=V[h]?h:'moten'" in h

now = datetime.datetime.now()
stamp = f"{now.day}/{now.month} {now.year} kl. {now:%H:%M}"
data = json.dumps(D, ensure_ascii=False).replace("<", "\\u003c")
shim = ("<script>{const D=" + data + ";const snap=c=>({docs:(D[c]||[]).map(e=>({id:e.id,data:()=>e}))});"
        "window.claude={use:async n=>n==='db'?{collection:c=>({onSnapshot:f=>{setTimeout(()=>f(snap(c)),0);return()=>{}}}),"
        "doc:()=>({onSnapshot:f=>{setTimeout(()=>f({exists:false,data:()=>null}),0);return()=>{}}})}"
        ":n==='user'?{can:async()=>false}:null}}</script>")
banner = ('<div style="background:#fbf3dc;color:#5a4a12;padding:8px 14px;font:600 13px Barlow,Arial,sans-serif;'
          'text-align:center;border-bottom:2px solid #C9A227">'
          f'Visningsversion · synkad {stamp} · Möten, beslut, ansvar och dokument. Uppgifter, lag, ledare, ekonomi och avtal finns bara i '
          '<a href="https://claude.ai/artifact/DnsdTEXabzM5rH3NDLPGRz" style="color:#004D17">JFA Admin på claude.ai</a></div>')
meta = f'<meta name="jfa-artifact-version" content="{version}"><meta name="robots" content="noindex">'
h = h.replace("</head>", meta + shim + "</head>", 1)
m = re.search(r"<body[^>]*>", h)
h = h[:m.end()] + banner + h[m.end():]
out = pathlib.Path(__file__).resolve().parent.parent / "admin.html"
import sys as _s, pathlib as _p; _s.path.insert(0, str(_p.Path(__file__).parent)); from posthog_snippet import inject
out.write_text(inject(h), encoding="utf-8")
print("skrev", out, {k: len(v) for k, v in D.items()}, "från version", version)
