// Tes Fase 3 (JS murni, tanpa DOM): pemilihan mode efek, tween teks angka, level glow, serta pemeriksaan statis CSS/sw (hanya transform/opacity, reduced-motion, precache).
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const F = require(path.join(root, 'fx.js'));
let pass = 0, fail = 0; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };

// mode
CHECK(F.autoMode({}) === 'full' && F.autoMode() === 'full', 'default Penuh');
CHECK(F.autoMode({ deviceMemory: 2 }) === 'lite' && F.autoMode({ deviceMemory: 1 }) === 'lite', 'RAM <= 2 GB -> Hemat');
CHECK(F.autoMode({ deviceMemory: 4, hardwareConcurrency: 8 }) === 'full', 'perangkat biasa -> Penuh');
CHECK(F.autoMode({ hardwareConcurrency: 2 }) === 'lite', 'CPU <= 2 inti -> Hemat');
CHECK(F.autoMode({ saveData: true }) === 'lite', 'Data Saver -> Hemat');
CHECK(F.autoMode({ hardwareConcurrency: 0, deviceMemory: 0 }) === 'full', 'nilai 0/tak diketahui tidak dianggap lemah');
CHECK(F.effective('full', { deviceMemory: 1 }) === 'full', 'pilihan manual Penuh menang atas deteksi lemah');
CHECK(F.effective(null, { deviceMemory: 1 }) === 'lite', 'tanpa pilihan -> otomatis');
CHECK(F.effective('lite', {}) === 'lite' && F.effective('off', {}) === 'off', 'pilihan manual dipakai');
CHECK(F.effective('full', { reduced: true }) === 'off' && F.effective(null, { reduced: true }) === 'off', 'prefers-reduced-motion -> Mati, apa pun pilihannya');
CHECK(F.effective('aneh', {}) === 'full', 'nilai tersimpan tidak valid diabaikan');

// tweenText
CHECK(F.tweenText('10%', '20%', 1) === '20%', 'k=1 -> nilai akhir');
CHECK(F.tweenText('10%', '20%', 0) === '10%', 'k=0 -> nilai awal');
const mid = F.tweenText('0%', '100%', 0.5); CHECK(/^\d+%$/.test(mid) && +mid.slice(0, -1) > 50 && +mid.slice(0, -1) < 100, 'k=0.5 di antara (ease-out): ' + mid);
CHECK(F.tweenText('12% / 34%', '20% / 10%', 0.4).replace(/\d+/g, '#') === '#% / #%', 'dua angka dalam satu teks, kerangka terjaga');
CHECK(/^\d+\.\d KB\/s$/.test(F.tweenText('1.5 KB/s', '9.5 KB/s', 0.3)), 'desimal dipertahankan');
CHECK(F.tweenText('5 KB/s', '4.5 KB/s', 0.5).split(' ')[0].includes('.'), 'desimal mengikuti yang terpanjang');
CHECK(F.tweenText('-', '12%', 0.5) === null, 'tanpa angka di awal -> null (tulis langsung)');
CHECK(F.tweenText('12%', 'STANDBY', 0.5) === null, 'tanpa angka di akhir -> null');
CHECK(F.tweenText('12%', '12 KB', 0.5) === null, 'kerangka beda -> null');
CHECK(F.tweenText('1 / 2', '1 / 2 / 3', 0.5) === null, 'jumlah angka beda -> null');
CHECK(F.tweenText('-5', '5', 1) === '5' && /^-?\d+$/.test(F.tweenText('-5', '5', 0.2)), 'angka negatif');
let mono = true, prev = -1; for (let k = 0; k <= 1.0001; k += 0.05) { const v = +F.tweenText('0', '100', k); if (v < prev) mono = false; prev = v; }
CHECK(mono && prev === 100, 'tween monoton naik dan berakhir tepat di nilai akhir');
CHECK(F.tweenText('48.0 kHz', '44.1 kHz', 2) === '44.1 kHz', 'k>1 dijepit ke nilai akhir');

// levelGlow
CHECK(F.levelGlow(0, 0) === 0 && F.levelGlow(undefined, null) === 0, 'tanpa sinyal -> 0');
CHECK(F.levelGlow(1000, 0) === 1 && F.levelGlow(0, 1500) === 1, '0 dBFS dan di atasnya -> 1 (dijepit)');
CHECK(F.levelGlow(1, 1) === 0, 'di bawah -48 dB -> 0');
let g1 = F.levelGlow(10, 10), g2 = F.levelGlow(100, 100), g3 = F.levelGlow(500, 500);
CHECK(g1 < g2 && g2 < g3 && g3 < 1, 'naik monoton menurut level');
CHECK(F.levelGlow(300, 900) === F.levelGlow(900, 300), 'memakai kanal terkeras');

// statis: CSS
const css = fs.readFileSync(path.join(root, 'kd.css'), 'utf8'), f3 = css.slice(css.indexOf('Fase 3: animasi'));
CHECK(f3.length > 500, 'bagian CSS Fase 3 ada');
const frames = [...f3.matchAll(/@keyframes ([\w-]+)\s*\{(.*)\}\s*$/gm)];
CHECK(frames.length >= 7, 'keyframes terdeteksi: ' + frames.length);
frames.forEach((m) => { const props = [...m[2].matchAll(/([a-z-]+)\s*:/g)].map((x) => x[1]).filter((p) => !['from', 'to'].includes(p)); CHECK(props.every((p) => p === 'transform' || p === 'opacity'), 'keyframes ' + m[1] + ' hanya transform/opacity: ' + props.join(',')); });
CHECK(!/will-change/.test(f3), 'tanpa will-change permanen');
CHECK(/html\[data-fx="off"\][^{]*\{[^}]*animation: none/.test(f3) && /transition: none/.test(f3), 'mode Mati mematikan animasi + transisi');
CHECK(/@media \(prefers-reduced-motion: reduce\)/.test(css), 'aturan reduced-motion CSS tetap ada');
CHECK(/html\.fx-hidden[^{]*\{[^}]*animation-play-state: paused/.test(f3), 'animasi dijeda saat tab tersembunyi');
CHECK(/data-fx="lite"/.test(f3) && !/data-fx="lite"[^{]*\{[^}]*infinite/.test(f3), 'Hemat tanpa animasi berulang');
const infinite = [...f3.matchAll(/([^{}]+)\{[^}]*infinite[^}]*\}/g)].map((x) => x[1]);
CHECK(infinite.length >= 3 && infinite.every((s) => /data-fx="full"/.test(s)), 'semua animasi infinite hanya di mode Penuh: ' + infinite.length);
// statis: sw & html
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
CHECK(/'\.\/fx\.js'/.test(sw), 'sw.js meng-cache fx.js');
CHECK(/knight-dac-rp2040-v0\.8\.0-r13'/.test(sw), 'versi cache dinaikkan (v0.8.0)');
CHECK(html.indexOf('./fx.js') > html.indexOf('./spectrum.js') && html.indexOf('./fx.js') < html.indexOf('./kd.js'), 'fx.js dimuat setelah spectrum.js, sebelum kd.js');
['fxBar', 'fxNote'].forEach((id) => CHECK(html.includes('id="' + id + '"'), 'id ' + id + ' ada di index.html'));
CHECK(['full', 'lite', 'off'].every((m) => html.includes('data-fx="' + m + '"')), 'tiga tombol mode ada');
const fxsrc = fs.readFileSync(path.join(root, 'fx.js'), 'utf8');
CHECK(![...fxsrc.matchAll(/\$\('([A-Za-z0-9_]+)'\)/g)].some((m) => !html.includes('id="' + m[1] + '"')), 'semua id yang dipakai fx.js ada');
CHECK(!/sendCmd|WebUSB|transferOut/.test(fxsrc), 'fx.js tidak menyentuh perintah/USB');
// ---- v0.8.0 Fase 3: intensitas glow ----
{
  const G = require('../fx.js');
  CHECK(G.GLOWS.join() === 'off,soft,full' && G.GKEY === 'kd.glow', 'glow: tingkat Mati/Lembut/Penuh, kunci kd.glow');
  CHECK(G.glowEffective(null, 'full') === 'soft' && G.glowEffective('zzz', 'full') === 'soft', 'glow: default/tak dikenal = Lembut');
  CHECK(G.glowEffective('full', 'full') === 'full' && G.glowEffective('full', 'lite') === 'soft' && G.glowEffective('full', 'off') === 'soft', 'glow Penuh hanya saat efek Penuh; Hemat/Mati/gerak berkurang -> Lembut');
  CHECK(['full', 'lite', 'off'].every((m) => G.glowEffective('off', m) === 'off') && G.glowEffective('soft', 'full') === 'soft', 'glow Mati selalu menang; Lembut tetap Lembut');
}
console.log(`test_fx: ${pass}/${pass + fail} lulus`); process.exit(fail ? 1 : 0);
