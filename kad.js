/* KnightOS Fase 8: panel Knight Audio Detection. Pengaturan disimpan di browser dan dikirim ulang saat tersambung. */
(function () {
  'use strict';
  const kd = window.__kd;
  if (!kd) return;
  const cfg = { on: false, rules: 15, cal: 1024, max: 0 };
  try { Object.assign(cfg, JSON.parse(localStorage.getItem('kd.kad8')) || {}); } catch (e) { /* mulai dari default */ }
  const save = () => { try { localStorage.setItem('kd.kad8', JSON.stringify(cfg)); } catch (e) { /* mode privat */ } };
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text) e.textContent = text; return e; };

  const box = el('details', 'margin:12px;padding:12px;border:1px solid currentColor;border-radius:14px');
  box.id = 'kadPanel';
  const info = el('div', 'white-space:pre-line;margin:8px 0', 'Menunggu data…');
  const row = el('div', 'display:flex;flex-wrap:wrap;gap:8px');
  const RULES = [['SILENT', 'Senyap'], ['CLIP', 'Clipping'], ['NOISE', 'Noise/dengung'], ['BAL', 'Timpang/tertukar']];
  const btn = (click) => { const b = el('button', 'padding:10px 14px'); b.type = 'button'; b.onclick = click; row.appendChild(b); return b; };
  const sync = () => {
    kd.sendCmd('KAD ' + (cfg.on ? 'ON' : 'OFF'), true);
    RULES.forEach(([id], i) => kd.sendCmd('KAD RULE ' + id + (cfg.rules & (1 << i) ? ' ON' : ' OFF'), true));
    kd.sendCmd('KAD CAL ' + cfg.cal, true);
    kd.sendCmd('KAD MAX ' + cfg.max, true);
  };
  const master = btn(() => { cfg.on = !cfg.on; save(); paint(); sync(); });
  const rules = RULES.map(([, label], i) => { const b = btn(() => { cfg.rules ^= 1 << i; save(); paint(); sync(); }); b.dataset.label = label; return b; });
  let calWait = false;
  btn(() => { calWait = true; kd.sendCmd('KAD CAL START'); }).textContent = 'Kalibrasi (3 detik, volume HP sedang)';
  const setMax = (v) => { cfg.max = v; save(); paint(); kd.sendCmd('KAD MAX ' + v, true); };
  let lvl = 0;
  const here = btn(() => {
    if (lvl >= 50) setMax(Math.min(1500, lvl));
    else info.textContent = 'Belum ada level terbaca. Nyalakan deteksi dan putar musik dulu.';
  });
  here.textContent = 'Jadikan volume sekarang batas';
  const less = btn(() => setMax(Math.max(50, Math.round(cfg.max * 0.89))));
  less.textContent = 'Batas −';
  const more = btn(() => setMax(Math.min(1500, Math.round(cfg.max * 1.12))));
  more.textContent = 'Batas +';
  const off = btn(() => setMax(0));
  function paint() {
    off.textContent = cfg.max ? 'Matikan pembatas (' + cfg.max + ' mV)' : 'Pembatas kencang: OFF';
    less.disabled = more.disabled = !cfg.max;
    master.textContent = 'Deteksi: ' + (cfg.on ? 'ON' : 'OFF');
    master.setAttribute('aria-pressed', String(cfg.on));
    rules.forEach((b, i) => {
      const on = !!(cfg.rules & (1 << i));
      b.textContent = b.dataset.label + ': ' + (on ? 'ON' : 'OFF');
      b.setAttribute('aria-pressed', String(on));
    });
  }
  paint();
  box.append(el('summary', '', 'Knight Audio Detection'), info, row);
  (document.querySelector('main') || document.body).appendChild(box);

  const FAULTS = ['Tidak ada suara di keluaran', 'Clipping / tegangan berlebih', 'Noise atau dengung', 'Kiri-kanan timpang', 'Kiri-kanan tertukar'];
  const STAGE = ['', 'gain -6 dB', 'gain -6 dB, efek dimatikan', 'diredam -18 dB'];
  kd.on('kad', (m) => {
    window.__kadLast = m;
    const lines = ['Tegangan VSYS: ' + (m.vsys / 1000).toFixed(2) + ' V'];
    if (!m.on) lines.push('Deteksi mati.');
    else if (!m.hw) lines.push('Rangkaian ADC belum terbaca (cek bias 1,65 V di GP26/GP27).');
    else {
      lines.push('Sinyal di ADC: kiri ' + m.rx[0] + ' mV, kanan ' + m.rx[1] + ' mV');
      lines.push(m.fault ? '⚠ ' + FAULTS.filter((n, i) => m.fault & (1 << i)).join(', ') : 'Keluaran normal.');
    }
    lvl = m.on && m.hw ? (m.lvl || 0) : 0;
    if (lvl) lines.push('Kencang di keluaran TDA: ' + lvl + ' mV' + (m.max ? ' (batas ' + m.max + ' mV)' : ''));
    if (m.trim) lines.push('Pembatas: gain diturunkan ' + m.trim + ' dB.');
    if (m.stage) lines.push('Tindakan: ' + STAGE[m.stage] + ' (pulih pelan-pelan).');
    if (calWait && m.calst >= 2) {
      calWait = false;
      if (m.calst === 2) { cfg.cal = m.cal; save(); }
      lines.push(m.calst === 2 ? 'Kalibrasi berhasil.' : 'Kalibrasi gagal: cek kabel kiri/kanan dan level.');
      box.dataset.cal = lines[lines.length - 1];
    } else if (m.calst === 1) lines.push('Kalibrasi berjalan…');
    else if (box.dataset.cal) lines.push(box.dataset.cal);
    info.textContent = lines.join('\n');
  });
  kd.on('conn', (m) => { if (m.on) setTimeout(sync, 1500); });
  // saat deteksi ON tetap dipantau walau panel tertutup (untuk AI Penjaga)
  setInterval(() => { if (kd.isConnected() && !document.hidden && (box.open || cfg.on)) kd.sendCmd('KAD', true); }, 1000);
})();
