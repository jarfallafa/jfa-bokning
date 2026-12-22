/* JFA Kappa ledarkläder 2027 – Excel i Kappas mall (samma upplägg som kappa-export.js för matchkläderna).
   Används av kappa-ledarklader-2027.html (webbläsare, ExcelJS) och kan köras i Node med exceljs.
   spec = {lag, best, ep, datum, iniPris, notes:[],
           ledare:[{namn, typ, plagg:[{art, pris, antal, ini, delar:[{namn, storlek}]}]}]}
   delar har ett element för vanliga plagg och fyra för Ledarpaketet. Priser inkl. moms. */
(function (root) {
  const SZ = ["14 år", "XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL"];
  const FARG = "Svart", KR = '#,##0.00 "kr"';
  const plaggNamn = (p, d) => p.delar.length > 1 ? p.art + " – " + d.namn : p.art;

  // Rader till fliken Beställning: [artikel, färg, storlek, antal, à-pris]
  function rader(spec) {
    const enkla = new Map(), paket = new Map(), delar = new Map();
    let ini = 0;
    const plus = (m, k, n, v) => { const x = m.get(k) || { ...v, antal: 0 }; x.antal += n; m.set(k, x); };
    spec.ledare.forEach(l => l.plagg.forEach(p => {
      if (p.ini) ini += p.antal;
      if (p.delar.length > 1) {
        plus(paket, p.art, p.antal, { art: p.art, pris: p.pris });
        p.delar.forEach((d, i) => plus(delar, i + "|" + d.storlek, p.antal, { art: plaggNamn(p, d), i, sz: d.storlek }));
      } else {
        const sz = p.delar[0].storlek;
        plus(enkla, p.art + "|" + sz, p.antal, { art: p.art, sz, pris: p.pris });
      }
    }));
    const ix = s => { const i = SZ.indexOf(s); return i < 0 ? 99 : i; };
    const ut = [];
    paket.forEach(x => ut.push([x.art + " (4 plagg)", FARG, "se nedan", x.antal, x.pris]));
    [...delar.values()].sort((a, b) => a.i - b.i || ix(a.sz) - ix(b.sz)).forEach(x => ut.push([x.art, FARG, x.sz, x.antal, null]));
    [...enkla.values()].sort((a, b) => a.art.localeCompare(b.art, "sv") || ix(a.sz) - ix(b.sz)).forEach(x => ut.push([x.art, FARG, x.sz, x.antal, x.pris]));
    if (ini) ut.push(["Tryck initialer", "–", "–", ini, spec.iniPris]);
    return ut;
  }

  function build(ExcelJS, spec) {
    const wb = new ExcelJS.Workbook();
    const huvud = (ws, rad, namn) => namn.forEach((h, i) => {
      const c = ws.getCell(rad, i + 1);
      c.value = h; c.font = { bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F1F1F" } };
    });
    const ws = wb.addWorksheet("Beställning");
    ws.columns = [{ width: 34 }, { width: 14 }, { width: 11 }, { width: 8 }, { width: 13 }, { width: 13 }];
    ws.getCell("A1").value = "Kappa ledarkläder 2027 – Järfälla Football Academy – " + spec.lag;
    ws.getCell("A1").font = { bold: true, size: 13 };
    ws.getCell("A2").value = "Beställare: " + spec.best + " · " + spec.ep + " · beställning " + spec.datum;
    ws.getCell("A2").font = { size: 9 };
    huvud(ws, 4, ["Artikelnamn", "Färg", "Storlek", "Antal", "À-pris (kr)", "Summa (kr)"]);
    let r = 5, tot = 0;
    rader(spec).forEach(([a, f, s, q, p]) => {
      [a, f, s, q].forEach((v, i) => { ws.getCell(r, i + 1).value = v; });
      if (p === null) ws.getCell(r, 5).value = "ingår";
      else {
        ws.getCell(r, 5).value = p; ws.getCell(r, 5).numFmt = KR;
        ws.getCell(r, 6).value = { formula: `D${r}*E${r}`, result: q * p }; ws.getCell(r, 6).numFmt = KR;
        tot += q * p;
      }
      r++;
    });
    ws.getCell(r, 1).value = "Totalt"; ws.getCell(r, 1).font = { bold: true };
    ws.getCell(r, 6).value = { formula: `SUM(F5:F${r - 1})`, result: tot };
    ws.getCell(r, 6).font = { bold: true }; ws.getCell(r, 6).numFmt = KR;
    ["Priser enligt JFA:s klubbshop hos Kappa med 30 % klubbrabatt avdragen, inkl. moms.", "Fördelning per ledare och initialer: se fliken Ledare."].concat(spec.notes || []).forEach((n, i) => {
      ws.getCell(r + 2 + i, 1).value = n; ws.getCell(r + 2 + i, 1).font = { size: 9 };
    });

    const wl = wb.addWorksheet("Ledare");
    wl.columns = [{ width: 26 }, { width: 34 }, { width: 11 }, { width: 8 }, { width: 18 }];
    huvud(wl, 1, ["Ledare", "Artikelnamn", "Storlek", "Antal", "Initialer (tryck)"]);
    let k = 2;
    spec.ledare.forEach(l => l.plagg.forEach(p => p.delar.forEach(d => {
      [l.namn, plaggNamn(p, d), d.storlek, p.antal, p.ini || "–"].forEach((v, i) => { wl.getCell(k, i + 1).value = v; });
      k++;
    })));
    return { wb, summa: tot };
  }
  const api = { build, rader };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LedareExport = api;
})(typeof window !== "undefined" ? window : globalThis);
