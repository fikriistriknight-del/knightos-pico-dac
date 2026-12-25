// Tes DOM Fase 3 v0.8.0 (jsdom): index.html ASLI — sidebar kaca (struktur, a11y, toggle, pencarian, strip, penanda aktif) + pengaturan glow.
// jsdom TIDAK menghitung CSS/tata letak: tampilan nyata diperiksa terpisah di Chromium headless (lihat laporan). Tanpa jsdom -> DILEWATI (exit 2).
'use strict';
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('test_side_dom DILEWATI: jsdom tidak terpasang'); process.exit(2); }
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let pass = 0, fail = 0; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
async function load(pre, mobile) {
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + srv.address().port + '/index.html', {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true,
    beforeParse(w) {
      const ctx = new Proxy({}, { get: (t, p) => (p === 'canvas' ? {} : p === 'measureText' ? () => ({ width: 5 }) : p === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
      w.HTMLCanvasElement.prototype.getContext = function () { return ctx; };
      if (!w.TextEncoder) { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; }
      const mm = w.matchMedia ? w.matchMedia.bind(w) : null;
      w.matchMedia = (q) => (/max-width: 899px/.test(q) ? { matches: !!mobile, addEventListener() {}, removeEventListener() {} } : /reduced-motion/.test(q) ? { matches: false, addEventListener() {}, removeEventListener() {} } : (mm ? mm(q) : { matches: false, addEventListener() {} }));
      try { Object.keys(pre || {}).forEach((k) => w.localStorage.setItem(k, pre[k])); } catch (e) { /* abaikan */ }
      Object.defineProperty(w.navigator, 'hardwareConcurrency', { value: 8 }); Object.defineProperty(w.navigator, 'deviceMemory', { value: 8 });
    }
  });
  const w = dom.window; for (let i = 0; i < 100 && !(w.__side && w.__fx); i++) await sleep(50); return w;
}
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  let w = await load(), d = w.document, $ = (id) => d.getElementById(id);
  CHECK(!!w.__side && !!w.__fx, 'sidebar.js dan fx.js ter-mount di halaman asli');
  // ---- struktur & navigasi tidak berubah ----
  const GO = ['ovw', 'ctl', 'eq', 'ana', 'vu', 'sys', 'oled', 'pre', 'prot', 'dev', 'adv', 'ai', 'set'];
  const btns = [...d.querySelectorAll('#nav button[data-go]')];
  CHECK(btns.map((b) => b.dataset.go).join() === GO.join(), 'menu data-go: 13 menu, urutan sama (' + btns.map((b) => b.dataset.go).join() + ')');
  CHECK(['Overview', 'Audio Control', 'Equalizer', 'Audio Analyzer', 'VU Meter', 'System Monitoring', 'OLED Configuration', 'Presets', 'Performance Protection', 'Device Information', 'Advanced Settings', 'AI Center', 'Setting'].every((n, i) => btns[i].textContent.trim() === n), 'label 13 menu tidak berubah');
  CHECK(btns.every((b) => b.querySelector('svg') && b.tagName === 'BUTTON' && b.type === 'button'), 'tiap menu: button + ikon svg');
  CHECK(!!$('side') && $('side').tagName === 'ASIDE' && $('side').getAttribute('aria-label') && $('nav').tagName === 'NAV', '#side aside + #nav nav tetap, ber-aria-label');
  CHECK(['kdLogoBtn', 'sideVer', 'btnMenu', 'btnConnect', 'statusDot', 'subStatus'].every((i) => !!$(i)), 'id lama tetap ada (kdLogoBtn, sideVer, btnMenu, ...)');
  const groups = [...d.querySelectorAll('#nav .sd-grp')].map((g) => g.textContent.trim());
  CHECK(groups.join() === 'Kontrol,Pantau,Perangkat,AI', 'grup berjudul kecil: ' + groups.join());
  CHECK(!!$('navSearch') && $('navSearch').getAttribute('aria-label') && !!d.querySelector('.sd-kbd') && !!d.querySelector('.sd-card img.x, .sd-card img') && d.querySelector('.sd-card img').getAttribute('aria-hidden') === 'true', 'kolom cari + badge pintasan + kartu bawah (avatar dekoratif aria-hidden)');
  CHECK(!!$('sdStrip') && $('sdStrip').getAttribute('role') === 'toolbar' && ['sdConnect', 'sdTheme', 'sdAbout'].every((i) => $(i).tagName === 'BUTTON' && $(i).getAttribute('aria-label')) && !!$('sdVLabel'), 'strip kanan: toolbar, 3 aksi ber-aria-label, label vertikal');
  CHECK($('sdToggle').getAttribute('aria-controls') === 'side' && $('sdToggle').getAttribute('aria-expanded') === 'true', 'toggle: aria-controls + aria-expanded');
  CHECK(/\.\/sidebar\.js/.test(fs.readFileSync(path.join(root, 'sw.js'), 'utf8')) && d.querySelector('script[src="./sidebar.js"]'), 'sidebar.js dimuat dan masuk PRECACHE');
  // ---- keadaan awal & navigasi ----
  CHECK($('side').dataset.state === 'open' && $('side').dataset.ind === '1' && $('sdInd').dataset.on === '1', 'awal: terbuka, penanda aktif');
  CHECK(d.querySelectorAll('#nav button[aria-current="page"]').length === 1 && $('sdVLabel').textContent === 'Overview', 'aria-current di satu menu + label vertikal = Overview');
  d.querySelector('#nav [data-go="vu"]').click(); await sleep(30);
  CHECK(d.querySelector('#nav [aria-current="page"]').dataset.go === 'vu' && d.querySelector('#nav .active').dataset.go === 'vu' && $('pageTitle').textContent === 'VU Meter' && $('vuCard').classList.contains('show'), 'klik menu: showTab asli jalan (kartu tampil, judul, aria-current)');
  await sleep(30); CHECK($('sdVLabel').textContent === 'VU Meter', 'label vertikal mengikuti menu aktif');
  // ---- toggle ringkas/terbuka ----
  $('sdToggle').click();
  CHECK($('side').dataset.state === 'rail' && w.localStorage.getItem('kd.side') === 'rail' && $('sdToggle').getAttribute('aria-expanded') === 'false' && $('navSearch').tabIndex === -1 && btns[2].getAttribute('title') === 'Equalizer', 'toggle: ringkas + tersimpan + tooltip + kolom cari keluar dari urutan Tab');
  $('sdSearchBtn').click(); CHECK($('side').dataset.state === 'open' && d.activeElement === $('navSearch') && $('navSearch').tabIndex === 0, 'tombol cari di ringkas: membuka panel dan memfokuskan kolom cari');
  // ---- pencarian ----
  const q = (v) => { $('navSearch').value = v; $('navSearch').dispatchEvent(new w.Event('input', { bubbles: true })); };
  const shown = () => [...d.querySelectorAll('#nav button[data-go]')].filter((b) => !b.hidden).map((b) => b.dataset.go);
  q('mon'); CHECK(shown().join() === 'sys' && [...d.querySelectorAll('#nav .sd-grp')].filter((g) => !g.hidden).length === 1, 'cari "mon": hanya System Monitoring + grupnya');
  q('audio'); CHECK(shown().join() === 'ctl,ana', 'cari "audio": Audio Control + Audio Analyzer');
  q('qqq'); CHECK(shown().length === 0 && !$('navEmpty').hidden, 'tidak cocok: pesan kosong');
  q('eq'); $('navSearch').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  CHECK(d.querySelector('#nav .active').dataset.go === 'eq', 'Enter di kolom cari membuka hasil pertama');
  $('navSearch').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  CHECK($('navSearch').value === '' && shown().length === 13 && $('navEmpty').hidden, 'Esc: cari dibersihkan, 13 menu kembali');
  d.body.focus(); d.dispatchEvent(new w.KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true })); CHECK(d.activeElement === $('navSearch'), 'pintasan "/" memfokuskan kolom cari');
  const ta = d.createElement('textarea'); d.body.appendChild(ta); ta.focus(); ta.dispatchEvent(new w.KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true })); CHECK(d.activeElement === ta, '"/" tidak dicuri saat mengetik di kolom lain (chat)');
  // ---- strip ----
  const theme0 = d.documentElement.dataset.theme; $('sdTheme').click(); CHECK(d.documentElement.dataset.theme !== theme0 && d.querySelector('.kd-theme.active').dataset.theme === d.documentElement.dataset.theme, 'strip: ganti tema memakai tombol tema asli');
  $('sdAbout').click(); CHECK($('kdAbout').hidden === false, 'strip: Tentang membuka kartu info'); $('kdAboutClose').click();
  let clicked = 0; $('btnConnect').addEventListener('click', () => clicked++, true); $('sdConnect').click(); CHECK(clicked === 1, 'strip: Hubungkan meneruskan klik ke #btnConnect (tidak membuat jalur USB sendiri)');
  // ---- cermin status ----
  $('statusDot').classList.add('online'); await sleep(30);
  CHECK($('side').dataset.conn === '1' && $('sdStatus').textContent === 'Terhubung', 'status terhubung tercermin di kartu bawah');
  $('statusDot').classList.remove('online'); await sleep(30); CHECK($('side').dataset.conn === '0' && $('sdStatus').textContent === 'Terputus', 'status terputus tercermin');
  // ---- glow ----
  CHECK(d.documentElement.dataset.glow === 'soft' && d.documentElement.dataset.fx === 'full', 'default: glow Lembut, efek Penuh');
  const gb = [...d.querySelectorAll('#glowBar [data-glow]')]; CHECK(gb.map((b) => b.dataset.glow).join() === 'off,soft,full' && gb.map((b) => b.textContent).join() === 'Mati,Lembut,Penuh' && gb[1].classList.contains('active'), 'pengaturan glow: Mati/Lembut/Penuh, Lembut aktif');
  gb[2].click(); CHECK(d.documentElement.dataset.glow === 'full' && w.localStorage.getItem('kd.glow') === 'full' && gb[2].getAttribute('aria-pressed') === 'true', 'Penuh dipilih: data-glow + tersimpan (non-rahasia)');
  d.querySelector('#fxBar [data-fx="lite"]').click(); CHECK(d.documentElement.dataset.glow === 'soft' && /Lembut/.test($('glowNote').textContent) && w.localStorage.getItem('kd.glow') === 'full', 'efek Hemat: glow dipaksa Lembut, pilihan tetap tersimpan');
  d.querySelector('#fxBar [data-fx="full"]').click(); CHECK(d.documentElement.dataset.glow === 'full', 'efek Penuh lagi: glow Penuh kembali');
  gb[0].click(); CHECK(d.documentElement.dataset.glow === 'off' && w.localStorage.getItem('kd.glow') === 'off', 'Mati: data-glow=off');
  const html = d.documentElement; CHECK(![...html.classList, ...d.body.classList].some((c) => /^(glow|glass|sd-|side)/.test(c)), 'glow/sidebar tidak menaruh class di <html>/<body> (hanya data-*)');
  // ---- reset ----
  q('x'); $('kdResetLocal').click(); await sleep(30);
  CHECK(w.localStorage.getItem('kd.glow') === null && w.localStorage.getItem('kd.side') === null && d.documentElement.dataset.glow === 'soft' && $('side').dataset.state === 'open' && $('navSearch').value === '', 'RESET PENGATURAN TAMPILAN: glow, sidebar, dan pencarian kembali ke bawaan');
  // ---- kunci/rahasia tidak ikut ----
  const keys = []; for (let i = 0; i < w.localStorage.length; i++) keys.push(w.localStorage.key(i));
  CHECK(!keys.some((k) => /key|token|secret/i.test(k)), 'tidak ada kunci/token di localStorage');
  w.close();
  // ---- pilihan tersimpan dimuat ulang ----
  w = await load({ 'kd.side': 'rail', 'kd.glow': 'full' }); d = w.document;
  CHECK(d.getElementById('side').dataset.state === 'rail' && d.documentElement.dataset.glow === 'full', 'muat ulang: ringkas + glow Penuh dipulihkan');
  CHECK([...d.querySelectorAll('#nav button[data-go]')].length === 13, 'ringkas: 13 menu tetap ada');
  w.close();
  w = await load({ 'kd.side': 'rail' }, true); d = w.document;
  CHECK(d.getElementById('side').dataset.state === 'open' && d.getElementById('sdToggle').getAttribute('aria-label') === 'Tutup menu', 'HP: tetap berbentuk terbuka walau pilihan ringkas tersimpan');
  d.body.classList.add('menu-open'); d.getElementById('sdToggle').click(); CHECK(!d.body.classList.contains('menu-open'), 'HP: tombol di kepala panel menutup laci');
  d.getElementById('btnMenu').click(); CHECK(d.body.classList.contains('menu-open'), 'HP: #btnMenu membuka laci (perilaku lama utuh)');
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); CHECK(!d.body.classList.contains('menu-open'), 'HP: Esc menutup laci');
  w.close(); srv.close();
  console.log('test_side_dom: ' + pass + ' lulus, ' + fail + ' gagal'); process.exit(fail ? 1 : 0);
})();
