// Tes Fase 8: Auto EQ (adaptive_eq.js) dengan AI Center asli + emulator perangkat + jam manual. BUKAN uji hardware/pendengaran.
'use strict';
const K = require('../ai_center.js'); const E = require('../adaptive_eq.js');
const { makeClock, makeDevice } = require('./ai_emu.js');
let pass = 0, fail = 0, finished = false; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };
process.on('exit', () => { if (!finished) { console.log('  GAGAL: tes berhenti sebelum selesai (promise menggantung)'); process.exitCode = 1; } });
const pol = K.makePolicy();
const zero = new Array(10).fill(0);

// ---------- fungsi murni ----------
{ const d = E.adaptiveDeltaDb({ bass: 55, mid: 35, treble: 10 }, E.DEFAULTS); CHECK(d.every((x) => Math.abs(x) < 1e-9), 'pada referensi: delta 0');
  const bh = E.adaptiveDeltaDb({ bass: 80, mid: 15, treble: 5 }, E.DEFAULTS);
  CHECK(bh[0] < 0 && bh[9] > 0, 'bass berlebih: bass dikurangi, treble relatif naik'); CHECK(Math.abs(bh.slice(0, 3).reduce((a, b) => a + b, 0)) > 0, 'ada koreksi');
  const th = E.adaptiveDeltaDb({ bass: 30, mid: 30, treble: 40 }, E.DEFAULTS); CHECK(th[9] < 0 && th[0] > 0, 'treble berlebih: treble dikurangi');
  CHECK(E.adaptiveDeltaDb({ bass: 0, mid: 0, treble: 0 }, E.DEFAULTS).every(Number.isFinite), 'nol energi: tetap finite (lantai log)');
  CHECK(E.adaptiveDeltaDb({ bass: 100, mid: 0, treble: 0 }, E.DEFAULTS).every((x) => Math.abs(x) < 12), 'ekstrem: delta tetap terbatas (<12 dB sebelum klip kebijakan)'); }
CHECK(E.stepToward([0, 0, 10], [3, -9, 10], 5).join() === '3,-5,10', 'stepToward membatasi langkah');
CHECK(Math.abs(E.emaFeatures({ bass: 0, mid: 0, treble: 0 }, { bassPct: 100, midPct: 0, treblePct: 0 }, 2000, 2000).bass - 63.2) < 0.1, 'EMA tau');
{ const l = E.restoreLines([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); CHECK(l.length === 1 && l[0].length <= 56 && l[0].startsWith('EQBATCH '), 'restore: satu EQBATCH muat');
  const big = E.restoreLines([-119, -119, -119, -119, -119, -119, -119, -119, -119, -119]); CHECK(big.length === 10 && big.every((x) => x.length <= 56 && x.startsWith('EQB ')), 'restore panjang: 10 EQB'); }
// fuzz: combine SELALU lolos validateGains, semua mode/strength/basis/delta
{ let bad = 0, r = 987; const rnd = () => (r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 30000; i++) {
    const mode = E.MODES[i % 3], base = Array.from({ length: 10 }, () => Math.round((rnd() - 0.5) * 60)), delta = Array.from({ length: 10 }, () => (rnd() - 0.5) * 40);
    const g = E.combine(mode, base, delta, Math.round(rnd() * 100), pol, { noBoost: rnd() < 0.3 });
    if (!K.validateGains(g, pol).ok) bad++;
  }
  CHECK(bad === 0, 'fuzz 30000: tidak ada hasil di luar kebijakan (' + bad + ')'); }
{ const base = [20, 0, -15, 0, 0, 0, 0, 0, 30, -30]; CHECK(E.combine('STATIC', base, new Array(10).fill(9), 100, pol).join() === base.join(), 'STATIC = basis persis');
  CHECK(E.combine('HYBRID', base, zero, 100, pol).join() === base.join(), 'HYBRID tanpa delta = basis');
  const h = E.combine('HYBRID', base, new Array(10).fill(1.5), 100, pol); CHECK(h[8] === 30 && h[0] === 30 && h[2] === 0 && h[9] === -15, 'HYBRID: batas tidak dilampaui; hanya sisa ruang di atas basis dipakai (' + h.join() + ')');
  CHECK(E.combine('ADAPTIVE', base, [1, 0, 0, 0, 0, 0, 0, 0, 0, 0], 100, pol)[8] === 0, 'ADAPTIVE mengabaikan basis');
  CHECK(E.combine('ADAPTIVE', zero, new Array(10).fill(2), 100, pol, { noBoost: true }).every((x) => x <= 0), 'noBoost: tidak ada kenaikan');
  CHECK(E.combine('ADAPTIVE', zero, new Array(10).fill(1), 0, pol).every((x) => x === 0), 'strength 0 = tidak ada adaptasi'); }

// ---------- pengendali ----------
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
function build(o) {
  o = o || {}; const els = {}, clk = makeClock(), dev = makeDevice({ bp: o.devBp, policyMaxAbs: o.policyMaxAbs });
  const $ = (id) => els[id] || (els[id] = { id, textContent: '', disabled: false, value: '0', style: {}, width: 320, height: 110, classes: new Set(),
    classList: { toggle(c, on) { on ? els[id].classes.add(c) : els[id].classes.delete(c); }, add(c) { els[id].classes.add(c); }, remove(c) { els[id].classes.delete(c); } },
    getContext: () => new Proxy({}, { get: () => () => {} }) });
  const env = { state: Object.assign({ eq: new Array(10).fill(0), sr: 48000, byp: 0, ps: 1, ld: 300, lv: 1 }, o.state || {}), connected: true, sent: [], nowMs: 0 };
  const sendCmd = (line) => { env.sent.push(line); if (line === 'GET_STATE') { env.state.eq = dev.eq.slice(); return; } if (env.connected && line.startsWith('AI:')) { dev.onLine(line); while (dev.replies.length) ai.onLine(dev.replies.shift()); } };
  const ai = K.mountUi({ $, getState: () => env.state, sendCmd, isConnected: () => env.connected, isVisible: () => true, online: () => true, setInterval: () => 1, clearInterval: () => {}, setTimer: clk.setTimer, clearTimer: clk.clearTimer, rand: () => 200, now: () => new Date(0) });
  const ctl = E.createAutoEq({ ai, getState: () => env.state, sendCmd, isConnected: () => env.connected, setTimer: clk.setTimer, clearTimer: clk.clearTimer, now: () => clk.now ? clk.now() : env.nowMs, cfg: o.cfg });
  const hist = [dev.eq.slice()];   // baseline: kondisi awal agar lompatan pertama ikut terukur
  return { els, clk, dev, env, ai, ctl, hist, async step(ms) { for (let t = 0; t < ms; t += 50) { env.nowMs += 50; clk.advance(50); await settle(); if (!hist.length || hist[hist.length - 1].join() !== dev.eq.join()) hist.push(dev.eq.slice()); } },
    setAna(a) { ai.ui.ana = Object.assign({ enabled: true, valid: true, autoOff: false, rmsDb: -18, peakDb: -4, bass: 80, mid: 15, treble: 5, clipFlag: false, clipFrames: 0, corr: 0.5, crestDb: 14 }, a || {}); },
    batches: () => dev.executed };
}
(async () => {
  // ---- STATIC: bergerak bertahap ke basis lalu diam ----
  { const t = build(); await t.ai.onConnect(); await settle(); t.ai.setProposal([30, 20, 0, 0, 0, 0, 0, 0, -20, -30], 'uji'); t.ctl.setMode('STATIC');
    CHECK(t.ctl.turnOn().ok, 'STATIC menyala'); await t.step(10000);
    CHECK(t.dev.eq.join() === '30,20,0,0,0,0,0,0,-20,-30', 'STATIC konvergen persis ke basis: ' + t.dev.eq.join());
    let maxStep = 0; for (let i = 1; i < t.hist.length; i++) for (let b = 0; b < 10; b++) maxStep = Math.max(maxStep, Math.abs(t.hist[i][b] - t.hist[i - 1][b]));
    CHECK(maxStep <= 5, 'langkah per update <= 0,5 dB (maks ' + maxStep + ')'); const n = t.batches(); await t.step(5000); CHECK(t.batches() === n, 'stabil: tidak ada pengiriman berulang');
    CHECK(/Stabil/.test(t.ctl.state.note), 'status stabil'); }
  // ---- ADAPTIVE tanpa analyzer: menahan, tidak mengirim, tidak menyalakan analyzer ----
  { const t = build(); await t.ai.onConnect(); await settle(); t.ctl.setMode('ADAPTIVE'); t.ctl.setStrength(100); t.ctl.turnOn(); await t.step(5000);
    CHECK(t.batches() === 0 && t.ctl.state.status === 'MENAHAN', 'tanpa analyzer: menahan, tidak mengirim'); CHECK(!t.dev.anaOn, 'analyzer TIDAK dinyalakan otomatis'); }
  // ---- ADAPTIVE dengan musik bass-berat ----
  { const t = build(); await t.ai.onConnect(); await settle(); t.setAna(); t.ctl.setMode('ADAPTIVE'); t.ctl.setStrength(100); t.ctl.turnOn(); await t.step(15000); if (process.env.DBG) console.log(JSON.stringify(t.ctl.state, (k, v) => (k === 'timer' ? undefined : v)));
    CHECK(t.batches() > 0 && t.dev.eq[0] < 0 && t.dev.eq[9] > 0, 'bass berat: bass turun, treble naik (' + t.dev.eq.join() + ')');
    CHECK(K.validateGains(t.dev.eq, pol).ok, 'EQ perangkat dalam kebijakan MODERATE');
    const n = t.batches(); await t.step(15000); CHECK(t.batches() - n <= 1, 'fitur stabil: pengiriman berhenti (' + (t.batches() - n) + ' tambahan)');
    CHECK(t.batches() < 40, 'jumlah pengiriman wajar (' + t.batches() + ')');
    // laju: dalam 10 detik <= 14 pengiriman (interval >= 750 ms)
    const t2 = build(); await t2.ai.onConnect(); await settle(); t2.setAna(); t2.ctl.setMode('ADAPTIVE'); t2.ctl.setStrength(100); t2.ctl.turnOn(); await t2.step(10000); CHECK(t2.batches() <= 14, 'laju update <= 1 per ~750 ms (' + t2.batches() + ')'); }
  // ---- klip / puncak tinggi: tidak boleh menambah level ----
  { const t = build(); await t.ai.onConnect(); await settle(); t.setAna({ clipFlag: true, bass: 5, mid: 15, treble: 80 }); t.ctl.setMode('ADAPTIVE'); t.ctl.setStrength(100); t.ctl.turnOn(); await t.step(15000);
    CHECK(t.dev.eq.every((x) => x <= 0), 'klip: tidak ada boost (' + t.dev.eq.join() + ')'); }
  // ---- sinyal diam ----
  { const t = build(); await t.ai.onConnect(); await settle(); t.setAna({ rmsDb: -90 }); t.ctl.setMode('ADAPTIVE'); t.ctl.setStrength(100); t.ctl.turnOn(); await t.step(5000); CHECK(t.batches() === 0 && /pelan|diam/.test(t.ctl.state.note), 'diam: EQ dipertahankan'); }
  // ---- Bit-Perfect (telemetri): tidak ada EQ; Bit-Perfect tidak diubah; lanjut setelah lepas ----
  { const t = build({ state: { byp: 1 } }); await t.ai.onConnect(); await settle(); t.ai.setProposal([10, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'uji'); t.ctl.setMode('STATIC'); t.ctl.turnOn(); await t.step(5000);
    CHECK(t.batches() === 0 && t.ctl.state.status === 'DIBLOKIR BIT-PERFECT' && /Bit-Perfect aktif/.test(t.ctl.state.note), 'Bit-Perfect: Auto EQ diblokir dan menyatakan EQ belum dapat diterapkan');
    CHECK(t.env.state.byp === 1 && !t.env.sent.some((l) => /^(BYP|BP)/.test(l)), 'Bit-Perfect tidak diubah');
    t.env.state.byp = 0; await t.step(5000); CHECK(t.batches() > 0, 'setelah Bit-Perfect dimatikan pengguna: Auto EQ jalan'); }
  // ---- firmware menolak karena Bit-Perfect (telemetri tertinggal): bukan kegagalan ----
  { const t = build({ devBp: true }); await t.ai.onConnect(); await settle(); t.ai.setProposal([10, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'uji'); t.ctl.setMode('STATIC'); t.ctl.turnOn(); await t.step(6000);
    CHECK(t.ctl.state.on && t.ctl.state.fails === 0 && t.ctl.state.status === 'DIBLOKIR BIT-PERFECT', 'NACK Bit-Perfect: menunggu, tidak dihitung gagal, tidak mati'); }
  // ---- Manual Override ----
  { const t = build(); await t.ai.onConnect(); await settle(); t.ai.setProposal([10, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'uji'); t.ai.ui.lock = true; t.ctl.setMode('STATIC'); t.ctl.turnOn(); await t.step(4000); CHECK(t.batches() === 0 && /MANUAL OVERRIDE/.test(t.ctl.state.status), 'Manual Override: tidak mengirim'); }
  // ---- perubahan manual: Auto EQ mati ----
  { const t = build(); await t.ai.onConnect(); await settle(); t.ai.setProposal([30, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'uji'); t.ctl.setMode('STATIC'); t.ctl.turnOn(); await t.step(3000);
    t.env.state.eq = [7, 7, 7, 7, 7, 7, 7, 7, 7, 7]; await t.step(3000); CHECK(!t.ctl.state.on && /diubah manual/.test(t.ctl.state.note), 'EQ diubah manual -> Auto EQ OFF'); const n = t.batches(); await t.step(3000); CHECK(t.batches() === n, 'setelah OFF tidak ada pengiriman'); }
  // ---- kegagalan beruntun -> mati ----
  { const t = build({ policyMaxAbs: 5 }); await t.ai.onConnect(); await settle(); t.ai.setProposal([-30, -30, -30, 0, 0, 0, 0, 0, 0, 0], 'uji'); t.ctl.setMode('STATIC'); t.ctl.turnOn(); await t.step(12000);
    CHECK(!t.ctl.state.on && /kegagalan beruntun/.test(t.ctl.state.note), 'NACK berulang: Auto EQ mati sendiri dan melapor (' + t.ctl.state.note + ')'); }
  // ---- terputus lalu tersambung ----
  { const t = build(); await t.ai.onConnect(); await settle(); t.ai.setProposal([10, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'uji'); t.ctl.setMode('STATIC'); t.env.connected = false; t.ctl.turnOn(); await t.step(3000);
    CHECK(t.batches() === 0 && t.ctl.state.status === 'TERPUTUS', 'terputus: menunggu'); t.env.connected = true; await t.step(3000); CHECK(t.batches() > 0, 'tersambung: lanjut'); }
  // ---- basis tidak valid ditolak ----
  { const t = build(); await t.ai.onConnect(); await settle(); t.ai.ui.proposal = [31, 0, 0, 0, 0, 0, 0, 0, 0, 0]; CHECK(!t.ctl.turnOn().ok && !t.ctl.state.on, 'basis di luar kebijakan: tidak menyala'); }
  // ---- kembalikan EQ sebelumnya ----
  { const t = build({ state: { eq: [5, 0, 0, 0, 0, 0, 0, 0, 0, -5] } }); t.dev.eq = [5, 0, 0, 0, 0, 0, 0, 0, 0, -5]; await t.ai.onConnect(); await settle(); t.ai.setProposal([30, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'uji'); t.ctl.setMode('STATIC'); t.ctl.turnOn(); await t.step(8000);
    CHECK(t.dev.eq[0] === 30, 'Auto EQ menerapkan basis'); const r = t.ctl.restorePrevious();
    CHECK(r.ok && !t.ctl.state.on && r.lines[0] === 'EQBATCH 0.5 0 0 0 0 0 0 0 0 -0.5', 'restorePrevious: Auto EQ dimatikan, EQ lama dikirim lewat EQBATCH: ' + r.lines[0]);
    CHECK(!build().ctl.restorePrevious().ok, 'tanpa snapshot: ditolak jujur'); }
  // ---- galat internal di tick: Auto EQ mati dan melapor, tidak menggantung ----
  { const t = build(); await t.ai.onConnect(); await settle(); t.ai.setProposal([10, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'uji'); t.ctl.setMode('STATIC');
    t.ai.runCmd = async () => { throw new Error('boom'); }; t.ctl.turnOn(); await t.step(3000);
    CHECK(!t.ctl.state.on && !t.ctl.state.busy && /galat internal/.test(t.ctl.state.note), 'exception di tick: OFF + dilaporkan + busy dibersihkan'); }
  // ---- konfigurasi interval dibatasi 500–1000 ms ----
  { const t = build(); t.ctl.setIntervalMs(100); CHECK(t.ctl.cfg.intervalMs === 500, 'interval min 500'); t.ctl.setIntervalMs(5000); CHECK(t.ctl.cfg.intervalMs === 1000, 'interval maks 1000'); t.ctl.setStrength(500); CHECK(t.ctl.state.strength === 100, 'strength dibatasi 0–100'); CHECK(!t.ctl.setMode('XYZ'), 'mode tak dikenal ditolak'); }
  finished = true; console.log('test_adaptive_eq: ' + pass + ' lolos, ' + fail + ' gagal'); process.exit(fail ? 1 : 0);
})();
