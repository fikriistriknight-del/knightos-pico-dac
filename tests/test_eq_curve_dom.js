// Tes DOM Fase 1 (jsdom): index.html ASLI + eq_curve.js lewat server lokal. Memeriksa kartu kurva di Overview, pembaruan saat EQ berubah
// (lewat drawIemCurve dan jaring pengaman polling), toggle target + profil aktif, berhenti saat halaman lain. BUKAN uji browser nyata.
// Butuh jsdom: NODE_PATH=/path/ke/node_modules node tests/test_eq_curve_dom.js. Tanpa jsdom -> DILEWATI (exit 2).
'use strict';
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('test_eq_curve_dom DILEWATI: jsdom tidak terpasang'); process.exit(2); }
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let pass = 0, fail = 0; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });

async function load(pre) {
  const errs = [];
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + srv.address().port + '/index.html', {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true,
    beforeParse(w) {
      if (!w.TextEncoder) { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; }   // jsdom tidak menyediakan; peramban nyata ada
      Object.entries(pre || {}).forEach(([k, v]) => w.localStorage.setItem(k, v));
      const ctx = new Proxy({}, { get: (t, p) => (p === 'canvas' ? {} : p === 'measureText' ? () => ({ width: 5 }) : p === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
      w.HTMLCanvasElement.prototype.getContext = function () { return ctx; };
      w.addEventListener('error', (e) => errs.push(String(e.message)));
      w.console.error = (...a) => errs.push(a.join(' ')); w.console.warn = (...a) => { if (/gagal dimuat|kd:/.test(a.join(' '))) errs.push(a.join(' ')); };
    }
  });
  await new Promise((r) => (dom.window.document.readyState === 'complete' ? r() : dom.window.addEventListener('load', r)));
  await sleep(200); dom.errs = errs; return dom;
}

(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  let d = await load(); let w = d.window, doc = w.document, st = w.__kd.getState(), eqc = w.__eqc;
  CHECK(!!w.KnightEqCurve && !!eqc, 'eq_curve.js terpasang (window.__eqc)');
  CHECK(d.errs.length === 0, 'tanpa error saat memuat: ' + d.errs.slice(0, 3).join(' | '));
  const card = doc.getElementById('ovEqCard'), canvas = doc.getElementById('ovEqCanvas');
  CHECK(card && card.classList.contains('show') && doc.getElementById('pageTitle').textContent === 'Overview', 'kartu kurva tampil di Overview (menu utama)');
  CHECK(canvas && canvas.getAttribute('role') === 'img' && /Kurva respons EQ/.test(canvas.getAttribute('aria-label')), 'kanvas punya role=img + aria-label');
  const goalOf = () => eqc.getGoal(), P = w.KnightProfile;
  // 1. slider EQ digeser (jalur drawIemCurve) -> kurva Overview ikut
  st.eq = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; st.eqEn = 1; st.eq[2] = 50; w.__kd.redrawEq();
  CHECK(eqc.stats().animating || eqc.getCurve().some((v) => Math.abs(v) > 1), 'redrawEq() memicu kurva Overview (animasi dimulai)');
  const mid = eqc.getCurve(); await sleep(40); const mid2 = eqc.getCurve();
  await sleep(900);
  const fin = eqc.getCurve(), exp = eqc.grid.map((f) => P.eqResponseDb(st.eq, f, st.sr || 48000));
  CHECK(fin.every((v, i) => Math.abs(v - exp[i]) < 0.03), 'kurva akhir = hitungan iem_profile.js (cocok firmware)');
  CHECK(!eqc.stats().animating, 'animasi berhenti setelah sampai');
  // 2. perubahan state tanpa hook apa pun -> polling menangkap
  st.eq[7] = -40; await sleep(1100);
  CHECK(eqc.getCurve().every((v, i) => Math.abs(v - P.eqResponseDb(st.eq, eqc.grid[i], st.sr || 48000)) < 0.03), 'polling menangkap perubahan state langsung');
  // 3. EQ dimatikan -> flat
  st.eqEn = 0; w.__kd.redrawEq(); await sleep(900);
  CHECK(eqc.getCurve().every((v) => Math.abs(v) < 0.03) && doc.getElementById('ovEqBadge').textContent === 'EQ OFF', 'EQ OFF: kurva flat + badge');
  // 4. profil aktif -> tombol target hidup; toggle menumpuk target
  const tgtBtn = doc.getElementById('ovEqTgt'); CHECK(tgtBtn.disabled === true, 'awal: tombol target nonaktif (tanpa profil)');
  const r = w.__prof.store.upsert({ name: 'IEM Uji', prefs: { bass: 5, mid: 0, treble: 0 } }); CHECK(r.ok, 'profil uji disimpan');
  w.__prof.store.setActive(r.profile.id); await sleep(450);
  CHECK(tgtBtn.disabled === false && /IEM Uji/.test(doc.getElementById('ovEqTgtNote').textContent), 'profil aktif: tombol target aktif + nama tampil (via polling)');
  tgtBtn.click(); await sleep(500);
  CHECK(tgtBtn.getAttribute('aria-pressed') === 'true' && w.localStorage.getItem('knightdac.ovEqTarget') === '1' && eqc.getTarget() && eqc.getTarget()[0] > 3, 'toggle target ON: tersimpan lokal, kurva target (bass +5) ada');
  // 5. halaman lain: tidak ada animasi / gambar
  doc.querySelector('#nav button[data-go="ctl"]').click(); await sleep(50);
  const dr0 = eqc.stats().draws; st.eq[0] = 90; st.eqEn = 1; await sleep(800);
  CHECK(!eqc.stats().animating && eqc.stats().draws === dr0, 'halaman lain: tanpa animasi dan tanpa gambar ulang');
  doc.querySelector('#nav button[data-go="ovw"]').click(); await sleep(60);
  CHECK(eqc.getCurve().every((v, i) => Math.abs(v - P.eqResponseDb(st.eq, eqc.grid[i], st.sr || 48000)) < 0.03) && eqc.stats().draws > dr0, 'kembali ke Overview: kurva sudah mutakhir');
  // 6. preferensi toggle bertahan setelah muat ulang
  w.close(); d = await load({ 'knightdac.ovEqTarget': '1' });
  CHECK(d.window.__eqc && d.window.__eqc.stats().showTarget === true, 'preferensi target ON dipulihkan saat muat ulang'); d.window.close();
  console.log('test_eq_curve_dom: ' + pass + ' lulus, ' + fail + ' gagal');
  srv.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('GAGAL (exception): ' + (e && e.stack || e)); srv.close(); process.exit(1); });
