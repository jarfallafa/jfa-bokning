/* JFA Kappa ledarkläder 2027 – Excel i Kappas mall (samma upplägg som kappa-export.js för matchkläderna).
   Används av kappa-ledarklader-2027.html (webbläsare, ExcelJS) och kan köras i Node med exceljs.
   spec = {lag, best, ep, lev (leveransadress), datum, iniPris, notes:[],
           ledare:[{namn, typ, plagg:[{art, farg, pris, antal, ini, delar:[{namn, storlek}]}]}]}
   delar har ett element för vanliga plagg och fyra för Ledarpaketet. Priser inkl. moms. */
(function (root) {
  const SZ = ["14 år", "XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL"];
  const KR = '#,##0.00 "kr"';
  const plaggNamn = (p, d) => p.delar.length > 1 ? p.art + " – " + d.namn : p.art;

  // Rader till fliken Beställning: [artikel, färg, storlek, antal, à-pris, initialer]
  const iniT = m => [...m].map(([i, n]) => n > 1 ? i + " ×" + n : i).join(", ");
  function rader(spec) {
    const enkla = new Map(), paket = new Map(), delar = new Map();
    let ini = 0;
    const plus = (m, k, n, v, i) => { const x = m.get(k) || { ...v, antal: 0, ini: new Map() }; x.antal += n; if (i) x.ini.set(i, (x.ini.get(i) || 0) + n); m.set(k, x); };
    spec.ledare.forEach(l => l.plagg.forEach(p => {
      if (p.ini) ini += p.antal;
      if (p.delar.length > 1) {
        plus(paket, p.art, p.antal, { art: p.art, farg: p.farg, pris: p.pris }, p.ini);
        p.delar.forEach((d, i) => plus(delar, i + "|" + d.storlek, p.antal, { art: plaggNamn(p, d), farg: p.farg, i, sz: d.storlek }));
      } else {
        const sz = p.delar[0].storlek;
        plus(enkla, p.art + "|" + sz, p.antal, { art: p.art, farg: p.farg, sz, pris: p.pris }, p.ini);
      }
    }));
    const ix = s => { const i = SZ.indexOf(s); return i < 0 ? 99 : i; };
    const ut = [];
    paket.forEach(x => ut.push([x.art + " (4 plagg)", x.farg, "se nedan", x.antal, x.pris, iniT(x.ini)]));
    [...delar.values()].sort((a, b) => a.i - b.i || ix(a.sz) - ix(b.sz)).forEach(x => ut.push([x.art, x.farg, x.sz, x.antal, null, ""]));
    [...enkla.values()].sort((a, b) => a.art.localeCompare(b.art, "sv") || ix(a.sz) - ix(b.sz)).forEach(x => ut.push([x.art, x.farg, x.sz, x.antal, x.pris, iniT(x.ini)]));
    if (ini) ut.push(["Tryck initialer", "–", "–", ini, spec.iniPris, ""]);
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
    ws.columns = [{ width: 40 }, { width: 14 }, { width: 11 }, { width: 8 }, { width: 13 }, { width: 13 }, { width: 22 }];
    ws.getCell("A1").value = "Kappa ledarkläder 2027 – Järfälla Football Academy – " + spec.lag;
    ws.getCell("A1").font = { bold: true, size: 13 };
    ws.getCell("A2").value = "Beställare: " + spec.best + " · " + spec.ep + " · beställning " + spec.datum;
    ws.getCell("A2").font = { size: 9 };
    if (spec.lev) { ws.getCell("A3").value = "Levereras till: " + spec.lev; ws.getCell("A3").font = { bold: true, size: 10 }; }
    huvud(ws, 4, ["Artikelnamn", "Färg", "Storlek", "Antal", "À-pris (kr)", "Summa (kr)", "Initialer (tryck)"]);
    let r = 5, tot = 0;
    rader(spec).forEach(([a, f, s, q, p, i]) => {
      ws.getCell(r, 7).value = i || null;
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
    wl.columns = [{ width: 26 }, { width: 40 }, { width: 12 }, { width: 11 }, { width: 8 }, { width: 18 }];
    huvud(wl, 1, ["Ledare", "Artikelnamn", "Färg", "Storlek", "Antal", "Initialer (tryck)"]);
    let k = 2;
    spec.ledare.forEach(l => l.plagg.forEach(p => p.delar.forEach(d => {
      [l.namn, plaggNamn(p, d), p.farg, d.storlek, p.antal, p.ini || "–"].forEach((v, i) => { wl.getCell(k, i + 1).value = v; });
      k++;
    })));
    return { wb, summa: tot };
  }
  // PDF med samma innehåll. info = {status, tel, bidrag, tot, logo (img-element)}
  function pdf(jsPDF, spec, info) {
    // Standardtypsnittet klarar västeuropeiska tecken; övriga accenter förenklas (č blir c)
    const t = s => String(s == null ? "" : s).replace(/[\u00a0\u202f]/g, " ").replace(/[^\u0000-\u00ff–]/g, c => c.normalize("NFD").replace(/[^\u0000-\u00ff]/g, "") || "?");
    const kr = n => t(n.toLocaleString("sv-SE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kr");
    const doc = new jsPDF({ unit: "mm", format: "a4" }), G = [0, 77, 23], M = 14;
    if (info.logo) doc.addImage(info.logo, "PNG", 179, 9, 17, 18.4, undefined, "FAST");
    doc.setFont("helvetica", "bold").setFontSize(16).setTextColor(...G).text("Kappa ledarkläder 2027 – " + t(spec.lag), M, 17);
    doc.setFont("helvetica", "normal").setFontSize(9.5).setTextColor(60);
    doc.text(doc.splitTextToSize("Beställare: " + t([spec.best, spec.ep, info.tel].filter(Boolean).join(" · ")), 158), M, 23.5);
    doc.text("Datum: " + spec.datum + " · " + info.status, M, 33);
    let y0 = 42;
    if (spec.lev) {
      const l = doc.setFont("helvetica", "bold").splitTextToSize("Levereras till: " + t(spec.lev), 182);
      doc.setTextColor(30).text(l, M, 38.5); y0 = 43 + l.length * 4.5;
    }
    const tabell = (rubrik, y, head, body, foot, kol) => {
      if (y > 250) { doc.addPage(); y = 18; }
      doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(...G).text(rubrik, M, y);
      doc.autoTable({ startY: y + 3, margin: { left: M, right: M, bottom: 16 }, theme: "grid", head: [head], body, foot, showFoot: "lastPage", rowPageBreak: "avoid",
        styles: { font: "helvetica", fontSize: 9, cellPadding: 1.8, lineColor: 210, lineWidth: 0.1, textColor: 30 },
        headStyles: { fillColor: G, textColor: 255 }, footStyles: { fillColor: [238, 243, 238], textColor: 20 }, columnStyles: kol,
        didParseCell: d => { if (kol[d.column.index] && kol[d.column.index].halign) d.cell.styles.halign = kol[d.column.index].halign; } });
      return doc.lastAutoTable.finalY + 10;
    };
    const hoger = { halign: "right" };
    let y = tabell("Beställning", y0, ["Artikel", "Färg", "Storlek", "Antal", "À-pris", "Summa", "Initialer"],
      rader(spec).map(([a, f, s, q, p, i]) => [t(a), f, s, q, p === null ? "ingår" : kr(p), p === null ? "" : kr(q * p), t(i)]),
      [["Totalt", "", "", "", "", kr(info.tot), ""], ["Ledarbidrag", "", "", "", "", kr(info.bidrag), ""]], { 3: hoger, 4: hoger, 5: hoger });
    y = tabell("Per ledare", y, ["Ledare", "Artikel", "Färg", "Storlek", "Antal", "Initialer"],
      spec.ledare.flatMap(l => l.plagg.flatMap(p => p.delar.map(d => [t(l.namn), t(plaggNamn(p, d)), p.farg, d.storlek, p.antal, t(p.ini) || "–"]))), undefined, { 4: hoger });
    const noter = ["Priser enligt JFA:s klubbshop hos Kappa med 30 % klubbrabatt avdragen, inkl. moms."].concat(spec.notes || []);
    doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(60);
    const nr = noter.flatMap(n => doc.splitTextToSize(t(n), 182));
    nr.forEach(n => { if (y > 280) { doc.addPage(); y = 18; } doc.text(n, M, y); y += 4.5; });
    return doc;
  }
  const api = { build, rader, pdf, plaggNamn };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LedareExport = api;
})(typeof window !== "undefined" ? window : globalThis);
