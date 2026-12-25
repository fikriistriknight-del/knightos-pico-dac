// Tes DOM Fase 3 (jsdom): index.html ASLI + fx.js. Memeriksa mode efek (default/otomatis/manual/reduced-motion), simpan lokal, reset,
// urutan muncul kartu, count-up, skeleton, indikator streaming, glow level, glow slider, pop toggle, jeda saat tab tersembunyi.
// BUKAN uji browser nyata: kehalusan 60 fps di HP tidak terukur di sini.
// Butuh jsdom: NODE_PATH=/path/ke/node_modules node tests/test_fx_dom.js. Tanpa jsdom -> DILEWATI (exit 2).
'use strict';
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('test_fx_dom DILEWATI: jsdom tidak terpasang'); process.exit(2); }
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let pass = 0, fail = 0; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });

// o: {pre (localStorage), mem, cores, reduced}
async function load(o) {
  o = o || {}; const errs = [];
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + srv.address().port + '/index.html', {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true,
    beforeParse(w) {
      if (!w.TextEncoder) { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; }   // jsdom tidak menyediakan; peramban nyata ada
      Object.entries(o.pre || {}).forEach(([k, v]) => w.localStorage.setItem(k, v));
      const ctx = new Proxy({}, { get: (t, p) => (p === 'canvas' ? {} : p === 'measureText' ? () => ({ width: 5 }) : p === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
      w.HTMLCanvasElement.prototype.getContext = function () { return ctx; };
      w.addEventListener('error', (e) => errs.push(String(e.message)));
      w.console.error = (...a) => errs.push(a.join(' ')); w.console.warn = (...a) => { if (/gagal dimuat|kd:/.test(a.join(' '))) errs.push(a.join(' ')); };
      Object.defineProperty(w.navigator, 'hardwareConcurrency', { value: o.cores || 8, configurable: true });
      if (o.mem) Object.defineProperty(w.navigator, 'deviceMemory', { value: o.mem, configurable: true });
      if (o.reduced) w.matchMedia = (q) => ({ matches: /reduce/.test(q), media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    }
  });
  for (let i = 0; i < 100 && !dom.window.__fx; i++) await sleep(50);   // tunggu semua skrip termuat
  await sleep(100); return { dom, w: dom.window, d: dom.window.document, errs, $: (id) => dom.window.document.getElementById(id), close: () => dom.window.close() };
}
const mode = (t) => t.d.documentElement.dataset.fx;
const setText = async (t, id, v) => { t.$(id).textContent = v; await sleep(0); };
const ev = (t, el, name) => el.dispatchEvent(new t.w.Event(name, { bubbles: true }));

(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  let t;

  // ---- mode & pengaturan ----
  t = await load();
  CHECK(!!t.w.__fx, 'fx terpasang'); CHECK(mode(t) === 'full', 'default Penuh: ' + mode(t));
  CHECK(t.$('fxBar').querySelector('.active').dataset.fx === 'full', 'tombol Penuh aktif');
  CHECK(!!t.d.querySelector('.fx-aura') && !!t.d.querySelector('.fx-thumb'), 'elemen aura & glow slider dibuat');
  t.$('fxBar').querySelector('[data-fx="lite"]').click();
  CHECK(mode(t) === 'lite' && t.w.localStorage.getItem('kd.fx') === 'lite', 'klik Hemat -> data-fx=lite + tersimpan');
  CHECK(t.$('fxBar').querySelector('[data-fx="lite"]').getAttribute('aria-pressed') === 'true', 'aria-pressed ikut');
  t.$('fxBar').querySelector('[data-fx="off"]').click(); CHECK(mode(t) === 'off' && t.w.localStorage.getItem('kd.fx') === 'off', 'klik Mati');
  CHECK(t.errs.length === 0, 'tanpa galat (mode): ' + t.errs.join(' | ')); t.close();

  t = await load({ pre: { 'kd.fx': 'lite' } }); CHECK(mode(t) === 'lite', 'pilihan tersimpan dimuat ulang'); t.close();
  t = await load({ pre: { 'kd.fx': 'sampah' } }); CHECK(mode(t) === 'full', 'nilai tersimpan rusak diabaikan'); t.close();
  t = await load({ mem: 1 }); CHECK(mode(t) === 'lite', 'perangkat lemah (RAM 1 GB) -> Hemat otomatis'); CHECK(/Otomatis: Hemat/.test(t.$('fxNote').textContent), 'catatan otomatis Hemat'); t.close();
  t = await load({ mem: 1, pre: { 'kd.fx': 'full' } }); CHECK(mode(t) === 'full', 'pilihan manual Penuh menang di perangkat lemah'); t.close();
  t = await load({ cores: 2 }); CHECK(mode(t) === 'lite', '2 inti CPU -> Hemat otomatis'); t.close();
  t = await load({ reduced: true, pre: { 'kd.fx': 'full' } });
  CHECK(mode(t) === 'off', 'reduced-motion -> Mati walau dipilih Penuh'); CHECK(/gerakan dikurangi/.test(t.$('fxNote').textContent), 'catatan reduced-motion');
  t.$('fxBar').querySelector('[data-fx="full"]').click(); CHECK(mode(t) === 'off', 'tetap Mati setelah klik Penuh (OS menang)'); t.close();

  // ---- reset ----
  t = await load({ pre: { 'kd.fx': 'off' } }); CHECK(mode(t) === 'off', 'awal Mati');
  t.$('kdResetLocal').click(); CHECK(t.w.localStorage.getItem('kd.fx') === null && mode(t) === 'full', 'reset tampilan web -> kd.fx dihapus, kembali otomatis (Penuh)'); t.close();

  // ---- urutan muncul kartu ----
  t = await load(); t.d.querySelector('#nav [data-go="eq"]').click();
  const shown = [...t.d.querySelectorAll('.card.show, .kpis.show')], idx = shown.map((c) => c.style.getPropertyValue('--fx-i'));
  CHECK(shown.length >= 2 && idx[0] === '0' && idx[1] === '1', 'kartu halaman aktif diberi --fx-i berurutan: ' + idx.join(','));
  t.d.querySelector('#nav [data-go="ovw"]').click(); const kp = t.d.querySelector('.kpis.show .kpi:nth-child(3)');
  CHECK(kp && kp.style.getPropertyValue('--fx-k') === '2', 'KPI diberi --fx-k'); t.close();

  // ---- count-up ----
  t = await load(); await setText(t, 'ovCpu', '10% / 10%'); await setText(t, 'ovCpu', '60% / 60%');
  CHECK(t.$('ovCpu').textContent === '10% / 10%', 'count-up mulai dari nilai lama: ' + t.$('ovCpu').textContent);
  CHECK(t.w.__fx.tweening() === 1, 'satu tween aktif');
  await sleep(150); const m1 = t.$('ovCpu').textContent; CHECK(m1 !== '10% / 10%' && m1 !== '60% / 60%' && /^\d+% \/ \d+%$/.test(m1), 'nilai antara muncul: ' + m1);
  await sleep(600); CHECK(t.$('ovCpu').textContent === '60% / 60%' && t.w.__fx.tweening() === 0, 'berakhir tepat di nilai akhir');
  await setText(t, 'ovCpu', '20% / 20%'); await sleep(40); await setText(t, 'ovCpu', '30% / 30%'); await sleep(700);
  CHECK(t.$('ovCpu').textContent === '30% / 30%', 'update beruntun: berakhir di nilai terbaru: ' + t.$('ovCpu').textContent);
  await setText(t, 'ovCpu', '-'); CHECK(t.$('ovCpu').textContent === '-' && t.$('ovCpu').classList.contains('fx-skel'), 'teks non-angka ditulis langsung (+ skeleton)');
  await setText(t, 'ovCpu', '5% / 5%'); CHECK(t.$('ovCpu').textContent === '5% / 5%' && !t.$('ovCpu').classList.contains('fx-skel'), 'dari "-" langsung nilai, skeleton hilang');
  CHECK(t.errs.length === 0, 'tanpa galat (count-up): ' + t.errs.join(' | ')); t.close();
  t = await load({ pre: { 'kd.fx': 'lite' } }); await setText(t, 'ovCpu', '10% / 10%'); await setText(t, 'ovCpu', '60% / 60%');
  CHECK(t.$('ovCpu').textContent === '60% / 60%' && t.w.__fx.tweening() === 0, 'Hemat: tanpa count-up'); t.close();
  t = await load({ pre: { 'kd.fx': 'off' } }); await setText(t, 'ovUsb', '1 KB/s'); await setText(t, 'ovUsb', '9 KB/s'); CHECK(t.$('ovUsb').textContent === '9 KB/s', 'Mati: tanpa count-up'); t.close();

  // ---- skeleton awal ----
  t = await load(); const sk = [...t.d.querySelectorAll('.kpi .v')].filter((e) => e.textContent === '-');
  CHECK(sk.length > 0 && sk.every((e) => e.classList.contains('fx-skel')), 'KPI "-" tampil sebagai skeleton (' + sk.length + ')');

  // ---- indikator streaming & sample rate ----
  await setText(t, 'ovStream', 'STREAMING');
  CHECK(t.$('ovStream').classList.contains('fx-live') && t.$('statusDot').classList.contains('fx-live') && t.d.documentElement.classList.contains('fx-streaming'), 'STREAMING -> indikator hidup');
  await setText(t, 'ovStream', 'STANDBY');
  CHECK(!t.$('ovStream').classList.contains('fx-live') && !t.$('statusDot').classList.contains('fx-live'), 'STANDBY -> indikator mati');
  await setText(t, 'ovFmt', '24-bit / 48.0 kHz'); await setText(t, 'ovFmt', '24-bit / 44.1 kHz');
  CHECK(t.$('ovFmt').classList.contains('fx-flash'), 'ganti sample rate -> kilatan');

  // ---- glow level ----
  t.w.__kd.emit('vu', { l: 800, r: 700, act: true }); const hi = parseFloat(t.d.querySelector('.fx-aura').style.opacity);
  await sleep(100); t.w.__kd.emit('vu', { l: 15, r: 12, act: true }); const lo = parseFloat(t.d.querySelector('.fx-aura').style.opacity);
  CHECK(hi > 0.5 && lo < hi, 'aura mengikuti level: keras ' + hi + ' > pelan ' + lo);
  await sleep(100); t.w.__kd.emit('vu', { l: 900, r: 900, act: false }); CHECK(parseFloat(t.d.querySelector('.fx-aura').style.opacity) === 0, 'tidak streaming -> aura 0');
  t.w.__fx.set('lite'); await sleep(100); t.w.__kd.emit('vu', { l: 900, r: 900, act: true }); CHECK(parseFloat(t.d.querySelector('.fx-aura').style.opacity || 0) === 0, 'Hemat: tanpa aura');
  CHECK(t.errs.length === 0, 'tanpa galat (status): ' + t.errs.join(' | ')); t.close();

  // ---- glow slider & pop toggle ----
  t = await load(); const rg = t.d.querySelector('input[type=range]'), th = t.d.querySelector('.fx-thumb');
  CHECK(!!rg, 'ada slider'); ev(t, rg, 'pointerdown'); CHECK(th.classList.contains('on') && /translate3d/.test(th.style.transform), 'geser dimulai -> glow muncul di ibu jari');
  ev(t, rg, 'pointerup'); CHECK(!th.classList.contains('on'), 'lepas -> glow hilang');
  ev(t, rg, 'input'); await sleep(60); CHECK(th.classList.contains('on'), 'geser lewat keyboard/program -> glow sebentar'); await sleep(560); CHECK(!th.classList.contains('on'), '... lalu hilang sendiri');
  const cb = t.d.querySelector('input[type=checkbox]'); ev(t, cb, 'change'); CHECK(cb.classList.contains('fx-pop'), 'toggle -> pop');
  const pb = t.d.querySelector('.preset-btn'); if (pb) { pb.click(); CHECK(pb.classList.contains('fx-pop'), 'kartu preset -> pop'); } else CHECK(true, 'tak ada .preset-btn di halaman (dilewati)');
  t.w.__fx.set('lite'); ev(t, rg, 'pointerdown'); CHECK(!th.classList.contains('on'), 'Hemat: tanpa glow slider'); ev(t, cb, 'change'); cb.classList.remove('fx-pop'); ev(t, cb, 'change'); CHECK(!cb.classList.contains('fx-pop'), 'Hemat: tanpa pop');
  t.close();

  // ---- tab tersembunyi ----
  t = await load(); await setText(t, 'ovCpu', '10% / 10%'); await setText(t, 'ovCpu', '90% / 90%'); CHECK(t.w.__fx.tweening() === 1, 'tween berjalan');
  Object.defineProperty(t.d, 'hidden', { value: true, configurable: true }); ev(t, t.d, 'visibilitychange');
  CHECK(t.d.documentElement.classList.contains('fx-hidden'), 'tab tersembunyi -> html.fx-hidden (animasi CSS dijeda)');
  CHECK(t.w.__fx.tweening() === 0 && t.$('ovCpu').textContent === '90% / 90%', 'tween diselesaikan, tidak jalan di latar');
  t.w.__kd.emit('vu', { l: 900, r: 900, act: true }); CHECK(parseFloat(t.d.querySelector('.fx-aura').style.opacity) === 0, 'aura tidak diperbarui saat tersembunyi');
  await setText(t, 'ovCpu', '20% / 20%'); CHECK(t.$('ovCpu').textContent === '20% / 20%' && t.w.__fx.tweening() === 0, 'tersembunyi: nilai baru langsung, tanpa tween');
  Object.defineProperty(t.d, 'hidden', { value: false, configurable: true }); ev(t, t.d, 'visibilitychange'); CHECK(!t.d.documentElement.classList.contains('fx-hidden'), 'tab kembali -> efek lanjut');
  CHECK(t.errs.length === 0, 'tanpa galat (tersembunyi): ' + t.errs.join(' | ')); t.close();

  // ---- ganti mode di tengah tween ----
  t = await load(); await setText(t, 'ovCpu', '10% / 10%'); await setText(t, 'ovCpu', '80% / 80%'); t.w.__fx.set('off');
  CHECK(t.$('ovCpu').textContent === '80% / 80%' && t.w.__fx.tweening() === 0, 'pindah ke Mati saat tween -> langsung selesai'); t.close();

  srv.close(); console.log(`test_fx_dom: ${pass}/${pass + fail} lulus`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('GALAT TES: ' + (e && e.stack || e)); process.exit(1); });
