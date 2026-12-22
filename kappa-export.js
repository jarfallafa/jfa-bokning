/* JFA Kappa matchkläder 2027 – Excel i Kappas mall (samma som P2018U1).
   Används av kappa-matchklader-2027.html (webbläsare, ExcelJS) och kan köras i Node med exceljs.
   spec = {lag, ll, ep, lev (leveransadress), datum, nm, items:[{art,colour,kind:'t'|'s'|'k',ord,shirt}], rows:[{n,r,t,s,k,g,gs,go,nn}],
           gkPris, tryck:{logo,nr,namn}, discount:0.70, notes:[] }
   Priser = JFA-pris (ordinarie × 0,70) inkl. moms. Målvaktsställ = formulärets pris minus tryck (logga + ryggnummer). */
(function (root) {
  const SZ = ["4Y", "6Y", "8Y", "10Y", "12Y", "14Y", "XS", "S", "M", "L", "XL", "XXL"];
  const SK = ["27–30", "31–34", "35–38", "39–42", "43–46"];
  const GKC = ["Neonorange", "Neongult", "Röd", "Blå"], GKK = ["neono", "neong", "rö", "bl"];
  const r2 = n => Math.round(n * 100) / 100;
  const ordning = (a, b) => {
    const L = SZ.concat(SK);
    const ia = L.indexOf(a), ib = L.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  };
  const gkColors = r => GKC.filter((_, j) => (r.g || "").toLowerCase().includes(GKK[j]));
  const utanNamn = r => r.nn === true || !r.n || /^(obs|extra|–|-)/i.test(String(r.n).trim());

  function build(ExcelJS, spec) {
    const disc = spec.discount || 0.70, T = spec.tryck || { logo: 40, nr: 65, namn: 70 };
    const tryckLN = T.logo + T.nr;
    const rows = spec.rows.filter(r => r.n && String(r.n).trim());
    const kit = rows.filter(r => !r.go);
    const lines = [];
    spec.items.forEach(it => {
      const key = it.kind === "t" ? "t" : it.kind === "s" ? "s" : "k";
      const by = {};
      kit.forEach(r => { if (r[key]) by[r[key]] = (by[r[key]] || 0) + 1; });
      Object.keys(by).sort(ordning).forEach(sz => lines.push([it.art, it.colour, sz, by[sz], r2(it.ord * disc)]));
    });
    // målvaktsställ
    const gkLines = {};
    let gkTrojor = 0;
    rows.forEach(r => gkColors(r).forEach(c => { const k = c + "|" + (r.gs || "?"); gkLines[k] = (gkLines[k] || 0) + 1; gkTrojor++; }));
    Object.keys(gkLines).sort().forEach(k => {
      const [c, sz] = k.split("|");
      lines.push(["Målvaktsställ (Dovol tröja, Borgo shorts, Penao strumpor)", c, sz, gkLines[k], spec.gkPris - tryckLN]);
    });
    // tryck
    const shirts = spec.items.filter(i => i.shirt);
    const trojor = [];
    kit.forEach(r => shirts.forEach(it => trojor.push({ art: it.art + " " + it.colour.toLowerCase(), sz: r.t || "?", nr: r.r || "", namn: utanNamn(r) ? null : String(r.n).trim().toUpperCase() })));
    rows.forEach(r => gkColors(r).forEach(c => trojor.push({ art: "Dovol målvaktströja " + c.toLowerCase(), sz: r.gs || "?", nr: r.r || "", namn: utanNamn(r) ? null : String(r.n).trim().toUpperCase() })));
    const nNamn = spec.nm ? trojor.filter(t => t.namn).length : 0;

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Beställning");
    ws.columns = [{ width: 56 }, { width: 14 }, { width: 10 }, { width: 8 }, { width: 13 }, { width: 13 }];
    ws.getCell("A1").value = "Kappa matchkläder 2027 – Järfälla Football Academy – " + spec.lag;
    ws.getCell("A1").font = { bold: true, size: 13 };
    ws.getCell("A2").value = "Lagledare: " + spec.ll + " · " + spec.ep + " · beställning " + spec.datum;
    ws.getCell("A2").font = { size: 9 };
    if (spec.lev) { ws.getCell("A3").value = "Levereras till: " + spec.lev; ws.getCell("A3").font = { bold: true, size: 10 }; }
    const head = ["Artikelnamn", "Färg", "Storlek", "Antal", "À-pris (kr)", "Summa (kr)"];
    head.forEach((h, i) => {
      const c = ws.getCell(4, i + 1);
      c.value = h; c.font = { bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F1F1F" } };
    });
    const fmt = n => Number.isInteger(n) ? '#,##0 "kr"' : '#,##0.00 "kr"';
    let r = 5;
    const add = (a, f, s, q, p) => {
      ws.getCell(r, 1).value = a; ws.getCell(r, 2).value = f; ws.getCell(r, 3).value = s; ws.getCell(r, 4).value = q;
      ws.getCell(r, 5).value = p; ws.getCell(r, 5).numFmt = fmt(p);
      ws.getCell(r, 6).value = { formula: `D${r}*E${r}`, result: q * p }; ws.getCell(r, 6).numFmt = fmt(p);
      r++;
    };
    lines.forEach(l => add(...l));
    add("Tryck JFA-logga + ryggnummer", "–", "–", trojor.length, tryckLN);
    if (spec.nm && nNamn) add("Tryck namn", "–", "–", nNamn, T.namn);
    const first = 5, last = r - 1;
    ws.getCell(r, 1).value = "Totalt"; ws.getCell(r, 1).font = { bold: true };
    const tot = lines.reduce((a, l) => a + l[3] * l[4], 0) + trojor.length * tryckLN + (spec.nm ? nNamn * T.namn : 0);
    ws.getCell(r, 6).value = { formula: `SUM(F${first}:F${last})`, result: r2(tot) };
    ws.getCell(r, 6).font = { bold: true }; ws.getCell(r, 6).numFmt = '#,##0.00 "kr"';
    r += 1;
    ws.getCell(r, 1).value = "Priser = JFA-pris inkl. moms enligt beställningsformuläret (ordinarie pris −30 %; målvaktsställ " + (spec.gkPris - tryckLN) + " kr + tryck). Trycket betalas av laget.";
    ws.getCell(r, 1).font = { size: 9 };
    r += 2;
    ws.getCell(r, 1).value = "Tryck: JFA-logga + ryggnummer på alla " + trojor.length + " tröjor" + (spec.nm ? ", namn på " + nNamn + " tröjor" : "") + " – se fliken Tryck.";
    ws.getCell(r, 1).font = { size: 9 };
    (spec.notes || []).forEach(n => { r++; ws.getCell(r, 1).value = n; ws.getCell(r, 1).font = { size: 9 }; });

    const wt = wb.addWorksheet("Tryck");
    wt.columns = [{ width: 30 }, { width: 10 }, { width: 12 }, { width: 18 }, { width: 10 }];
    ["Tröja", "Storlek", "Ryggnummer", "Namn (tryck)", "JFA-logga"].forEach((h, i) => {
      const c = wt.getCell(1, i + 1);
      c.value = h; c.font = { bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F1F1F" } };
    });
    trojor.forEach((t, i) => {
      const rr = i + 2;
      wt.getCell(rr, 1).value = t.art; wt.getCell(rr, 2).value = t.sz;
      const n = parseInt(t.nr, 10); wt.getCell(rr, 3).value = String(n) === String(t.nr) ? n : (t.nr || "–");
      wt.getCell(rr, 4).value = spec.nm && t.namn ? t.namn : "– (utan namn)";
      wt.getCell(rr, 5).value = "Ja";
    });
    return { wb, summa: r2(tot), antalTrojor: trojor.length, antalNamn: nNamn };
  }
  const api = { build };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KappaExport = api;
})(typeof window !== "undefined" ? window : globalThis);
