/**
 * JFA Kanslibokning – backend (Google Apps Script, kalkylark på info@jarfallafa.se).
 *
 * Bladet "Bokningar" är master. Mogge ändrar kolumnen Status till "Godkänd" eller "Nekad".
 * Sidan boka.jarfallafa.se/kansli.html läser lediga/bokade tider (utan namn och kontakt)
 * och skickar förfrågningar hit.
 *
 * Installation: kör setup() en gång, sedan Distribuera → Ny distribution → Webbapp,
 * Kör som: jag, Åtkomst: Alla.
 */
const TZ = 'Europe/Stockholm';
const SSID = '1QAbR32C3pXFqHGBJctZgfbpyxKPAJUewp6e836vatz0'; // kalkylarket JFA Kanslibokning
const ss_ = () => SpreadsheetApp.openById(SSID);
const SHEET = 'Bokningar';
const TEAMS = 'Lag';
const NOTIFY = 'info@jarfallafa.se';
const LEAD_HOURS = 48;
const MAX_REPEAT = 16;
const HEAD = ['ID', 'Skapad', 'Datum', 'Start', 'Slut', 'Lag', 'Ändamål', 'Rubrik', 'Namn', 'Kontakt', 'Status', 'Notering', 'Svar skickat'];
const STATUSES = ['Väntar', 'Godkänd', 'Nekad', 'Ny tid föreslagen', 'Avbokad'];
const OPEN = ['Väntar', 'Godkänd'];
const PURPOSES = ['Föräldramöte', 'Teori', 'Lagmöte', 'Avslutning', 'Styrelsemöte', 'Annat'];

function hoursFor(dateStr) {
  const d = new Date(dateStr + 'T12:00:00');
  const wd = d.getDay();
  return (wd === 0 || wd === 6) ? [12, 22] : [15, 22];
}
const toMin = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const fmtCell = v => v instanceof Date ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd') : String(v || '');
const fmtTime = v => v instanceof Date ? Utilities.formatDate(v, TZ, 'HH:mm') : String(v || '');

function sheet_() { return ss_().getSheetByName(SHEET); }

function rows_() {
  const sh = sheet_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, HEAD.length).getValues().map((r, i) => ({
    row: i + 2, id: String(r[0]), date: fmtCell(r[2]), start: fmtTime(r[3]), end: fmtTime(r[4]),
    team: String(r[5]), purpose: String(r[6]), title: String(r[7]), status: String(r[10]).trim()
  }));
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'teams') return json_({ teams: teams_() });
  if (p.action === 'brf') return brfList_(p.key);
  const from = /^\d{4}-\d{2}-\d{2}$/.test(p.from || '') ? p.from : Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const to = /^\d{4}-\d{2}-\d{2}$/.test(p.to || '') ? p.to : '9999-12-31';
  const list = rows_()
    .filter(r => OPEN.includes(r.status) && r.date >= from && r.date <= to)
    .map(r => ({ date: r.date, start: r.start, end: r.end, team: r.team, title: r.title, purpose: r.purpose, status: r.status === 'Godkänd' ? 'bokad' : 'vantar' }));
  return json_({ bookings: list, teams: teams_(), now: Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm") });
}

function teams_() {
  const sh = ss_().getSheetByName(TEAMS);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0]).trim()).filter(Boolean);
}

function clean_(s, max) { return String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, max); }

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (x) { return json_({ ok: false, error: 'Felaktig förfrågan.' }); }
  if (b.website) return json_({ ok: true, created: [], skipped: [] }); // honungsfälla för robotar
  if (b.mode === 'brf') return brfBook_(b);
  if (b.mode === 'brf-cancel') return brfCancel_(b);
  const date = String(b.date || ''), start = String(b.start || ''), end = String(b.end || '');
  const team = clean_(b.team, 30), purpose = clean_(b.purpose, 30), title = clean_(b.title, 80);
  const name = clean_(b.name, 60), contact = clean_(b.contact, 80);
  const rep = Math.max(1, Math.min(MAX_REPEAT, parseInt(b.repeat, 10) || 1));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end))
    return json_({ ok: false, error: 'Fyll i datum och tider.' });
  if (!teams_().includes(team)) return json_({ ok: false, error: 'Välj ditt lag i listan.' });
  if (!name) return json_({ ok: false, error: 'Skriv ditt namn.' });
  if (!/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(contact)) return json_({ ok: false, error: 'Skriv en giltig e-postadress. Dit skickar kansliet bekräftelsen.' });
  const s = toMin(start), en = toMin(end);
  if (s % 15 || en % 15 || en <= s) return json_({ ok: false, error: 'Välj tider i kvartar, och en sluttid efter starttiden.' });
  const [lo, hi] = hoursFor(date);
  if (s < lo * 60 || en > hi * 60)
    return json_({ ok: false, error: 'Den dagen kan lokalen bokas ' + lo + '–' + hi + ' (vardagar 15–22, helger 12–22).' });
  const earliest = new Date(Date.now() + LEAD_HOURS * 3600e3);
  const startAt = Utilities.parseDate(date + ' ' + start, TZ, 'yyyy-MM-dd HH:mm');
  if (startAt < earliest) return json_({ ok: false, error: 'Boka minst två dygn i förväg. Behöver ni lokalen tidigare, kontakta kansliet.' });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const existing = rows_().filter(r => OPEN.includes(r.status));
    const created = [], skipped = [];
    const sh = sheet_();
    const now = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm');
    for (let i = 0; i < rep; i++) {
      const d = Utilities.formatDate(new Date(startAt.getTime() + i * 7 * 864e5), TZ, 'yyyy-MM-dd');
      const clash = existing.some(r => r.date === d && toMin(r.start) < en && toMin(r.end) > s);
      if (clash) { skipped.push(d); continue; }
      const id = 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      sh.appendRow([id, now, d, start, end, team, purpose || 'Annat', title, name, contact, 'Väntar', '', '']);
      created.push(d);
    }
    if (!created.length) return json_({ ok: false, error: 'Tiden är redan bokad eller har en förfrågan. Välj en annan tid.' });
    try {
      MailApp.sendEmail(NOTIFY, 'Ny kanslibokning: ' + team + ' ' + created[0] + ' ' + start + '–' + end,
        team + ' vill boka kansliet.\n\n' +
        'Datum: ' + created.join(', ') + '\nTid: ' + start + '–' + end + '\nÄndamål: ' + (purpose || 'Annat') +
        (title ? '\nRubrik: ' + title : '') + '\nNamn: ' + name + '\nKontakt: ' + contact +
        '\n\nGe OK genom att ändra Status till "Godkänd" i kalkylarket:\n' + ss_().getUrl());
    } catch (x) { /* notisen får inte stoppa bokningen */ }
    return json_({ ok: true, created: created, skipped: skipped });
  } finally {
    lock.releaseLock();
  }
}

/** Körs en gång: skapar bladen, rubriker, statuslista och för in befintliga bokningar. */
function setup() {
  const ss = ss_();
  ss.setSpreadsheetTimeZone(TZ);
  let sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  const first = ss.getSheets()[0];
  if (first.getName() !== SHEET && first.getLastRow() === 0) ss.deleteSheet(first);
  sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setBackground('#0B3D0B').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  sh.getRange('A:M').setNumberFormat('@');
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).build();
  sh.getRange('K2:K2000').setDataValidation(rule);
  const k = sh.getRange('K2:K2000');
  sh.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Väntar').setBackground('#fff3c4').setRanges([k]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Godkänd').setBackground('#d5ecdf').setRanges([k]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Nekad').setBackground('#f6d5d2').setRanges([k]).build(),
  ]);
  sh.setColumnWidths(1, HEAD.length, 110);
  let t = ss.getSheetByName(TEAMS) || ss.insertSheet(TEAMS);
  if (t.getLastRow() < 2) {
    const names = ['F2012', 'F2013', 'F2014', 'P2011', 'P2012', 'P2013A', 'P2013U', 'P2014A', 'P2014U', 'P2015A', 'P2015U',
      'P2016U1', 'P2016U2', 'P2017U1', 'P2017U2', 'P2018U1', 'P2018U2', 'P2018U3', 'P2019', 'Styrelsen', 'Kansliet'];
    t.getRange(1, 1).setValue('Lag').setFontWeight('bold');
    t.getRange(2, 1, names.length, 1).setValues(names.map(n => [n]));
  }
  if (sh.getLastRow() < 2) {
    const now = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm');
    const seed = [
      ['2026-12-15', '18:00', '19:30', 'P2013U', 'Föräldramöte', 'Föräldramöte P2013U'],
      ['2026-12-16', '19:00', '20:30', 'F2012', 'Annat', 'F2012 lånar lokalen'],
      ['2026-12-17', '18:00', '20:00', 'Styrelsen', 'Styrelsemöte', 'Styrelsemöte + knytkalas/fika'],
      ['2026-12-18', '16:00', '21:00', 'F2013', 'Annat', 'F2013 lånar lokalen'],
      ['2026-12-19', '12:00', '22:00', 'P2013A', 'Annat', 'P2013A lånar lokalen'],
      ['2026-12-20', '11:00', '12:00', 'P2017U2', 'Annat', 'P2017U2 lånar lokalen'],
      ['2026-12-27', '11:00', '13:00', 'Hyresvärden', 'Annat', 'Hyresvärden – föreningen vi hyr av'],
      ['2027-01-17', '18:00', '20:00', 'Hyresvärden', 'Annat', 'Hyresvärden – föreningen vi hyr av'],
      ['2027-02-21', '18:00', '20:00', 'Hyresvärden', 'Annat', 'Hyresvärden – föreningen vi hyr av'],
    ];
    sh.getRange(2, 1, seed.length, HEAD.length).setValues(seed.map((r, i) =>
      ['s' + (i + 1), now, r[0], r[1], r[2], r[3], r[4], r[5], 'Mogge', '', 'Godkänd', 'Inlagd av kansliet', 'Inlagd av kansliet']));
  }
  return 'Klart';
}

/**
 * Skickar svar till den som bokat när Status ändras till Godkänd, Nekad eller Ny tid föreslagen.
 * Körs var 5:e minut (installTriggers). Fungerar oavsett om statusen ändras för hand eller av Jarvis.
 * Har den som bokat bara angett telefon skrivs "Ring/SMS" i kolumnen Svar skickat i stället.
 */
function sendReplies() {
  const sh = sheet_();
  if (sh.getRange(1, 13).getValue() !== 'Svar skickat') sh.getRange(1, 13).setValue('Svar skickat').setFontWeight('bold').setBackground('#0B3D0B').setFontColor('#ffffff');
  const n = sh.getLastRow() - 1;
  if (n < 1) return;
  const data = sh.getRange(2, 1, n, 13).getValues();
  const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
  data.forEach((r, i) => {
    const status = String(r[10]).trim(), sent = String(r[12]).trim();
    if (sent || !['Godkänd', 'Nekad', 'Ny tid föreslagen'].includes(status)) return;
    const date = fmtCell(r[2]), start = fmtTime(r[3]), end = fmtTime(r[4]);
    const team = String(r[5]), name = String(r[8]).split(' ')[0] || 'hej', note = String(r[11]).trim();
    const m = String(r[9]).match(EMAIL);
    const stamp = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm');
    if (!m) { sh.getRange(i + 2, 13).setValue('Ring/SMS ' + String(r[9]) + ' (' + stamp + ')'); return; }
    const when = date + ' kl. ' + start + '–' + end;
    let subject, body;
    if (status === 'Godkänd') {
      subject = 'Bekräftelse: kansliet ' + when;
      body = 'Hej ' + name + ',\n\nNi har fått kansliet på Mäldgatan 14 ' + when + ' (' + team + ').' +
        (note ? '\n\n' + note : '') +
        '\n\nIngången är från ”Balkongen” runt hörnet, i bottenvåningen. Lokalen är skofri, så ta av er skorna direkt när ni kommer in.' +
        '\n\nInnan ni går: plocka undan, dammsug, torka av golv och ytor, städa toaletten, källsortera soporna i miljörummet bredvid huvudingången till porten (öppnas med brickan), stäng fönster, släck och lås.' +
        '\n\nVälkomna!\nJFA Kansliet';
    } else if (status === 'Nekad') {
      subject = 'Kansliet ' + when + ' – tiden går inte';
      body = 'Hej ' + name + ',\n\nTyvärr kan vi inte ge er kansliet ' + when + '.' +
        (note ? '\n\n' + note : '') +
        '\n\nVälj gärna en annan ledig tid på https://boka.jarfallafa.se/kansli.html\n\nMvh\nJFA Kansliet';
    } else {
      subject = 'Kansliet – förslag på annan tid';
      body = 'Hej ' + name + ',\n\nTiden ni bad om (' + when + ') fungerar inte, men vi kan erbjuda en annan.' +
        (note ? '\n\n' + note : '') +
        '\n\nSvara på det här mejlet om förslaget passar, eller skicka en ny förfrågan på https://boka.jarfallafa.se/kansli.html\n\nMvh\nJFA Kansliet';
    }
    MailApp.sendEmail({ to: m[0], subject: subject, body: body, name: 'JFA Kansliet', replyTo: NOTIFY });
    sh.getRange(i + 2, 13).setValue('Mejl ' + stamp);
  });
}

/** Körs en gång: startar sendReplies var 5:e minut. */
function installTriggers() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sendReplies').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendReplies').timeBased().everyMinutes(5).create();
  const sh = sheet_();
  sh.getRange('K2:K2000').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).build());
  sh.getRange('M:M').setNumberFormat('@');
  const n = sh.getLastRow() - 1;
  if (n > 0) {
    const r = sh.getRange(2, 13, n, 1), v = r.getValues();
    r.setValues(v.map(x => [String(x[0]) || 'Före utskick']));
  }
  sendReplies();
  return 'Klart';
}

/* ------------------------------------------------------------------
 * Hyresvärden (BRF-styrelsen) bokar själv – boka.jarfallafa.se/hyresvarden.html
 * Nyckeln ligger i Skriptegenskaper som BRF_KEY (inte i GitHub).
 * Bokningar blir Godkänd direkt. Kansliet (info@) och den som bokar får mejl.
 * ------------------------------------------------------------------ */
const BRF_TEAM = 'Hyresvärden';
const BRF_HOURS = [8, 22];
const BRF_LEAD_HOURS = 24;

function brfOk_(key) {
  const k = PropertiesService.getScriptProperties().getProperty('BRF_KEY');
  return !!k && String(key || '') === k;
}

function brfList_(key) {
  if (!brfOk_(key)) return json_({ ok: false, error: 'Länken gäller inte. Kontakta kansliet på info@jarfallafa.se.' });
  const today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const from = Utilities.formatDate(new Date(Date.now() - 90 * 864e5), TZ, 'yyyy-MM-dd');
  const open = rows_().filter(r => OPEN.includes(r.status));
  const all = open.filter(r => r.date >= today);
  return json_({
    ok: true,
    bookings: open.filter(r => r.date >= from).map(r => ({ date: r.date, start: r.start, end: r.end, team: r.team, title: r.title,
      status: r.status === 'Godkänd' ? 'bokad' : 'vantar', own: r.team === BRF_TEAM })),
    mine: all.filter(r => r.team === BRF_TEAM).map(r => ({ id: r.id, date: r.date, start: r.start, end: r.end, title: r.title })),
    now: Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm")
  });
}

function brfBook_(b) {
  if (!brfOk_(b.key)) return json_({ ok: false, error: 'Länken gäller inte. Kontakta kansliet på info@jarfallafa.se.' });
  const date = String(b.date || ''), start = String(b.start || ''), end = String(b.end || '');
  const title = clean_(b.title, 60) || 'Styrelsemöte';
  const name = clean_(b.name, 60), email = clean_(b.email, 80), phone = clean_(b.phone, 30);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end))
    return json_({ ok: false, error: 'Välj datum och tider.' });
  if (!name) return json_({ ok: false, error: 'Skriv ditt namn.' });
  if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(email)) return json_({ ok: false, error: 'Skriv en giltig e-postadress. Dit skickas bekräftelsen.' });
  const s = toMin(start), en = toMin(end);
  if (s % 15 || en % 15 || en <= s) return json_({ ok: false, error: 'Välj tider i kvartar, och en sluttid efter starttiden.' });
  if (s < BRF_HOURS[0] * 60 || en > BRF_HOURS[1] * 60) return json_({ ok: false, error: 'Lokalen kan bokas kl. 08–22.' });
  const startAt = Utilities.parseDate(date + ' ' + start, TZ, 'yyyy-MM-dd HH:mm');
  if (startAt < new Date(Date.now() + BRF_LEAD_HOURS * 3600e3))
    return json_({ ok: false, error: 'Boka minst ett dygn i förväg. Behöver ni lokalen tidigare, ring eller mejla kansliet.' });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const clash = rows_().find(r => OPEN.includes(r.status) && r.date === date && toMin(r.start) < en && toMin(r.end) > s);
    if (clash) return json_({ ok: false, error: 'Kansliet är redan bokat ' + clash.start + '–' + clash.end + ' den dagen. Välj en annan tid, eller mejla info@jarfallafa.se så löser vi det.' });
    const id = 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const now = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm');
    const contact = [email, phone].filter(Boolean).join(' · ');
    sheet_().appendRow([id, now, date, start, end, BRF_TEAM, 'Styrelsemöte', title, name, contact, 'Godkänd', 'Bokat av hyresvärden själv', 'Mejl ' + now]);
    const when = date + ' kl. ' + start + '–' + end;
    try {
      MailApp.sendEmail({ to: email, replyTo: NOTIFY, name: 'JFA Kansliet',
        subject: 'Bekräftelse: kansliet ' + when,
        body: 'Hej ' + (name.split(' ')[0] || '') + ',\n\nTack! Kansliet på Mäldgatan 14 är bokat för er ' + when + ' (' + title + ').' +
          '\n\nVill ni avboka gör ni det på samma sida som ni bokade, eller svarar på det här mejlet.\n\nVänliga hälsningar\nJFA Kansliet' });
    } catch (x) {}
    try {
      MailApp.sendEmail({ to: NOTIFY, replyTo: email, name: 'JFA Kanslibokning',
        subject: 'Hyresvärden har bokat kansliet ' + when,
        body: 'BRF-styrelsen har bokat kansliet.\n\nDatum: ' + date + '\nTid: ' + start + '–' + end + '\nVad: ' + title +
          '\nBokat av: ' + name + '\nKontakt: ' + contact + '\n\nBokningen är godkänd direkt och syns i kalendern. Kalkylarket: ' + ss_().getUrl() });
    } catch (x) {}
    return json_({ ok: true, id: id });
  } finally { lock.releaseLock(); }
}

function brfCancel_(b) {
  if (!brfOk_(b.key)) return json_({ ok: false, error: 'Länken gäller inte.' });
  const r = rows_().find(x => x.id === String(b.id || '') && x.team === BRF_TEAM && OPEN.includes(x.status));
  if (!r) return json_({ ok: false, error: 'Hittar inte bokningen. Den kan redan vara avbokad.' });
  sheet_().getRange(r.row, 11).setValue('Avbokad');
  sheet_().getRange(r.row, 12).setValue('Avbokad av hyresvärden ' + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'));
  try {
    MailApp.sendEmail({ to: NOTIFY, name: 'JFA Kanslibokning', subject: 'Hyresvärden har avbokat kansliet ' + r.date + ' ' + r.start + '–' + r.end,
      body: 'BRF-styrelsen har avbokat sin tid ' + r.date + ' kl. ' + r.start + '–' + r.end + '. Tiden är ledig igen.' });
  } catch (x) {}
  return json_({ ok: true });
}

/** Körs en gång av Mogge: sätter nyckeln för hyresvärdens länk. */
function setBrfKey(key) {
  PropertiesService.getScriptProperties().setProperty('BRF_KEY', key);
  return 'Klart';
}
