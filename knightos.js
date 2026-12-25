/* KnightOS: panel CPU & modul. Meminta data hanya saat panel dibuka. */
(function () {
  const kd = window.__kd;
  if (!kd) return;
  const box = document.createElement('details');
  box.id = 'kosPanel';
  box.style.cssText = 'margin:12px;padding:12px;border:1px solid currentColor;border-radius:14px';
  box.innerHTML = '<summary>KnightOS: CPU &amp; Modul</summary><div id="kosBody" style="white-space:pre-line;margin:8px 0">Menunggu data…</div>' +
    '<button type="button" id="kosOled">Layar OLED</button> <button type="button" id="kosAna">Analyzer</button>';
  (document.querySelector('main') || document.body).appendChild(box);
  const $ = (id) => box.querySelector('#' + id);
  let last = null;
  const pct = (v) => (v / 10).toFixed(1) + '%';
  kd.on('kos', (m) => {
    last = m;
    const high = Math.max(m.c0, m.c1, m.dsp) > 850;
    $('kosBody').textContent = [
      m.safe ? 'SAFE MODE: crash beruntun, modul tambahan dimatikan.' : '',
      high ? '⚠ Beban tinggi!' : '',
      'Core 0: ' + pct(m.c0) + ' | Core 1: ' + pct(m.c1),
      'DSP audio: ' + pct(m.dsp),
      'USB audio ' + pct(m.p[0]) + ', Perintah ' + pct(m.p[1]) + ', Sistem ' + pct(m.p[2]) + ', OLED ' + pct(m.p[3]),
      m.stk ? 'Sisa stack (word): ' + m.stk.join(' / ') + (Math.min(...m.stk.filter(Boolean)) < 128 ? ' ⚠ MENIPIS' : '') : '',
      'OLED ' + (m.oled ? 'ON' : 'OFF') + ' · Analyzer ' + (m.ana ? 'ON' : 'OFF')
    ].filter(Boolean).join('\n');
  });
  $('kosOled').onclick = () => { if (last) kd.sendCmd('KOS OLED ' + (last.oled ? 'OFF' : 'ON')); };
  $('kosAna').onclick = () => { if (last) kd.sendCmd('ANA ' + (last.ana ? 'OFF' : 'ON')); };
  setInterval(() => { if (box.open && !document.hidden && kd.isConnected()) kd.sendCmd('KOS', true); }, 1000);
})();

/* KnightOS Fase 4: web sebagai cermin. Kontrol dibentuk dari daftar yang dikirim Pico. */
(function () {
  const kd = window.__kd;
  if (!kd) return;
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text) e.textContent = text; return e; };
  const box = el('details', 'margin:12px;padding:12px;border:1px solid currentColor;border-radius:14px');
  box.id = 'kosMirror'; box.open = true; box.hidden = true;
  const vol = el('div', 'margin:8px 0'), list = el('div', 'display:flex;flex-wrap:wrap;gap:8px');
  const gen = el('div', 'display:flex;flex-wrap:wrap;gap:8px;margin-top:12px');
  gen.append(el('div', 'width:100%', 'Nada uji (putar musik dulu, volume HP kecil). Mati sendiri setelah 60 detik; tidak aktif saat Bit-Perfect.'));
  [['PINK', 'Pink noise'], ['SWEEP', 'Sweep'], ['L', 'Kiri'], ['R', 'Kanan'], ['PHASE', 'Fase terbalik'], ['OFF', 'Stop nada']].forEach(([m, label]) => {
    const b = el('button', 'padding:10px 14px', label);
    b.type = 'button';
    b.onclick = () => kd.sendCmd('GEN ' + m);
    gen.append(b);
  });
  const msg = el('div', 'display:flex;gap:8px;margin-top:12px');
  const txt = el('input', 'flex:1;min-width:0;padding:10px'), send = el('button', 'padding:10px 14px', 'Tampilkan');
  txt.id = 'kosMsg'; txt.maxLength = 84; txt.placeholder = 'Teks untuk layar OLED'; send.type = 'button';
  send.onclick = () => { const t = txt.value.replace(/[^\x20-\x7e]/g, '').trim(); if (t) kd.sendCmd('MSG ' + t); };
  msg.append(txt, send);
  box.append(el('summary', '', 'KnightOS: Kontrol'), vol, list, msg, gen);
  (document.querySelector('main') || document.body).appendChild(box);

  const full = 'position:fixed;inset:0;z-index:9999;display:none;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:#080b12;color:#fff;text-align:center';
  const off = el('div', full), splash = el('div', full + ';pointer-events:none;transition:opacity .5s');
  off.id = 'kosOffline'; splash.id = 'kosSplash';
  const toSet = el('button', 'padding:12px 20px', 'Buka Setting');
  const close = el('button', 'padding:12px 20px', 'Tutup');
  off.append(el('h2', '', 'KnightOS offline'), el('div', '', 'Colok Pico lalu tekan HUBUNGKAN.'), toSet, close);
  document.body.append(off, splash);
  close.onclick = () => { off.style.display = 'none'; };
  toSet.onclick = () => { off.style.display = 'none'; const b = document.querySelector('[data-go="set"]'); if (b) b.click(); };

  let was = false, greet = false;
  kd.on('conn', (m) => {
    if (m.on && !was) { greet = true; off.style.display = 'none'; }
    if (!m.on && was) { box.hidden = true; off.style.display = 'flex'; }
    was = m.on;
  });
  kd.on('kosf', (m) => {
    box.hidden = false;
    vol.textContent = 'Volume HP: ' + m.vol + '%';
    m.f.forEach(([id, name, on]) => {
      let b = list.querySelector('[data-kos="' + id + '"]');
      if (!b) { b = el('button', 'padding:10px 14px'); b.type = 'button'; b.dataset.kos = id; list.appendChild(b); }
      b.textContent = name + ': ' + (on ? 'ON' : 'OFF');
      b.setAttribute('aria-pressed', String(!!on));
      b.onclick = () => { kd.sendCmd((id === 'OLED' ? 'KOS OLED ' : id + ' ') + (on ? 'OFF' : 'ON')); kd.sendCmd('KOSF', true); kd.sendCmd('GET_STATE', true); };
    });
    if (greet) {
      greet = false;
      splash.textContent = 'KnightOS v' + m.ver;
      splash.style.display = 'flex'; splash.style.opacity = '1';
      setTimeout(() => { splash.style.opacity = '0'; }, 900);
      setTimeout(() => { splash.style.display = 'none'; }, 1500);
    }
  });
  setInterval(() => { if (!document.hidden && kd.isConnected()) kd.sendCmd('KOSF', true); }, 1500);
})();
