"""Tar bort kontaktuppgifter ur data som publiceras på GitHub Pages (publikt repo)."""
import json, re
PHONE = re.compile(r'(?<!\d)(?:\+46[- ]?7|07)\d[- ]?\d{3}[- ]?\d{2}[- ]?\d{2}(?!\d)')
EMAIL = re.compile(r'[A-Za-z0-9._%+-]+@(?!jarfallafa\.se)[A-Za-z0-9.-]+\.[A-Za-z]{2,}')
PNR = re.compile(r'(?<!\d)(?:19|20)?\d{6}[-+]\d{4}(?!\d)')
DROP = {"kontakt", "telefon", "tel", "phone", "epost", "email", "mejl", "personnummer", "pnr", "adress"}

def _clean(v):
    if isinstance(v, dict):
        return {k: ("" if k.lower() in DROP else _clean(x)) for k, x in v.items()}
    if isinstance(v, list):
        return [_clean(x) for x in v]
    if isinstance(v, str):
        return PNR.sub("[borttaget]", EMAIL.sub("[borttaget]", PHONE.sub("[borttaget]", v)))
    return v

def scrub_state(h):
    m = re.search(r'(<script id="state" type="application/json">)(.*?)(</script>)', h, re.S)
    if not m:
        return h
    data = _clean(json.loads(m.group(2)))
    txt = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    return h[:m.start(2)] + txt + h[m.end(2):]
