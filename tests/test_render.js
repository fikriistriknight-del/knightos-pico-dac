// Fase 8 (lapis 2): render ASLI di Chromium headless (Playwright). Backend dipalsukan; BUKAN uji HP/hardware/WebUSB.
// Keluar 2 = DILEWATI (Playwright/Chromium tidak ada).
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const root = path.join(__dirname, '..');
let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('  playwright tidak tersedia'); process.exit(2); }
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  const p = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(root + path.sep) || !fs.existsSync(p)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
});
let pass = 0, fail = 0; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };

// halaman terlihat: opacity/visibility/display rantai elemen + jumlah warna pada tangkapan layar
async function visible(page, label) {
  const st = await page.evaluate(() => {
    const hidden = [];
    for (const el of [document.documentElement, document.body, document.getElementById('aiCardChat')]) {
      let op = 1; for (let n = el; n; n = n.parentElement) { const s = getComputedStyle(n); op *= +s.opacity; if (s.display === 'none' || s.visibility === 'hidden') op = 0; }
      const b = el.getBoundingClientRect(); if (op < 0.9 || b.width < 100 || b.height < 100) hidden.push((el.id || el.tagName) + ':' + op);
    }
    return { hidden, over: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  const shot = (await page.screenshot({ animations: 'disabled' })).toString('base64');
  const colors = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, set = new Set();
    for (let i = 0; i < d.length; i += 4 * 97) set.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4));
    return set.size;
  }, shot);
  CHECK(st.hidden.length === 0, label + ': elemen utama terlihat ' + st.hidden.join(' '));
  CHECK(colors > 8, label + ': layar tidak kosong (' + colors + ' warna)');
  CHECK(st.over <= 1, label + ': tanpa geser horizontal (' + st.over + ' px)');
}

(async () => {
  let browser; try { browser = await chromium.launch(); } catch (e) { console.log('  Chromium tidak bisa dijalankan: ' + e.message.split('\n')[0]); process.exit(2); }
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  try {
    for (const [vn, viewport] of [['desktop', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]) {
      for (const theme of ['dark', 'light', 'mono']) {
        const label = vn + '/' + theme;
        const ctx = await browser.newContext({ viewport, isMobile: vn === 'mobile', hasTouch: vn === 'mobile', serviceWorkers: 'block' });
        const page = await ctx.newPage(), errs = [];
        page.on('pageerror', (e) => errs.push(e.message));
        await page.route((u) => !u.href.startsWith(base), (route) => { if (!/\/v1\/chat$/.test(route.request().url())) route.abort(); });   // chat digantung = tetap sibuk
        await page.goto(base + 'index.html', { waitUntil: 'load' });
        await page.waitForFunction(() => window.__aichat);
        await page.evaluate((t) => { document.querySelector('.kd-theme[data-theme="' + t + '"]').click(); document.querySelector('[data-go="ai"]').click(); }, theme);
        await page.waitForTimeout(600);
        CHECK(await page.evaluate(() => document.documentElement.dataset.theme) === theme, label + ': tema terpasang');
        await visible(page, label + ' diam');
        await page.evaluate(() => {
          const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
          set('aiAsstUrl', 'https://be.example'); set('aiAsstToken', 'tok-1234567890');
          document.getElementById('aiChatIn').value = 'halo'; document.getElementById('aiChatSend').click();
        });
        await page.waitForFunction(() => document.documentElement.classList.contains('ai-working'), null, { timeout: 5000 });
        await page.waitForTimeout(400);
        await visible(page, label + ' sibuk');
        if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, vn + '-' + theme + '.png') });
        CHECK(errs.length === 0, label + ': tanpa galat halaman ' + errs.slice(0, 2).join(' | '));
        await ctx.close();
      }
    }
  } catch (e) { fail++; console.log('  GAGAL (exception): ' + e.message.split('\n')[0]); }
  await browser.close(); srv.close();
  console.log('test_render: ' + pass + ' lulus, ' + fail + ' gagal');
  process.exit(fail ? 1 : 0);
})();
