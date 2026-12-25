// Tes DOM Fase 2 (jsdom): index.html ASLI + spectrum.js lewat server lokal, dengan getDisplayMedia / AudioContext PALSU (jsdom tidak punya audio).
// Memeriksa: kartu di Overview, pesan saat tidak didukung, alur mulai/henti, bar + fall-off, prediksi EQ ditumpuk, penghentian saat halaman/tab tersembunyi,
// reduced motion, galat izin, tanpa audio, berbagi dihentikan, tanpa suara ganda. BUKAN uji browser nyata.
// Butuh jsdom: NODE_PATH=/path/ke/node_modules node tests/test_spectrum_dom.js. Tanpa jsdom -> DILEWATI (exit 2).
'use strict';
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('test_spectrum_dom DILEWATI: jsdom tidak terpasang'); process.exit(2); }
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let pass = 0, fail = 0; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });

// o: {pre (localStorage), mock: true|false, deny: nama galat, noAudio, insecure, reduced}
async function load(o) {
  o = o || {}; const errs = [], log = { gdm: 0, vstop: 0, astop: 0, closed: 0, connected: [], silent: false, tracks: [], gdmArgs: null, analyser: null, ctx: null };
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + srv.address().port + '/index.html', {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true,
    beforeParse(w) {
      if (!w.TextEncoder) { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; }   // jsdom tidak menyediakan; peramban nyata ada
      Object.entries(o.pre || {}).forEach(([k, v]) => w.localStorage.setItem(k, v));
      const ctx = new Proxy({}, { get: (t, p) => (p === 'canvas' ? {} : p === 'measureText' ? () => ({ width: 5 }) : p === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
      w.HTMLCanvasElement.prototype.getContext = function () { return ctx; };
      w.addEventListener('error', (e) => errs.push(String(e.message)));
      w.console.error = (...a) => errs.push(a.join(' ')); w.console.warn = (...a) => { if (/gagal dimuat|kd:/.test(a.join(' '))) errs.push(a.join(' ')); };
      if (o.insecure) Object.defineProperty(w, 'isSecureContext', { value: false, configurable: true });
      if (o.reduced) w.matchMedia = (q) => ({ matches: /reduce/.test(q), media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      if (o.mock) {
        const mkTrack = (kind) => ({ kind, _l: {}, stop() { log[kind === 'audio' ? 'astop' : 'vstop']++; }, addEventListener(e, f) { (this._l[e] = this._l[e] || []).push(f); }, fire(e) { (this._l[e] || []).forEach((f) => f()); } });
        Object.defineProperty(w.navigator, 'mediaDevices', { configurable: true, value: { getDisplayMedia: async (args) => {
          log.gdm++; log.gdmArgs = args;
          if (o.deny) { const e = new Error('x'); e.name = o.deny; throw e; }
          const a = o.noAudio ? [] : [mkTrack('audio')], v = [mkTrack('video')]; log.tracks = a.concat(v);
          return { getAudioTracks: () => a, getVideoTracks: () => v, getTracks: () => a.concat(v) };
        } } });
        w.AudioContext = class {
          constructor() { this.sampleRate = 48000; this.state = 'running'; this.destination = { dest: true }; log.ctx = this; }
          resume() { return Promise.resolve(); }
          createMediaStreamSource() { return { connect(n) { log.connected.push(n); }, disconnect() {} }; }
          createAnalyser() { const an = { fftSize: 0, smoothingTimeConstant: 0, minDecibels: 0, maxDecibels: 0, get frequencyBinCount() { return this.fftSize / 2; }, getFloatFrequencyData(arr) { arr.fill(-100); if (!log.silent) { arr[171] = -10; arr[170] = -14; arr[172] = -14; } } }; log.analyser = an; return an; }
          close() { log.closed++; return Promise.resolve(); }
        };
      }
    }
  });
  await new Promise((r) => (dom.window.document.readyState === 'complete' ? r() : dom.window.addEventListener('load', r)));
  await sleep(200); dom.errs = errs; dom.log = log; return dom;
}

(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));

  // ===== A. tanpa dukungan (jsdom asli: tidak ada getDisplayMedia) =====
  let d = await load(); let w = d.window, doc = w.document, sp = w.__spec;
  const $ = (id) => doc.getElementById(id);
  CHECK(!!w.KnightSpectrum && !!sp, 'spectrum.js terpasang (window.__spec)');
  CHECK(d.errs.length === 0, 'tanpa error saat memuat: ' + d.errs.slice(0, 3).join(' | '));
  const card = $('ovSpCard'), cv = $('ovSpCanvas');
  CHECK(card && card.classList.contains('show') && doc.getElementById('pageTitle').textContent === 'Overview', 'kartu spektrum tampil di Overview (menu utama)');
  CHECK(cv && cv.getAttribute('role') === 'img' && /32 band/.test(cv.getAttribute('aria-label')), 'kanvas role=img + aria-label');
  CHECK(/tidak mendukung/.test($('ovSpMsg').textContent) && $('ovSpMsg').classList.contains('bad') && $('ovSpMsg').getAttribute('role') === 'status', 'tidak didukung: pesan jelas, terlihat, dibacakan pembaca layar');
  CHECK($('ovSpBtn').disabled === true && $('ovSpBadge').textContent === 'MATI' && sp.stats().supported === false, 'tidak didukung: tombol nonaktif, badge MATI');
  CHECK(!!$('ovEqCard') && $('ovEqCard').classList.contains('show') && !!w.__eqc, 'kartu kurva EQ Fase 1 tetap ada');
  // prediksi (garis EQ) tetap tampil dan mengikuti slider walau capture mati
  const st = w.__kd.getState(), P = w.KnightProfile, S = w.KnightSpectrum, centers = S.bandCenters();
  st.eq = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; st.eqEn = 1; st.eq[2] = 60; st.eq[8] = -40; w.__kd.redrawEq(); await sleep(1000);
  CHECK(sp.getEqBands().every((v, i) => Math.abs(v - P.eqResponseDb(st.eq, centers[i], st.sr || 48000)) < 0.03), 'prediksi EQ per band = iem_profile.js (cocok firmware)');
  CHECK(sp.getEqLine().some((v) => Math.abs(v) > 2) && !sp.stats().animating, 'kurva prediksi terisi, animasi berhenti setelah sampai');
  st.eqEn = 0; w.__kd.redrawEq(); await sleep(900);
  CHECK(sp.getEqBands().every((v) => Math.abs(v) < 0.03), 'EQ OFF: prediksi flat');
  // toggle Prediksi EQ: tersimpan
  const pb = $('ovSpPred'); CHECK(pb.getAttribute('aria-pressed') === 'true', 'Prediksi EQ aktif secara bawaan');
  pb.click(); await sleep(60);
  CHECK(pb.getAttribute('aria-pressed') === 'false' && w.localStorage.getItem('knightdac.ovSpPred') === '0' && sp.stats().predicted === false, 'toggle Prediksi OFF: tersimpan lokal');
  w.close(); d = await load({ pre: { 'knightdac.ovSpPred': '0' } });
  CHECK(d.window.__spec.stats().predicted === false, 'preferensi prediksi OFF dipulihkan saat muat ulang'); d.window.close();

  // ===== B. konteks tidak aman =====
  d = await load({ mock: true, insecure: true });
  CHECK(/HTTPS/.test(d.window.document.getElementById('ovSpMsg').textContent) && d.window.document.getElementById('ovSpBtn').disabled, 'konteks tidak aman: pesan HTTPS + tombol nonaktif'); d.window.close();

  // ===== C. alur penuh dengan capture palsu =====
  d = await load({ mock: true }); w = d.window; doc = w.document; sp = w.__spec; const L = d.log, $c = (id) => doc.getElementById(id);
  CHECK(sp.stats().supported && $c('ovSpBtn').disabled === false && $c('ovSpMsg').textContent === '', 'didukung: tombol aktif, tanpa pesan galat');
  const st2 = w.__kd.getState(); st2.eq = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; st2.eqEn = 1; st2.eq[5] = 80; w.__kd.redrawEq();
  $c('ovSpBtn').click(); await sleep(300);
  CHECK(L.gdm === 1 && L.gdmArgs && L.gdmArgs.audio && L.gdmArgs.audio.echoCancellation === false && L.gdmArgs.video === true, 'getDisplayMedia dipanggil (audio mentah: tanpa echo-cancel/noise-suppress/AGC)');
  CHECK($c('ovSpBadge').textContent === 'AKTIF' && $c('ovSpBtn').getAttribute('aria-pressed') === 'true' && /Hentikan/.test($c('ovSpBtn').textContent), 'capture aktif: badge + tombol berubah');
  CHECK(L.vstop === 1, 'track video dihentikan (gambar tidak dipakai)');
  CHECK(L.analyser.fftSize === 8192 && L.connected.length === 1 && L.connected[0] === L.analyser && !L.connected.includes(L.ctx.destination), 'sumber -> analyser saja, TIDAK ke destination (tanpa suara ganda)');
  const lv = sp.getLevels(); let top = 0; for (let i = 1; i < 32; i++) if (lv[i] > lv[top]) top = i;
  CHECK(top === 18 && lv[18] > -30 && lv[3] === -80, 'nada 1 kHz muncul di band 18, band lain di lantai (peak ' + lv[18].toFixed(1) + ' dB)');
  CHECK(sp.getPeaks()[18] >= lv[18] && /1 kHz|1\.0 kHz/.test($c('ovSpInfo').textContent), 'peak-hold ada dan info menyebut puncak ~1 kHz: "' + $c('ovSpInfo').textContent + '"');
  CHECK(sp.getEqBands()[18] > 3, 'prediksi EQ band 18 (+8 dB di 1 kHz) ikut tumpuk');
  // fall-off halus saat sinyal hilang
  const before = sp.getLevels()[18]; L.silent = true; await sleep(150);
  const mid = sp.getLevels()[18]; await sleep(150); const mid2 = sp.getLevels()[18];
  CHECK(mid < before && mid > -80 && mid2 < mid && mid2 > -80, 'fall-off halus: ' + before.toFixed(1) + ' > ' + mid.toFixed(1) + ' > ' + mid2.toFixed(1) + ' (tidak jatuh seketika)');
  CHECK(sp.getPeaks()[18] > mid2, 'peak-hold bertahan lebih tinggi dari bar yang jatuh');
  await sleep(2700);
  CHECK(sp.getLevels().every((v) => v === -80) && /Belum ada sinyal/.test($c('ovSpMsg').textContent) && !$c('ovSpMsg').classList.contains('bad'), 'hening >2,5 dtk: bar ke lantai + saran "Belum ada sinyal"');
  L.silent = false; await sleep(200);
  CHECK($c('ovSpMsg').textContent === '' && sp.getLevels()[18] > -30, 'sinyal kembali: saran hilang, bar naik');
  // halaman lain: loop berhenti total, aliran tetap hidup
  doc.querySelector('#nav button[data-go="ctl"]').click(); await sleep(80);
  const dr0 = sp.stats().draws; await sleep(300);
  CHECK(!sp.stats().animating && sp.stats().draws === dr0 && sp.stats().capturing, 'halaman lain: tanpa rAF dan tanpa gambar ulang, capture tidak diputus');
  doc.querySelector('#nav button[data-go="ovw"]').click(); await sleep(150);
  CHECK(sp.stats().animating && sp.stats().draws > dr0, 'kembali ke Overview: berjalan lagi');
  // tab tersembunyi
  Object.defineProperty(doc, 'hidden', { configurable: true, get: () => true }); doc.dispatchEvent(new w.Event('visibilitychange')); await sleep(80);
  const dr1 = sp.stats().draws; await sleep(250);
  CHECK(!sp.stats().animating && sp.stats().draws === dr1, 'tab tersembunyi: berhenti');
  Object.defineProperty(doc, 'hidden', { configurable: true, get: () => false }); doc.dispatchEvent(new w.Event('visibilitychange')); await sleep(150);
  CHECK(sp.stats().animating && sp.stats().draws > dr1, 'tab terlihat lagi: berjalan lagi');
  // henti manual: semua dilepas
  $c('ovSpBtn').click(); await sleep(80);
  CHECK(!sp.stats().capturing && L.astop === 1 && L.closed === 1 && $c('ovSpBadge').textContent === 'MATI' && /Mulai/.test($c('ovSpBtn').textContent), 'Hentikan: track audio berhenti, AudioContext ditutup, badge MATI');
  CHECK(sp.getLevels().every((v) => v === -80) && !sp.stats().animating, 'setelah henti: bar kosong, tanpa rAF');
  // mulai lagi
  $c('ovSpBtn').click(); await sleep(250);
  CHECK(L.gdm === 2 && sp.stats().capturing, 'bisa mulai lagi setelah henti');
  // berbagi dihentikan dari browser
  L.tracks.filter((t) => t.kind === 'audio').pop().fire('ended'); await sleep(80);
  CHECK(!sp.stats().capturing && /berbagi dihentikan/.test($c('ovSpMsg').textContent) && L.closed === 2, 'berbagi dihentikan dari browser: berhenti rapi + pesan');
  CHECK(d.errs.length === 0, 'tanpa error selama alur: ' + d.errs.slice(0, 3).join(' | '));
  w.close();

  // ===== D. galat izin dan tanpa audio =====
  d = await load({ mock: true, deny: 'NotAllowedError' }); w = d.window; doc = w.document;
  doc.getElementById('ovSpBtn').click(); await sleep(150);
  CHECK(/ditolak/.test(doc.getElementById('ovSpMsg').textContent) && doc.getElementById('ovSpMsg').classList.contains('bad') && w.__spec.stats().capturing === false && doc.getElementById('ovSpBtn').disabled === false && doc.getElementById('ovSpBadge').textContent === 'MATI', 'izin ditolak: pesan jelas, bisa coba lagi, tidak aktif'); w.close();
  d = await load({ mock: true, noAudio: true }); w = d.window; doc = w.document;
  doc.getElementById('ovSpBtn').click(); await sleep(150);
  CHECK(/Bagikan audio tab/.test(doc.getElementById('ovSpMsg').textContent) && !w.__spec.stats().capturing && d.log.vstop === 1 && d.log.closed === 0, 'dibagikan tanpa audio: pesan petunjuk, semua track dihentikan, tidak ada AudioContext bocor'); w.close();

  // ===== E. reduced motion: tanpa fall-off/peak, ~15 fps =====
  d = await load({ mock: true, reduced: true }); w = d.window; doc = w.document; const spr = w.__spec;
  doc.getElementById('ovSpBtn').click(); await sleep(400);
  const f0 = spr.stats().frames; await sleep(1000); const fps = spr.stats().frames - f0;
  CHECK(fps >= 8 && fps <= 20, 'reduced motion: sekitar 15 fps (terukur ' + fps + ')');
  d.log.silent = true; await sleep(200);
  CHECK(spr.getLevels().every((v) => v === -80) && spr.getPeaks().every((v) => v === -80), 'reduced motion: tanpa fall-off dan tanpa peak-hold'); w.close();

  console.log('test_spectrum_dom: ' + pass + ' lulus, ' + fail + ' gagal');
  srv.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('GAGAL (exception): ' + (e && e.stack || e)); srv.close(); process.exit(1); });
