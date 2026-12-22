# jfa-bokning

Järfälla Football Academy – sidor på GitHub Pages, på adressen https://boka.jarfallafa.se (gamla jarfallafa.github.io/jfa-bokning-länkar leds vidare).

- **JFA – Föreningen** (öppen sida: kalender, möten, organisation, dokument, länkar): https://boka.jarfallafa.se/admin.html
  – byggs med `python3 tools/public-admin/build.py` från tools/public-admin/data.json (hämtad ur JFA Admin i Claude)
  – känsliga uppgifter (spelare, avtal, samtycken, ekonomi, sponsorer, styrelsens ärenden) finns bara i JFA Admin i Claude: https://claude.ai/artifact/KWCvLADGwxVFmuDWEbxoHo (endast klubbchef och akademichef)
- **JFA Årshjul** (styrelse + sport): https://boka.jarfallafa.se/arshjul.html
  – ändras i originalet på claude.ai: https://claude.ai/artifact/8kfGYFwAEwESSXTn6aF6Dj
- **Kappa-kläder 2027 – startsida** (välj matchkläder eller ledarkläder): https://boka.jarfallafa.se/kappa-klader-2027.html
- **Kappa matchkläder 2027 – beställning per lag** (lagledare skickar in, tas emot i Jotform 263353853214052): https://boka.jarfallafa.se/kappa-matchklader-2027.html
- **Kappa ledarkläder 2027 – beställning med ledarbidrag** (2 200 kr per arvoderad ledare, 300 kr per spelare för föräldratränare; tas emot i Jotform 263552595625062 som mejlar Excel-filen till kansliet och koordinatorn): https://boka.jarfallafa.se/kappa-ledarklader-2027.html
  – Excel-filen byggs i kappa-ledare-export.js med exceljs.min.js (ExcelJS 4.4.0)
- **Kanslibokning** (boka kansliet utan inloggning, kansliet bekräftar): https://boka.jarfallafa.se/kansli.html
  – bokningarna ligger i kalkylarket "JFA Kanslibokning" på jarfallafa@gmail.com (Status → Godkänd/Nekad)
  – backend: tools/kansli-apps-script/Code.gs (Apps Script-webbapp), regler: vardagar 15–22, helger 12–22, minst 48 h i förväg
- **Lagbudget 2027** (för lagledare och lagkassörer, exempelvärden, sparas i webbläsaren): https://boka.jarfallafa.se/lagbudget-2027.html
- Träningstider vinter 2026/27: endast för klubbchef, akademichef och Ricky – i Claude (https://claude.ai/artifact/AVEaZ7CQ3QFNYjpFku6pPZ). Den öppna sidan visar bara en hänvisning.
- Bokningsformulär inomhustider: https://boka.jarfallafa.se/
