// Tes DOM (jsdom): memuat index.html ASLI + kd.js lewat server lokal. Memeriksa nav, tema tersimpan, knob, editor knob, halaman OLED,
// preset EQ, VU, ringkasan. BUKAN uji browser nyata (tanpa WebUSB/GPU); canvas memakai stub tanpa gambar.
// Butuh jsdom (tidak di-bundel): NODE_PATH=/path/ke/node_modules node tests/test_kd_dom.js. Tanpa jsdom -> DILEWATI (exit 2).
'use strict';
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('test_kd_dom DILEWATI: jsdom tidak terpasang (npm i jsdom di luar proyek, lalu set NODE_PATH)'); process.exit(2); }
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let pass = 0, fail = 0; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); });

async function load(pre) {
  const errs = [];
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + srv.address().port + '/index.html', {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true,
    beforeParse(w) {
      if (!w.PointerEvent) w.PointerEvent = class extends w.MouseEvent { constructor(t, o) { super(t, o); this.pointerId = (o && o.pointerId) || 0; this.pointerType = (o && o.pointerType) || ""; } };
      if (!w.TextEncoder) { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; }   // jsdom tidak menyediakan; peramban nyata ada
      Object.entries(pre || {}).forEach(([k, v]) => w.localStorage.setItem(k, v));
      const ctx = new Proxy({}, { get: (t, p) => (p === 'canvas' ? {} : p === 'createLinearGradient' ? () => ({ addColorStop() {} }) : p === 'measureText' ? () => ({ width: 5 }) : () => {}), set: () => true });
      w.HTMLCanvasElement.prototype.getContext = function () { return ctx; };
      w.HTMLCanvasElement.prototype.setPointerCapture = () => {};
      w.addEventListener('error', (e) => errs.push(String(e.message)));
      w.console.error = (...a) => errs.push(a.join(' ')); w.console.warn = (...a) => { if (/gagal dimuat|kd:/.test(a.join(' '))) errs.push(a.join(' ')); };
    }
  });
  await new Promise((r) => (dom.window.document.readyState === 'complete' ? r() : dom.window.addEventListener('load', r)));
  await sleep(150);
  dom.errs = errs; dom.tx = []; dom.window.__kdTx = (c) => dom.tx.push(c);
  return dom;
}
const ev = (w, t) => new w.Event(t, { bubbles: true });

(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  // ---------- 1. muat, nav, halaman, tema ----------
  let d = await load(); let w = d.window, doc = w.document, kd = w.__kd;
  CHECK(!!w.KnightKD && !!kd, 'kd.js terpasang');
  CHECK(d.errs.length === 0, 'tanpa error saat memuat: ' + d.errs.slice(0, 3).join(' | '));
  const navs = [...doc.querySelectorAll('#nav button')].map((b) => b.dataset.go);
  CHECK(navs.join() === 'ovw,ctl,eq,ana,vu,sys,oled,pre,prot,dev,adv,ai,set', 'nav 12 halaman: ' + navs.join());
  const shown = (t) => [...doc.querySelectorAll('.card.show, .kpis.show')].every((c) => c.dataset.tab === t) && doc.querySelectorAll('.card.show, .kpis.show').length > 0;
  for (const t of navs) { doc.querySelector(`#nav button[data-go="${t}"]`).click(); CHECK(shown(t), 'halaman ' + t + ' menampilkan hanya kartunya'); }
  doc.querySelector('#nav button[data-go="ctl"]').click(); CHECK(doc.getElementById('pageTitle').textContent === 'Audio Control', 'judul halaman');
  const must = ['btnBypass', 'sldPre', 'sldBal', 'sldCf', 'sldNight', 'sldLimTh', 'sldFade', 'btnEqToggle', 'btnEqFlat', 'frCanvas', 'eqGrid10', 'btnProt', 'btnClkAuto', 'cpuCanvas', 'sldBri', 'sldVuSens', 'aiBtnAna', 'btnExportJson', 'btnTest', 'btnWake'];
  CHECK(must.every((id) => doc.getElementById(id)), 'fitur lama tetap ada: ' + must.filter((id) => !doc.getElementById(id)).join());
  // tema
  CHECK(doc.documentElement.dataset.theme === 'dark', 'tema default dark');
  for (const t of ['light', 'mono', 'dark']) { doc.querySelector(`.kd-theme[data-theme="${t}"]`).click(); CHECK(doc.documentElement.dataset.theme === t && w.localStorage.getItem('kd.theme') === t, 'tema ' + t + ' diterapkan & disimpan'); }
  doc.querySelector('.kd-theme[data-theme="mono"]').click(); w.close();
  d = await load({ 'kd.theme': 'mono', 'kd.page': 'oled' }); w = d.window; doc = w.document;
  CHECK(doc.documentElement.dataset.theme === 'mono', 'tema mono bertahan setelah muat ulang');
  CHECK(doc.querySelector('.card.show').dataset.tab === 'oled', 'halaman terakhir diingat');
  CHECK(doc.querySelector('.kd-theme.active').dataset.theme === 'mono', 'tombol tema aktif sesuai');
  w.close(); d = await load({ 'kd.theme': '<img onerror=1>' }); CHECK(d.window.document.documentElement.dataset.theme === 'dark', 'nilai tema rusak -> dark'); d.window.close();

  // ---------- 2. knob ----------
  d = await load(); w = d.window; doc = w.document; kd = w.__kd;
  doc.querySelector('#nav button[data-go="ctl"]').click();
  let kc = () => [...doc.querySelectorAll('#knobPanel canvas')];
  CHECK(kc().length === 4, '4 knob default (jumlah ' + kc().length + ')');
  const key = (c, k) => c.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true }));
  key(kc()[0], 'ArrowUp'); await sleep(120);
  CHECK(doc.getElementById('sldPre').value === '0.5' && d.tx.includes('PRE 0.5'), 'knob preamp -> handler slider asli + perintah PRE 0.5: ' + d.tx.join('|'));
  key(kc()[0], 'End'); await sleep(120); CHECK(doc.getElementById('sldPre').value === '24' && d.tx.some((c) => c === 'PRE 24.0'), 'knob End = maks 24 dB');
  key(kc()[0], 'Home'); await sleep(120); CHECK(doc.getElementById('sldPre').value === '-24', 'knob Home = min -24 dB');
  const n0 = d.tx.length; for (let i = 0; i < 50; i++) key(kc()[1], 'ArrowUp'); await sleep(150);
  CHECK(d.tx.length - n0 <= 8, 'throttle: 50 putaran cepat tidak membanjiri perintah (' + (d.tx.length - n0) + ')');
  kc()[0].dispatchEvent(new w.MouseEvent('dblclick', { bubbles: true })); await sleep(120); CHECK(doc.getElementById('sldPre').value === '0', 'klik dua kali = reset ke default');
  // editor: tambah/hapus/urut/ukuran/gaya/default
  doc.getElementById('knobEditBtn').click(); CHECK(doc.getElementById('knobEdit').classList.contains('show'), 'editor terbuka');
  const addBtn = [...doc.querySelectorAll('#knobEdit button')].find((b) => b.textContent === 'TAMBAH'); addBtn.click();
  CHECK(kc().length === 5 && JSON.parse(w.localStorage.getItem('kd.knobs')).length === 5, 'tambah knob (5) & tersimpan');
  const btn = (t) => [...doc.querySelectorAll('#knobEdit button')].find((b) => b.textContent.includes(t));
  btn('HAPUS KNOB').click(); CHECK(kc().length === 4, 'hapus knob');
  kc()[2].dispatchEvent(new w.PointerEvent('pointerdown', { clientX: 5, clientY: 5, pointerId: 1, bubbles: true })); kc()[2].dispatchEvent(new w.PointerEvent('pointerup', { clientX: 5, clientY: 5, pointerId: 1, bubbles: true }));
  CHECK(!!btn('GESER ▶'), 'klik knob membuka pengaturannya');
  const before = JSON.parse(w.localStorage.getItem('kd.knobs')).map((k) => k.fn); btn('GESER ▶').click();
  const after = JSON.parse(w.localStorage.getItem('kd.knobs')).map((k) => k.fn); CHECK(after[3] === before[2] && after[2] === before[3], 'urutan knob dapat digeser');
  const range = doc.querySelector('#knobEdit input[type=range]'); range.value = 128; range.dispatchEvent(ev(w, 'input')); CHECK(JSON.parse(w.localStorage.getItem('kd.knobs'))[3].size === 128, 'ukuran knob diubah');
  const sel = doc.querySelectorAll('#knobEdit select'); const styleSel = sel[sel.length - 1]; styleSel.value = 'dial'; styleSel.dispatchEvent(ev(w, 'change')); CHECK(JSON.parse(w.localStorage.getItem('kd.knobs'))[3].style === 'dial', 'tampilan knob diubah');
  doc.getElementById('knobDefault').click(); CHECK(kc().length === 4 && JSON.parse(w.localStorage.getItem('kd.knobs')).every((k) => k.size === 96), 'kembali ke konfigurasi default');
  w.localStorage.setItem('kd.knobs', JSON.stringify([{ fn: 'pre' }, { fn: 'bogus' }])); w.close();
  d = await load({ 'kd.knobs': JSON.stringify([{ fn: 'pre', size: 5000 }, { fn: 'bogus' }, { fn: 'cf', size: 100 }]) }); w = d.window; doc = w.document;
  doc.querySelector('#nav button[data-go="ctl"]').click(); CHECK(doc.querySelectorAll('#knobPanel canvas').length === 2 && w.__kdApi.getKnobs()[0].size === 160, 'konfigurasi knob rusak dibersihkan saat dimuat'); w.close();

  // ---------- 3. OLED ----------
  d = await load(); w = d.window; doc = w.document; kd = w.__kd;
  doc.querySelector('#nav button[data-go="oled"]').click();
  CHECK(doc.getElementById('oledSync').textContent.includes('menunggu'), 'OLED: menunggu perangkat');
  const msg = (o) => ({ t: 'oled', lay: 0, dim: 10, slp: 15, cyc: 0, pg: 63, inf: 63, sens: 10, ref: 0, cus: [1, 2, 4, 5], scr: 0, ok: 1, ana: 0, anaOff: 0, ...o });
  kd.emit('oled', msg()); await sleep(20);
  CHECK(doc.getElementById('oledSync').textContent.startsWith('SINKRON'), 'OLED: sinkron setelah pesan firmware');
  CHECK(doc.getElementById('oledLayout').options.length === 7 && doc.getElementById('oledLayout').value === 'CLASSIC' && doc.getElementById('oledDim').value === '10' && doc.getElementById('oledSleep').value === '15', 'OLED: form terisi dari firmware');
  const lay = doc.getElementById('oledLayout'); lay.value = 'VUPEAK'; lay.dispatchEvent(ev(w, 'change'));
  CHECK(d.tx.includes('OLED LAYOUT VUPEAK'), 'OLED: ubah layout mengirim perintah nyata'); CHECK(doc.getElementById('oledSync').textContent.includes('mengirim'), 'OLED: status menunggu konfirmasi');
  kd.emit('oled', msg({ lay: 1 })); CHECK(doc.getElementById('oledSync').textContent.startsWith('SINKRON') && lay.value === 'VUPEAK', 'OLED: konfirmasi firmware -> sinkron');
  doc.getElementById('oledDim').value = '20'; doc.getElementById('oledSleep').value = '60'; doc.getElementById('oledSleep').dispatchEvent(ev(w, 'input')); await sleep(450);
  CHECK(d.tx.includes('OLED TIMEOUT 20 60'), 'OLED: timeout dikirim (debounce) ' + d.tx.join('|'));
  const n1 = d.tx.length; doc.getElementById('oledDim').value = '50'; doc.getElementById('oledSleep').value = '51'; doc.getElementById('oledSleep').dispatchEvent(ev(w, 'input')); await sleep(450);
  CHECK(d.tx.length === n1, 'OLED: timeout tidak valid (sleep < dim+2) TIDAK dikirim');
  doc.getElementById('oledInf1').checked = false; doc.getElementById('oledInf1').dispatchEvent(ev(w, 'change')); await sleep(300); CHECK(d.tx.includes('OLED INFO 61'), 'OLED: elemen format dimatikan -> INFO 61');
  for (let i = 0; i < 7; i++) { const c = doc.getElementById('oledPg' + i); if (c.checked && i !== 0) { c.checked = false; c.dispatchEvent(ev(w, 'change')); } } await sleep(300);
  const last = d.tx.filter((c) => c.startsWith('OLED PAGES')).pop(); CHECK(last === undefined || /^OLED PAGES [1-9]\d*$/.test(last), 'OLED: pages tidak pernah 0: ' + last);
  const z = doc.getElementById('oledPg0'); z.checked = false; z.dispatchEvent(ev(w, 'change')); CHECK(z.checked === true, 'OLED: halaman terakhir tidak bisa dimatikan');
  const cus = doc.getElementById('oledCus0'); cus.value = '8'; cus.dispatchEvent(ev(w, 'change')); await sleep(300); CHECK(d.tx.some((c) => /^OLED CUSTOM 8 \d \d \d$/.test(c)), 'OLED: custom dikirim');
  doc.getElementById('oledRefresh').value = 'ECO'; doc.getElementById('oledRefresh').dispatchEvent(ev(w, 'change')); CHECK(d.tx.includes('OLED REFRESH ECO'), 'OLED: refresh ECO');
  doc.getElementById('oledAna').click(); CHECK(d.tx.includes('ANA ON'), 'OLED: tombol analyzer mengirim ANA ON');
  doc.getElementById('oledDefault').click(); CHECK(d.tx.includes('OLED DEFAULT'), 'OLED: default');
  kd.emit('oled', { t: 'oled', lay: 99 }); CHECK(doc.getElementById('oledSync').textContent.includes('TIDAK VALID'), 'OLED: respons firmware rusak ditolak'); w.close();
  // firmware lama
  d = await load(); w = d.window; doc = w.document; doc.querySelector('#nav button[data-go="oled"]').click(); w.__kd.emit('stateSynced', {}); await sleep(2700);
  CHECK(doc.getElementById('oledSync').textContent.includes('BELUM MENDUKUNG') && doc.getElementById('oledLayout').disabled, 'OLED: firmware lama -> kontrol dinonaktifkan, tidak ada kontrol palsu'); w.close();

  // ---------- 4. VU, ringkasan, preset EQ, buffer ----------
  d = await load(); w = d.window; doc = w.document; kd = w.__kd;
  doc.querySelector('#nav button[data-go="vu"]').click();
  for (const v of ['analog', 'digital', 'bar', 'peak', 'spec']) { doc.querySelector(`#vuTabs button[data-v="${v}"]`).click(); kd.emit('vu', { t: 'vu', l: 700, r: 300, act: 1 }); await sleep(60); CHECK(doc.querySelectorAll('#vuWrap canvas').length === (v === 'analog' ? 2 : 1), 'VU ' + v + ': kanvas dibuat'); }
  CHECK(w.localStorage.getItem('kd.vuview') === 'spec', 'pilihan tampilan VU tersimpan');
  doc.querySelector('#vuResp button[data-r="ppm"]').click(); CHECK(w.localStorage.getItem('kd.vuresp') === 'ppm', 'respons jarum tersimpan');
  const vs = doc.getElementById('vuSens'); vs.value = '6'; vs.dispatchEvent(ev(w, 'input')); CHECK(w.localStorage.getItem('kd.vusens') === '6' && doc.getElementById('vuSensVal').textContent === '+6 dB', 'sensitivitas VU web tersimpan');
  kd.emit('sys', { t: 'sys', c0: 123, c1: 456, temp: 31, heap: 200000, up: 3700, wdt: 0, crumb: 0, pc: 0, i2c: 0, oled: 1, oinit: 1, drop: 0, ovf: 0, und: 0, late: 0, bits: 24, kbs: 384, m0: 240, m1: 240, ring: 480, dmg: 5, dins: 2, dst: 1 });
  CHECK(doc.getElementById('ovCpu').textContent === '12% / 46%' && doc.getElementById('ovUsb').textContent === '384 KB/s', 'ringkasan: CPU & USB dari telemetri sys: ' + doc.getElementById('ovCpu').textContent);
  CHECK(doc.getElementById('bfRing').textContent === '48%' && doc.getElementById('bfMerge').textContent === '5' && doc.getElementById('bfIns').textContent === '2' && doc.getElementById('bfDrift').textContent.startsWith('Menggabung'), 'buffer/drift dari firmware v0.7.0');
  CHECK(doc.getElementById('dvTemp').textContent === '31 °C' && doc.getElementById('dvUp').textContent === '1j 1m 40d', 'info perangkat dari sys');
  kd.emit('sys', { t: 'sys', c0: 0, c1: 0, temp: 30, heap: 1, up: 1, wdt: 0, crumb: 0, pc: 0, i2c: 0, oled: 1, oinit: 1, drop: 0, ovf: 0, und: 3, late: 0, bits: 24, kbs: 0, m0: 240, m1: 240 });
  CHECK(doc.getElementById('bfBadge').textContent === 'firmware lama' && doc.getElementById('bfRing').textContent === '-', 'firmware lama: tidak mengarang data ring/drift');
  doc.querySelector('#nav button[data-go="eq"]').click();
  const st = kd.getState(); st.eq = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; const ps = doc.getElementById('eqPresetSel'); ps.value = '1'; doc.getElementById('eqPresetApply').click(); await sleep(120);
  CHECK(d.tx.some((c) => c === 'EQ 6 5 4 2 0 0 0 0 0 0') && d.tx.includes('EQ ON'), 'preset EQ: gain dikirim lewat perintah EQ asli: ' + d.tx.filter((c) => c.startsWith('EQ')).join('|'));
  CHECK(kd.getState().eq[0] === 60, 'preset EQ: state web = 0,1 dB');
  CHECK(d.errs.length === 0, 'tidak ada error runtime selama pengujian: ' + d.errs.slice(0, 3).join(' | '));
  w.close(); srv.close();
  console.log('test_kd_dom: ' + pass + ' lolos, ' + fail + ' gagal'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('GALAT TES:', e); srv.close(); process.exit(1); });
