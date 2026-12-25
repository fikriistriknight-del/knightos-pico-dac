// v0.8.0: kendali perangkat/OLED/tampilan oleh AI (firmware palsu).
const fs = require('fs'), path = require('path');
const A = require('../ai_ctrl.js');
let ok = 0, ko = 0; const CHECK = (c, m) => { if (c) ok++; else { ko++; console.log('  GAGAL: ' + m); } };
const kd = (cmds) => '[[KD ' + JSON.stringify({ op: 'set', cmds }) + ']]';
(async () => {
  const st = { bri: 50, preset: 0, pen: 1 }, sent = [], ui = []; let on = true;
  const c = A.create({ getState: () => st, isConnected: () => on, ui: (x) => { ui.push(x.op); return true; },
    sendCmd: async (l) => { sent.push(l); const p = l.split(' '); if (p[0] === 'BRI') st.bri = +p[1]; if (p[0] === 'SAVE') st.preset = p[1] - 1; },
    refresh: async () => st, query: async () => ({ lay: 2 }) });
  let r = await c.handleAiText(kd([{ op: 'set_brightness', pct: 80 }, { op: 'set_oled_layout', layout: 'analyzer' }, { op: 'set_theme', theme: 'light' }]));
  CHECK(r.result.ok && sent.join() === 'BRI 80,OLED LAYOUT ANALYZER' && ui.join() === 'set_theme', 'kecerahan + layout + tema diterapkan dan terverifikasi');
  sent.length = 0;
  r = await c.handleAiText(kd([{ op: 'save_preset', slot: 2 }]));
  CHECK(r.result.results[0].status === 'needs_approval' && !sent.length, 'simpan preset menunggu persetujuan');
  r = await c.approve(c.pending()[0].id);
  CHECK(r.result.ok && sent.join() === 'SAVE 2', 'setelah disetujui: SAVE 2');
  r = await c.handleAiText(kd([{ op: 'set_protection', on: false }]));
  CHECK(r.result.results[0].status === 'needs_approval', 'mematikan proteksi perlu persetujuan');
  r = await c.handleAiText(kd([{ op: 'set_rotation', flipped: true }]));
  CHECK(!r.result.ok && r.result.results[0].error === 'verify_failed', 'nilai tak berubah di perangkat = tidak diklaim berhasil');
  CHECK(!A.validateCommand({ op: 'rename_preset', slot: 1, name: 'a\nRESET' }).ok, 'nama berisi baris baru ditolak');
  on = false; sent.length = 0;
  r = await c.handleAiText(kd([{ op: 'open_page', page: 'eq' }]));
  CHECK(r.result.ok && !sent.length, 'tampilan web jalan tanpa perangkat');
  r = await c.handleAiText(kd([{ op: 'set_brightness', pct: 20 }]));
  CHECK(!r.result.ok && !sent.length, 'perintah perangkat ditolak saat terputus');
  const ser = ['serial_ctrl.h', 'oled_cfg.h'].map((f) => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8')).join('');
  ['SAVE', 'NAME', 'DEL', 'RESET', 'TEST', 'OUT', 'SCR', 'WAKE', 'BRI', 'ROT', 'VU', 'VUSENS', 'BOOTMS', 'ANA', 'OLED', 'PROT', 'PROTBYP', 'PROTAUTO', 'PROTREC', 'CLK', 'SAFE', 'OC'].forEach((w) => CHECK(ser.includes('"' + w + '"'), 'firmware mengenal ' + w));
  console.log('test_ai_device: ' + ok + ' lulus, ' + ko + ' gagal'); process.exit(ko ? 1 : 0);
})();
