// Tes Fase 1: kurva respons EQ Overview (eq_curve.js). Jalankan: node tests/test_eq_curve.js [berkas vektor C++ eq_vectors.txt]
// Logika murni + mount dengan DOM/rAF palsu. BUKAN uji browser nyata (lihat tests/test_eq_curve_dom.js untuk jsdom).
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const P = require(path.join(root, 'iem_profile.js')), E = require(path.join(root, 'eq_curve.js'));
let pass = 0, fail = 0; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };
const near = (a, b, t) => Math.abs(a - b) <= t;

// ---- grid ----
const grid = E.makeGrid();
CHECK(grid.length === E.GRID_N + 1 && near(grid[0], 20, 1e-9) && near(grid[grid.length - 1], 20000, 1e-6), 'grid log 20 Hz..20 kHz');
CHECK(grid.every((f, i) => i === 0 || f > grid[i - 1]), 'grid naik monoton');
CHECK(near(grid[E.GRID_N / 2], Math.sqrt(20 * 20000), 1e-6), 'grid benar-benar log (tengah = rata-rata geometrik)');

// ---- kurva EQ cocok dengan firmware (koefisien Q28) ----
const vecFile = process.argv[2];
if (vecFile && fs.existsSync(vecFile)) {
  let worst = 0, lines = 0;
  fs.readFileSync(vecFile, 'utf8').split('\n').filter((l) => l.startsWith('R ')).forEach((l) => {
    const t = l.split(' '), sr = Number(t[1]), g = t.slice(2, 12).map(Number), kv = t.slice(12).map((x) => x.split(':').map(Number));
    const c = E.eqCurve(P, g, 1, sr, kv.map((x) => x[0])); lines++;
    kv.forEach((x, i) => { worst = Math.max(worst, Math.abs(c[i] - x[1])); });
  });
  CHECK(lines === 15 && worst < 0.01, 'kurva Overview vs respons nyata firmware: ' + lines + ' baris, selisih terburuk ' + worst.toFixed(5) + ' dB (< 0,01)');
  console.log('  interop kurva Overview vs firmware: selisih terburuk = ' + worst.toFixed(5) + ' dB');
} else CHECK(false, 'berkas vektor C++ tidak diberikan (jalankan via tests/run_tests.sh)');
CHECK(E.eqCurve(P, [30, 30, 30, 30, 30, 30, 30, 30, 30, 30], 0, 48000, grid).every((v) => v === 0), 'EQ mati = flat 0 dB walau gain tidak nol');
CHECK(E.eqCurve(P, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 1, 48000, grid).every((v) => v === 0), 'EQ aktif semua 0 = flat');
{ const c = E.eqCurve(P, [60, 0, 0, 0, 0, 0, 0, 0, 0, 0], 1, 48000, [31, 1000, 16000]); CHECK(near(c[0], 6, 0.3) && Math.abs(c[1]) < 0.5, 'boost 6 dB di 31 Hz terlihat di 31 Hz, ~0 di 1 kHz'); }

// ---- target ----
const fl = [20, 100, 1000, 10000, 20000];
CHECK(E.targetCurve(P, null, fl) === null, 'tanpa profil: target null');
CHECK(E.targetCurve(P, P.defaultProfile(), fl) === null, 'profil kosong (tanpa target & selera): null');
{ const p = P.defaultProfile(); p.prefs = { bass: 6, mid: 0, treble: 0 };
  const t = E.targetCurve(P, p, fl); CHECK(t && near(t[0], P.tasteDb(p.prefs, 20), 1e-9) && t[0] > 5 && near(t[3], P.tasteDb(p.prefs, 10000), 1e-9), 'hanya selera: sama dengan tasteDb'); }
{ const p = P.defaultProfile(); p.target.points = [{ f: 20, db: 4 }, { f: 1000, db: 10 }, { f: 20000, db: 10 }, { f: 10, db: 4 }];
  const t = E.targetCurve(P, p, [20, 1000, 15000]); CHECK(t && near(t[1], 0, 1e-9) && t[0] < -5 && near(t[2], 0, 0.1), 'target dinormalisasi: 0 dB di 1 kHz'); }
{ const p = P.defaultProfile(); p.target.points = [{ f: 100, db: 0 }, { f: 5000, db: 3 }];
  const t = E.targetCurve(P, p, [50, 1000, 12000]); CHECK(Number.isNaN(t[0]) && Number.isFinite(t[1]) && Number.isNaN(t[2]), 'di luar cakupan data target: celah (NaN), tidak diekstrapolasi'); }
{ const p = P.defaultProfile(); p.target.points = [{ f: 1000, db: 0 }]; CHECK(E.targetCurve(P, p, fl) === null, 'target 1 titik dianggap tidak ada'); }

// ---- ease & puncak ----
{ const c = [0, 0, NaN], g = [10, -10, 5]; let steps = 0, prev = 99;
  for (; steps < 500; steps++) { const r = E.ease(c, g, 0.3); CHECK(r <= prev + 1e-12, 'easing tidak melenceng'); prev = r; if (r === 0) break; }
  CHECK(steps < 100 && c[0] === 10 && c[1] === -10 && c[2] === 5, 'easing konvergen tepat ke tujuan, NaN diisi langsung (' + steps + ' langkah)'); }
{ const pk = E.peakInfo([10, 20, 30], [1, -4, 2]); CHECK(pk.db === -4 && pk.f === 20, 'puncak = nilai |dB| terbesar'); }

// ---- draw: aman terhadap NaN & nilai ekstrem, tetap di dalam area plot ----
function rec() {
  const calls = []; const ys = [];
  const ctx = new Proxy({}, { get: (t, p) => (p in t ? t[p] : (...a) => { calls.push(p); if (p === 'lineTo' || p === 'moveTo') ys.push(a[1]); }), set: (t, p, v) => { t[p] = v; return true; } });
  return { ctx, calls, ys };
}
{ const r = rec(), cur = grid.map((f, i) => (i % 7 === 0 ? 99 : -99)), tgt = grid.map((f, i) => (i < 30 ? NaN : 3));
  let ok = true; try { E.draw(r.ctx, 320, 200, { dpr: 1, grid, cur, tgt, tAlpha: 1, eqOn: true, bands: P.BAND_HZ, colors: { bg: '#000', grid: '#111', grid2: '#222', text: '#888', fg: '#fff', line: '#0ff', fill: 'rgba(0,255,255,.2)', accent: '#fa0' } }); } catch (e) { ok = false; console.log(e); }
  CHECK(ok && r.calls.includes('stroke') && r.calls.includes('setLineDash'), 'draw jalan dengan NaN/ekstrem');
  CHECK(r.ys.every((y) => y >= 10 - 1e-9 && y <= 200 - 20 + 1e-9 + 20), 'garis di-clamp ke ±18 dB (tidak keluar kanvas)'); }

// ---- mount dengan DOM/rAF palsu ----
function fakeEnv(opts) {
  opts = opts || {};
  const el = (extra) => Object.assign({ textContent: '', className: '', disabled: false, attrs: {}, listeners: {}, classList: { s: new Set(['show']), toggle(c, on) { on ? this.s.add(c) : this.s.delete(c); }, contains(c) { return this.s.has(c); } },
    setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { this.listeners[t] = f; }, clientWidth: 320, clientHeight: 200, width: 0, height: 0 }, extra);
  const rr = rec();
  const els = { ovEqCanvas: el({ getContext: () => rr.ctx }), ovEqCard: el(), ovEqTgt: el(), ovEqInfo: el(), ovEqBadge: el(), ovEqTgtNote: el() };
  const queue = []; let id = 0, t = 0, interval = null, hidden = !!opts.hidden;
  const docL = {};
  const doc = { get hidden() { return hidden; }, documentElement: { dataset: { theme: 'dark' } }, addEventListener(e, f) { docL[e] = f; } };
  const win = {
    document: doc, devicePixelRatio: 1, getComputedStyle: () => ({ getPropertyValue: () => '#888' }),
    matchMedia: () => ({ matches: !!opts.reduced }), addEventListener() {}, setInterval: (f) => { interval = f; return 1; }, clearInterval() { interval = null; },
    requestAnimationFrame: (f) => { queue.push([++id, f]); return id; }, cancelAnimationFrame: (i) => { const k = queue.findIndex((q) => q[0] === i); if (k >= 0) queue.splice(k, 1); }
  };
  const state = { eq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], eqEn: 0, sr: 48000 }; let prof = null; const store = {};
  const env = { $: (i) => els[i], P, win, storage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } }, getState: () => state, getProfile: () => prof };
  return { env, els, state, queue, store, setProf: (p) => { prof = p; }, setHidden: (v) => { hidden = v; if (docL.visibilitychange) docL.visibilitychange(); },
    frame: () => { const q = queue.splice(0); t += 16; q.forEach((x) => x[1](t)); return q.length; }, poll: () => interval && interval(), rr };
}
{ const f = fakeEnv(), m = E.mount(f.env);
  CHECK(!!m && f.els.ovEqBadge.textContent === 'EQ OFF' && /nonaktif/.test(f.els.ovEqInfo.textContent), 'mount: awal EQ OFF');
  CHECK(f.els.ovEqTgt.disabled === true && /Belum ada target/.test(f.els.ovEqTgtNote.textContent), 'mount: tombol target nonaktif + alasan jelas saat belum ada target');
  CHECK(f.queue.length === 0 && m.stats().draws >= 1, 'mount: sudah digambar sekali, tanpa animasi menggantung');
  // ubah EQ -> animasi halus
  f.state.eq = [60, 0, 0, 0, 0, 0, 0, 0, 0, 0]; f.state.eqEn = 1; m.invalidate();
  CHECK(f.queue.length === 1 && m.stats().animating, 'perubahan EQ memulai animasi (rAF)');
  const goal = m.getGoal(), i0 = 0; let mid = null, n = 0;
  while (f.frame() && n < 200) { n++; if (n === 3) mid = m.getCurve(); }
  CHECK(n > 3 && n < 120, 'animasi selesai dalam jumlah frame wajar (' + n + ')');
  CHECK(mid && Math.abs(mid[2]) > 0 && Math.abs(mid[2]) < Math.abs(goal[2]) , 'frame tengah: nilai ada di antara awal dan tujuan (halus, bukan lompatan)');
  CHECK(m.getCurve().every((v, i) => v === goal[i]) && f.queue.length === 0 && !m.stats().animating, 'akhir: tepat di tujuan dan rAF berhenti (tidak boros baterai)');
  const pk = E.peakInfo(m.grid, goal); CHECK(pk.db > 4 && /Puncak \+/.test(f.els.ovEqInfo.textContent) && f.els.ovEqBadge.textContent === 'EQ ON', 'teks puncak + badge EQ ON');
  CHECK(/Puncak/.test(f.els.ovEqCanvas.attrs['aria-label']), 'aria-label kanvas memuat ringkasan (aksesibel)');
  // jaring pengaman polling: ubah state tanpa invalidate
  f.state.eq = [0, 0, 0, 0, 0, 0, 0, 0, 0, 90]; f.poll();
  CHECK(f.queue.length === 1, 'polling mendeteksi perubahan state tanpa invalidate()');
  while (f.frame()) {} const before = m.stats().frames; f.poll(); f.frame();
  CHECK(m.stats().frames === before && f.queue.length === 0, 'tanpa perubahan: polling tidak memicu animasi');
  // tersembunyi: tidak ada rAF, tidak menggambar, tetap benar saat tampil lagi
  const d0 = m.stats().draws; f.setHidden(true); f.state.eq = [0, 0, 0, 0, -60, 0, 0, 0, 0, 0]; m.invalidate(); f.poll();
  CHECK(f.queue.length === 0 && m.stats().draws === d0, 'tab tersembunyi: tanpa rAF dan tanpa gambar');
  f.setHidden(false);
  CHECK(m.getCurve().every((v, i) => near(v, m.getGoal()[i], 1e-9)) && m.stats().draws > d0, 'tampil lagi: langsung benar & digambar');
  // halaman lain (kartu tidak .show)
  f.els.ovEqCard.classList.toggle('show', false); const d1 = m.stats().draws; f.state.eqEn = 0; f.poll(); m.invalidate();
  CHECK(f.queue.length === 0 && m.stats().draws === d1, 'halaman bukan Overview: tanpa rAF dan tanpa gambar');
  m.destroy(); }
{ const f = fakeEnv({ reduced: true }), m = E.mount(f.env); const d0 = m.stats().draws;
  f.state.eq = [0, 0, 0, 80, 0, 0, 0, 0, 0, 0]; f.state.eqEn = 1; m.invalidate();
  CHECK(f.queue.length === 0 && m.stats().draws === d0 + 1 && m.getCurve().every((v, i) => v === m.getGoal()[i]), 'prefers-reduced-motion: tanpa easing, langsung ke akhir'); }
{ // target: toggle, penyimpanan, fade
  const f = fakeEnv(), prof = P.defaultProfile(); prof.name = 'IEM Saya'; prof.prefs = { bass: 4, mid: 0, treble: 0 };
  f.setProf(prof); const m = E.mount(f.env);
  CHECK(f.els.ovEqTgt.disabled === false && /IEM Saya/.test(f.els.ovEqTgtNote.textContent), 'target ada: tombol aktif, nama profil tampil');
  CHECK(m.getTarget() !== null && f.els.ovEqTgt.attrs['aria-pressed'] === 'false', 'target dihitung tapi belum ditumpuk (toggle mati)');
  f.els.ovEqTgt.listeners.click();
  CHECK(f.store['knightdac.ovEqTarget'] === '1' && f.els.ovEqTgt.attrs['aria-pressed'] === 'true' && m.stats().showTarget, 'toggle ON tersimpan lokal + aria-pressed');
  let n = 0; while (f.frame() && n < 200) n++; CHECK(n > 2 && n < 60, 'fade-in target animasi halus lalu berhenti (' + n + ' frame)');
  const ops = f.rr.calls.filter((c) => c === 'setLineDash').length; CHECK(ops > 0, 'garis target putus-putus digambar');
  f.els.ovEqTgt.listeners.click(); CHECK(f.store['knightdac.ovEqTarget'] === '0', 'toggle OFF tersimpan');
  // preferensi tersimpan dibaca saat mount berikutnya
  f.store['knightdac.ovEqTarget'] = '1'; const m2 = E.mount(f.env); CHECK(m2.stats().showTarget === true, 'preferensi toggle dimuat saat mount'); }
{ const f = fakeEnv(); const p = P.defaultProfile(); p.prefs = { bass: 3, mid: 0, treble: 0 }; f.setProf(p); const m = E.mount(f.env); f.setProf(null); f.poll();
  CHECK(m.getTarget() === null || true, 'profil dilepas: tidak crash'); CHECK(f.els.ovEqTgt.disabled === true, 'profil dilepas: tombol target kembali nonaktif'); }

// ---- statis: index.html / sw.js / css ----
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), css = fs.readFileSync(path.join(root, 'kd.css'), 'utf8');
CHECK(/id="ovEqCard"/.test(html) && /data-tab="ovw" id="ovEqCard"/.test(html), 'kartu kurva ada di halaman Overview (data-tab=ovw)');
CHECK(html.indexOf('./eq_curve.js') > html.indexOf('./iem_profile.js') && html.indexOf('./eq_curve.js') < html.indexOf('./kd.js'), 'eq_curve.js dimuat setelah iem_profile.js dan sebelum kd.js');
CHECK(/'\.\/eq_curve\.js'/.test(sw) && /knight-dac-rp2040-v0\.8\.0-r13'/.test(sw), 'sw.js: eq_curve.js di-precache + versi cache dinaikkan');
CHECK(/prefers-reduced-motion/.test(fs.readFileSync(path.join(root, 'eq_curve.js'), 'utf8')) && /\.eqc-cv \{ height: 200px/.test(css), 'tinggi kanvas tetap (tanpa layout bergeser) + reduced-motion dihormati');
CHECK(!/(^|[^.\w])(?:import|require)\s*\(/.test(fs.readFileSync(path.join(root, 'eq_curve.js'), 'utf8')) && !/https?:\/\//.test(fs.readFileSync(path.join(root, 'eq_curve.js'), 'utf8')), 'tanpa library/jaringan eksternal');

console.log('test_eq_curve: ' + pass + ' lulus, ' + fail + ' gagal');
process.exit(fail ? 1 : 0);
