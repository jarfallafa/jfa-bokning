// JFA intern: innehållet är krypterat (AES-GCM, nyckel från koden via PBKDF2). Utan rätt kod går det inte att läsa.
const JFA_LOCK = (() => {
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  let key = null;
  async function derive(code) {
    const meta = await (await fetch('/intern/lock.json', { cache: 'no-store' })).json();
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(meta.salt), iterations: meta.iter, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']).then(k => ({ k, meta }));
  }
  async function dec(k, txt) {
    const raw = b64(txt.trim());
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, k, raw.slice(12)));
  }
  async function unlock(code) {
    code = (code || '').trim().toUpperCase();
    const { k, meta } = await derive(code);
    const ok = new TextDecoder().decode(await dec(k, meta.check));
    if (ok !== 'JFA-OK') throw new Error('fel kod');
    key = k;
    try { localStorage.setItem('jfaKod', code); } catch (e) {}
    return true;
  }
  async function file(name) {
    const txt = await (await fetch('/intern/' + name, { cache: 'no-store' })).text();
    return dec(key, txt);
  }
  function saved() { try { return localStorage.getItem('jfaKod') || ''; } catch (e) { return ''; } }
  function forget() { try { localStorage.removeItem('jfaKod'); } catch (e) {} }
  // Visar kodrutan och anropar onOpen() när koden stämmer.
  function gate(onOpen) {
    const f = document.getElementById('gate'), inp = document.getElementById('kod'), msg = document.getElementById('msg');
    async function tryCode(c, silent) {
      msg.textContent = silent ? '' : 'Låser upp…';
      try { await unlock(c); f.hidden = true; await onOpen(); }
      catch (e) { if (silent) { forget(); msg.textContent = ''; } else { msg.textContent = 'Fel kod. Fråga kansliet om koden.'; inp.select(); } }
    }
    f.addEventListener('submit', e => { e.preventDefault(); tryCode(inp.value, false); });
    const s = saved(); if (s) tryCode(s, true);
  }
  return { gate, file, forget };
})();
