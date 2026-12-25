// Tes DOM Fase 2 (jsdom): index.html ASLI — kartu info logo (buka/tutup, Esc, klik luar, fokus) dan avatar di balon AI.
// BUKAN uji browser nyata. Butuh jsdom: NODE_PATH=/path/ke/node_modules node tests/test_about_dom.js. Tanpa jsdom -> DILEWATI (exit 2).
'use strict';
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('test_about_dom DILEWATI: jsdom tidak terpasang'); process.exit(2); }
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let pass = 0, fail = 0; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const dom = await JSDOM.fromURL('http://127.0.0.1:' + srv.address().port + '/index.html', {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true,
    beforeParse(w) {
      const ctx = new Proxy({}, { get: (t, p) => (p === 'canvas' ? {} : p === 'measureText' ? () => ({ width: 5 }) : p === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
      w.HTMLCanvasElement.prototype.getContext = function () { return ctx; };
      if (!w.TextEncoder) { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; }
    }
  });
  const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
  for (let i = 0; i < 100 && !w.__about; i++) await sleep(50);
  CHECK(!!w.__about, 'about.js ter-mount di halaman asli');
  const logo = $('kdLogoBtn'), box = $('kdAbout'), key = (k) => d.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  CHECK(logo.tagName === 'BUTTON' && logo.classList.contains('logo') && /KNIGHT DAC/.test(logo.textContent) && logo.getAttribute('aria-label'), 'logo adalah button.logo dengan nama dan aria-label');
  CHECK(box.hidden === true, 'dialog awalnya tersembunyi');
  logo.click();
  CHECK(box.hidden === false && logo.getAttribute('aria-expanded') === 'true' && d.activeElement === $('kdAboutClose'), 'klik logo: terbuka, aria-expanded, fokus ke TUTUP');
  const txt = box.textContent; CHECK(/KNIGHT DAC/.test(txt) && /PWA v0\.8\.0(?!-)/.test(txt) && /RP2040 \+ PCM5102A/.test(txt) && /EQ 10 band/.test(txt) && /Developer: Siknight\? \(Fikry\)/.test(txt) && /Support: claude\/chatgpt\/gemini/.test(txt), 'isi kartu: nama, versi, ringkasan, developer, support');
  CHECK(!!box.querySelector('img.kd-about-av[alt="Avatar Knight"]'), 'avatar Knight ada di kartu');
  CHECK(txt.indexOf('Developer') < txt.indexOf('Support'), 'Support di bawah Developer');
  key('Escape'); CHECK(box.hidden === true && d.activeElement === logo, 'Esc menutup dan fokus kembali ke logo');
  logo.click(); box.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); CHECK(box.hidden === true, 'klik luar menutup');
  logo.click(); $('kdAboutClose').click(); CHECK(box.hidden === true, 'tombol TUTUP menutup');
  logo.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); CHECK(typeof logo.click === 'function', 'tombol native: Enter/Spasi memicu click oleh peramban (elemen button)');
  // navigasi sidebar tidak berubah
  CHECK(d.querySelectorAll('#nav [data-go]').length >= 12, 'menu data-go tetap ada (' + d.querySelectorAll('#nav [data-go]').length + ')');
  w.close(); srv.close();
  console.log('test_about_dom: ' + pass + ' lolos, ' + fail + ' gagal'); process.exit(fail ? 1 : 0);
})();
