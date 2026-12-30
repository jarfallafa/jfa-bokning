/**
 * JFA Elite Prep – bokning av individuell träning (Google Apps Script).
 *
 * Kalkylarket är master. Bladet "Pass" styr datum, tider, lag och platser.
 * Bladet "Bokningar" har alla anmälningar. Inga namn skickas till den öppna sidan.
 *
 * Installation: nytt fristående Apps Script-projekt, klistra in, kör setup() en gång.
 * Koll-länken (hemlig) står i körningsloggen. Distribuera sedan som webbapp:
 * Kör som: jag, Åtkomst: Alla. Lägg webbappens adress i API i de båda html-sidorna.
 */
const TZ = 'Europe/Stockholm';
const SITE = 'https://boka.jarfallafa.se/';
const REPLY = 'eliteprep@jarfallafa.se';
const PLACE = 'Skills Academy, Spånga';
const P_HEAD = ['ID', 'Datum', 'Start', 'Slut', 'Grupp', 'Lag', 'Platser', 'Status'];
const B_HEAD = ['ID', 'Skapad', 'Pass', 'Spelare', 'Lag', 'Målsman', 'E-post', 'Telefon', 'Status', 'Notering', 'Kod', '360Player'];
const HAS_SPOT = 'Plats', RESERVE = 'Reserv', CANCELLED = 'Avbokad';

const props_ = () => PropertiesService.getScriptProperties();
const ss_ = () => SpreadsheetApp.openById(props_().getProperty('SSID'));
const now_ = () => Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm");
const cellDate = v => v instanceof Date ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd') : String(v || '').trim();
const cellTime = v => v instanceof Date ? Utilities.formatDate(v, TZ, 'HH:mm') : String(v || '').trim();
const norm_ = s => String(s).toLowerCase().replace(/\s+/g, ' ').trim();
function addDays_(s, n) { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function clean_(s, max) { return String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/^[\s=+\-@]+/, '').trim().slice(0, max); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** Öppnar söndag 18, förtur till tisdag 20, stänger onsdag 20. Reserver flyttas upp till kl. 20 dagen före. */
function times_(date) {
  const wd = new Date(date + 'T12:00:00Z').getUTCDay() || 7;
  const sun = addDays_(date, -wd);
  return { opens: sun + 'T18:00', priority: addDays_(sun, 2) + 'T20:00', closes: addDays_(sun, 3) + 'T20:00', lastFill: addDays_(date, -1) + 'T20:00' };
}

function sessions_() {
  const sh = ss_().getSheetByName('Pass'), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, P_HEAD.length).getValues().map((r, i) => {
    const date = cellDate(r[1]);
    return Object.assign({ row: i + 2, id: String(r[0]), date: date, start: cellTime(r[2]), end: cellTime(r[3]), group: String(r[4]),
      teams: String(r[5]).split(',').map(x => x.trim()).filter(Boolean), cap: Number(r[6]) || 10, off: String(r[7]).trim() === 'Inställt' },
      /^\d{4}-\d{2}-\d{2}$/.test(date) ? times_(date) : {});
  }).filter(s => s.id && s.opens).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}

function bookings_() {
  const sh = ss_().getSheetByName('Bokningar'), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, B_HEAD.length).getValues().map((r, i) => ({
    row: i + 2, id: String(r[0]), created: String(r[1]), pass: String(r[2]), player: String(r[3]), team: String(r[4]), guardian: String(r[5]),
    email: String(r[6]), phone: String(r[7]), status: String(r[8]).trim(), code: String(r[10]), in360: String(r[11]).trim() === 'Inlagd'
  })).filter(b => b.id);
}
function set_(row, col, v) { ss_().getSheetByName('Bokningar').getRange(row, col).setValue(v); }

/** Antal andra pass där spelaren har fått plats. */
function had_(all, b) {
  return all.filter(x => x.pass !== b.pass && x.status === HAS_SPOT && x.team === b.team && norm_(x.player) === norm_(b.player)).length;
}
function quota_(s) { return Math.ceil(s.cap / Math.max(1, s.teams.length)); }

/** Ger lediga platser till reserver. Under förturen gäller lagets andel och spelare som inte varit med. */
function fill_(s, all) {
  const now = now_();
  if (s.off || now >= s.lastFill) return;
  const mine = all.filter(b => b.pass === s.id);
  const res = mine.filter(b => b.status === RESERVE).sort((a, b) => had_(all, a) - had_(all, b) || a.created.localeCompare(b.created) || a.row - b.row);
  for (const b of res) {
    const placed = mine.filter(x => x.status === HAS_SPOT);
    if (placed.length >= s.cap) return;
    if (now < s.priority && (had_(all, b) || placed.filter(x => x.team === b.team).length >= quota_(s))) continue;
    b.status = HAS_SPOT;
    set_(b.row, 9, HAS_SPOT);
    mail_(b, s, 'Du har fått plats: ', b.player + ' har fått plats från reservlistan.');
  }
}

function when_(s) {
  const d = new Date(s.date + 'T12:00:00Z');
  return ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'][d.getUTCDay()] + ' ' + d.getUTCDate() + '/' + (d.getUTCMonth() + 1) + ' kl. ' + s.start + '–' + s.end;
}
function mail_(b, s, subj, text, noLink) {
  try {
    MailApp.sendEmail({ to: b.email, replyTo: REPLY, name: 'JFA Elite Prep', subject: subj + 'JFA Elite Prep ' + when_(s),
      body: 'Hej ' + b.guardian.split(' ')[0] + ',\n\n' + text + '\n\nPass: ' + when_(s) + '\nPlats: ' + PLACE + '\nInstruktör: Yousef Nur, TTP Academy' +
        (noLink ? '' : '\n\nKan ' + b.player + ' inte komma? Avboka här, senast dagen före kl. 20, så att en reserv får platsen:\n' + SITE + 'eliteprep.html#avboka=' + b.code) +
        '\n\nMed vänliga hälsningar\nJFA' });
  } catch (x) { console.error('Mejl kunde inte skickas: ' + x); }
}

function doGet(e) {
  const all = bookings_(), now = now_();
  return json_({ ok: true, now: now, sessions: sessions_().filter(s => s.date >= now.slice(0, 10)).map(s => {
    const m = all.filter(b => b.pass === s.id);
    return { id: s.id, date: s.date, start: s.start, end: s.end, group: s.group, teams: s.teams, cap: s.cap, off: s.off,
      opens: s.opens, priority: s.priority, closes: s.closes,
      taken: m.filter(b => b.status === HAS_SPOT).length, reserve: m.filter(b => b.status === RESERVE).length };
  }) });
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (x) { return json_({ ok: false, error: 'Felaktig förfrågan.' }); }
  if (b.website) return json_({ ok: true, status: RESERVE }); // honungsfälla för robotar
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (b.mode === 'avboka') return cancel_(b);
    if (String(b.mode || '').indexOf('koll') === 0) return admin_(b);
    return book_(b);
  } finally { lock.releaseLock(); }
}

function book_(b) {
  const player = clean_(b.player, 60), guardian = clean_(b.guardian, 60), email = clean_(b.email, 80);
  const phone = String(b.phone || '').replace(/[^\d+ \-]/g, '').trim().slice(0, 25), team = String(b.team || '');
  const s = sessions_().find(x => x.id === String(b.pass || ''));
  if (!s || s.off) return json_({ ok: false, error: 'Passet går inte att boka. Välj ett annat.' });
  if (!s.teams.includes(team)) return json_({ ok: false, error: 'Passet är inte för ditt lag. Välj ett pass för din årskull.' });
  if (!/\S+\s+\S+/.test(player)) return json_({ ok: false, error: 'Skriv spelarens för- och efternamn.' });
  if (!guardian) return json_({ ok: false, error: 'Skriv målsmans namn.' });
  if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(email)) return json_({ ok: false, error: 'Skriv en giltig e-postadress. Dit skickas bekräftelsen.' });
  if (phone.replace(/\D/g, '').length < 7) return json_({ ok: false, error: 'Skriv ett telefonnummer som vi når dig på.' });
  const now = now_();
  if (now < s.opens) return json_({ ok: false, error: 'Anmälan har inte öppnat än.' });
  if (now >= s.closes) return json_({ ok: false, error: 'Anmälan till passet har stängt.' });
  let all = bookings_();
  fill_(s, all);
  const mine = all.filter(x => x.pass === s.id && x.status !== CANCELLED);
  if (mine.some(x => x.team === team && norm_(x.player) === norm_(player))) return json_({ ok: false, error: player + ' är redan anmäld till passet.' });
  const placed = mine.filter(x => x.status === HAS_SPOT);
  const had = had_(all, { pass: s.id, team: team, player: player });
  let status = HAS_SPOT, why = '';
  if (placed.length >= s.cap) { status = RESERVE; why = 'full'; }
  else if (now < s.priority && had) { status = RESERVE; why = 'varit'; }
  else if (now < s.priority && placed.filter(x => x.team === team).length >= quota_(s)) { status = RESERVE; why = 'lag'; }
  const code = Utilities.getUuid();
  const sh = ss_().getSheetByName('Bokningar'), row = sh.getLastRow() + 1;
  sh.getRange(row, 1, 1, B_HEAD.length).setNumberFormat('@').setValues([['e' + code.slice(0, 8), now, s.id, player, team, guardian, email, phone, status, '', code, '']]);
  const rec = { player: player, guardian: guardian, email: email, code: code };
  if (status === HAS_SPOT) mail_(rec, s, 'Bekräftelse: ', player + ' har plats på träningen.');
  else mail_(rec, s, 'Reservplats: ', player + ' står på reservlistan. ' + (why === 'full' ? 'Passet är fullt just nu.' :
    'Till tisdag kl. 20 delas platserna mellan lagen, och de som inte har varit med går före.') + ' Du får ett mejl om det blir en plats.');
  return json_({ ok: true, status: status, why: why });
}

function drop_(b, s, note) {
  const late = now_() >= s.lastFill && b.status === HAS_SPOT;
  set_(b.row, 9, CANCELLED);
  set_(b.row, 10, late ? 'Sen avbokning' : note);
  fill_(s, bookings_());
}
function cancel_(b) {
  const r = bookings_().find(x => x.code === String(b.code || '') && x.code);
  if (!r) return json_({ ok: false, error: 'Hittar inte bokningen.' });
  const s = sessions_().find(x => x.id === r.pass);
  if (!s) return json_({ ok: false, error: 'Hittar inte passet.' });
  const info = { ok: true, player: r.player, date: s.date, start: s.start, end: s.end, status: r.status };
  if (!b.confirm || r.status === CANCELLED) return json_(info);
  if (now_() >= s.date + 'T' + s.start) return json_({ ok: false, error: 'Passet har redan börjat.' });
  drop_(r, s, 'Avbokad av målsman');
  info.status = CANCELLED;
  return json_(info);
}

/** Koll-sidan för Yousef och kansliet. */
function admin_(b) {
  const key = props_().getProperty('KEY');
  if (!key || String(b.key || '') !== key) return json_({ ok: false, error: 'Länken gäller inte. Be kansliet om en ny.' });
  if (b.mode === 'koll-360' || b.mode === 'koll-avboka') {
    const r = bookings_().find(x => x.id === String(b.id || ''));
    if (!r) return json_({ ok: false, error: 'Hittar inte spelaren.' });
    const s = sessions_().find(x => x.id === r.pass);
    if (b.mode === 'koll-360') set_(r.row, 12, b.value ? 'Inlagd' : '');
    else if (s && r.status !== CANCELLED) { drop_(r, s, 'Avbokad av JFA'); mail_(r, s, 'Avbokad: ', r.player + ' är avbokad från träningen.', true); }
  }
  if (b.mode === 'koll-stallin') {
    const s = sessions_().find(x => x.id === String(b.id || ''));
    if (!s) return json_({ ok: false, error: 'Hittar inte passet.' });
    if (!s.off) {
      ss_().getSheetByName('Pass').getRange(s.row, 8).setValue('Inställt');
      bookings_().filter(x => x.pass === s.id && x.status !== CANCELLED).forEach(x => {
        set_(x.row, 9, CANCELLED); set_(x.row, 10, 'Passet inställt');
        mail_(x, s, 'Inställt: ', 'Träningen är tyvärr inställd.', true);
      });
    }
  }
  const all = bookings_();
  return json_({ ok: true, now: now_(), sessions: sessions_().map(s => ({ id: s.id, date: s.date, start: s.start, end: s.end, group: s.group, cap: s.cap, off: s.off,
    players: all.filter(x => x.pass === s.id && (x.status !== CANCELLED || x.in360)).map(x => ({ id: x.id, player: x.player, team: x.team, guardian: x.guardian, email: x.email, phone: x.phone, status: x.status, in360: x.in360, had: had_(all, x) })) })) });
}

/** Körs varje timme: ger lediga platser till reserver när förturen är slut. */
function fillAll() {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { const now = now_(); sessions_().filter(s => now >= s.opens && now < s.lastFill).forEach(s => fill_(s, bookings_())); }
  finally { lock.releaseLock(); }
}

/** Körs för hand efter säsongen: tar bort alla personuppgifter. */
function rensaBokningar() {
  const sh = ss_().getSheetByName('Bokningar'), n = sh.getLastRow() - 1;
  if (n > 0) sh.getRange(2, 1, n, B_HEAD.length).clearContent();
}

/** Körs en gång. */
function setup() {
  if (props_().getProperty('SSID')) throw new Error('Redan installerad.');
  const ss = SpreadsheetApp.create('JFA Elite Prep – bokningar');
  ss.setSpreadsheetTimeZone(TZ);
  const p = ss.getSheets()[0].setName('Pass'), b = ss.insertSheet('Bokningar');
  [[p, P_HEAD], [b, B_HEAD]].forEach(x => {
    x[0].getRange(1, 1, 500, x[1].length).setNumberFormat('@');
    x[0].getRange(1, 1, 1, x[1].length).setValues([x[1]]).setFontWeight('bold').setBackground('#0B3D0B').setFontColor('#ffffff');
    x[0].setFrozenRows(1);
  });
  const G = {
    a: ['2015–2016', 'P2015A, P2015U, P2016U2'], g: ['2014', 'P2014A, P2014U, F2014'], b: ['2018', 'P2018U1, P2018U2, P2018U3'], c: ['2011–2012', 'P2011, P2012, F2012'],
    d: ['2016–2017', 'P2016U1, P2017U1, P2017U2'], e: ['2013', 'P2013A, P2013U, F2013'], f: ['2019', 'P2019']
  };
  const fre = { a: ['01-08', '02-05', '03-12'], g: ['01-15', '02-12', '03-19'], b: ['01-22', '02-19'], c: ['01-29', '02-26'] };
  const lor = { d: ['01-09', '01-30', '02-20', '03-20'], e: ['01-16', '02-06', '02-27'], f: ['01-23', '02-13', '03-13'] };
  const rows = [];
  [[fre, '17:00', '18:00'], [lor, '12:00', '13:00']].forEach(d => Object.keys(d[0]).forEach(g => d[0][g].forEach(x =>
    rows.push(['p2027-' + x, '2027-' + x, d[1], d[2], G[g][0], G[g][1], '10', 'Öppen']))));
  rows.sort((x, y) => x[1].localeCompare(y[1]));
  p.getRange(2, 1, rows.length, P_HEAD.length).setValues(rows);
  const key = Utilities.getUuid().replace(/-/g, '');
  props_().setProperties({ SSID: ss.getId(), KEY: key });
  ScriptApp.newTrigger('fillAll').timeBased().everyHours(1).create();
  console.log('Kalkylark: ' + ss.getUrl());
  console.log('Koll-länk (hemlig): ' + SITE + 'eliteprep-koll.html#k=' + key);
}
