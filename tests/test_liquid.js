// Fase 2: render Chromium, latar ekstrem (putih di tema gelap, hitam di tema terang) + kontras terhitung.
'use strict';
let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('test_liquid DILEWATI: playwright tidak ada'); process.exit(2); }
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
let pass = 0, fail = 0; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
srv.listen(0, async () => {
  const br = await chromium.launch();
  for (const [theme, bg] of [['dark', '#ffffff'], ['light', '#000000'], ['mono', '#ffffff']]) {
    const p = await br.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(([t, c]) => { localStorage.setItem('kd.theme', t); localStorage.setItem('kd.fx', 'full'); localStorage.setItem('kd.page', 'set'); localStorage.setItem('kd.clear', '100'); localStorage.setItem('kd.bg', JSON.stringify({ mode: 'color', c1: c, dim: 0 })); }, [theme, bg]);
    await p.goto('http://localhost:' + srv.address().port); await p.waitForTimeout(1200);
    CHECK(await p.evaluate(() => document.documentElement.dataset.fx === 'full' && document.documentElement.classList.contains('kd-refract')), theme + ': mode Penuh + pembiasan aktif');
    const r = await p.evaluate((under) => {
      const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const rgba = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
      const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] / 255 + b[i] * (1 - t[3] / 255)).concat(255);
      const lum = (c) => [0, 1, 2].reduce((s, i) => { const v = c[i] / 255; return s + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); }, 0);
      const cr = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
      const card = document.getElementById('kdSetCard');
      const back = over(rgba(getComputedStyle(document.getElementById('kdBg'), '::after').backgroundColor), rgba(under));
      const glass = over(rgba(getComputedStyle(card).backgroundColor), back);
      const note = card.querySelector('.note');
      return { fg: cr(rgba(getComputedStyle(card).color), glass), mu: note ? cr(rgba(getComputedStyle(note).color), glass) : 9, wide: document.documentElement.scrollWidth, anim: !!document.getElementById('stAnim') };
    }, bg);
    console.log('  ' + theme + ': kontras teks ' + r.fg.toFixed(1) + ', teks redup ' + r.mu.toFixed(2));
    CHECK(r.fg >= 4.5, theme + ': teks utama terbaca'); CHECK(r.mu >= 4.5, theme + ': teks redup terbaca');
    CHECK(r.wide <= 390, theme + ': tidak melebar (' + r.wide + ')'); CHECK(r.anim, theme + ': pilihan animasi ada'); CHECK(!errs.length, theme + ': ' + errs.join(';'));
    await p.screenshot({ path: '/tmp/' + theme + '.png' });
    await p.selectOption('#stAnim', 'off'); CHECK(await p.evaluate(() => document.documentElement.classList.contains('kd-noanim')), theme + ': Mati bekerja');
    await p.close();
  }
  await br.close(); srv.close(); console.log('test_liquid: ' + pass + ' lulus, ' + fail + ' gagal'); process.exit(fail ? 1 : 0);
});
