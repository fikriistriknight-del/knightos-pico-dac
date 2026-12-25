// Tes Node: bagian murni kd.js (matematika knob, balistik VU, pembangun/parser perintah OLED, preset EQ, sanitasi konfigurasi).
'use strict';
const k = require('../kd.js');
let pass = 0, fail = 0; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

// knob
CHECK(k.valueToAngle(-24, -24, 24) === -135 && k.valueToAngle(24, -24, 24) === 135 && k.valueToAngle(0, -24, 24) === 0, 'sudut min/tengah/maks');
for (const [min, max, step] of [[-24, 24, 0.5], [10, 100, 5], [-6, 6, 0.5], [10, 200, 10]]) {
  for (let i = 0; i <= 20; i++) { const v = k.snapValue(min + (max - min) * i / 20, min, max, step); CHECK(near(k.angleToValue(k.valueToAngle(v, min, max), min, max, step), v, 1e-9), `round-trip ${min}..${max} v=${v}`); }
}
CHECK(k.angleToValue(180, -24, 24, 0.5) === 24 && k.angleToValue(-180, -24, 24, 0.5) === -24 && k.angleToValue(-200, 10, 100, 5) === 10, 'celah mati menempel ke ujung');
CHECK(near(k.pointerAngle(0, 0, 0, -10), 0) && near(k.pointerAngle(0, 0, 10, 0), 90) && near(k.pointerAngle(0, 0, 0, 10), 180) && near(k.pointerAngle(0, 0, -10, 0), -90), 'sudut pointer dari atas, searah jarum jam');
CHECK(k.snapValue(0.26, -24, 24, 0.5) === 0.5 && k.snapValue(99, 10, 100, 5) === 100 && k.snapValue(12, 10, 100, 5) === 10, 'snap & clamp');
CHECK(k.parseKnobInput('3,5', -24, 24, 0.5) === 3.5 && k.parseKnobInput(' -12 dB', -24, 24, 0.5) === -12 && k.parseKnobInput('25', -24, 24, 0.5) === null && k.parseKnobInput('', -24, 24, .5) === null && k.parseKnobInput('1e9', -24, 24, .5) === null && k.parseKnobInput('abc', -24, 24, .5) === null, 'input manual divalidasi');

// konfigurasi knob
const d = k.defaultKnobs(); CHECK(d.length === 4 && d.every((x) => k.KNOB_FUNCS.some((f) => f.id === x.fn)), 'default 4 knob valid');
CHECK(k.sanitizeKnobs(null).length === 4 && k.sanitizeKnobs([]).length === 0, 'null -> default; kosong sah');
const sz = k.sanitizeKnobs([{ fn: 'pre', size: 9999, style: 'x' }, { fn: 'hacker', size: 96 }, { fn: 'bal', size: 1 }, null, 'x']);
CHECK(sz.length === 2 && sz[0].size === 160 && sz[0].style === 'arc' && sz[1].size === 64, 'sanitasi: fungsi tak dikenal dibuang, ukuran dijepit');
CHECK(k.sanitizeKnobs(Array.from({ length: 30 }, () => ({ fn: 'pre' }))).length === k.KNOB_MAX, 'maksimum knob');
CHECK(!k.KNOB_FUNCS.some((f) => /master|volume/i.test(f.label)), 'tidak ada fungsi yang tidak didukung firmware (Master Volume)');
CHECK(new Set(k.KNOB_FUNCS.map((f) => f.id)).size === k.KNOB_FUNCS.length, 'id fungsi unik');

// VU
CHECK(near(k.ampToDb(1000), 0) && near(k.ampToDb(500), -6.0206, 1e-3) && near(k.ampToDb(100), -20), 'dBFS dari permil');
CHECK(k.dbToFrac(-30) === 0 && k.dbToFrac(0) === 1 && k.dbToFrac(-99) === 0 && k.dbToFrac(6) === 1 && near(k.dbToFrac(-15), 0.5), 'skala dB -> 0..1');
{ let c = 0; for (let i = 0; i < 100; i++) c = k.needleStep(c, 1, 10, k.RESP.vu); const t300 = (() => { let x = 0, t = 0; while (x < 0.632) { x = k.needleStep(x, 1, 1, k.RESP.vu); t++; } return t; })();
  CHECK(near(c, 1 - Math.exp(-1000 / 300), 1e-9) && c < 0.97, 'jarum VU: 1 detik = 1-exp(-1000/300), tidak melompat penuh ' + c); CHECK(t300 >= 295 && t300 <= 305, 'konstanta waktu VU 300 ms: ' + t300); }
{ const up = k.needleStep(0, 1, 10, k.RESP.ppm), dn = k.needleStep(1, 0, 10, k.RESP.ppm); CHECK(up > 0.5 && dn > 0.98, 'PPM: naik cepat, turun lambat'); }
{ const p = { v: 0, t: 0 }; k.stepPeakHold(p, 0.8, 0, 1500); k.stepPeakHold(p, 0.2, 1000, 1500); CHECK(p.v === 0.8, 'peak tertahan 1.5 dtk'); k.stepPeakHold(p, 0.2, 2000, 1500); CHECK(p.v < 0.8 && p.v >= 0.2, 'peak turun setelah tahan'); }

// OLED
CHECK(k.oledCmd('layout', 'VUPEAK') === 'OLED LAYOUT VUPEAK' && k.oledCmd('layout', 'x') === null, 'layout');
CHECK(k.oledCmd('timeout', 10, 15) === 'OLED TIMEOUT 10 15' && k.oledCmd('timeout', 2, 15) === null && k.oledCmd('timeout', 10, 11) === null && k.oledCmd('timeout', 121, 250) === null && k.oledCmd('timeout', 10, 251) === null && k.oledCmd('timeout', 10.5, 20) === null && k.oledCmd('timeout', 'a', 20) === null, 'timeout divalidasi seperti firmware');
CHECK(k.oledCmd('cycle', 0) === 'OLED CYCLE 0' && k.oledCmd('cycle', 8) === 'OLED CYCLE 8' && k.oledCmd('cycle', 1) === null && k.oledCmd('cycle', 61) === null, 'cycle');
CHECK(k.oledCmd('pages', 0) === null && k.oledCmd('pages', 127) === 'OLED PAGES 127' && k.oledCmd('pages', 128) === null, 'pages');
CHECK(k.oledCmd('info', 0) === 'OLED INFO 0' && k.oledCmd('info', 63) === 'OLED INFO 63' && k.oledCmd('info', 64) === null, 'info');
CHECK(k.oledCmd('sens', 5) === 'OLED SENS 5' && k.oledCmd('sens', 40) === 'OLED SENS 40' && k.oledCmd('sens', 4) === null && k.oledCmd('sens', 41) === null, 'sens');
CHECK(k.oledCmd('refresh', 'ECO') === 'OLED REFRESH ECO' && k.oledCmd('refresh', 'TURBO') === null, 'refresh');
CHECK(k.oledCmd('custom', 1, 2, 3, 9) === 'OLED CUSTOM 1 2 3 9' && k.oledCmd('custom', 1, 2, 3, 10) === null && k.oledCmd('custom', 1, 2, 3, -1) === null, 'custom');
CHECK(k.oledCmd('default') === 'OLED DEFAULT' && k.oledCmd('zzz') === null, 'default/unknown');
CHECK(k.OLED_LAYOUTS.map((l) => l[0]).join() === 'CLASSIC,VUPEAK,ANALYZER,INFO,SYSTEM,COMPACT,CUSTOM' && k.OLED_ITEMS.length === 10 && k.OLED_INFO.map((i) => i[1]).reduce((a, b) => a | b, 0) === 0x3f, 'tabel web = oled_cfg.h');
const good = { t: 'oled', lay: 1, dim: 10, slp: 15, cyc: 0, pg: 63, inf: 63, sens: 10, ref: 0, cus: [1, 2, 4, 5], scr: 0, ok: 1, ana: 0, anaOff: 0 };
const po = k.parseOled(good); CHECK(po && po.layout === 1 && po.sleep === 15 && po.custom.join() === '1,2,4,5' && po.ok === true, 'parse oled valid');
for (const [f, v] of [['lay', 7], ['dim', 2], ['slp', 4], ['cyc', 2], ['pg', 0], ['inf', 64], ['sens', 4], ['ref', 3], ['cus', [1, 2, 3]], ['cus', [1, 2, 3, 10]], ['t', 'x']]) CHECK(k.parseOled({ ...good, [f]: v }) === null, `parse menolak ${f}=${JSON.stringify(v)}`);
CHECK(k.parseOled(null) === null && k.parseOled({}) === null, 'parse null/kosong');
CHECK(k.oledEqual(po, k.parseOled({ ...good })) && !k.oledEqual(po, k.parseOled({ ...good, dim: 11 })), 'oledEqual');

// preset EQ & tema
CHECK(k.EQ_PRESETS.every((p) => p[1].length === 10 && p[1].every((x) => Math.abs(x) <= 12)) && k.eqPresetTo01dB([6, -2.5, 0, 0, 0, 0, 0, 0, 0, 20])[1] === -25 && k.eqPresetTo01dB([20])[0] === 120, 'preset EQ: 10 band, dalam ±12 dB, satuan 0,1 dB');
CHECK(k.EQ_PRESETS[0][1].every((x) => x === 0), 'preset pertama = flat');
CHECK(k.cleanTheme('light') === 'light' && k.cleanTheme('mono') === 'mono' && k.cleanTheme('dark') === 'dark' && k.cleanTheme('<script>') === 'dark' && k.cleanTheme(null) === 'dark', 'tema tervalidasi');
console.log('test_kd: ' + pass + ' lolos, ' + fail + ' gagal'); process.exit(fail ? 1 : 0);
